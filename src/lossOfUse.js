// Local, user-authorized loss-of-use rates. No publisher data bundled.
const PERIODS=[
 {id:'repair',label:'Reparaturzeit'},
 {id:'replacement',label:'Wiederbeschaffungszeit'},
 {id:'other',label:'Anderer geprüfter Zeitraum'},
];
const text=v=>String(v??'').trim();
const groupCode=v=>text(v).toUpperCase();
function rateCents(raw){
 const s=text(raw);
 if(!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(s))throw Error('Tagessatz als positiven Eurobetrag mit höchstens zwei Nachkommastellen eingeben (ohne Tausendertrennzeichen).');
 const [whole,fraction='']=s.replace(',','.').split('.');
 const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(cents)||cents<=0)throw Error('Tagessatz muss größer als 0 sein.');
 return cents;
}
function parseRateRows(raw){
 const lines=text(raw).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length||lines.length>200)throw Error('Bitte 1 bis 200 Tabellenzeilen eingeben.');
 const used=new Set();
 return lines.map((line,i)=>{
  const cells=line.split(';').map(text);
  if(cells.length!==2)throw Error('Zeile '+(i+1)+': Format Gruppe;Tagessatz.');
  const group=groupCode(cells[0]);
  if(!/^[A-Z0-9][A-Z0-9 ._-]{0,15}$/.test(group))throw Error('Zeile '+(i+1)+': Ungültige Gruppe.');
  if(used.has(group))throw Error('Zeile '+(i+1)+': Gruppe '+group+' doppelt.');
  used.add(group);
  try{return {group,cents:rateCents(cells[1])};}
  catch(e){throw Error('Zeile '+(i+1)+': '+e.message);}
 });
}
function metadata(form){
 const source=text(form.source),version=text(form.version),permission=text(form.permission),rights=form.rights;
 if(!source||source.length>150||!version||version.length>100)throw Error('Quelle und genauer Tabellenstand sind erforderlich.');
 if(!['own','licensed'].includes(rights))throw Error('Eigene oder ausdrücklich autorisierte Tabelle auswählen.');
 if(rights==='licensed'&&(!permission||permission.length>250))throw Error('Nachweis der Software-Nutzungsfreigabe angeben.');
 return {source,version,rights,permission:rights==='licensed'?permission:''};
}
function tableIdentity(table){return JSON.stringify([table.source,table.version].map(v=>text(v).toLocaleLowerCase('de')));}
function parseVehicleRows(raw,rows){
 const lines=text(raw).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>25000)throw Error('Maximal 25.000 Fahrzeugzuordnungen pro Tabellenstand.');
 const groups=new Set(rows.map(r=>r.group)),used=new Set();
 return lines.map((line,i)=>{
  const cells=line.split(';').map(text);
  const [hsn,tsnRaw,groupRaw]=cells,tsn=groupCode(tsnRaw),group=groupCode(groupRaw);
  if(cells.length!==3||!validHsn(hsn)||!validTsn(tsn)||!groups.has(group))throw Error('Fahrzeugzeile '+(i+1)+': HSN;TSN;bekannte Gruppe erforderlich.');
  const key=hsn+'/'+tsn;
  if(used.has(key))throw Error('Fahrzeugzeile '+(i+1)+': Fahrzeugschlüssel '+key+' doppelt.');
  used.add(key);return {hsn,tsn,group};
 });
}
const validHsn=v=>typeof v==='string'&&/^\d{4}$/.test(v)&&v!=='0000';
const validTsn=v=>typeof v==='string'&&/^[A-Z0-9]{3,8}$/.test(v)&&!/^0+$/.test(v);
function createRateTable(form){
 const info=metadata(form),rows=parseRateRows(form.rowsText);
 return {...info,id:tableIdentity(info),rows,vehicles:parseVehicleRows(form.vehicleRowsText,rows)};
}
function validateTable(table){
 const info=metadata(table||{});
 if(table.id!==tableIdentity(info)||!Array.isArray(table.rows)||!table.rows.length||table.rows.length>200)throw Error('Tabellendaten sind ungültig.');
 const groups=new Set();
 for(const row of table.rows){
  if(typeof row?.group!=='string'||row.group!==groupCode(row.group)||!/^[A-Z0-9][A-Z0-9 ._-]{0,15}$/.test(row.group)||groups.has(row.group)||!Number.isSafeInteger(row.cents)||row.cents<=0||row.cents>9999999999)throw Error('Tabellenzeilen sind ungültig.');
  groups.add(row.group);
 }
 const vehicleRows=table.vehicles??[];
 if(!Array.isArray(vehicleRows)||vehicleRows.length>25000)throw Error('Fahrzeugzuordnungen sind ungültig.');
 const keys=new Set();
 for(const v of vehicleRows){
  const key=v?.hsn+'/'+v?.tsn;
  if(!validHsn(v?.hsn)||!validTsn(v?.tsn)||!groups.has(v.group)||keys.has(key))throw Error('Fahrzeugzuordnungen sind ungültig.');
  keys.add(key);
 }
 return table;
}
function suggestGroup(table,vehicle){
 if(!vehicle)return null;
 validateTable(table);
 const hsn=text(vehicle.hsn),short=groupCode(vehicle.tsn),full=groupCode(vehicle.tsnFull);
 if(!validHsn(hsn)||(!validTsn(short)&&!validTsn(full)))return null;
 if(validTsn(short)&&validTsn(full)&&!full.startsWith(short))return null;
 const matches=(table.vehicles||[]).filter(v=>v.hsn===hsn&&((validTsn(short)&&v.tsn===short)||(validTsn(full)&&v.tsn===full)));
 const groups=[...new Set(matches.map(v=>v.group))];
 return groups.length===1?{group:groups[0],keys:matches.map(v=>v.hsn+'/'+v.tsn)}:null;
}
const vehicleIdentity=v=>JSON.stringify(['hsn','tsn','tsnFull','make','model','vin','firstRegistration'].map(k=>text(v?.[k]).toUpperCase()));
function addRateTable(tables,form){
 if(!Array.isArray(tables))throw Error('Tabellenbestand konnte nicht gelesen werden.');
 const next=createRateTable(form);
 if(tables.some(t=>t.id===next.id))throw Error('Diese Quelle und dieser Tabellenstand sind bereits gespeichert. Für Korrekturen eine neue Revision angeben.');
 return [next,...tables];
}
function readRateTables(raw){
 if(raw==null)return [];
 const parsed=JSON.parse(raw);
 if(!Array.isArray(parsed)||new Set(parsed.map(t=>t?.id)).size!==parsed.length)throw Error('Gespeicherte Tabellen sind ungültig.');
 return parsed.map(validateTable);
}
function pickRate(table,group,vehicle){
 if(!text(vehicle?.id))throw Error('Zuerst ein Fahrzeug zuordnen.');
 validateTable(table);
 const row=table.rows.find(r=>r.group===groupCode(group));
 if(!row)throw Error('Gruppe fehlt in der gewählten Tabelle.');
 // Copy the exact lookup result into the report; later table changes do not revise old reports.
 return {source:table.source,version:table.version,rights:table.rights,permission:table.permission,group:row.group,cents:row.cents,vehicleId:text(vehicle.id),vehicleIdentity:vehicleIdentity(vehicle)};
}
function dayCount(raw){
 const s=text(raw);
 if(!/^\d{1,5}$/.test(s)||Number(s)<0)throw Error('Ausfalltage als ganze, nicht negative Zahl angeben.');
 return Number(s);
}
function formatEuro(cents){
 if(!Number.isSafeInteger(cents)||cents<0)return '';
 return (Math.floor(cents/100)+','+String(cents%100).padStart(2,'0'))+' €';
}
const active=report=>!!report?.lossOfUseRate||!!text(report?.lossOfUseDays)||!!text(report?.lossOfUsePeriod)||!!text(report?.lossOfUseNote);
function lossOfUseResult(report,vehicle){
 if(!active(report))return {active:false,totalCents:null,problem:''};
 const fail=problem=>({active:true,totalCents:null,problem});
 const rate=report.lossOfUseRate;
 if(!rate)return fail('Geprüften Tagessatz aus einer berechtigten Tabelle übernehmen.');
 try{metadata(rate);}catch(e){return fail(e.message);}
 if(typeof rate.group!=='string'||! /^[A-Z0-9][A-Z0-9 ._-]{0,15}$/.test(rate.group)||!Number.isSafeInteger(rate.cents)||rate.cents<=0||rate.cents>9999999999)return fail('Gespeicherter Tagessatz ist ungültig.');
 if(!text(report.vehicleId)||rate.vehicleId!==report.vehicleId||vehicle?.id!==report.vehicleId||rate.vehicleIdentity!==vehicleIdentity(vehicle))return fail('Fahrzeugdaten oder Zuordnung geändert. Gruppe und Tagessatz für das aktuelle Fahrzeug erneut prüfen.');
 if(!text(report.lossOfUseDays))return {active:true,totalCents:null,pending:true,problem:'',rate};
 if(!PERIODS.some(p=>p.id===report.lossOfUsePeriod))return fail('Art des geprüften Ausfallzeitraums auswählen.');
 if(report.lossOfUsePeriod==='other'&&!text(report.lossOfUseNote))return fail('Anderen Zeitraum begründen.');
 let days;try{days=dayCount(report.lossOfUseDays);}catch(e){return fail(e.message);}
 const totalCents=days*rate.cents;
 if(!Number.isSafeInteger(totalCents))return fail('Betrag liegt außerhalb des sicheren Berechnungsbereichs.');
 return {active:true,totalCents,days,problem:'',rate};
}
function lossOfUsePdfRows(report,vehicle){
 const result=lossOfUseResult(report,vehicle);
 if(!result.active)return [];
 const r=report.lossOfUseRate;
 const fields=[
  [result.problem?'Gespeicherte Gruppe (erneut prüfen)':'Geprüfte Nutzungsausfallgruppe',r?.group],
  [result.problem?'Gespeicherter Tagessatz (Prüfung offen)':'Tagessatz',formatEuro(r?.cents)],
  ['Tabellenquelle / Stand',r?[r.source,r.version].filter(Boolean).join(' · '):''],
  ['Ausfallzeitraum',PERIODS.find(p=>p.id===report.lossOfUsePeriod)?.label],
  ['Geprüfte Ausfalltage (Kalendertage)',text(report.lossOfUseDays)],
  ['Berechneter Nutzungsausfall (Entwurf)',result.problem?'Nicht berechnet – '+result.problem:result.pending?'Gesamtbetrag offen – Ausfalltage nicht erfasst':formatEuro(result.totalCents)],
 ];
 if(text(report.lossOfUseNote))fields.push(['Begründung / Hinweise',report.lossOfUseNote]);
 fields.push(['Einordnung','Rechnerischer Entwurf; keine automatische Anspruchs-, Haftungs- oder Mietwagenprüfung.']);
 return fields;
}
module.exports={PERIODS,rateCents,parseRateRows,parseVehicleRows,suggestGroup,createRateTable,addRateTable,readRateTables,pickRate,dayCount,formatEuro,lossOfUseResult,lossOfUsePdfRows};
