const {formatGermanDate,parseGermanDate}=require('./reportDates');
const {reviewDetails,vehicleName}=require('./reportWorkflow');
const {documentLinkProblem,extraHtml,invoiceHtml}=require('./officeLedger');
const {orderContext,normalizeContext}=require('./orderSignature');
const {reportHtml,esc}=require('./reportPdf');
const trim=v=>String(v??'').trim();
const newline=v=>esc(v).replace(/\r?\n/g,'<br>');
const placeholder=v=>/\[[^\]\n]+\]/.test(String(v??''));
const MAX_EXTRAS=20;
function prepareCoverLetter(report,now=new Date()){
 return {reportId:trim(report?.id),recipient:trim(report?.insurer),address:'',date:formatGermanDate(now),
  subject:'Schadengutachten'+(trim(report?.claimNumber)?' · Schadennummer '+trim(report.claimNumber):''),
  text:'Sehr geehrte Damen und Herren,\n\nzu dem nachfolgend bezeichneten Vorgang bitten wir um Prüfung der beigefügten Unterlagen.\n\nMit freundlichen Grüßen'};
}
function coverLetterDraft(office,report,now=new Date()){
 const saved=(office?.packetLetters||[]).find(x=>x.reportId===report?.id);
 if(!saved||!report?.id)return prepareCoverLetter(report,now);
 return {reportId:report.id,recipient:trim(saved.recipient),address:trim(saved.address),date:trim(saved.date),subject:trim(saved.subject),text:trim(saved.text)};
}
function savePacketLetter(office,report,letter){
 if(!report?.id||letter?.reportId!==report.id)throw Error('Anschreiben gehört nicht zum gewählten Vorgang.');
 if(office.packetLetters!==undefined&&!Array.isArray(office.packetLetters))throw Error('Gespeicherte Anschreiben können nicht gelesen werden.');
 const record={reportId:report.id,recipient:trim(letter.recipient),address:trim(letter.address),date:trim(letter.date),subject:trim(letter.subject),text:trim(letter.text)};
 if([record.recipient,record.address,record.subject].some(v=>v.length>1000)||record.date.length>30||record.text.length>12000)throw Error('Anschreiben zu lang.');
 return {...office,packetLetters:[record,...(office.packetLetters||[]).filter(x=>x.reportId!==report.id)]};
}
function coverProblem(report,letter,issuer){
 if(!report?.id||letter?.reportId!==report.id)return 'Anschreiben gehört nicht zum gewählten Vorgang.';
 if(!trim(issuer?.name)||!trim(issuer?.address))return 'Bitte zunächst Test-Büroname und Anschrift in den Büro-Einstellungen speichern.';
 if(!trim(letter.recipient)||!trim(letter.address))return 'Empfänger der Versicherung und vollständige Anschrift prüfen und ergänzen.';
 if(!parseGermanDate(letter.date))return 'Bitte gültiges Datum des Anschreibens eingeben.';
 if(!trim(letter.subject)||!trim(letter.text)||[letter.recipient,letter.address,letter.subject,letter.text].some(placeholder))return 'Betreff und Text vollständig ausfüllen, keine offenen Platzhalter.';
 if([letter.recipient,letter.address,letter.subject].some(v=>trim(v).length>1000)||trim(letter.text).length>12000)return 'Anschreiben zu lang.';
 return '';
}
function packetCandidates(report,vehicle,office){
 if(!report?.id)return [];
 const entries=[],used=new Set();
 const append=entry=>{if(used.has(entry.key))throw Error('Doppelte Dokument-ID in dieser Akte.');used.add(entry.key);entries.push(entry);};
 for(const d of office?.documents||[]){
  if(!d?.id||d.reportId!==report.id||d.title==='Anschreiben Versicherung')continue;
  let problem=documentLinkProblem(office,d);
  if(!problem&&(!trim(d.title)||!trim(d.recipient)||!trim(d.text)||placeholder(d.text)))problem='Dokumentinhalt oder Platzhalter prüfen.';
  if(!problem&&d.orderContext&&JSON.stringify(normalizeContext(d.orderContext))!==JSON.stringify(orderContext(report,vehicle)))problem='Auftragsstand betrifft andere Akten- oder Fahrzeugdaten. Bitte separat prüfen.';
  if(!problem&&d.orderSignature&&(trim(d.recipient)!==trim(report.claimant)||trim(d.address)!==trim(report.claimantAddress)))problem='Unterzeichneter Testauftrag enthält abweichende Auftraggeberdaten. Bitte separat prüfen.';
  append({key:'doc:'+d.id,kind:'document',label:d.title+(d.orderSignature?' · mit Testunterschrift':''),recipient:trim(d.recipient),date:trim(d.date),signed:!!d.orderSignature,problem,record:d});
 }
 for(const i of office?.invoices||[]){
  if(!i?.id||i.reportId!==report.id)continue;
  let problem='';
  if(trim(i.caseNumber)&&trim(i.caseNumber)!==trim(report.title))problem='Rechnung trägt ein abweichendes Aktenzeichen.';
  else if(!trim(i.number)||!trim(i.recipient)||!i.issuer||!Array.isArray(i.items)||!Number.isSafeInteger(i.gross)||i.gross<=0)problem='Rechnungsdaten sind unvollständig.';
  append({key:'invoice:'+i.id,kind:'invoice',label:'Testrechnung '+trim(i.number),recipient:trim(i.recipient),date:trim(i.issueDate),signed:false,problem,record:i});
 }
 return entries;
}
function preparePacket(report,vehicle,office,letter,keys=[]){
 const problem=coverProblem(report,letter,office?.profile);if(problem)throw Error(problem);
 if(!vehicle||vehicle.id!==report.vehicleId)throw Error('Zugeordnetes Fahrzeug fehlt.');
 const checks=reviewDetails(report,vehicle);
 const blocking=checks.filter(c=>c.severity==='blocking');if(blocking.length)throw Error('Gutachten noch unvollständig: '+blocking[0].message);
 if(!Array.isArray(keys)||new Set(keys).size!==keys.length||keys.length>MAX_EXTRAS)throw Error('Dokumentauswahl prüfen.');
 const candidates=packetCandidates(report,vehicle,office);
 const entries=keys.map(key=>{
  const candidate=candidates.find(c=>c.key===key);if(!candidate)throw Error('Ausgewähltes Dokument gehört nicht zu diesem Vorgang oder ist nicht mehr vorhanden.');
  if(candidate.problem)throw Error(candidate.label+': '+candidate.problem);
  return candidate;
 });
 return {report,vehicle,letter:{...letter,recipient:trim(letter.recipient),address:trim(letter.address),subject:trim(letter.subject),text:trim(letter.text)},issuer:{...office.profile},entries,
  manifest:['Gutachtenentwurf einschließlich Fotodokumentation',...entries.map(c=>c.label)],hints:checks.filter(c=>c.severity==='hint')};
}
function htmlPart(html){
 const match=String(html).match(/<body>([\s\S]*)<\/body>/i);
 if(!match)throw Error('PDF-Inhalt konnte nicht zusammengestellt werden.');
 return match[1];
}
function packetHtml(plan,pictures=[],generatedAt=''){
 const r=plan.report,v=plan.vehicle,letter=plan.letter,issuer=plan.issuer;
 // Generated report and office HTML are already escaped; only their body
 // fragments are reused. The single document uses consistent print styles.
 const report=reportHtml(r,v,pictures,generatedAt);
 const css=report.match(/<style>([\s\S]*?)<\/style>/i)?.[1];if(!css)throw Error('PDF-Stil fehlt.');
 const cover='<header><div class="brand">Automotive<span>Xperts</span></div><h1>Anschreiben Versicherung – Entwurf</h1></header><div class="draft">TESTDATEN · DOKUMENTENPAKET · NICHT ZUM VERSAND IM ECHTBETRIEB</div>'+
  '<p><b>'+esc(issuer.name)+'</b><br>'+newline(issuer.address)+(issuer.email?'<br>'+esc(issuer.email):'')+'</p>'+
  '<p>'+esc(letter.recipient)+'<br>'+newline(letter.address)+'</p><p>Datum: '+esc(letter.date)+'</p>'+
  '<h2>'+esc(letter.subject)+'</h2><p>Aktenzeichen: '+esc(r.title)+'<br>Schadennummer: '+esc(r.claimNumber||'Nicht erfasst')+'<br>Auftraggeber: '+esc(r.claimant)+'<br>Fahrzeug: '+esc(vehicleName(v))+'</p>'+
  '<p class="ax-cover-text">'+newline(letter.text)+'</p><h2>Enthaltene Testunterlagen</h2><ol>'+plan.manifest.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol><p class="foot">Keine externen Original-Kalkulationen, Restwertangebote oder sonstigen Dateien automatisch enthalten. Testpaket vor jeder Freigabe prüfen.</p>';
 const extras=plan.entries.map(c=>{
  const html=c.kind==='invoice'?invoiceHtml(c.record):extraHtml(c.record,c.record.issuer||issuer);
  return '<div class="ax-bundle-page ax-office">'+htmlPart(html)+'</div>';
 }).join('');
 const styles=css+'\n.ax-bundle-page{page-break-before:always}.ax-cover-text{line-height:1.55;overflow-wrap:anywhere}.ax-office{font-size:11pt;line-height:1.5}.ax-office .warn{border:1px solid #bd7500;color:#754800;padding:8pt}.ax-office table{width:100%;border-collapse:collapse;margin:15pt 0;table-layout:fixed}.ax-office td,.ax-office th{padding:7pt 5pt;border-bottom:1px solid #ccc;text-align:left;overflow-wrap:anywhere}.ax-office td:last-child,.ax-office th:last-child{text-align:right}.ax-office tr{page-break-inside:avoid}.ax-office .sum{font-weight:bold;font-size:13pt}.ax-office .muted{color:#465865}li{margin:4pt 0}';
 return '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>'+styles+'</style></head><body>'+cover+'<div class="ax-bundle-page">'+htmlPart(report)+'</div>'+extras+'</body></html>';
}
module.exports={MAX_EXTRAS,prepareCoverLetter,coverLetterDraft,savePacketLetter,coverProblem,packetCandidates,preparePacket,packetHtml};
