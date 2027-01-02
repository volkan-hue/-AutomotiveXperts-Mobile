import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Linking,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {formatGermanDate,parseGermanDate} from './reportDates';
import OrderSignature from './OrderSignature';
import CasePacket from './CasePacket';
import {exportCasePacket} from './PdfExport';
import {savePacketLetter} from './casePacket';
import {ORDER_TITLE,ORDER_TEMPLATE,orderContext,prepareOrderDraft,orderProblem} from './orderSignature';
import {OFFER_TAX_BASES,offerTaxLabel,offerAvailability,offerImportProblem,confirmOfferTaxBasis,compareOffers,prepareVatDocument,documentLinkProblem,INVOICE_FILTERS,filterInvoices,saveInvoiceDraft,removeInvoiceDraft,finalizeInvoiceDraft,PROVIDERS,FEE_SOURCES,EXPENSE_RATES,validateTableAuthorization,tableAttribution,normalizeExpenseRates,expenseProposal,automaticInvoiceProposal,billablePhotoCount,freshOffice,money,euro,amount,feeBasis,parseTable,suggestFee,lineItem,totals,paid,outstanding,status,recordPayment,reminderDraft,createOffer,saveDocument,invoiceHtml,reminderHtml,extraHtml} from './officeLedger';

const KEY='automotivexperts.local.office.v1';
const today=()=>formatGermanDate(new Date());
const plusDays=(n,from=new Date())=>{const d=new Date(from);d.setDate(d.getDate()+n);return formatGermanDate(d);};
const emptyLine=(label='',unit='',quantity='1')=>({label,unit,quantity});
const invoiceForm=()=>({reportId:'',caseNumber:'',recipient:'',address:'',serviceDate:today(),issueDate:today(),dueDate:plusDays(14),vat:'19',taxNote:'',items:[emptyLine('Gutachterhonorar')],feeSource:'',expenseSource:''});
const emptyOffer=reportId=>({reportId:reportId||'',provider:'CARTV',amount:'',taxBasis:'unknown',date:today(),validUntil:'',reference:'',note:''});
const templates=['MwSt.-Überweisungsaufforderung','Honorarvereinbarung','Gutachtenauftrag','Abtretungserklärung','Anschreiben Versicherung','Vollmacht','Freies Dokument'];
const textTemplates={
 'MwSt.-Überweisungsaufforderung':'Sehr geehrte Damen und Herren,\n\nbitte prüfen Sie den noch offenen Umsatzsteueranteil unserer Rechnung und überweisen Sie den nach Ihrer Prüfung geschuldeten Betrag auf das angegebene Konto.\n\nRechnungsnummer: [ergänzen]\nOffener Betrag: [ergänzen]\nIBAN: [ergänzen]',
 'Honorarvereinbarung':'Auftraggeber und Sachverständigenbüro vereinbaren für die nachfolgend bezeichnete Leistung ein Honorar gemäß der noch zu ergänzenden Honorartabelle und den nach Aufwand vereinbarten Nebenkosten.\n\nLeistung, Berechnungsgrundlage und Entgelt: [ergänzen und prüfen]',
 'Gutachtenauftrag':ORDER_TEMPLATE,
 'Abtretungserklärung':'Individuelle Abtretungserklärung: [rechtlich geprüften Inhalt einfügen, Forderung, Beteiligte und Umfang bestimmen].',
 'Anschreiben Versicherung':'Sehr geehrte Damen und Herren,\n\nzu dem nachfolgend bezeichneten Vorgang bitten wir um Prüfung der beigefügten Unterlagen.\n\nSchadennummer / Anliegen: [ergänzen]',
 'Vollmacht':'Individuelle Vollmacht: [rechtlich geprüften Umfang und bevollmächtigte Person einfügen].',
 'Freies Dokument':'',
};
function Btn({title,onPress,primary=false,disabled=false}){return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.button,primary&&s.primary,disabled&&s.disabled]}><Text style={[s.buttonText,primary&&s.primaryText]}>{title}</Text></TouchableOpacity>;}
function Field({label,value,onChangeText,multi=false,numeric=false,placeholder='',disabled=false}){return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} editable={!disabled} value={String(value??'')} onChangeText={onChangeText} multiline={multi} keyboardType={numeric?'decimal-pad':'default'} placeholder={placeholder} placeholderTextColor="#8293A4" style={[s.input,multi&&s.multi]}/></View>;}
function Panel({title,children}){return <View style={s.panel}><Text style={s.subtitle}>{title}</Text>{children}</View>;}
function Hint({children}){return <Text style={s.hint}>{children}</Text>;}
function Choice({choices,value,onChange,disabled=false}){return <View style={s.wrap}>{choices.map(c=><TouchableOpacity key={c.id} accessibilityRole="button" accessibilityState={{selected:value===c.id,disabled}} disabled={disabled} style={[s.choice,value===c.id&&s.active]} onPress={()=>onChange(c.id)}><Text style={[s.choiceText,value===c.id&&s.primaryText]}>{c.label}</Text></TouchableOpacity>)}</View>;}
function Summary({label,value}){return <View style={s.summary}><Text style={s.hint}>{label}</Text><Text style={s.value}>{value}</Text></View>;}
const reportOptions=reports=>reports.map(r=>({id:r.id,label:[r.title,r.claimant].filter(Boolean).join(' · ')}));
function ReportChoice({reports,value,onChange,allowEmpty=false,disabled=false}){return <><Text style={s.label}>Gutachten</Text>{!reports.length&&<Hint>Noch keine gespeicherten Gutachten vorhanden.</Hint>}<Choice choices={[...(allowEmpty?[{id:'',label:'Ohne Gutachten'}]:[]),...reportOptions(reports)]} value={value} onChange={onChange} disabled={disabled}/></>;}
async function sharePdf(html){
 if(!(await Sharing.isAvailableAsync()))throw Error('Dateifreigabe auf diesem Gerät nicht verfügbar.');
 const file=await Print.printToFileAsync({html,width:595,height:842,margins:{top:36,bottom:36,left:36,right:36}});
 await Sharing.shareAsync(file.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:'Test-PDF teilen'});
}
function openLink(url){Linking.openURL(url).catch(()=>Alert.alert('Website nicht erreichbar'));}
export default function Office({reports,vehicles,initialReportId,initialInvoiceFilter,initialOrder=false,initialPacket=false,onReturnOrder,onApplyOffer,onActivity}){
 const [ledger,setLedger]=useState(null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
 const ref=useRef(null),lock=useRef(false);
 const [tab,setTab]=useState(initialPacket?'packet':initialOrder?'docs':initialReportId?'fee':initialInvoiceFilter?'invoices':'overview');
 const [invoicePending,setInvoicePending]=useState(false),[draftId,setDraftId]=useState(''),[invoiceQuery,setInvoiceQuery]=useState(''),[invoiceFilter,setInvoiceFilter]=useState(INVOICE_FILTERS.includes(initialInvoiceFilter)?initialInvoiceFilter:'Alle');
 const [profile,setProfile]=useState(freshOffice().profile);
 const [source,setSource]=useState('own'),[tableText,setTableText]=useState(''),[tableVersion,setTableVersion]=useState('');
 const [permissionReference,setPermissionReference]=useState(''),[columnReference,setColumnReference]=useState('');
 const [expenseRates,setExpenseRates]=useState({}),[photoScope,setPhotoScope]=useState('report'),[expenseNotes,setExpenseNotes]=useState([]);
 const [reportId,setReportId]=useState(initialReportId||''),[mode,setMode]=useState(()=>reports.find(r=>r.id===initialReportId)?.billingMode||''),[basis,setBasis]=useState(()=>reports.find(r=>r.id===initialReportId)?.billingBasis||''),[baseFee,setBaseFee]=useState(''),[feeSource,setFeeSource]=useState('');
 const [form,setForm]=useState(invoiceForm),[selected,setSelected]=useState('');
 const [payment,setPayment]=useState({amount:'',date:today(),note:''});
 const [vatRequest,setVatRequest]=useState({invoiceId:'',amount:''});
 const [reminder,setReminder]=useState({stage:'Zahlungserinnerung',deadline:plusDays(7),fee:'0'});
 const [offer,setOffer]=useState(()=>emptyOffer(initialReportId));
 const [doc,setDoc]=useState(()=>initialOrder?prepareOrderDraft(reports.find(r=>r.id===initialReportId)):{title:templates[0],recipient:'',address:'',text:textTemplates[templates[0]],reportId:initialReportId||''});
 const [signing,setSigning]=useState(null);
 const load=async()=>{setError('');try{
   const raw=await AsyncStorage.getItem(KEY);const next=raw?JSON.parse(raw):freshOffice();
   if(next?.version!==1||!next.profile||!next.tables||!Array.isArray(next.invoices)||!Array.isArray(next.offers)||!Array.isArray(next.documents))throw Error('Datenformat');
   if(next.invoiceDrafts!==undefined&&!Array.isArray(next.invoiceDrafts))throw Error('Entwurfsformat');
   if(next.packetLetters!==undefined&&(!Array.isArray(next.packetLetters)||next.packetLetters.some(x=>!x||typeof x.reportId!=='string')))throw Error('Anschreibenformat');
   next.invoiceDrafts=next.invoiceDrafts||[];ref.current=next;setLedger(next);setProfile({...freshOffice().profile,...next.profile});const def=next.defaultFeeSource||'own';setSource(def);setTableText(next.tables[def]?.text||'');setTableVersion(next.tables[def]?.version||'');setPermissionReference(next.tables[def]?.permissionReference||'');setColumnReference(next.tables[def]?.columnReference||'');setExpenseRates(next.tables[def]?.expenseRates||{});setPhotoScope(next.tables[def]?.photoScope||'report');
 }catch{setError('Bürodaten konnten nicht geladen werden. Es werden keine bestehenden Daten überschrieben.');}};
 useEffect(()=>{load();},[]);
 async function save(change){
   if(lock.current||!ref.current)return null;lock.current=true;setBusy(true);onActivity?.(true);
   try{const next=change(ref.current);await AsyncStorage.setItem(KEY,JSON.stringify(next));ref.current=next;setLedger(next);return next;}
   catch(e){Alert.alert('Nicht gespeichert',String(e.message||'Bitte erneut versuchen.'));return null;}
   finally{lock.current=false;setBusy(false);onActivity?.(false);}
 }
 async function run(action){if(lock.current)return;lock.current=true;setBusy(true);onActivity?.(true);try{await action();}catch(e){Alert.alert('Vorgang fehlgeschlagen',String(e.message||'Bitte erneut versuchen.'));}finally{lock.current=false;setBusy(false);onActivity?.(false);}}
 function attempt(action){try{action();}catch(e){Alert.alert('Eingaben prüfen',String(e.message||e));}}
 const change=(setter,key,value)=>setter(old=>({...old,[key]:value}));
 const picked=reports.find(r=>r.id===reportId), activeInvoice=ledger?.invoices.find(x=>x.id===selected);
 function pickFee(id){const r=reports.find(x=>x.id===id);setReportId(id);setMode(r?.billingMode||'');setBasis(r?.billingBasis||'');setBaseFee('');setFeeSource('');}
 function pickTable(id){setSource(id);setBasis('');setTableText(ledger.tables[id]?.text||'');setTableVersion(ledger.tables[id]?.version||'');setPermissionReference(ledger.tables[id]?.permissionReference||'');setColumnReference(ledger.tables[id]?.columnReference||'');setExpenseRates(ledger.tables[id]?.expenseRates||{});setPhotoScope(ledger.tables[id]?.photoScope||'report');setBaseFee('');setFeeSource('');}
 const reportVehicle=r=>vehicles.find(v=>v.id===r?.vehicleId);
 function deriveBasis(){attempt(()=>{if(!picked)throw Error('Gutachten auswählen.');if(source==='vks')throw Error('Für VKS bitte die maßgebliche Schadenhöhe gemäß deiner Tabelle manuell eintragen. Das Gutachten enthält keine verifizierten Brutto-Reparaturkosten.');setBasis(amount(feeBasis(picked,mode)));setBaseFee('');setFeeSource('');});}
 function calculate(){attempt(()=>{const proposal=automaticInvoiceProposal(ledger,picked,reportVehicle(picked),{source,mode,override:basis});setBasis(amount(proposal.basis));setBaseFee(amount(proposal.fee));setFeeSource(proposal.feeSource);});}
 function invoiceFor(r,proposal){return {...invoiceForm(),reportId:r?.id||'',caseNumber:r?.title||'',recipient:r?.claimant||'',address:r?.claimantAddress||'',serviceDate:parseGermanDate(r?.inspectionDate)?r.inspectionDate:today(),items:proposal?.items||[emptyLine('Gutachterhonorar')],feeSource:proposal?.feeSource||'',expenseSource:proposal?.expenseSource||''};}
 function prepareInvoice(r,proposal,notes=[],keepDraft=false){if(!keepDraft)setDraftId('');setForm(invoiceFor(r,proposal));setExpenseNotes(proposal?.notes||notes);setSelected('');setInvoicePending(true);setTab('invoice');}
 function useReport(id){
   if(id===form.reportId)return;
   const r=reports.find(x=>x.id===id);
   const build=()=>{if(!r){prepareInvoice(null,null,[],true);return;}try{prepareInvoice(r,automaticInvoiceProposal(ledger,r,reportVehicle(r)),[],true);}catch(e){prepareInvoice(r,null,['Automatischer Vorschlag noch nicht möglich: '+String(e.message||e)],true);}};
   if(draftId||JSON.stringify(form)!==JSON.stringify(invoiceForm()))Alert.alert('Rechnung neu vorbereiten?','Empfänger und Positionen werden für das neue Gutachten neu vorgeschlagen. Nicht gespeicherte Änderungen gehen verloren.',[{text:'Abbrechen',style:'cancel'},{text:'Übernehmen',onPress:build}]);else build();
 }
 function replaceWorkingCopy(action){
   if(invoicePending)Alert.alert('Anderen Entwurf öffnen?','Nicht gespeicherte Änderungen gehen verloren. Bereits gespeicherte Entwürfe bleiben erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Fortfahren',onPress:action}]);else action();
 }
 function newInvoice(fromFee=false){
   if(!fromFee){replaceWorkingCopy(()=>prepareInvoice(null));return;}
   const r=picked;if(!r)throw Error('Gutachten auswählen.');
   const table=ledger.tables[source];if(table)validateTableAuthorization(source,table);const expenses=expenseProposal(table,r,reportVehicle(r));
   replaceWorkingCopy(()=>prepareInvoice(r,{items:[emptyLine('Gutachterhonorar',baseFee),...expenses.items],feeSource:feeSource||'Manueller Honorarvorschlag',expenseSource:table?tableAttribution(source,table):'',notes:expenses.notes}));
 }
 function autoInvoice(){attempt(()=>{const p=automaticInvoiceProposal(ledger,picked,reportVehicle(picked),{source,mode,override:basis});replaceWorkingCopy(()=>prepareInvoice(picked,p));});}
 function holderAddress(){const r=reports.find(x=>x.id===form.reportId),v=vehicles.find(x=>x.id===r?.vehicleId);if(!v?.holderAddress)return;Alert.alert('Halteranschrift übernehmen?','Nur übernehmen, wenn der Fahrzeughalter tatsächlich der Rechnungsempfänger ist. Der Name wird nicht automatisch geändert.',[{text:'Abbrechen',style:'cancel'},{text:'Übernehmen',onPress:()=>change(setForm,'address',v.holderAddress)}]);}
 async function saveWorkingDraft(){
   const next=await save(old=>saveInvoiceDraft(old,form,expenseNotes,draftId));
   if(next){setDraftId(next.invoiceDrafts[0].id);Alert.alert('Entwurf gespeichert','Du kannst die Rechnung später weiterbearbeiten. Noch keine Rechnungsnummer vergeben.');}
 }
 function resumeDraft(draft){
   if(invoicePending&&draftId===draft.id){setTab('invoice');return;}
   replaceWorkingCopy(()=>{setDraftId(draft.id);setForm({...draft.form,items:draft.form.items.map(row=>({...row}))});setExpenseNotes(draft.notes||[]);setSelected('');setInvoicePending(true);setTab('invoice');});
 }
 function deleteDraft(draft){
   Alert.alert('Entwurf löschen?','Der gespeicherte Rechnungsentwurf wird entfernt. Gespeicherte Testrechnungen bleiben unverändert.',[{text:'Abbrechen',style:'cancel'},{text:'Entwurf löschen',style:'destructive',onPress:async()=>{if(await save(old=>removeInvoiceDraft(old,draft.id))&&draftId===draft.id){setDraftId('');setInvoicePending(false);setForm(invoiceForm());setExpenseNotes([]);}}}]);
 }
 async function saveInvoice(){let created;const next=await save(old=>{const result=finalizeInvoiceDraft(old,form,draftId);created=result.invoice;return result.office;});if(next){setInvoicePending(false);setDraftId('');setSelected(created.id);setInvoiceFilter('Alle');setInvoiceQuery('');setPayment({amount:'',date:today(),note:''});setTab('invoices');}}
 function issue(){if(form.reportId&&ledger.invoices.some(x=>x.reportId===form.reportId)){Alert.alert('Weitere Rechnung zu diesem Gutachten?','Zu diesem Vorgang gibt es bereits eine Testrechnung. Bitte prüfe, ob eine zusätzliche Abrechnung beabsichtigt ist.',[{text:'Abbrechen',style:'cancel'},{text:'Weitere Testrechnung speichern',onPress:saveInvoice}]);}else saveInvoice();}
 async function addPayment(){const next=await save(old=>({...old,invoices:old.invoices.map(x=>x.id===selected?recordPayment(x,payment):x)}));if(next){setPayment({amount:'',date:today(),note:''});setVatRequest({invoiceId:'',amount:''});}}
 async function addReminder(){let saved;const next=await save(old=>({...old,invoices:old.invoices.map(x=>{if(x.id!==selected)return x;saved=reminderDraft(x,today(),reminder.stage,reminder.deadline,reminder.fee);return {...x,reminders:[...x.reminders,saved]};})}));if(next)Alert.alert('Entwurf gespeichert','Die Mahnung wurde nicht versendet.');}
 if(!ledger)return <View>{error?<><Hint>{error}</Hint><Btn title="Erneut laden" onPress={load}/></>:<ActivityIndicator color="#8BE0CD"/>}</View>;
 const all=ledger.invoices, visibleInvoices=filterInvoices(all,invoiceQuery,invoiceFilter), open=all.reduce((a,x)=>a+outstanding(x),0), paidTotal=all.reduce((a,x)=>a+paid(x),0), overdue=all.filter(x=>status(x)==='Überfällig');
 let estimate=null;try{estimate=totals(form.items.map(r=>lineItem(r.label,r.quantity,r.unit)),Number(form.vat));}catch{}
 let preview=null,previewProblem='';
 if(tab==='fee'&&picked&&mode&&ledger.tables[source]){
  try{const p=automaticInvoiceProposal(ledger,picked,reportVehicle(picked),{source,mode,override:basis});preview={...p,net:totals(p.items.map(r=>lineItem(r.label,r.quantity,r.unit)),0).net};}catch(e){previewProblem=String(e.message||e);}
 }
 const updateLine=(i,key,value)=>setForm(old=>({...old,items:old.items.map((row,j)=>i===j?{...row,[key]:value}:row)}));
 const setDocReport=id=>{
  if(id===doc.reportId)return;
  const r=reports.find(x=>x.id===id);
  if(doc.title===ORDER_TITLE){
   const apply=()=>setDoc(prepareOrderDraft(r));
   if(doc.reportId||doc.text!==ORDER_TEMPLATE)Alert.alert('Anderen Gutachtenauftrag vorbereiten?','Der Auftragstext und die Kontaktdaten werden für die gewählte Akte neu vorbereitet. Keine Übernahme des bisherigen Auftragstextes.',[{text:'Abbrechen',style:'cancel'},{text:'Neu vorbereiten',onPress:apply}]);else apply();
  }else setDoc(old=>({...old,reportId:id,recipient:r?.claimant||'',address:r?.claimantAddress||''}));
 };
 const chooseTemplate=title=>{
  if(title===doc.title)return;
  const apply=()=>setDoc(old=>title===ORDER_TITLE?prepareOrderDraft(reports.find(r=>r.id===old.reportId)):{...old,title,text:textTemplates[title],invoiceLink:null,date:''});
  if(doc.invoiceLink||(doc.title===ORDER_TITLE&&doc.text!==ORDER_TEMPLATE))Alert.alert('Vorlage wechseln?','Der bisherige Dokumenttext und ein möglicher Rechnungsbezug werden entfernt. Gespeicherte Dokumente bleiben erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Vorlage wechseln',onPress:apply}]);else apply();
 };
 function buildVatDocument(){
  attempt(()=>{
   const draft=prepareVatDocument(activeInvoice,vatRequest.invoiceId===activeInvoice?.id?vatRequest.amount:'');
   Alert.alert('MwSt.-Anforderung vorbereiten?','Empfänger und Anschrift werden aus der Rechnung vorgeschlagen. Bitte prüfen, welches Unternehmen tatsächlich zahlen soll. Der eingegebene Steueranteil muss gesondert geprüft sein; kein automatischer Versand. Der aktuelle ungespeicherte Dokumenttext wird ersetzt.',[{text:'Abbrechen',style:'cancel'},{text:'Entwurf vorbereiten',onPress:()=>{setDoc(draft);setTab('docs');}}]);
  });
 }
 const offerGroups=compareOffers(ledger.offers,offer.reportId);
 const docReport=reports.find(r=>r.id===doc.reportId);
 const orderCandidate=doc.title===ORDER_TITLE?{...doc,date:doc.date||today(),orderContext:orderContext(docReport,reportVehicle(docReport))}:null;
 const orderIssue=orderCandidate?orderProblem(orderCandidate,ledger.profile):'';
 const docProblem=documentLinkProblem(ledger,doc);
 function beginSigning(){
  if(!orderCandidate||orderIssue||busy)return;
  const open=()=>setSigning({doc:JSON.parse(JSON.stringify(orderCandidate)),issuer:{...ledger.profile}});
  if(ledger.documents.some(x=>x.reportId===doc.reportId&&x.orderSignature))Alert.alert('Weiteren Testauftrag unterzeichnen?','Ein unterzeichneter Testauftrag existiert bereits zu dieser Akte. Der bisherige Dokumentstand bleibt unverändert.',[{text:'Abbrechen',style:'cancel'},{text:'Neuen Testauftrag erfassen',onPress:open}]);else open();
 }
 async function saveSignedOrder(signature){
  if(!signing||!orderCandidate)return false;
  const next=await save(old=>({...old,documents:[saveDocument({...orderCandidate,orderSignature:signature},old),...old.documents]}));
  if(!next)return false;
  setSigning(null);setDoc(prepareOrderDraft(docReport));Alert.alert('Unterzeichneter Testauftrag gespeichert','Der geprüfte Dokumentstand und die Testzeichnung sind lokal gespeichert. Das PDF kann in den gespeicherten Testdokumenten geteilt werden. Kein Versand.');
  return true;
 }
 function deleteSignedTest(doc){
  Alert.alert('Gespeicherten Testauftrag löschen?','Der lokal gespeicherte Testauftrag einschließlich Testzeichnung wird entfernt. Bereits exportierte PDFs werden nicht gelöscht.',[{text:'Abbrechen',style:'cancel'},{text:'Testauftrag löschen',style:'destructive',onPress:()=>save(old=>({...old,documents:old.documents.filter(x=>x.id!==doc.id)}))}]);
 }
 return <View>
  <Text style={s.heading}>Büro</Text>
  {(initialOrder||initialPacket)&&onReturnOrder&&<Btn title="‹ Zurück zum Gutachten" disabled={busy} onPress={()=>Alert.alert('Zum Gutachten zurück?','Nicht gespeicherte Dokumenteingaben gehen verloren. Gespeicherte Testaufträge bleiben erhalten.',[{text:'Weiter bearbeiten',style:'cancel'},{text:'Zurück',onPress:onReturnOrder}])}/>}
  <Hint>Lokale Beta · Nur fiktive Testdaten. Kein Versand, keine Live-Schnittstellen und keine produktionsreife Buchhaltung. Speichere Rechnungsentwürfe vor dem Verlassen des Büros.</Hint>
  <Choice disabled={busy} choices={[{id:'overview',label:'Übersicht'},{id:'fee',label:'Honorar'},{id:'invoices',label:'Rechnungen'},{id:'offers',label:'Restwert & Bewertung'},{id:'docs',label:'Zusatzdokumente'},{id:'packet',label:'Dokumentenpaket'},{id:'settings',label:'Einstellungen'}]} value={tab==='invoice'?'invoices':tab} onChange={t=>{setSelected('');setTab(t);}}/>
  {busy&&<ActivityIndicator color="#8BE0CD"/>}
  {tab==='overview'&&<>
    <Panel title="Offene Posten"><View style={s.wrap}><Summary label="Offene Beträge" value={euro(open)}/><Summary label="Zahlungseingänge" value={euro(paidTotal)}/><Summary label="Überfällige Rechnungen" value={String(overdue.length)}/></View></Panel>
    <Btn primary title="+ Individuelle Testrechnung" disabled={busy} onPress={()=>newInvoice()}/>
    <Btn title="Honorar aus Gutachten berechnen" disabled={busy} onPress={()=>setTab('fee')}/>
    <Btn title="Zahlungen und Mahnungen" disabled={busy} onPress={()=>{setInvoiceFilter('Unbezahlt');setInvoiceQuery('');setTab('invoices');}}/>
    {!!ledger.invoiceDrafts.length&&<Btn title={ledger.invoiceDrafts.length+' gespeicherte Rechnungsentwürfe'} disabled={busy} onPress={()=>setTab('invoices')}/>}
    {overdue.map(x=><Btn key={x.id} title={x.number+' · '+euro(outstanding(x))+' überfällig'} disabled={busy} onPress={()=>{setSelected(x.id);setInvoiceFilter('Überfällig');setInvoiceQuery('');setTab('invoices');}}/>)}
  </>}
  {tab==='settings'&&<>
    {invoicePending&&<Btn title="Rechnungsentwurf weiterbearbeiten" disabled={busy} onPress={()=>setTab('invoice')}/>}
    <Panel title="Bürodaten (Test)">
      {[[ 'name','Name / Firma'],['address','Vollständige Anschrift'],['taxId','Steuernummer / USt-IdNr.'],['iban','IBAN'],['email','E-Mail']].map(([key,label])=><Field key={key} label={label} multi={key==='address'} disabled={busy} value={profile[key]} onChangeText={v=>change(setProfile,key,v)}/>)}
      <Btn primary title="Bürodaten speichern" disabled={busy} onPress={async()=>{if(await save(old=>({...old,profile:{...profile}})))Alert.alert('Bürodaten gespeichert');}}/>
    </Panel>
    <Panel title="Honorartabellen">
      <Choice disabled={busy} choices={FEE_SOURCES} value={source} onChange={pickTable}/>
      <Hint>Verbandsumfragen sind Orientierungen, keine allgemein verbindlichen Preise. Keine Verbandsbeträge sind vorinstalliert. Verwende nur eigene oder zur Nutzung berechtigte Daten.</Hint>
      {!!FEE_SOURCES.find(x=>x.id===source)?.url&&<Btn title="Offizielle Quelle öffnen" onPress={()=>openLink(FEE_SOURCES.find(x=>x.id===source).url)}/>}
      {source==='bvsk'&&<>
        <Hint>Die BVSK-Nutzungsbedingungen verlangen eine ausdrückliche Zustimmung zur Nutzung in Abrechnungssoftware. Die App erteilt keine Freigabe und liefert keine Originalwerte mit.</Hint>
        <Btn title="BVSK-Nutzungsbedingungen öffnen" onPress={()=>openLink(FEE_SOURCES.find(x=>x.id==='bvsk').termsUrl)}/>
        <Field label="Nachweis schriftlicher Software-Nutzungsfreigabe (Referenz/Datum)" value={permissionReference} disabled={busy} onChangeText={setPermissionReference}/>
        <Field label="Genaue Tabellenspalte und Bezeichnung gemäß Legende" value={columnReference} disabled={busy} onChangeText={setColumnReference}/>
      </>}
      <Field label="Tabellenstand / Version / Korridor" value={tableVersion} disabled={busy} onChangeText={setTableVersion} placeholder="z. B. eigene Tabelle, Januar 2027"/>
      <Field label="Schadenhöhe bis (€); Grundhonorar netto (€)" multi disabled={busy} value={tableText} onChangeText={setTableText} placeholder={'1000;250\n2000;350\n5000;600'}/>
      <Hint>Je Zeile eine aufsteigende Grenze und ein Honorar, getrennt durch Semikolon. Platzhalter sind nur Formatbeispiele. Keine automatische Schätzung außerhalb der Tabelle.</Hint>
      <Text style={s.subtitle}>Automatische Nebenkosten · netto</Text>
      <Hint>Nur vereinbarte Sätze eintragen. Leer = keine automatische Berechnung. Die tatsächlichen Mengen kommen aus dem Gutachten; Porto/Telefon ist nur bei hinterlegter Pauschale enthalten.</Hint>
      {EXPENSE_RATES.map(rate=><Field key={rate.key} label={rate.label+' (€ '+rate.unit+')'} numeric disabled={busy} value={expenseRates[rate.key]||''} onChangeText={value=>change(setExpenseRates,rate.key,value)}/>)}
      <Text style={s.label}>Fotos für Abrechnung</Text>
      <Choice disabled={busy} value={photoScope} onChange={setPhotoScope} choices={[{id:'report',label:'Nur Gutachtenfotos'},{id:'all',label:'Auch zugeordnete Fahrzeugfotos'}]}/>
      <Hint>Gespeicherte Standardtabelle: {FEE_SOURCES.find(x=>x.id===(ledger.defaultFeeSource||'own'))?.label}</Hint>
      <Btn primary title="Honorartabelle und Nebenkosten speichern" disabled={busy} onPress={async()=>{if(await save(old=>{if(!tableVersion.trim())throw Error('Tabellenstand angeben.');const table={text:tableText,rows:parseTable(tableText),version:tableVersion.trim(),expenseRates:normalizeExpenseRates(expenseRates),photoScope,...(source==='bvsk'?{permissionReference:permissionReference.trim(),columnReference:columnReference.trim()}:{})};validateTableAuthorization(source,table);return {...old,defaultFeeSource:Object.keys(old.tables).length?(old.defaultFeeSource||'own'):source,tables:{...old.tables,[source]:table}};})){setBaseFee('');setFeeSource('');Alert.alert('Honorartabelle gespeichert');}}}/>
      <Btn title="Gespeicherte Tabelle als Standard festlegen" disabled={busy||!ledger.tables[source]} onPress={async()=>{if(await save(old=>{validateTableAuthorization(source,old.tables[source]);return {...old,defaultFeeSource:source};}))Alert.alert('Standardtabelle gespeichert');}}/>
    </Panel>
  </>}
  {tab==='fee'&&<>
   <Panel title="Honorar und Rechnung aus Gutachten">
    <ReportChoice reports={reports} value={reportId} onChange={pickFee} disabled={busy}/>
    <Choice choices={[{id:'repair',label:'Reparaturschaden'},{id:'total',label:'Totalschaden'}]} value={mode} disabled={busy} onChange={v=>{setMode(v);setBasis('');setBaseFee('');setFeeSource('');}}/>
    <Hint>Reparaturschaden: Reparaturkosten netto plus Wertminderung. Totalschaden: geprüfter Wiederbeschaffungswert brutto. VKS: maßgeblichen Bruttowert gemäß Tabelle manuell eintragen; auch bei eigenen Tabellen die Berechnungsgrundlage prüfen.</Hint>
    <Btn title="Schadenhöhe aus Gutachten vorschlagen" disabled={!picked||busy||source==='vks'} onPress={deriveBasis}/>
    <Field label="Geprüfte Schadenhöhe (€) · optionaler Override" numeric value={basis} disabled={busy} onChangeText={v=>{setBasis(v);setBaseFee('');setFeeSource('');}}/>
    <Choice choices={FEE_SOURCES} value={source} onChange={pickTable} disabled={busy}/>
    <Hint>{ledger.tables[source]?'Gespeicherter Tabellenstand: '+ledger.tables[source].version:'Keine datenberechtigte Tabelle hinterlegt.'}</Hint>
    <Btn title="Honorartabelle bearbeiten" disabled={busy} onPress={()=>setTab('settings')}/>
    {!!FEE_SOURCES.find(x=>x.id===source)?.url&&<Btn title="Offiziellen Honorarrechner / Quelle öffnen" onPress={()=>openLink(FEE_SOURCES.find(x=>x.id===source).url)}/>}
    {!!picked&&<Hint>{billablePhotoCount(picked,reportVehicle(picked),ledger.tables[source]?.photoScope)} zu berechnende Fotos gemäß Tabelleneinstellung. Zweiter Fotosatz, Fahrt-, Schreib-, Kopier- und Zusatzleistungsmengen kommen aus den Abrechnungsdaten im Gutachten.</Hint>}
    {preview&&<>
      <Text style={s.subtitle}>Automatischer Vorschlag (netto)</Text>
      <Summary label="Schadenhöhe" value={euro(preview.basis)}/>
      {preview.items.map((row,i)=><Summary key={i} label={row.label+' × '+row.quantity} value={euro(lineItem(row.label,row.quantity,row.unit).total)}/>)}
      <Summary label="Vorgeschlagene Nettosumme" value={euro(preview.net)}/>
      {preview.notes.map((note,i)=><Hint key={i}>{note}</Hint>)}
    </>}
    {!!previewProblem&&<Hint>{previewProblem}</Hint>}
    <Btn primary title="Rechnung automatisch aus Tabelle erstellen" disabled={!preview||busy} onPress={autoInvoice}/>
    <Btn title="Nur Grundhonorar vorschlagen" disabled={!preview||busy} onPress={calculate}/>
    <Field label="Grundhonorar netto (€) · editierbar" numeric value={baseFee} disabled={busy} onChangeText={v=>{setBaseFee(v);setFeeSource('');}}/>
    {!!feeSource&&<Hint>{feeSource}</Hint>}
    <Btn primary title="Rechnung mit Honorar vorbereiten" disabled={!baseFee||busy} onPress={()=>attempt(()=>{if(money(baseFee)<=0)throw Error('Positives Grundhonorar erforderlich.');newInvoice(true);})}/>
   </Panel>
  </>}
  {tab==='invoice'&&<>
   <Panel title="Individuelle Testrechnung">
    <ReportChoice reports={reports} value={form.reportId} onChange={useReport} allowEmpty disabled={busy}/>
    {!!form.reportId&&all.some(x=>x.reportId===form.reportId)&&<Hint>Achtung: Zu diesem Gutachten gibt es bereits mindestens eine Testrechnung. Doppelabrechnung prüfen.</Hint>}
    {['recipient','address','caseNumber','serviceDate','issueDate','dueDate'].map((key,i)=><Field key={key} label={['Empfänger (Name / Firma)','Vollständige Empfängeranschrift','Aktenzeichen','Leistungsdatum (TT.MM.JJJJ)','Rechnungsdatum (TT.MM.JJJJ)','Zahlungsfrist (TT.MM.JJJJ)'][i]} multi={key==='address'} disabled={busy} value={form[key]} onChangeText={v=>change(setForm,key,v)}/>)}
    <Btn title="Halteranschrift übernehmen (falls Empfänger)" disabled={!vehicles.find(v=>v.id===reports.find(r=>r.id===form.reportId)?.vehicleId)?.holderAddress||busy} onPress={holderAddress}/>
    {!!form.feeSource&&<Hint>Honorarbasis: {form.feeSource}</Hint>}
    {!!form.expenseSource&&<Hint>Nebenkostensätze: {form.expenseSource}</Hint>}
    {expenseNotes.map((note,i)=><Hint key={i}>{note}</Hint>)}
    {!!form.reportId&&!form.feeSource&&<Btn title="Automatische Abrechnung vorbereiten" disabled={busy} onPress={()=>{pickFee(form.reportId);setTab('fee');}}/>}
    {form.items.map((row,i)=><View key={i} style={s.line}>
     <Field label="Leistung" value={row.label} disabled={busy} onChangeText={v=>{updateLine(i,'label',v);if(i===0)change(setForm,'feeSource','');else change(setForm,'expenseSource','');}}/>
     <Field label="Menge" value={row.quantity} numeric disabled={busy} onChangeText={v=>{updateLine(i,'quantity',v);if(i===0)change(setForm,'feeSource','');else change(setForm,'expenseSource','');}}/>
     <Field label="Einzelpreis netto (€)" value={row.unit} numeric disabled={busy} onChangeText={v=>{updateLine(i,'unit',v);if(i===0)change(setForm,'feeSource','');else change(setForm,'expenseSource','');}}/>
     <Btn title="Position entfernen" disabled={form.items.length===1||busy} onPress={()=>setForm(old=>({...old,feeSource:i===0?'':old.feeSource,expenseSource:i===0?old.expenseSource:'',items:old.items.filter((_,j)=>i!==j)}))}/>
    </View>)}
    <Choice choices={['Fotokosten','Zweiter Fotosatz','Fahrtkosten','Schreibkosten','Kopierkosten','Porto/Telefon','Achsvermessung','Karosserievermessung','Fehlerspeicherauslese','Fremdleistung','Sonstige Leistung'].filter(label=>!form.items.some(row=>row.label===label)).map(id=>({id,label:'+ '+id}))} value="" disabled={busy} onChange={label=>setForm(old=>({...old,expenseSource:'',items:[...old.items,emptyLine(label,'',label==='Fotokosten'?(String(billablePhotoCount(reports.find(r=>r.id===form.reportId),null,'report')||'')):'1')]}))}/>
    <Text style={s.label}>Umsatzsteuer (einheitlicher Satz)</Text>
    <Choice choices={['19','7','0'].map(id=>({id,label:id+' %'}))} value={form.vat} disabled={busy} onChange={v=>change(setForm,'vat',v)}/>
    <Field label="Steuerlicher Hinweis (bei 0 % erforderlich)" disabled={busy} value={form.taxNote} onChangeText={v=>change(setForm,'taxNote',v)}/>
    {estimate&&<><Summary label="Netto" value={euro(estimate.net)}/><Summary label="Umsatzsteuer" value={euro(estimate.tax)}/><Summary label="Brutto" value={euro(estimate.gross)}/></>}
    <Hint>Die Nummer wird erst bei Speicherung vergeben. Unveränderlicher lokaler Testbeleg; keine rechtskonforme E-Rechnung und keine geräteübergreifende Nummerierung.</Hint>
    <Btn title={draftId?'Entwurf aktualisieren':'Als Entwurf speichern'} disabled={busy} onPress={saveWorkingDraft}/>
    <Btn primary title="Testrechnung speichern" disabled={!estimate||busy} onPress={issue}/>
    <Btn title="Bürodaten prüfen" disabled={busy} onPress={()=>setTab('settings')}/>
   </Panel>
  </>}
  {tab==='invoices'&&<>
    {invoicePending&&<Btn title="Rechnungsentwurf weiterbearbeiten" disabled={busy} onPress={()=>setTab('invoice')}/>}
    <Btn primary title="+ Individuelle Testrechnung" disabled={busy} onPress={()=>newInvoice()}/>
    {!!ledger.invoiceDrafts.length&&<Panel title="Gespeicherte Entwürfe">
      <Hint>Ohne Rechnungsnummer · noch keine Buchung. Gespeicherte Preise und Mengen vor der Testabrechnung erneut prüfen, wenn sich Gutachten oder Tabelle geändert haben.</Hint>
      {ledger.invoiceDrafts.map(d=><View key={d.id} style={s.line}><Text style={s.subtitle}>{d.form.recipient||'Rechnungsentwurf'}</Text><Hint>{d.form.caseNumber||'Individuell'} · {new Date(d.updatedAt).toLocaleDateString('de-DE')}</Hint><Btn title="Weiterbearbeiten" disabled={busy} onPress={()=>resumeDraft(d)}/><Btn title="Entwurf löschen" disabled={busy} onPress={()=>deleteDraft(d)}/></View>)}
    </Panel>}
    <Field label="Rechnungen suchen" value={invoiceQuery} disabled={busy} placeholder="Rechnungsnummer, Aktenzeichen, Empfänger" onChangeText={v=>{setInvoiceQuery(v);setSelected('');}}/>
    <Choice choices={INVOICE_FILTERS.map(id=>({id,label:id}))} value={invoiceFilter} disabled={busy} onChange={v=>{setInvoiceFilter(v);setSelected('');}}/>
    <Hint>{visibleInvoices.length} von {all.length} Testrechnungen</Hint>
    {!visibleInvoices.length&&<Hint>{all.length?'Keine passenden Rechnungen.':'Noch keine Testrechnungen vorhanden.'}</Hint>}
    {visibleInvoices.map(x=><TouchableOpacity key={x.id} accessibilityRole="button" disabled={busy} style={[s.panel,activeInvoice?.id===x.id&&s.selected]} onPress={()=>{setSelected(x.id);setPayment({amount:'',date:today(),note:''});}}><Text style={s.subtitle}>{x.number} · {status(x)}</Text><Hint>{x.recipient} · {x.caseNumber||'Individuell'}</Hint><Text style={s.value}>{euro(outstanding(x))} offen</Text></TouchableOpacity>)}
    {!!activeInvoice&&<Panel title={activeInvoice.number}>
      <Hint>{activeInvoice.recipient} · fällig {activeInvoice.dueDate}</Hint>
      {activeInvoice.items.map((x,i)=><Summary key={i} label={x.label+' × '+x.quantity} value={euro(x.total)}/>)}
      <Summary label="Rechnungsbetrag brutto" value={euro(activeInvoice.gross)}/><Summary label="Bezahlt" value={euro(paid(activeInvoice))}/><Summary label="Offen" value={euro(outstanding(activeInvoice))}/>
      <Btn title="Rechnungs-PDF (Test) teilen" disabled={busy} onPress={()=>run(()=>sharePdf(invoiceHtml(activeInvoice)))}/>
      {activeInvoice.tax>0&&outstanding(activeInvoice)>0&&<>
        <Text style={s.subtitle}>MwSt.-Überweisungsaufforderung</Text>
        <Summary label="Ausgewiesene Umsatzsteuer" value={euro(activeInvoice.tax)}/>
        <Hint>Der offene Gesamtbetrag ist nicht automatisch der offene Steueranteil. Bitte den tatsächlich noch offenen, vom Empfänger zu tragenden Anteil prüfen und selbst eintragen.</Hint>
        <Field label="Geprüfter offener Umsatzsteueranteil (€)" numeric disabled={busy} value={vatRequest.invoiceId===activeInvoice.id?vatRequest.amount:''} onChangeText={value=>setVatRequest({invoiceId:activeInvoice.id,amount:value})}/>
        <Btn title="MwSt.-Aufforderung vorbereiten" disabled={busy||vatRequest.invoiceId!==activeInvoice.id||!vatRequest.amount.trim()} onPress={buildVatDocument}/>
      </>}
      <Text style={s.subtitle}>Zahlungseingänge</Text>
      {activeInvoice.payments.map(p=><Summary key={p.id} label={p.date+(p.note?' · '+p.note:'')} value={euro(p.amount)}/>)}
      {outstanding(activeInvoice)>0&&<>
        <Field label="Zahlungsbetrag (€)" numeric disabled={busy} value={payment.amount} onChangeText={v=>change(setPayment,'amount',v)}/>
        <Field label="Zahlungsdatum (TT.MM.JJJJ)" disabled={busy} value={payment.date} onChangeText={v=>change(setPayment,'date',v)}/>
        <Field label="Notiz / Verwendungszweck" disabled={busy} value={payment.note} onChangeText={v=>change(setPayment,'note',v)}/>
        <Btn title="Offenen Betrag einsetzen" disabled={busy} onPress={()=>change(setPayment,'amount',amount(outstanding(activeInvoice)))}/>
        <Btn primary title="Zahlung erfassen" disabled={busy} onPress={addPayment}/>
      </>}
      <Text style={s.subtitle}>Mahnwesen</Text>
      <Hint>Überfälligkeit ist nur ein organisatorischer Hinweis, keine rechtliche Feststellung des Verzugs. Keine automatische Versendung oder Berechnung von Mahnkosten.</Hint>
      {status(activeInvoice)==='Überfällig'&&<>
        <Choice choices={['Zahlungserinnerung','1. Mahnung','2. Mahnung','3. Mahnung'].map(id=>({id,label:id}))} value={reminder.stage} disabled={busy} onChange={v=>change(setReminder,'stage',v)}/>
        <Field label="Neue Frist (TT.MM.JJJJ)" disabled={busy} value={reminder.deadline} onChangeText={v=>change(setReminder,'deadline',v)}/>
        <Field label="Zu prüfende Mahnkosten (€)" numeric disabled={busy} value={reminder.fee} onChangeText={v=>change(setReminder,'fee',v)}/>
        <Btn primary title="Mahnungsentwurf speichern" disabled={busy} onPress={addReminder}/>
      </>}
      {activeInvoice.reminders.map(x=><View key={x.id}><Hint>{x.stage} · {x.date} · {euro(x.balance)} · nicht versendet</Hint><Btn title="Mahnungsentwurf als PDF teilen" disabled={busy||outstanding(activeInvoice)!==x.balance} onPress={()=>run(()=>sharePdf(reminderHtml(activeInvoice,x)))}/>{outstanding(activeInvoice)!==x.balance&&<Hint>Saldo hat sich verändert; bitte neuen Entwurf erstellen.</Hint>}</View>)}
    </Panel>}
  </>}
  {tab==='offers'&&<>
   <Panel title="Restwertangebote und Wiederbeschaffungswert">
    <Hint>Anbieterportale können geöffnet werden; bisher nur manuelle Angebotserfassung. Es werden keine FIN, Halterdaten oder Fotos automatisch übermittelt.</Hint>
    <ReportChoice reports={reports} value={offer.reportId} disabled={busy} onChange={v=>change(setOffer,'reportId',v)}/>
    <Choice choices={PROVIDERS} value={offer.provider} disabled={busy} onChange={v=>change(setOffer,'provider',v)}/>
    {!!PROVIDERS.find(x=>x.id===offer.provider)?.url&&<Btn title="Anbieterportal öffnen" onPress={()=>openLink(PROVIDERS.find(x=>x.id===offer.provider).url)}/>}
    <Field label={PROVIDERS.find(x=>x.id===offer.provider)?.kind+' (€)'} numeric disabled={busy} value={offer.amount} onChangeText={v=>change(setOffer,'amount',v)}/>
    <Text style={s.label}>Steuerbasis laut Angebot</Text>
    <Choice choices={OFFER_TAX_BASES} value={offer.taxBasis} disabled={busy} onChange={v=>change(setOffer,'taxBasis',v)}/>
    <Field label="Angebotsdatum (TT.MM.JJJJ)" disabled={busy} value={offer.date} onChangeText={v=>change(setOffer,'date',v)}/>
    <Field label="Gültig bis (optional, TT.MM.JJJJ)" disabled={busy} value={offer.validUntil} onChangeText={v=>change(setOffer,'validUntil',v)}/>
    <Field label="Angebotsnummer / Anbieterreferenz" disabled={busy} value={offer.reference} onChangeText={v=>change(setOffer,'reference',v)}/>
    <Field label="Notiz (z. B. Region, Abholung, Bedingungen)" multi disabled={busy} value={offer.note} onChangeText={v=>change(setOffer,'note',v)}/>
    <Btn primary title="Angebot speichern" disabled={busy||!offer.reportId} onPress={async()=>{if(await save(old=>({...old,offers:[createOffer(offer),...old.offers]})))setOffer({...emptyOffer(offer.reportId),provider:offer.provider});}}/>
   </Panel>
   {!!offerGroups.length&&<Hint>Nur aktuell gültige Angebote derselben Wertart mit gleicher bestätigter Steuerbasis werden betragsmäßig verglichen. Der höchste Betrag ist keine automatische Empfehlung; Bedingungen und fachliche Eignung prüfen.</Hint>}
   {offerGroups.map(group=><Panel key={group.kind+'-'+group.basis} title={group.kind+' · '+group.label}>
     {group.highest!==null&&<Summary label={'Höchster erfasster gültiger Betrag ('+group.comparedCount+')'} value={euro(group.highest)}/>}
     {group.offers.map(x=>{
      const availability=offerAvailability(x),problem=offerImportProblem(x);
      return <View key={x.id} style={s.line}>
        <Text style={s.subtitle}>{x.provider} · {x.reference}</Text>
        <Summary label={offerTaxLabel(x)+' · '+availability} value={euro(x.amount)}/>
        <Hint>{x.date}{x.validUntil?' · gültig bis '+x.validUntil:''}{x.note?' · '+x.note:''}</Hint>
        {!!problem&&<Hint>{problem}</Hint>}
        {group.basis==='unknown'&&<Choice choices={[{id:'gross',label:'Brutto bestätigen'},{id:'net',label:'Netto bestätigen'}]} value="" disabled={busy} onChange={basis=>Alert.alert('Steuerbasis bestätigen?','Nur übernehmen, wenn diese Steuerbasis aus dem Originalangebot eindeutig hervorgeht. Ein bereits im Gutachten gespeicherter Wert wird nicht automatisch geändert.',[{text:'Abbrechen',style:'cancel'},{text:'Bestätigen',onPress:()=>save(old=>confirmOfferTaxBasis(old,x.id,basis))}])}/>}
        <Btn title={x.kind+' ins Gutachten übernehmen'} disabled={busy||!!problem} onPress={()=>Alert.alert('Wert übernehmen?','Der bisherige '+x.kind+' wird ersetzt. '+offerTaxLabel(x)+' · '+euro(x.amount)+'. '+(availability==='Gültigkeit offen'?'Gültigkeit nicht dokumentiert: bitte aktuell bestätigen. ':'')+'Bedingungen und fachliche Eignung prüfen.',[{text:'Abbrechen',style:'cancel'},{text:'Übernehmen',onPress:()=>run(async()=>{if(!await onApplyOffer(x))throw Error('Gutachten konnte nicht aktualisiert werden.');Alert.alert('Wert im Gutachten gespeichert');})}])}/>
      </View>;
     })}
   </Panel>)}
  </>}
  {tab==='packet'&&<CasePacket reports={reports} vehicles={vehicles} ledger={ledger} initialReportId={initialReportId} busy={busy} onSaveLetter={async(id,letter)=>{const r=reports.find(x=>x.id===id);if(await save(old=>savePacketLetter(old,r,letter)))Alert.alert('Anschreiben-Entwurf gespeichert','Die Belegauswahl wird nicht dauerhaft gespeichert und muss vor jedem Export neu geprüft werden.');}} onExport={(id,letter,keys)=>run(async()=>{
    const r=reports.find(x=>x.id===id);if(!r)throw Error('Gutachten nicht mehr verfügbar.');
    return exportCasePacket(r,reportVehicle(r),ref.current,letter,keys);
  })}/>}
  {tab==='docs'&&<>
    <Panel title="Zusatzdokument erstellen">
      {!!doc.invoiceLink&&<Hint>Rechnungsbezug: {doc.invoiceLink.number} · vorgeschlagener geprüfter Steueranteil {euro(doc.invoiceLink.requested)}. Bei Änderung der Rechnung oder des Zahlungsstands bitte neu vorbereiten.</Hint>}
      <ReportChoice reports={reports} value={doc.reportId} disabled={busy||!!doc.invoiceLink} onChange={setDocReport} allowEmpty/>
      <Choice choices={templates.map(id=>({id,label:id}))} value={doc.title} disabled={busy} onChange={chooseTemplate}/>
      <Field label="Dokumenttitel" disabled={busy} value={doc.title} onChangeText={v=>change(setDoc,'title',v)}/>
      <Field label="Empfänger / Name" disabled={busy} value={doc.recipient} onChangeText={v=>change(setDoc,'recipient',v)}/>
      <Field label="Empfängeranschrift" multi disabled={busy} value={doc.address} onChangeText={v=>change(setDoc,'address',v)}/>
      <Field label="Dokumenttext" multi disabled={busy} value={doc.text} onChangeText={v=>change(setDoc,'text',v)}/>
      <Hint>Bearbeitbare Muster, nicht juristisch freigegeben. Platzhalter vor Verwendung ersetzen.</Hint>
      {orderCandidate&&<View style={s.line}>
        <Text style={s.subtitle}>Auftrag & Testunterschrift</Text>
        <Hint>Akte: {orderCandidate.orderContext.caseNumber||'Nicht zugeordnet'} · Fahrzeug: {[orderCandidate.orderContext.make,orderCandidate.orderContext.model,orderCandidate.orderContext.plate||orderCandidate.orderContext.vin].filter(Boolean).join(' · ')||'Nicht zugeordnet'} · Datum: {orderCandidate.date}</Hint>
        <Hint>Der angezeigte Dokumentstand wird zusammen mit der Testzeichnung gespeichert. Keine tatsächliche Identitätsprüfung und kein echter Kundenauftrag.</Hint>
        {!!orderIssue&&<Hint>{orderIssue}</Hint>}
        <Btn primary title="Testauftrag prüfen und unterschreiben" disabled={busy||!!orderIssue} onPress={beginSigning}/>
      </View>}
      {!!docProblem&&<Hint>{docProblem}</Hint>}
      <Btn primary={!orderCandidate} title={orderCandidate?'Testentwurf ohne Unterschrift speichern':'Dokumententwurf speichern'} disabled={busy||!!docProblem} onPress={async()=>{if(await save(old=>({...old,documents:[{issuer:{...old.profile},...saveDocument(orderCandidate||doc,old)},...old.documents]})))Alert.alert('Dokumententwurf gespeichert');}}/>
    </Panel>
    {ledger.documents.map(x=>{const problem=documentLinkProblem(ledger,x);return <Panel key={x.id} title={x.title}><Hint>{x.recipient} · {x.date}{x.invoiceLink?' · '+x.invoiceLink.number:''}</Hint>{!!x.orderSignature&&<Hint>Unterzeichneter Testauftrag · {x.orderContext?.caseNumber} · {x.orderSignature.signer}</Hint>}{!!problem&&<Hint>{problem}</Hint>}<Btn title={x.orderSignature?'Unterzeichneten Testauftrag als PDF teilen':'Entwurf als PDF teilen'} disabled={busy||!!problem} onPress={()=>run(()=>{const issue=documentLinkProblem(ref.current,x);if(issue)throw Error(issue);return sharePdf(extraHtml(x,x.issuer||ledger.profile));})}/>{!!x.orderSignature&&<Btn title="Gespeicherten Testauftrag löschen" disabled={busy} onPress={()=>deleteSignedTest(x)}/>}</Panel>;})}
    {signing&&<OrderSignature doc={signing.doc} issuer={signing.issuer} onCancel={()=>setSigning(null)} onSave={saveSignedOrder} busy={busy}/>}
  </>}
 </View>;
}
const s=StyleSheet.create({heading:{color:'#F4F7FA',fontSize:28,fontWeight:'800',marginBottom:8},subtitle:{color:'#F4F7FA',fontSize:18,fontWeight:'700',marginBottom:10},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19,marginVertical:6},panel:{backgroundColor:'#1A222C',borderColor:'#293744',borderWidth:1,borderRadius:14,padding:16,marginBottom:14},selected:{borderColor:'#8BE0CD'},button:{backgroundColor:'#1C252E',borderColor:'#3F5361',borderWidth:1,borderRadius:12,padding:13,minHeight:48,alignItems:'center',justifyContent:'center',marginBottom:10},primary:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},buttonText:{color:'#F4F7FA',fontSize:15,fontWeight:'700',textAlign:'center'},primaryText:{color:'#102B29'},disabled:{opacity:.45},label:{color:'#BFCBD6',fontSize:14,fontWeight:'600',marginBottom:7},field:{marginBottom:14},input:{backgroundColor:'#121A22',color:'#fff',fontSize:16,borderColor:'#3B4B5A',borderWidth:1,borderRadius:10,minHeight:48,padding:12},multi:{minHeight:100,textAlignVertical:'top'},choice:{borderWidth:1,borderColor:'#40515F',borderRadius:10,padding:10,maxWidth:'100%'},choiceText:{color:'#D6E1E9',fontSize:13,fontWeight:'600'},active:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},wrap:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:12},summary:{flexGrow:1,paddingVertical:7,borderBottomWidth:1,borderColor:'#2C3946'},value:{fontSize:18,fontWeight:'700',color:'#8BE0CD'},line:{borderColor:'#34404D',borderWidth:1,padding:10,borderRadius:10,marginBottom:12}});
