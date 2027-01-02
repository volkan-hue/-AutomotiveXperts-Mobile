// Local, deterministic assistance for explicitly described current observations.
// Syntax is deliberately narrow; unrecognized wording must be reviewed manually.
const {ZONES}=require('./damageZones');
const {DAMAGE_KINDS,applyFinding,findingValidation}=require('./reportContent');
const MAX_LINES=20;
const MAX_LINE_LENGTH=300;
const MAX_TEXT_LENGTH=MAX_LINES*(MAX_LINE_LENGTH+1);
const normalize=text=>String(text??'').normalize('NFC').trim().toLocaleLowerCase('de-DE').replace(/ß/g,'ss').replace(/\s+/g,' ');
const aliases=(items,extra)=>new Map(items.flatMap(item=>[item.label,...(extra[item.id]||[])].map(label=>[normalize(label),item.id])));
const zoneAliases=aliases(ZONES,{
 'front-bumper':['Stoßstange vorne','Frontstoßfänger','Vorderer Stoßfänger'],
 'rear-bumper':['Stoßstange hinten','Heckstoßfänger','Hinterer Stoßfänger'],
 'door-fl':['Linke Vordertür','Tür links vorne'],
 'door-fr':['Rechte Vordertür','Tür rechts vorne'],
 'door-rl':['Linke Hintertür','Tür links hinten'],
 'door-rr':['Rechte Hintertür','Tür rechts hinten'],
 'fender-fl':['Kotflügel links vorne'],
 'fender-fr':['Kotflügel rechts vorne'],
 'trunk':['Heckklappe','Kofferraumklappe'],
});
const kindAliases=aliases(DAMAGE_KINDS.filter(k=>k.id!=='other'),{
 dent:['Beule'],crack:['Riss','Bruch'],
 paint:['Lackschaden','Lackabplatzer'],
});
const uncertainNote=/\b(?:alt(?:er|e|es|en|em)?|alt[- ]?sch(?:aden|äden)|vor[- ]?sch(?:aden|äden)|früher(?:e|er|en)?|bereits repariert|kein(?:e|en|er|es|em)?|nicht|unbekannt|vermutlich|eventuell|möglicherweise|verdacht|unklar)\b/i;
const signature=f=>JSON.stringify([f.zoneId,f.kind,normalize(f.note)]);

function parseLine(raw){
 if(raw.length>MAX_LINE_LENGTH)return {error:'Zeile zu lang. Bitte kürzen oder manuell erfassen.'};
 // Split only the first two delimiters; all remaining text belongs to the original note.
 const match=raw.match(/^([^,:;]+)[,:;]([^,:;]+)(?:[,:;]([\s\S]*))?$/);
 if(!match)return {error:'Bitte zuerst Bereich, dann Befundart angeben (durch Komma, Doppelpunkt oder Semikolon getrennt).'};
 const zoneId=zoneAliases.get(normalize(match[1]));
 const kind=kindAliases.get(normalize(match[2]).replace(/\.$/,''));
 if(!zoneId)return {error:'Fahrzeugbereich nicht eindeutig erkannt. Bitte genauer benennen oder manuell erfassen.'};
 if(!kind)return {error:'Befundart nicht eindeutig erkannt. Keine Vermutung oder Verneinung übernehmen.'};
 const note=(match[3]||'').trim();
 if(uncertainNote.test(note))return {error:'Mögliche Verneinung, Unsicherheit oder Alt-/Vorschaden: bitte gesondert manuell dokumentieren.'};
 const form={zoneId,otherLocation:'',kind,note};
 const error=findingValidation(form);
 return error?{error}:{form};
}

function prepareDictatedFindings(raw,report={}){
 const text=String(raw??'');
 if(text.length>MAX_TEXT_LENGTH)return {rows:[],error:'Diktat zu lang. Bitte in kürzere Abschnitte teilen.'};
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>MAX_LINES)return {rows:[],error:'Höchstens '+MAX_LINES+' Befunde pro Diktat. Bitte aufteilen.'};
 if(!lines.length)return {rows:[],error:'Bitte zuerst mindestens einen Befund diktieren oder eingeben.'};
 const seen=new Set((Array.isArray(report.damageFindings)?report.damageFindings:[]).filter(f=>!findingValidation(f)).map(signature));
 const rows=lines.map((raw,index)=>{
  const parsed=parseLine(raw);
  if(!parsed.form)return {index,raw,error:parsed.error};
  const key=signature(parsed.form);
  if(seen.has(key))return {index,raw,error:'Gleichlautender Befund bereits vorhanden oder vorgeschlagen. Bitte Lage genauer angeben.'};
  seen.add(key);
  return {index,raw,form:parsed.form,error:''};
 });
 return {rows,error:''};
}

// Re-validate against the current report before applying any selected candidate.
// Use the existing finding flow for map marking, PDF narrative and autosave.
function appendDictatedFindings(report,raw,indices,makeId){
 const {rows,error}=prepareDictatedFindings(raw,report);
 if(error)throw Error(error);
 if(!Array.isArray(indices)||!indices.length||new Set(indices).size!==indices.length)throw Error('Bitte gültige Befundvorschläge auswählen.');
 const selected=new Set(indices);
 const chosen=rows.filter(r=>selected.has(r.index));
 if(chosen.length!==selected.size||chosen.some(r=>!r.form||r.error))throw Error('Die Auswahl enthält nicht übernehmbare Befunde. Bitte erneut prüfen.');
 let current={...report};
 const ids=new Set((Array.isArray(report.damageFindings)?report.damageFindings:[]).map(f=>String(f?.id??'').trim()));
 for(const row of chosen){
  const id=String(makeId()??'').trim();
  if(!id||ids.has(id))throw Error('Befund-ID nicht eindeutig. Bitte erneut versuchen.');
  ids.add(id);
  current={...current,...applyFinding(current,row.form,id)};
 }
 return {damageFindings:current.damageFindings,damageZones:current.damageZones};
}
module.exports={MAX_LINES,MAX_TEXT_LENGTH,prepareDictatedFindings,appendDictatedFindings};
