const test=require('node:test');
const assert=require('node:assert/strict');
const o=require('../src/officeLedger');
const office=()=>({...o.freshOffice(),profile:{name:'Musterbüro',address:'Teststraße 1\n12345 Testort',taxId:'TEST-123',iban:'TEST',email:'test@example.invalid'}});
const form=()=>({recipient:'Muster GmbH',address:'Testweg 3\n12345 Testort',reportId:'A',caseNumber:'AX-Test',serviceDate:'01.12.2026',issueDate:'01.12.2026',dueDate:'15.12.2026',items:[{label:'Grundhonorar',quantity:'1',unit:'543,21'},{label:'Fotos',quantity:'17',unit:'2,00'}],vat:'19',taxNote:'',feeSource:'eigene Testtabelle'});
const now=new Date(2026,11,1);
test('German currency exact cents and rejects malformed/negative input',()=>{
 assert.equal(o.money('1.234,56'),123456);assert.equal(o.money('1234.56'),123456);assert.equal(o.money('1.234'),123400);
 for(const x of ['','-1','1,234','1e3','1.23.4','€15'])assert.throws(()=>o.money(x));
});
test('own table bracket lookup, boundaries, no extrapolation',()=>{
 const rows=o.parseTable('1000;250\n2000;350\n5000;600');
 assert.equal(o.suggestFee(rows,100000),25000);assert.equal(o.suggestFee(rows,100001),35000);
 assert.throws(()=>o.suggestFee(rows,500001));assert.throws(()=>o.parseTable('2000;350\n1000;250'));assert.throws(()=>o.parseTable('1000;0'));
});
test('separate repair and total loss basis',()=>{
 const r={repairCost:'1.234,56',depreciation:'200',replacementValue:'6500',residualValue:'1000'};
 assert.equal(o.feeBasis(r,'repair'),143456);assert.equal(o.feeBasis(r,'total'),650000);assert.throws(()=>o.feeBasis({repairCost:''},'repair'));
});
test('invoice snapshot, cent rounding, VAT, local unique number',()=>{
 const db=office(),i=o.createInvoice(db,form(),now);
 assert.equal(i.net,57721);assert.equal(i.tax,10967);assert.equal(i.gross,68688);assert.equal(i.number,'RE-2026-0001');
 db.profile.name='Changed';assert.equal(i.issuer.name,'Musterbüro');
 assert.equal(o.createInvoice({...db,invoices:[i]},form(),now).number,'RE-2026-0002');
 assert.throws(()=>o.createInvoice(db,{...form(),vat:0},now));assert.throws(()=>o.createInvoice(db,{...form(),address:''},now));assert.throws(()=>o.createInvoice(db,{...form(),dueDate:'30.11.2026'},now));
});
test('fractional quantity rounded to cents; cannot enter malformed quantities',()=>{
 assert.equal(o.lineItem('Fahrtkosten','1,5','0,75').total,113);
 assert.throws(()=>o.lineItem('Fahrtkosten','-1','50'));assert.throws(()=>o.lineItem('','1','50'));
});
test('partial payment immutable, overpayment rejected, status',()=>{
 const i=o.createInvoice(office(),form(),now);
 const part=o.recordPayment(i,{amount:'100,00',date:'02.12.2026'},'03.12.2026');
 assert.equal(i.payments.length,0);assert.equal(o.paid(part),10000);assert.equal(o.status(part,'03.12.2026'),'Teilbezahlt');assert.equal(o.status(part,'16.12.2026'),'Überfällig');
 assert.throws(()=>o.recordPayment(part,{amount:'600',date:'03.12.2026'},'03.12.2026'));
 assert.throws(()=>o.recordPayment(part,{amount:'1',date:'04.12.2026'},'03.12.2026'));
 const all=o.recordPayment(part,{amount:o.amount(o.outstanding(part)),date:'03.12.2026'},'03.12.2026');assert.equal(o.status(all,'16.12.2026'),'Bezahlt');
});
test('dunning drafts only overdue open invoice; no automatic sending',()=>{
 const i=o.createInvoice(office(),form(),now);
 assert.throws(()=>o.reminderDraft(i,'15.12.2026','1. Mahnung','22.12.2026'));
 const rem=o.reminderDraft(i,'16.12.2026','Zahlungserinnerung','23.12.2026','0');
 assert.equal(rem.balance,i.gross);assert.equal(rem.stage,'Zahlungserinnerung');assert.equal(i.reminders.length,0);
 assert.match(o.reminderHtml(i,rem),/TESTDOKUMENT/);
});
test('specific provider types, dates and reference validation',()=>{
 const f={provider:'CARTV',reportId:'R',reference:'test',date:'01.12.2026',validUntil:'08.12.2026',amount:'1234'};
 assert.equal(o.createOffer(f).kind,'Restwert');assert.equal(o.createOffer({...f,provider:'VALUEpilot'}).kind,'Wiederbeschaffungswert');
 assert.throws(()=>o.createOffer({...f,reference:''}));assert.throws(()=>o.createOffer({...f,validUntil:'30.11.2026'}));
});
test('test PDFs escape user inputs and carry test watermark',()=>{
 const i=o.createInvoice(office(),{...form(),recipient:'<Muster & GmbH>'},now);
 assert.match(o.invoiceHtml(i),/&lt;Muster &amp; GmbH&gt;/);assert.match(o.invoiceHtml(i),/TESTDOKUMENT/);
 const doc=o.saveDocument({title:'MwSt.',recipient:'Test',text:'a < b\nTest'});
 assert.match(o.extraHtml(doc,office().profile),/a &lt; b<br>Test/);
});

