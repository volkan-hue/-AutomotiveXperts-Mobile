// Findings and text blocks contain only details explicitly entered or selected
// by the app user. No image inference, causal assignment or repair diagnosis.
const {ZONES}=require('./damageZones');
const DAMAGE_KINDS=[
 {id:'scratch',label:'Kratzer'},
 {id:'dent',label:'Delle'},
 {id:'deformation',label:'Verformung'},
 {id:'crack',label:'Riss / Bruch'},
 {id:'paint',label:'Lackbeschädigung'},
 {id:'functional',label:'Funktionsauffälligkeit'},
 {id:'other',label:'Sonstiger Befund'},
];
const TEXT_FIELDS=[
 {key:'condition',label:'Fahrzeugzustand',phrases:['Fahrzeugzustand im Rahmen einer Sichtprüfung erfasst.','Verschmutzungen erschweren die Beurteilung einzelner Bereiche.']},
 {key:'oldDamage',label:'Altschäden',phrases:['Vorhandene unreparierte Schäden sind gesondert dokumentiert.','Eine abschließende Abgrenzung erfordert weitere Prüfung.']},
 {key:'priorDamage',label:'Vorschäden',phrases:['Hinweise auf frühere Reparaturen sind gesondert dokumentiert.','Angaben zu früheren Schäden liegen nicht vor.']},
 {key:'inspectionLimits',label:'Besichtigungsumfang / Einschränkungen',phrases:['Die Besichtigung erfolgte als Sichtprüfung ohne Demontage.','Nicht zugängliche Bereiche konnten im Rahmen der Besichtigung nicht beurteilt werden.','Eine abschließende Beurteilung setzt weitere Untersuchungen voraus.']},
 {key:'repairNotes',label:'Reparaturweg / weitere Prüfungen',phrases:['Der Reparaturweg ist anhand der Herstellervorgaben und des tatsächlichen Befunds zu prüfen.','Bei Freilegung festgestellte weitere Befunde sind gesondert zu dokumentieren.']},
 {key:'assessment',label:'Fachliche Zusammenfassung',phrases:['Die fachliche Bewertung erfolgt auf Grundlage der dokumentierten Befunde und geprüften Kalkulationsdaten.','Die Zuordnung einzelner Befunde zum Ereignis ist gesondert zu bewerten.']},
];
const trimmed=value=>String(value??'').trim();
const findZone=id=>ZONES.find(z=>z.id===id);
const findKind=id=>DAMAGE_KINDS.find(k=>k.id===id);
const findingLocation=f=>f?.zoneId==='other'?trimmed(f.otherLocation):findZone(f?.zoneId)?.label||'';
function findingValidation(f){
 if(!f||(!findZone(f.zoneId)&&f.zoneId!=='other'))return 'Bitte einen Fahrzeugbereich auswählen.';
 if(!findingLocation(f))return 'Bitte den sonstigen Fahrzeugbereich bezeichnen.';
 if(!findKind(f.kind))return 'Bitte die beobachtete Befundart auswählen.';
 if(f.kind==='other'&&!trimmed(f.note))return 'Sonstigen Befund bitte beschreiben.';
 return '';
}
function applyFinding(report,form,id){
 const existing=Array.isArray(report?.damageFindings)?report.damageFindings:[];
 const key=trimmed(id);
 if(!key)throw Error('Befund-ID fehlt.');
 const finding={id:key,zoneId:form.zoneId,otherLocation:form.zoneId==='other'?trimmed(form.otherLocation):'',kind:form.kind,note:trimmed(form.note)};
 const error=findingValidation(finding);if(error)throw Error(error);
 const zones=Array.isArray(report?.damageZones)?report.damageZones:[];
 const next=existing.some(f=>f?.id===key)?existing.map(f=>f?.id===key?finding:f):[...existing,finding];
 return {damageFindings:next,damageZones:findZone(finding.zoneId)&&!zones.includes(finding.zoneId)?[...zones,finding.zoneId]:[...zones]};
}
function removeFinding(report,id){
 return {damageFindings:(Array.isArray(report?.damageFindings)?report.damageFindings:[]).filter(f=>f?.id!==id)};
}
function validFindings(report){
 return (Array.isArray(report?.damageFindings)?report.damageFindings:[]).filter(f=>!findingValidation(f));
}
function findingDescription(f){
 if(findingValidation(f))return '';
 const kind=findKind(f.kind).label;
 return findingLocation(f)+' – '+kind+(trimmed(f.note)?': '+trimmed(f.note):'');
}
function damageNarrative(report){
 const descriptions=validFindings(report).map(findingDescription);
 if(!descriptions.length)return '';
 // Keep a structured, automatically synchronized text block.
 // Do not infer damage from map markers alone or copy old/prior damage.
 return descriptions.map(text=>'• '+text).join('\n');
}
function appendSnippet(field,current,phrase){
 const valid=TEXT_FIELDS.find(f=>f.key===field)?.phrases.includes(phrase);
 if(!valid)throw Error('Unbekannter Textbaustein für dieses Feld.');
 const existing=String(current??'');
 if(existing.split('\n').some(line=>line.trim()===phrase))return existing;
 return existing.trimEnd()+(existing.trim()?'\n':'')+phrase;
}
module.exports={DAMAGE_KINDS,TEXT_FIELDS,findingLocation,findingValidation,applyFinding,removeFinding,validFindings,findingDescription,damageNarrative,appendSnippet};
