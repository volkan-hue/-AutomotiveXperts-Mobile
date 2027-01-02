const {parseGermanDate,formatGermanDate}=require('./reportDates');
const {isReviewed,reviewDetails}=require('./reportWorkflow');
const {outstanding,status}=require('./officeLedger');
const CONTACT_KEYS=['claimant','claimantAddress','phone','email'];
const INSURANCE_FIELDS=[
 {key:'insurer',label:'Versicherung'},
 {key:'claimNumber',label:'Schadennummer'},
 {key:'incidentDate',label:'Schadendatum'},
];
const clean=v=>String(v??'').trim();
const fold=v=>clean(v).toLocaleLowerCase('de');
function contactPatch(source){
 if(!clean(source?.claimant))throw Error('Auftraggebername fehlt.');
 return Object.fromEntries(CONTACT_KEYS.map(key=>[key,clean(source[key])]));
}
function contactMatches(reports,currentId,query){
 const q=fold(query);if(q.length<2)return [];
 return reports.filter(r=>r.id!==currentId&&clean(r.claimant)&&[r.title,...CONTACT_KEYS.map(k=>r[k])].some(v=>fold(v).includes(q))).slice(0,12);
}
function insuranceValue(key,raw){
 const value=clean(raw);
 if(!value)return '';
 if(key==='incidentDate'){
  const date=parseGermanDate(value.replace(/[-/]/g,'.'));
  return date?formatGermanDate(date):'';
 }
 if(key==='claimNumber')return /^[\p{L}\d][\p{L}\d ./_-]{2,59}$/u.test(value)&&/\d/.test(value)?value:'';
 if(key==='insurer')return value.length<=120&&/\p{L}/u.test(value)&&!/[\r\n]/.test(value)?value:'';
 return '';
}
// Extract only explicitly labelled same-line fields. A policy number,
// letter date, sender address or a guessed insurer is never imported.
function insuranceRecognition(input){
 const text=Array.isArray(input)?input.map(x=>typeof x==='string'?x:x?.text||'').join('\n'):String(input??'');
 const candidates=Object.fromEntries(INSURANCE_FIELDS.map(f=>[f.key,new Set()]));
 const labels=[
  ['insurer',/^(?:Versicherung|Versicherer|Versicherungsgesellschaft)\s*[:=]\s*(.+)$/i],
  ['claimNumber',/^(?:Schadennummer|Schaden[- ]?Nr\.?|Schadensnummer|Schadens[- ]?Nr\.?)\s*[:=]\s*(.+)$/i],
  ['incidentDate',/^(?:Schadendatum|Schadenstag|Schadentag|Unfalldatum)\s*[:=]\s*(.+)$/i],
 ];
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim();for(const [key,re] of labels){
   const match=line.match(re);if(!match)continue;
   const val=insuranceValue(key,match[1]);if(val)candidates[key].add(val);
  }
 }
 const suggestions={},conflicts={};
 for(const {key} of INSURANCE_FIELDS){
  const values=[...candidates[key]];
  if(values.length===1)suggestions[key]=values[0];
  else if(values.length>1)conflicts[key]=values;
 }
 return {suggestions,conflicts};
}
function insurancePatch(values){
 const patch={};
 for(const {key,label} of INSURANCE_FIELDS){
  const raw=clean(values?.[key]);if(!raw)continue;
  const value=insuranceValue(key,raw);if(!value)throw Error(label+': Wert prüfen oder leer lassen.');
  patch[key]=value;
 }
 return patch;
}
function nextReportStep(report,vehicle){
 if(isReviewed(report))return 4;
 return reviewDetails(report,vehicle).find(x=>x.severity==='blocking')?.step??4;
}
function scheduleOverview(reports,now=new Date()){
 const today=parseGermanDate(formatGermanDate(now));
 const tasks=[];
 for(const report of reports){
  for(const [key,kind,note] of [['plannedInspectionDate','Besichtigung',report.plannedInspectionNote],['followUpDate','Wiedervorlage',report.followUpNote]]){
   const date=parseGermanDate(report[key]);if(!date)continue;
   tasks.push({id:report.id+':'+key,reportId:report.id,kind,date:formatGermanDate(date),timestamp:date.getTime(),due:date<=today,isToday:+date===+today,note:clean(note),title:report.title||'Gutachten',claimant:clean(report.claimant)});
  }
 }
 tasks.sort((a,b)=>a.timestamp-b.timestamp||a.id.localeCompare(b.id));
 return {today:tasks.filter(t=>t.isToday&&t.kind==='Besichtigung').length,due:tasks.filter(t=>t.due&&t.kind==='Wiedervorlage').length,tasks};
}
function invoiceOverview(office,now=new Date()){
 if(office?.version!==1||!Array.isArray(office.invoices))throw Error('Bürodaten konnten nicht gelesen werden.');
 let balance=0,overdue=0,open=0;
 for(const i of office.invoices){
  if(!Number.isSafeInteger(i.gross)||i.gross<0||!Array.isArray(i.payments)||i.payments.some(p=>!Number.isSafeInteger(p.amount)||p.amount<0)||!parseGermanDate(i.dueDate))throw Error('Unvollständige Rechnungsdaten.');
  const rest=outstanding(i);
  if(!Number.isSafeInteger(rest)||rest<0)throw Error('Rechnungssaldo prüfen.');
  balance+=rest;if(!Number.isSafeInteger(balance))throw Error('Rechnungssaldo zu hoch.');
  if(rest>0){open++;if(status(i,formatGermanDate(now))==='Überfällig')overdue++;}
 }
 return {balance,overdue,open};
}
module.exports={CONTACT_KEYS,INSURANCE_FIELDS,contactPatch,contactMatches,insuranceRecognition,insurancePatch,nextReportStep,scheduleOverview,invoiceOverview};