test('automatic invoice uses table damage bracket, documented photos and actual ancillary quantities',()=>{
 const db={...office(),defaultFeeSource:'own',tables:{own:{version:'Eigen-Test 2027',rows:o.parseTable('1000;250\n2000;350\n5000;600'),expenseRates:o.normalizeExpenseRates({photo:'2,00',travel:'0,75',writing:'1,50',copies:'0,50',postage:'10'}),photoScope:'all'}}};
 const r={id:'R',billingMode:'repair',repairCost:'1.200',depreciation:'200',photos:[{id:'p1',path:'x.jpg'},{id:'p2',path:'y.jpg'}],billingTravelKm:'12,5',billingWritingPages:'8',billingCopyPages:'3',billingExternalCost:'22'};
 const v={photos:[{id:'p3',path:'x.jpg'},{id:'p4',path:'z.jpg'}]};
 const proposal=o.automaticInvoiceProposal(db,r,v);
 assert.equal(proposal.basis,140000);assert.equal(proposal.fee,35000);assert.equal(proposal.photoCount,3);
 assert.deepEqual(proposal.items.map(x=>[x.label,x.quantity,x.unit]),[
  ['Gutachterhonorar','1','350,00'],['Fotokosten','3','2,00'],['Fahrtkosten','12,5','0,75'],['Schreibkosten','8','1,50'],['Kopierkosten','3','0,50'],['Porto/Telefon','1','10,00'],['Fremdleistungen (erfasst, netto)','1','22,00']]);
 const invoice=o.createInvoice(db,{...form(),...proposal},now);
 assert.equal(invoice.net,41088);assert.equal(invoice.tax,7807);assert.equal(invoice.gross,48895);
 assert.match(o.invoiceHtml(invoice),/Eigen-Test 2027/);assert.match(o.invoiceHtml(invoice),/Fotokosten/);
 db.tables.own.expenseRates.photo='9,00';assert.equal(invoice.items[1].unit,200);
});
test('automatic proposals do not guess missing rates, quantities, billing mode, or VKS basis',()=>{
 const table={version:'Test',rows:o.parseTable('1000;250\n5000;600'),expenseRates:{travel:'0,75',photo:'',writing:'1,00'}};
 const db={...office(),tables:{own:table,vks:table},defaultFeeSource:'own'};
 const r={id:'R',billingMode:'repair',repairCost:'500',photos:[{id:'p'}]};
 const prop=o.automaticInvoiceProposal(db,r);
 assert.equal(prop.items.length,1);assert.ok(prop.notes.some(n=>n.includes('Fotokosten')));assert.ok(prop.notes.some(n=>n.includes('Fahrtkosten')));
 assert.throws(()=>o.automaticInvoiceProposal(db,{...r,billingMode:''}),/Reparatur- oder Totalschaden/);
 assert.throws(()=>o.automaticInvoiceProposal(db,r,null,{source:'vks',mode:'repair'}),/VKS/);
 assert.equal(o.automaticInvoiceProposal(db,r,null,{source:'vks',mode:'repair',override:'1500'}).fee,60000);
 assert.throws(()=>o.automaticInvoiceProposal(db,{...r,repairCost:'6000'}),/Honorarklasse/);
 assert.throws(()=>o.expenseProposal(table,{...r,billingTravelKm:'-1'}),/Menge prüfen/);
 assert.throws(()=>o.expenseProposal(table,{...r,billingWritingPages:'1,5'}),/Menge prüfen/);
 assert.throws(()=>o.normalizeExpenseRates({photo:'-3'}));
 assert.equal(o.billablePhotoCount(r,{photos:[{id:'q'}]},'report'),1);
});
test('total loss automatic calculation uses WBW and no repair or residual-value deduction',()=>{
 const db={...office(),tables:{own:{version:'TEST',rows:o.parseTable('1000;200\n5000;600\n10000;800')}}};
 const p=o.automaticInvoiceProposal(db,{id:'R',billingMode:'total',repairCost:'999',replacementValue:'7.500',residualValue:'3000'});
 assert.equal(p.basis,750000);assert.equal(p.fee,80000);assert.equal(p.items.length,1);
});

