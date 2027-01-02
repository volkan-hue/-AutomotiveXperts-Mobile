// Local beta ledger. Currency operations use integer cents, not floats.
const {parseGermanDate,formatGermanDate}=require('./reportDates');
const {ORDER_TITLE,WIDTH,HEIGHT,normalizeContext,signatureProblem,copyOrderSignature}=require('./orderSignature');
const PROVIDERS=[
 {id:'CARTV',label:'CARTV',url:'https://www.cartv.eu/restwertermittlung/',kind:'Restwert'},
 {id:'AUTOonline',label:'AUTOonline',url:'https://www.autoonline.de/',kind:'Restwert'},
 {id:'VALUEpilot',label:'VALUEpilot',url:'https://www.audatex.de/sachverstaendige/valuepilot',kind:'Wiederbeschaffungswert'},
 {id:'regional',label:'Regionaler Händler',kind:'Restwert'},
];
const FEE_SOURCES=[
 {id:'own',label:'Eigene Honorartabelle'},
 {id:'bvsk',label:'BVSK · Honorarbefragung',url:'https://honorarrechner.bvsk.de/',termsUrl:'https://static.bvsk-it.de/honorarbefragung/Nutzungsbedingungen_2024.pdf'},
 {id:'vks',label:'VKS · Honorarumfrage',url:'https://www.vks-24.de/honorartableau-honorarumfrage/'},
];
const freshOffice=()=>({version:1,defaultFeeSource:'own',profile:{name:'',address:'',taxId:'',iban:'',email:''},tables:{},invoices:[],invoiceDrafts:[],offers:[],documents:[]});
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,12);
function money(value,{optional=false}={}){
 const raw=String(value??'').trim();
 if(!raw&&optional)return 0;
 let normalized=raw;
 if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw))normalized=raw.replace(/\./g,'').replace(',','.');
 else if(/^\d+(?:[,.]\d{1,2})?$/.test(raw))normalized=raw.replace(',','.');
 else throw Error('Bitte einen gültigen, nicht negativen Eurobetrag eingeben.');
 const [whole,fraction='']=normalized.split('.');
 const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(cents)||cents>10000000000)throw Error('Betrag liegt außerhalb des zulässigen Bereichs.');
 return cents;
}
const euro=cents=>(Number(cents)/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
const amount=cents=>(Number(cents)/100).toFixed(2).replace('.',',');
function feeBasis(report,mode){
 if(mode!=='total'&&mode!=='repair')throw Error('Bitte Reparatur- oder Totalschaden auswählen.');
 if(mode==='total'){
  // Imported WBW must be confirmed gross before automatic fee calculation.
  // Manual report values remain subject to the existing review requirement.
  if(report?.replacementValueSource&&report.replacementValueSource.taxBasis!=='gross')throw Error('Der übernommene Wiederbeschaffungswert ist nicht als brutto bestätigt. Bitte geprüfte Brutto-Bemessungsgrundlage eintragen.');
  return money(report?.replacementValue);
 }
 return money(report?.repairCost)+money(report?.depreciation,{optional:true});
}
function parseTable(text){
 const rows=String(text||'').trim().split(/\r?\n/).filter(x=>x.trim()).map((line,i)=>{
  const cells=line.split(';');
  if(cells.length!==2)throw Error('Zeile '+(i+1)+': Schadengrenze;Honorar eingeben.');
  return {limit:money(cells[0]),fee:money(cells[1])};
 });
 if(!rows.length)throw Error('Bitte mindestens eine Honorartabellenzeile eingeben.');
 if(rows.some((r,i)=>!r.limit||!r.fee||(i>0&&r.limit<=rows[i-1].limit)))throw Error('Grenzen müssen positiv und streng aufsteigend sein; Honorare müssen positiv sein.');
 return rows;
}
function suggestFee(rows,basis){
 if(!Number.isSafeInteger(basis)||basis<=0)throw Error('Eine positive Schadenhöhe ist erforderlich.');
 const row=rows?.find(r=>basis<=r.limit);
 if(!row)throw Error('Keine passende Honorarklasse. Tabelle ergänzen oder Grundhonorar manuell erfassen.');
 return row.fee;
}
function lineItem(label,quantity,unit){
 const qty=Number(String(quantity).trim().replace(',','.'));
 if(!String(label||'').trim()||!/^\d+(?:[,.]\d{1,2})?$/.test(String(quantity).trim())||qty<=0||qty>100000)throw Error('Jede Position benötigt eine Bezeichnung und positive Menge (max. 100.000).');
 const cents=money(unit);
 const total=Math.round(Math.round(qty*100)*cents/100);
 if(!Number.isSafeInteger(total)||total>10000000000)throw Error('Positionsbetrag zu hoch.');
 return {label:label.trim(),quantity:qty,unit:cents,total};
}
function totals(items,vat){
 if(vat!==19&&vat!==0&&vat!==7)throw Error('Unbekannter Steuersatz.');
 const net=items.reduce((sum,item)=>sum+item.total,0);
 if(!Number.isSafeInteger(net)||net>10000000000)throw Error('Gesamtsumme zu hoch.');
 const tax=Math.round(net*vat/100);
 return {net,tax,gross:net+tax};
}
// Prices are configured by the office for the selected, authorized table.
// A blank rate does not authorize or invent a cost. Quantities come only
// from documented inputs, never from a damage amount or an estimated trip.
const EXPENSE_RATES=[
 {key:'photo',label:'Fotokosten',unit:'je Foto'},
 {key:'secondPhoto',label:'Zweiter Fotosatz',unit:'je tatsächlich ausgegebenem Foto',quantity:'billingSecondPhotoCount',whole:true},
 {key:'travel',label:'Fahrtkosten',unit:'je tatsächlich gefahrenem km',quantity:'billingTravelKm'},
 {key:'writing',label:'Schreibkosten',unit:'je dokumentierter Seite',quantity:'billingWritingPages',whole:true},
 {key:'copies',label:'Kopierkosten',unit:'je dokumentierter Seite',quantity:'billingCopyPages',whole:true},
 {key:'postage',label:'Porto/Telefon',unit:'Pauschale je Gutachten'},
 {key:'axleAlignment',label:'Achsvermessung',unit:'je dokumentierter Leistung',quantity:'billingAxleAlignment',whole:true},
 {key:'bodyMeasurement',label:'Karosserievermessung',unit:'je dokumentierter Leistung',quantity:'billingBodyMeasurement',whole:true},
 {key:'diagnostics',label:'Fehlerspeicherauslese',unit:'je dokumentierter Leistung',quantity:'billingDiagnostics',whole:true},
];
function normalizeExpenseRates(raw={}){
 const rates={};
 for(const {key} of EXPENSE_RATES){const value=String(raw[key]??'').trim();if(value)rates[key]=amount(money(value));}
 return rates;
}
function billablePhotoCount(report,vehicle,scope='report'){
 const attachments=[...(Array.isArray(report?.photos)?report.photos:[]),...(scope==='all'&&Array.isArray(vehicle?.photos)?vehicle.photos:[])];
 // The same photo can appear in both lists. Match stable path, URI or ID;
 // never bill a second copy automatically just because it has another label.
 const paths=new Set(),ids=new Set();let count=0;
 for(const p of attachments){
  const path=p?.path||p?.uri, id=p?.id;
  if(!path&&!id)continue;
  const duplicate=(path&&paths.has(path))||(id&&ids.has(id));
  if(path)paths.add(path);if(id)ids.add(id);if(!duplicate)count++;
 }
 return count;
}
function expenseProposal(table,report,vehicle){
 const items=[],notes=[];
 const rates=normalizeExpenseRates(table?.expenseRates);
 const photoCount=billablePhotoCount(report,vehicle,table?.photoScope);
 for(const rate of EXPENSE_RATES){
  const rawQty=rate.key==='photo'?String(photoCount):rate.key==='postage'?'1':String(report?.[rate.quantity]??'').trim();
  const unit=rates[rate.key];
  if(!rawQty){if(unit&&money(unit)>0)notes.push(rate.label+': Menge nicht erfasst; nicht berechnet.');continue;}
  if(!/^\d+(?:[,.]\d{1,2})?$/.test(rawQty)||rate.whole&&!/^\d+$/.test(rawQty)||Number(rawQty.replace(',','.'))>100000)throw Error(rate.label+': tatsächliche Menge prüfen.');
  const quantity=Number(rawQty.replace(',','.'));
  if(rate.key==='secondPhoto'&&quantity>photoCount)throw Error('Zweiter Fotosatz: Stückzahl darf die Anzahl berechneter Originalfotos nicht überschreiten.');
  if(!quantity)continue;
  if(!unit){if(rate.key!=='postage')notes.push(rate.label+': kein Satz hinterlegt; nicht berechnet.');continue;}
  if(!money(unit))continue;
  const item={label:rate.label,quantity:rawQty,unit};lineItem(item.label,item.quantity,item.unit);items.push(item);
 }
 const external=String(report?.billingExternalCost??'').trim();
 if(external&&money(external)>0){
  items.push({label:'Fremdleistungen (erfasst, netto)',quantity:'1',unit:amount(money(external))});
  if(items.some(item=>['Achsvermessung','Karosserievermessung','Fehlerspeicherauslese'].includes(item.label)))notes.push('Fremdleistungen prüfen: Bereits einzeln vorgeschlagene Zusatzleistungen nicht doppelt abrechnen.');
 }
 return {items,notes,photoCount};
}
// The permission reference is an office-provided record, not a license grant
// from this app. No BVSK data are shipped. Require explicit provenance before use.
function validateTableAuthorization(source,table){
 if(source==='bvsk'&&(!String(table?.permissionReference||'').trim()||!String(table?.columnReference||'').trim()))throw Error('BVSK: Schriftliche Software-Nutzungsfreigabe und genaue Tabellenspalte (inkl. Bezeichnung) hinterlegen.');
 return table;
}
function tableAttribution(source,table){
 const label=FEE_SOURCES.find(x=>x.id===source)?.label;
 return label+' · '+table.version+(source==='bvsk'?' · '+table.columnReference:'');
}
function automaticInvoiceProposal(office,report,vehicle,{source=office.defaultFeeSource||'own',mode=report?.billingMode,override=report?.billingBasis}={}){
 if(!report?.id)throw Error('Bitte ein gespeichertes Gutachten auswählen.');
 const table=office.tables[source],label=FEE_SOURCES.find(x=>x.id===source)?.label;
 if(!label||!table?.rows?.length||!table.version)throw Error('Zuerst eine Honorartabelle mit gültigem Tabellenstand hinterlegen.');
 validateTableAuthorization(source,table);
 if(mode!=='repair'&&mode!=='total')throw Error('Bitte Reparatur- oder Totalschaden festlegen.');
 const manual=String(override??'').trim();
 if(source==='vks'&&!manual)throw Error('Für VKS bitte die maßgebliche geprüfte Schadenhöhe gemäß Tabelle eintragen.');
 const basis=manual?money(manual):feeBasis(report,mode);
 const fee=suggestFee(table.rows,basis);
 const expenses=expenseProposal(table,report,vehicle);
 return {basis,fee,items:[{label:'Gutachterhonorar',quantity:'1',unit:amount(fee)},...expenses.items],notes:expenses.notes,photoCount:expenses.photoCount,
  feeSource:tableAttribution(source,table)+' · '+(mode==='total'?'Totalschaden':'Reparaturschaden')+' · '+euro(basis)+(manual?' · geprüfte manuelle Bemessungsgrundlage':' · aus Gutachten'),expenseSource:tableAttribution(source,table)};
}
// Local, unnumbered working copies. Incomplete forms are intentionally allowed.
function saveInvoiceDraft(office,form,notes=[],draftId='',now=new Date()){
 const drafts=office.invoiceDrafts||[];
 const existing=drafts.find(d=>d.id===draftId);
 if(draftId&&!existing)throw Error('Der Rechnungsentwurf ist nicht mehr vorhanden.');
 const snapshot={};
 for(const key of ['reportId','caseNumber','recipient','address','serviceDate','issueDate','dueDate','vat','taxNote','feeSource','expenseSource'])snapshot[key]=String(form[key]??'');
 if(!Array.isArray(form.items)||!form.items.length)throw Error('Mindestens eine Entwurfsposition erforderlich.');
 snapshot.items=form.items.map(row=>({label:String(row.label??''),quantity:String(row.quantity??''),unit:String(row.unit??'')}));
 const draft={id:existing?.id||id(),form:snapshot,notes:notes.map(String),updatedAt:now.toISOString()};
 return {...office,invoiceDrafts:[draft,...drafts.filter(d=>d.id!==draft.id)]};
}
function removeInvoiceDraft(office,draftId){
 return {...office,invoiceDrafts:(office.invoiceDrafts||[]).filter(d=>d.id!==draftId)};
}
function finalizeInvoiceDraft(office,form,draftId='',now=new Date()){
 if(draftId&&!(office.invoiceDrafts||[]).some(d=>d.id===draftId))throw Error('Der Rechnungsentwurf ist nicht mehr vorhanden.');
 const invoice=createInvoice(office,form,now);
 return {invoice,office:{...removeInvoiceDraft(office,draftId),invoices:[invoice,...office.invoices]}};
}
const INVOICE_FILTERS=['Alle','Unbezahlt','Offen','Teilbezahlt','Überfällig','Bezahlt'];
function filterInvoices(invoices,query='',filter='Alle',today=formatGermanDate(new Date())){
 if(!INVOICE_FILTERS.includes(filter))throw Error('Unbekannter Rechnungsfilter.');
 const normalize=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ß/g,'ss');
 const terms=normalize(query).trim().split(/\s+/).filter(Boolean);
 return invoices.filter(invoice=>{
  const current=status(invoice,today);
  if(filter==='Unbezahlt'&&outstanding(invoice)<=0)return false;
  if(filter!=='Alle'&&filter!=='Unbezahlt'&&current!==filter)return false;
  const haystack=normalize([invoice.number,invoice.recipient,invoice.address,invoice.caseNumber,invoice.issueDate,invoice.dueDate].join(' '));
  return terms.every(term=>haystack.includes(term));
 });
}
function nextInvoiceNumber(invoices,date){
 const prefix='RE-'+date.getFullYear()+'-';
 const max=Math.max(0,...invoices.map(x=>typeof x.number==='string'&&x.number.startsWith(prefix)&&/^\d{1,9}$/.test(x.number.slice(prefix.length))?Number(x.number.slice(prefix.length)):0));
 return prefix+String(max+1).padStart(4,'0');
}
function requireFields(record,keys){
 if(keys.some(k=>!String(record?.[k]||'').trim()))throw Error('Bitte alle benötigten Pflichtangaben ergänzen.');
}
function dateKey(value){
 const d=parseGermanDate(value);
 if(!d)throw Error('Bitte ein gültiges Datum (TT.MM.JJJJ) eingeben.');
 return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
}
function createInvoice(office,form,now=new Date()){
 requireFields(office.profile,['name','address','taxId']);
 requireFields(form,['recipient','address','serviceDate','issueDate','dueDate']);
 const issueDate=parseGermanDate(form.issueDate);
 if(!issueDate)throw Error('Ungültiges Rechnungsdatum.');
 if(dateKey(form.dueDate)<dateKey(form.issueDate))throw Error('Zahlungsfrist muss am oder nach dem Rechnungsdatum liegen.');
 dateKey(form.serviceDate);
 const vat=Number(form.vat);
 if(vat===0&&!String(form.taxNote||'').trim())throw Error('Bei 0 % bitte den zutreffenden steuerlichen Hinweis angeben.');
 const items=form.items.map(r=>lineItem(r.label,r.quantity,r.unit));
 const sums=totals(items,vat);
 if(!items.length||sums.gross<=0)throw Error('Mindestens eine positive Rechnungsposition ist erforderlich.');
 return {id:id(),number:nextInvoiceNumber(office.invoices,issueDate),createdAt:now.toISOString(),reportId:form.reportId||'',caseNumber:form.caseNumber||'',recipient:form.recipient.trim(),address:form.address.trim(),issuer:{...office.profile},serviceDate:form.serviceDate,issueDate:form.issueDate,dueDate:form.dueDate,vat,taxNote:form.taxNote||'',items,...sums,payments:[],reminders:[],feeSource:form.feeSource||'',expenseSource:form.expenseSource||''};
}
const paid=invoice=>invoice.payments.reduce((sum,p)=>sum+p.amount,0);
const outstanding=invoice=>invoice.gross-paid(invoice);
function status(invoice,today=formatGermanDate(new Date())){
 if(outstanding(invoice)===0)return 'Bezahlt';
 if(dateKey(today)>dateKey(invoice.dueDate))return 'Überfällig';
 return paid(invoice)>0?'Teilbezahlt':'Offen';
}
function recordPayment(invoice,form,today=formatGermanDate(new Date())){
 const value=money(form.amount);dateKey(form.date);
 if(dateKey(form.date)>dateKey(today))throw Error('Zahlungsdatum darf nicht in der Zukunft liegen.');
 if(value<=0||value>outstanding(invoice))throw Error('Zahlung muss positiv sein und darf den offenen Betrag nicht überschreiten.');
 return {...invoice,payments:[...invoice.payments,{id:id(),amount:value,date:form.date,note:String(form.note||'').trim()}]};
}
function reminderDraft(invoice,date,stage,deadline,fee='0'){
 dateKey(date);dateKey(deadline);
 if(dateKey(date)<=dateKey(invoice.dueDate)||outstanding(invoice)<=0)throw Error('Erinnerungsentwurf nur für überfällige offene Rechnungen.');
 if(dateKey(deadline)<=dateKey(date))throw Error('Neue Frist muss nach dem Entwurfsdatum liegen.');
 if(!['Zahlungserinnerung','1. Mahnung','2. Mahnung','3. Mahnung'].includes(stage))throw Error('Unbekannte Mahnstufe.');
 return {id:id(),date,stage,deadline,fee:money(fee,{optional:true}),balance:outstanding(invoice)};
}
const OFFER_TAX_BASES=[{id:'gross',label:'Brutto'},{id:'net',label:'Netto'},{id:'unknown',label:'Nicht eindeutig'}];
const offerTaxBasis=offer=>OFFER_TAX_BASES.some(b=>b.id===offer?.taxBasis)?offer.taxBasis:'unknown';
const offerTaxLabel=offer=>OFFER_TAX_BASES.find(b=>b.id===offerTaxBasis(offer)).label;
function offerAvailability(offer,today=formatGermanDate(new Date())){
 try{
  const current=dateKey(today),start=dateKey(offer.date);
  const end=offer.validUntil?dateKey(offer.validUntil):null;
  if(end!==null&&end<start)return 'Ungültige Datumsangaben';
  if(start>current)return 'Zukünftig';
  if(end===null)return 'Gültigkeit offen';
  return end<current?'Abgelaufen':'Gültig';
 }catch{return 'Ungültige Datumsangaben';}
}
function offerImportProblem(offer,today=formatGermanDate(new Date())){
 const availability=offerAvailability(offer,today);
 if(!['Gültig','Gültigkeit offen'].includes(availability))return 'Wert nicht übernehmen: '+availability+'.';
 if(!Number.isSafeInteger(offer.amount)||offer.amount<=0)return 'Angebotsbetrag nicht gültig.';
 if(offerTaxBasis(offer)==='unknown')return 'Steuerbasis nicht eindeutig. Bitte anhand des Originalangebots bestätigen.';
 return '';
}
function confirmOfferTaxBasis(office,offerId,basis){
 const offer=office.offers.find(o=>o.id===offerId);
 if(!offer||offerTaxBasis(offer)!=='unknown'||!['gross','net'].includes(basis))throw Error('Steuerbasis nicht bestätigbar.');
 return {...office,offers:office.offers.map(o=>o.id===offerId?{...o,taxBasis:basis}:o)};
}
// Never rank values across different kinds, unknown tax bases or uncertain validity.
function compareOffers(offers,reportId,today=formatGermanDate(new Date())){
 if(!reportId)return [];
 const selected=offers.filter(o=>o.reportId===reportId),groups=[];
 for(const kind of ['Restwert','Wiederbeschaffungswert']){
  for(const {id:basis,label} of OFFER_TAX_BASES){
   const entries=selected.filter(o=>o.kind===kind&&offerTaxBasis(o)===basis);
   if(!entries.length)continue;
   const eligible=entries.filter(o=>basis!=='unknown'&&offerAvailability(o,today)==='Gültig'&&Number.isSafeInteger(o.amount)&&o.amount>0).sort((a,b)=>b.amount-a.amount);
   const other=entries.filter(o=>!eligible.includes(o));
   groups.push({kind,basis,label,offers:[...eligible,...other],highest:eligible.length?eligible[0].amount:null,comparedCount:eligible.length});
  }
 }
 return groups;
}
function createOffer(form){
 const provider=PROVIDERS.find(x=>x.id===form.provider);
 requireFields(form,['reportId','date','reference']);
 if(!provider)throw Error('Anbieter auswählen.');
 const value=money(form.amount);if(value<=0)throw Error('Bitte positiven Angebotspreis angeben.');
 if(form.taxBasis&&!OFFER_TAX_BASES.some(b=>b.id===form.taxBasis))throw Error('Steuerbasis auswählen.');
 dateKey(form.date);
 if(form.validUntil&&dateKey(form.validUntil)<dateKey(form.date))throw Error('Gültigkeit liegt vor Angebotsdatum.');
 return {id:id(),reportId:form.reportId,provider:provider.id,kind:provider.kind,amount:value,taxBasis:offerTaxBasis(form),date:form.date,validUntil:form.validUntil||'',reference:form.reference.trim(),note:String(form.note||'').trim()};
}
// An amount for the VAT request is never derived from total outstanding or
// from tax alone. An office user must enter the reviewed outstanding tax share.
function prepareVatDocument(invoice,reviewedAmount){
 if(!invoice?.id||!Number.isSafeInteger(invoice.tax)||invoice.tax<=0||outstanding(invoice)<=0)throw Error('Nur für offene Rechnungen mit ausgewiesener Umsatzsteuer verfügbar.');
 const requested=money(reviewedAmount),balance=outstanding(invoice);
 if(requested<=0||requested>invoice.tax||requested>balance)throw Error('Geprüfter Umsatzsteueranteil muss positiv sein und darf weder ausgewiesene Umsatzsteuer noch offenen Gesamtbetrag überschreiten.');
 const text=['Sehr geehrte Damen und Herren,','','bezogen auf die nachstehende Rechnung bitten wir Sie, den nach Ihrer Prüfung noch offenen und von Ihnen zu tragenden Umsatzsteueranteil zu überweisen.','','Rechnungsnummer: '+invoice.number,'Rechnungsdatum: '+invoice.issueDate,...(invoice.caseNumber?['Aktenzeichen: '+invoice.caseNumber]:[]),'Ausgewiesene Umsatzsteuer: '+euro(invoice.tax),'Erfasster angeforderter Umsatzsteueranteil: '+euro(requested),'IBAN: '+(invoice.issuer?.iban||'[IBAN ergänzen und prüfen]'),'','Bitte überprüfen Sie die Zuordnung und den Zahlungsstand. Sollte der Betrag bereits beglichen sein, betrachten Sie dieses Schreiben bitte als gegenstandslos.','','Mit freundlichen Grüßen'].join('\n');
 return {title:'MwSt.-Überweisungsaufforderung',recipient:invoice.recipient,address:invoice.address,reportId:invoice.reportId||'',text,invoiceLink:{id:invoice.id,number:invoice.number,balance,tax:invoice.tax,requested}};
}
function linkedInvoice(office,doc){
 if(!doc.invoiceLink)return null;
 const link=doc.invoiceLink,invoice=office?.invoices?.find(i=>i.id===link.id);
 if(!invoice||invoice.number!==link.number||(invoice.reportId||'')!==(doc.reportId||'')||outstanding(invoice)!==link.balance||invoice.tax!==link.tax||!Number.isSafeInteger(link.requested)||link.requested<=0||link.requested>invoice.tax||link.requested>outstanding(invoice))throw Error('Rechnungsstand hat sich geändert oder ist unbekannt. Bitte die MwSt.-Aufforderung erneut aus der Rechnung vorbereiten.');
 return invoice;
}
function documentLinkProblem(office,doc){
 try{linkedInvoice(office,doc);if(doc.orderSignature&&!doc.issuer)throw Error('Gesicherte Bürodaten des unterzeichneten Testauftrags fehlen.');return signatureProblem(doc,doc.issuer||office?.profile);}catch(e){return String(e.message||e);}
}
function saveDocument(form,office){
 requireFields(form,['title','recipient','text']);
 const invoice=linkedInvoice(office,form);
 const signature=copyOrderSignature(form,office?.profile);
 const isOrder=form.title.trim()===ORDER_TITLE;
 const context=isOrder&&form.orderContext?normalizeContext(form.orderContext):null;
 if(signature&&invoice)throw Error('Eine Auftragsunterschrift darf nicht mit einer Rechnung verknüpft werden.');
 return {id:id(),title:form.title.trim(),recipient:form.recipient.trim(),address:String(form.address||'').trim(),text:form.text.trim(),reportId:form.reportId||'',date:isOrder&&parseGermanDate(form.date)?form.date:formatGermanDate(new Date()),
   ...(context?{orderContext:context}:{}),...(signature?{orderSignature:signature,issuer:{...office.profile}}:{}),
   ...(invoice?{invoiceLink:{...form.invoiceLink},issuer:{...invoice.issuer}}:{})};
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const newline=value=>esc(value).replace(/\r?\n/g,'<br>');
function documentHtml(title,body,issuer={}){
 return '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#14232e;font-size:12px;line-height:1.55}h1{font-size:23px;margin-top:30px}h2{font-size:15px}table{width:100%;border-collapse:collapse;margin:20px 0}td,th{padding:9px 5px;border-bottom:1px solid #ccc;text-align:left}td:last-child,th:last-child{text-align:right}.muted{color:#465865}.warn{border:1px solid #bd7500;color:#754800;padding:8px}.sum{font-weight:bold;font-size:15px}tr{page-break-inside:avoid}</style></head><body><p class="warn">AutomotiveXperts Beta · TESTDOKUMENT / ENTWURF · Nicht zur Abrechnung oder zum Versand im Echtbetrieb</p><p><strong>'+esc(issuer.name)+'</strong><br>'+newline(issuer.address)+'<br>'+esc(issuer.email)+'</p><h1>'+esc(title)+'</h1>'+body+'</body></html>';
}
function invoiceHtml(invoice){
 const body='<p>'+esc(invoice.recipient)+'<br>'+newline(invoice.address)+'</p><p>Rechnungsnummer: '+esc(invoice.number)+'<br>Rechnungsdatum: '+esc(invoice.issueDate)+'<br>Leistungsdatum: '+esc(invoice.serviceDate)+'<br>Aktenzeichen: '+esc(invoice.caseNumber||'—')+'<br>Steuernummer / USt-IdNr.: '+esc(invoice.issuer.taxId)+'</p><table><thead><tr><th>Leistung</th><th>Menge</th><th>Einzel netto</th><th>Gesamt netto</th></tr></thead><tbody>'+invoice.items.map(x=>'<tr><td>'+esc(x.label)+'</td><td>'+esc(x.quantity.toLocaleString('de-DE'))+'</td><td>'+esc(euro(x.unit))+'</td><td>'+esc(euro(x.total))+'</td></tr>').join('')+'</tbody></table>'+(invoice.feeSource?'<p>Honorarbasis: '+esc(invoice.feeSource)+'</p>':'')+(invoice.expenseSource?'<p>Nebenkostensätze: '+esc(invoice.expenseSource)+'</p>':'')+'<p>Netto: '+esc(euro(invoice.net))+'<br>Umsatzsteuer '+invoice.vat+' %: '+esc(euro(invoice.tax))+'</p><p class="sum">Gesamt: '+esc(euro(invoice.gross))+'</p><p>'+newline(invoice.taxNote)+'</p><p>Zahlungsfrist: '+esc(invoice.dueDate)+'<br>IBAN: '+esc(invoice.issuer.iban)+'</p>';
 return documentHtml('Rechnung '+invoice.number,body,invoice.issuer);
}
function reminderHtml(invoice,reminder){
 return documentHtml(reminder.stage,'<p>'+esc(invoice.recipient)+'<br>'+newline(invoice.address)+'</p><p>Datum: '+esc(reminder.date)+'</p><p>Bezug: Rechnung '+esc(invoice.number)+' vom '+esc(invoice.issueDate)+'. Nach unserem derzeitigen Stand ist ein Betrag von '+esc(euro(reminder.balance))+' offen. Bitte prüfen Sie den Zahlungseingang und überweisen Sie den noch offenen Betrag bis zum '+esc(reminder.deadline)+'.</p>'+(reminder.fee?'<p>Zusätzliche Mahnkosten (vor Verwendung zu prüfen): '+esc(euro(reminder.fee))+'</p>':'')+'<p>IBAN: '+esc(invoice.issuer.iban)+'</p><p>Wenn die Überweisung bereits erfolgt ist, betrachten Sie dieses Schreiben bitte als gegenstandslos.</p>',invoice.issuer);
}
function extraHtml(doc,issuer){
 const problem=signatureProblem(doc,issuer);if(problem)throw Error(problem);
 const c=doc.title===ORDER_TITLE&&doc.orderContext?normalizeContext(doc.orderContext):null;
 const contextHtml=c?'<p>Aktenzeichen: '+esc(c.caseNumber)+'<br>Fahrzeug: '+esc([c.make,c.model,c.plate].filter(Boolean).join(' · ')||'—')+(c.vin?'<br>FIN: '+esc(c.vin):'')+'</p>':'';
 let signatureHtml='';
 if(doc.orderSignature){
  const sig=doc.orderSignature;
  const lines=sig.strokes.map(stroke=>stroke.length===1?'<circle cx="'+stroke[0][0]+'" cy="'+stroke[0][1]+'" r="3" fill="#16262e"/>':'<polyline points="'+stroke.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="#16262e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>').join('');
  signatureHtml='<div style="page-break-inside:avoid"><h2>Fiktive Testunterschrift zum dargestellten Auftrag</h2><p>Name: '+esc(sig.signer)+'<br>Gerätezeit (UTC): '+esc(sig.capturedAt)+'</p><svg xmlns="http://www.w3.org/2000/svg" width="100%" height="130" viewBox="0 0 '+WIDTH+' '+HEIGHT+'" style="max-width:330px;border:1px solid #87939b;background:#fff">'+lines+'</svg><p class="muted">Nur Testzeichnung. Keine Identitätsprüfung, keine manipulationssichere oder qualifizierte elektronische Signatur.</p></div>';
 }
 return documentHtml(doc.title,'<p>'+esc(doc.recipient)+'<br>'+newline(doc.address)+'</p><p>Datum: '+esc(doc.date)+'</p>'+contextHtml+'<p>'+newline(doc.text)+'</p>'+signatureHtml,issuer);
}
module.exports={OFFER_TAX_BASES,offerTaxLabel,offerAvailability,offerImportProblem,confirmOfferTaxBasis,compareOffers,prepareVatDocument,documentLinkProblem,INVOICE_FILTERS,filterInvoices,saveInvoiceDraft,removeInvoiceDraft,finalizeInvoiceDraft,PROVIDERS,FEE_SOURCES,EXPENSE_RATES,validateTableAuthorization,tableAttribution,normalizeExpenseRates,billablePhotoCount,expenseProposal,automaticInvoiceProposal,freshOffice,money,euro,amount,feeBasis,parseTable,suggestFee,lineItem,totals,nextInvoiceNumber,createInvoice,paid,outstanding,status,recordPayment,reminderDraft,createOffer,saveDocument,invoiceHtml,reminderHtml,extraHtml};