test('second photo set and individual additional services use only configured net rates and documented quantities',()=>{
 const table={expenseRates:{photo:'1,25',secondPhoto:'0,30',axleAlignment:'90',bodyMeasurement:'120',diagnostics:'34'},photoScope:'all'};
 const r={photos:[{id:'p1'},{id:'p2'}],billingSecondPhotoCount:'2',billingAxleAlignment:'1',billingBodyMeasurement:'0',billingDiagnostics:'1',billingExternalCost:'12'};
 const p=o.expenseProposal(table,r,{photos:[{id:'p1'},{id:'p3'}]});
 assert.equal(p.photoCount,3);
 assert.deepEqual(p.items.map(i=>[i.label,i.quantity,i.unit]),[['Fotokosten','3','1,25'],['Zweiter Fotosatz','2','0,30'],['Achsvermessung','1','90,00'],['Fehlerspeicherauslese','1','34,00'],['Fremdleistungen (erfasst, netto)','1','12,00']]);
 assert.ok(p.notes.some(n=>n.includes('nicht doppelt')));
 assert.throws(()=>o.expenseProposal(table,{...r,billingSecondPhotoCount:'4'},null),/Zweiter Fotosatz/);
 assert.throws(()=>o.expenseProposal(table,{...r,billingDiagnostics:'1,5'},null),/Menge prüfen/);
 const blank=o.expenseProposal(table,{photos:[{id:'p1'}]});
 assert.equal(blank.items.length,1);assert.ok(blank.notes.some(n=>n.includes('Zweiter Fotosatz')));
});
test('BVSK requires explicit office-recorded software authorization and source column; no survey values included',()=>{
 const r={id:'R',billingMode:'repair',repairCost:'700'};
 const synthetic={version:'Synthetische Testtabelle, keine BVSK-Daten',rows:o.parseTable('1000;123'),expenseRates:{}};
 const db={...office(),defaultFeeSource:'bvsk',tables:{bvsk:synthetic}};
 assert.throws(()=>o.automaticInvoiceProposal(db,r),/Software-Nutzungsfreigabe/);
 db.tables.bvsk={...synthetic,permissionReference:'Nur synthetischer Testnachweis',columnReference:'Synthetische Testspalte'};
 const p=o.automaticInvoiceProposal(db,r);
 assert.equal(p.fee,12300);assert.match(p.feeSource,/Synthetische Testspalte/);
 assert.doesNotMatch(p.feeSource,/Nur synthetischer Testnachweis/);
});

test('drafts preserve incomplete forms and notes without allocating a number or modifying old ledgers',()=>{
 const old=office();delete old.invoiceDrafts;
 const incomplete={...form(),recipient:'',items:[{label:'Gutachten',quantity:'1',unit:''}]};
 const db=o.saveInvoiceDraft(old,incomplete,['Fotoanzahl prüfen'],'',now);
 const d=db.invoiceDrafts[0];
 assert.equal(old.invoiceDrafts,undefined);assert.equal(db.invoices.length,0);
 assert.equal(d.form.recipient,'');assert.equal(d.form.items[0].unit,'');assert.deepEqual(d.notes,['Fotoanzahl prüfen']);assert.equal(d.number,undefined);
 incomplete.items[0].unit='999';assert.equal(d.form.items[0].unit,'');
 assert.deepEqual(JSON.parse(JSON.stringify(db)).invoiceDrafts,db.invoiceDrafts);
 const revised=o.saveInvoiceDraft(db,{...form(),recipient:'Anderer Test'},[],d.id,now);
 assert.equal(revised.invoiceDrafts.length,1);assert.equal(revised.invoiceDrafts[0].id,d.id);
 assert.equal(revised.invoiceDrafts[0].form.recipient,'Anderer Test');assert.equal(d.form.recipient,'');
});
test('finalization removes only the chosen draft and only when invoice validation succeeds',()=>{
 let db=o.saveInvoiceDraft(office(),form(),[],'',now);
 const first=db.invoiceDrafts[0];
 db=o.saveInvoiceDraft(db,{...form(),reportId:'B'},[],'',now);
 const second=db.invoiceDrafts[0];
 assert.throws(()=>o.finalizeInvoiceDraft(db,{...form(),recipient:''},first.id,now));
 assert.equal(db.invoiceDrafts.length,2);assert.equal(db.invoices.length,0);
 const result=o.finalizeInvoiceDraft(db,first.form,first.id,now);
 assert.equal(result.invoice.number,'RE-2026-0001');assert.equal(result.office.invoices.length,1);
 assert.deepEqual(result.office.invoiceDrafts.map(d=>d.id),[second.id]);
 const next=o.finalizeInvoiceDraft(result.office,second.form,second.id,now);
 assert.equal(next.invoice.number,'RE-2026-0002');assert.equal(next.office.invoiceDrafts.length,0);
 assert.throws(()=>o.finalizeInvoiceDraft(next.office,first.form,first.id,now),/nicht mehr vorhanden/);
 assert.equal(o.removeInvoiceDraft(db,first.id).invoices.length,0);
 assert.equal(o.removeInvoiceDraft(db,first.id).invoiceDrafts[0].id,second.id);
});
test('invoice search combines number, case, recipient and payment status including overdue partial payments',()=>{
 const db=office(),a=o.createInvoice(db,{...form(),recipient:'Müller GmbH',caseNumber:'AX-100'},now);
 const b=o.createInvoice({...db,invoices:[a]},{...form(),recipient:'Schulz GmbH',caseNumber:'AX-200',dueDate:'30.12.2026'},now);
 const c=o.createInvoice({...db,invoices:[a,b]},{...form(),recipient:'Müller & Söhne',caseNumber:'AX-300'},now);
 const d=o.createInvoice({...db,invoices:[a,b,c]},{...form(),recipient:'Straße GmbH',caseNumber:'AX-400',dueDate:'30.12.2026'},now);
 const day='16.12.2026',part=o.recordPayment(a,{amount:'100',date:'02.12.2026'},day);
 const paid=o.recordPayment(c,{amount:o.amount(c.gross),date:'02.12.2026'},day);
 const timelyPart=o.recordPayment(d,{amount:'50',date:'02.12.2026'},day);
 const list=[part,b,paid,timelyPart];
 assert.deepEqual(o.filterInvoices(list,'muller ax-100','Alle',day),[part]);
 assert.deepEqual(o.filterInvoices(list,'RE-2026-0002','Offen',day),[b]);
 assert.deepEqual(o.filterInvoices(list,'muller','Bezahlt',day),[paid]);
 assert.deepEqual(o.filterInvoices(list,'strasse','Teilbezahlt',day),[timelyPart]);
 assert.deepEqual(o.filterInvoices(list,'','Unbezahlt',day),[part,b,timelyPart]);
 assert.deepEqual(o.filterInvoices(list,'','Überfällig',day),[part]);
 assert.deepEqual(o.filterInvoices(list,'unbekannt','Alle',day),[]);
 assert.deepEqual(list,[part,b,paid,timelyPart]);
});

test('offer comparison separates rest value and replacement value, tax basis and validity',()=>{
 const make=(a)=>o.createOffer({provider:'CARTV',reportId:'R',reference:'Test',date:'01.12.2026',validUntil:'08.12.2026',amount:'1000',taxBasis:'gross',...a});
 const high=make({provider:'AUTOonline',amount:'1250'}),low=make({amount:'1000'});
 const expired=make({validUntil:'05.12.2026',amount:'9000'}),future=make({date:'07.12.2026',validUntil:'10.12.2026',amount:'9500'});
 const undated=make({validUntil:'',amount:'8500'}),net=make({taxBasis:'net',amount:'2000'});
 const wbw=make({provider:'VALUEpilot',amount:'5000'}),unknown=make({taxBasis:'unknown',amount:'9999'});
 const other=make({reportId:'OTHER',amount:'99999'}),list=[low,expired,unknown,high,future,undated,net,wbw,other],day='06.12.2026';
 const groups=o.compareOffers(list,'R',day);
 const g=groups.find(g=>g.kind==='Restwert'&&g.basis==='gross');
 assert.equal(g.highest,125000);assert.equal(g.comparedCount,2);assert.deepEqual(g.offers.slice(0,2),[high,low]);assert.equal(g.offers.length,5);
 assert.equal(groups.find(g=>g.kind==='Restwert'&&g.basis==='net').highest,200000);
 assert.equal(groups.find(g=>g.kind==='Restwert'&&g.basis==='unknown').highest,null);
 assert.equal(groups.find(g=>g.kind==='Wiederbeschaffungswert').highest,500000);
 assert.deepEqual(o.compareOffers(list,'',day),[]);
 assert.deepEqual(list,[low,expired,unknown,high,future,undated,net,wbw,other]);
});
test('offer import only with confirmed basis and valid date; unknown expiry is explicitly labelled',()=>{
 const make=a=>o.createOffer({provider:'CARTV',reportId:'R',reference:'X',date:'01.12.2026',validUntil:'08.12.2026',amount:'1000',taxBasis:'gross',...a});
 const day='06.12.2026',base=make({});
 assert.equal(o.offerImportProblem(base,day),'');assert.equal(o.offerAvailability(base,'08.12.2026'),'Gültig');
 assert.equal(o.offerAvailability({...base,date:'31.02.2026'},day),'Ungültige Datumsangaben');
 assert.match(o.offerImportProblem(make({validUntil:'05.12.2026'}),day),/Abgelaufen/);
 assert.match(o.offerImportProblem(make({date:'07.12.2026'}),day),/Zukünftig/);
 assert.equal(o.offerAvailability(make({validUntil:''}),day),'Gültigkeit offen');
 assert.equal(o.offerImportProblem(make({validUntil:''}),day),'');
 const legacy={...base};delete legacy.taxBasis;
 assert.equal(o.offerTaxLabel(legacy),'Nicht eindeutig');assert.match(o.offerImportProblem(legacy,day),/Steuerbasis/);
 const db={...office(),offers:[legacy,make({})]};
 const updated=o.confirmOfferTaxBasis(db,legacy.id,'net');
 assert.equal(legacy.taxBasis,undefined);assert.equal(updated.offers[0].taxBasis,'net');assert.equal(updated.offers[0].id,legacy.id);assert.equal(updated.offers[1],db.offers[1]);
 assert.equal(o.offerImportProblem(updated.offers[0],day),'');assert.throws(()=>o.confirmOfferTaxBasis(updated,legacy.id,'gross'));assert.throws(()=>o.confirmOfferTaxBasis(db,legacy.id,'unknown'));
 assert.throws(()=>make({taxBasis:'invalid'}),/Steuerbasis/);
});
test('imported non-gross or legacy WBW is not silently treated as gross in fee automation',()=>{
 const r={id:'R',billingMode:'total',replacementValue:'5000',replacementValueSource:{provider:'VALUEpilot',reference:'X',taxBasis:'net'}};
 const db={...office(),tables:{own:{version:'TEST',rows:o.parseTable('5000;600\n10000;800')}}};
 assert.throws(()=>o.automaticInvoiceProposal(db,r),/nicht als brutto/);
 assert.throws(()=>o.feeBasis({...r,replacementValueSource:{provider:'VALUEpilot'}},'total'),/nicht als brutto/);
 assert.equal(o.automaticInvoiceProposal(db,r,null,{override:'6000'}).fee,80000);
 assert.equal(o.automaticInvoiceProposal(db,{...r,replacementValueSource:{taxBasis:'gross'}}).fee,60000);
 assert.equal(o.automaticInvoiceProposal(db,{...r,replacementValueSource:null}).fee,60000);
});
test('VAT document uses an explicit reviewed amount and immutable source invoice snapshot',()=>{
 const i=o.createInvoice(office(),form(),now),db={...office(),invoices:[i]};
 assert.throws(()=>o.prepareVatDocument(i,''));assert.throws(()=>o.prepareVatDocument(i,'0'));
 assert.throws(()=>o.prepareVatDocument(i,o.amount(i.tax+1)),/überschreiten/);
 const draft=o.prepareVatDocument(i,'50');
 assert.equal(draft.recipient,i.recipient);assert.equal(draft.address,i.address);assert.equal(draft.reportId,i.reportId);
 assert.equal(draft.invoiceLink.requested,5000);assert.equal(draft.invoiceLink.tax,i.tax);
 assert.match(draft.text,/RE-2026-0001/);assert.match(draft.text,/50,00/);assert.match(draft.text,/TEST/);
 const doc=o.saveDocument({...draft,recipient:'Geprüfter Empfänger'},db);
 assert.equal(doc.recipient,'Geprüfter Empfänger');assert.equal(doc.invoiceLink.number,i.number);assert.equal(doc.issuer.iban,i.issuer.iban);
 assert.equal(o.documentLinkProblem(db,doc),'');assert.match(o.extraHtml(doc,doc.issuer),/TESTDOKUMENT/);
 const changed=o.recordPayment(i,{amount:'10',date:'02.12.2026'},'03.12.2026'),newDb={...db,invoices:[changed]};
 assert.match(o.documentLinkProblem(newDb,doc),/Rechnungsstand/);assert.throws(()=>o.saveDocument(draft,newDb),/Rechnungsstand/);
 assert.match(o.documentLinkProblem({...db,invoices:[]},doc),/Rechnungsstand/);
 assert.match(o.documentLinkProblem(db,{...doc,reportId:'WRONG'}),/Rechnungsstand/);
});
test('VAT request refuses paid, zero-tax and too-large remaining tax requests',()=>{
 const i=o.createInvoice(office(),form(),now);
 const nearlyPaid=o.recordPayment(i,{amount:o.amount(i.gross-100),date:'02.12.2026'},'03.12.2026');
 assert.throws(()=>o.prepareVatDocument(nearlyPaid,'1,01'),/überschreiten/);
 assert.equal(o.prepareVatDocument(nearlyPaid,'1').invoiceLink.requested,100);
 const paid=o.recordPayment(i,{amount:o.amount(i.gross),date:'02.12.2026'},'03.12.2026');
 assert.throws(()=>o.prepareVatDocument(paid,'1'),/Nur für offene/);
 const zero=o.createInvoice(office(),{...form(),vat:0,taxNote:'Synthetischer Test'},now);
 assert.throws(()=>o.prepareVatDocument(zero,'1'),/Nur für offene/);
});
