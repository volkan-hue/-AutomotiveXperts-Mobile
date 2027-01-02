const {parseGermanDate}=require('./reportDates');
const {zoneLabels}=require('./damageZones');
const {validFindings,findingValidation}=require('./reportContent');
const {PHOTO_CATEGORIES,getCategory}=require('./photoCategories');
const {photoLinkInfo,linkedPhotoNumbers}=require('./photoLinks');
const {emptyOpponent}=require('./reportParties');
const {lossOfUseResult}=require('./lossOfUse');
const STEPS = [
  { id: 'case', title: 'Auftrag', short: 'Auftrag' },
  { id: 'vehicle', title: 'Fahrzeug', short: 'Fahrzeug' },
  { id: 'damage', title: 'Besichtigung & Schaden', short: 'Schaden' },
  { id: 'photos', title: 'Fotodokumentation', short: 'Fotos' },
  { id: 'review', title: 'Übersicht & Prüfung', short: 'Prüfung' },
];
const TYPES = ['Schadengutachten', 'Wertgutachten', 'Beweissicherung', 'Sonstiges'];
const DRAFT_FIELDS = {
  title: '', type: TYPES[0], vehicleId: '', claimant: '', claimantAddress: '', phone: '', email: '',
  insurer: '', claimNumber: '', incidentDate: '', incidentPlace: '',
  incidentDescription: '', inspectionDate: '', inspectionPlace: '',
  plannedInspectionDate:'',plannedInspectionNote:'',followUpDate:'',followUpNote:'',
  condition: '', damage: '', oldDamage: '', priorDamage: '', notes: '',
  repairCost: '', replacementValue: '', residualValue: '', depreciation: '',
  lossOfUseRate:null,lossOfUseDays:'',lossOfUsePeriod:'',lossOfUseNote:'',
  billingMode:'',billingBasis:'',billingTravelKm:'',billingWritingPages:'',billingCopyPages:'',billingSecondPhotoCount:'',billingAxleAlignment:'',billingBodyMeasurement:'',billingDiagnostics:'',billingExternalCost:'',
  inspectionLimits:'',repairNotes:'',assessment:'',status: 'Entwurf', photos: [], damageZones: [], damageFindings: [],
};
const filled = value => String(value ?? '').trim().length > 0;
function normalizeFindingRecords(raw){
 if(!Array.isArray(raw))return [];
 const used=new Set();
 return raw.map((entry,i)=>{
  const record=entry&&typeof entry==='object'?{...entry}:{};
  const proposed=String(record.id??'').trim();
  let id=proposed&&!used.has(proposed)?proposed:'unvollstaendig-'+i;
  while(used.has(id))id+='-x';
  used.add(id);return {...record,id};
 });
}
const draft = entry => ({
  ...DRAFT_FIELDS, ...emptyOpponent(), opponentHolderScanSurname:'', opponentHolderScanGiven:'', ...entry,
  photos: Array.isArray(entry?.photos) ? entry.photos : [],
  damageZones: Array.isArray(entry?.damageZones) ? entry.damageZones : [],
  damageFindings: normalizeFindingRecords(entry?.damageFindings),
});
const isReviewed = report => report.status === 'Zur Prüfung';
const vehicleName = v => v ? [v.make, v.model, v.plate].filter(Boolean).join(' · ') || v.vin || 'Fahrzeug' : 'Ohne Fahrzeug';
function progress(report, vehicle) {
  // A progress indicator measures captured information, not expert approval.
  return [
    { ...STEPS[0], complete: filled(report.title) && filled(report.claimant) },
    { ...STEPS[1], complete: !!vehicle && (filled(vehicle.plate) || filled(vehicle.vin)) },
    { ...STEPS[2], complete: !!parseGermanDate(report.inspectionDate) && (filled(report.damage) || filled(report.condition) || zoneLabels(report.damageZones).length > 0 || validFindings(report).length > 0) },
    { ...STEPS[3], complete: (report.photos?.length || 0) > 0 },
    { ...STEPS[4], complete: isReviewed(report) },
  ];
}
function reviewDetails(report, vehicle) {
 const result=[];
 const issue=(code,step,message)=>result.push({code,step,message,severity:'blocking'});
 const hint=(code,step,message)=>result.push({code,step,message,severity:'hint'});
 const inspection=parseGermanDate(report.inspectionDate),incident=parseGermanDate(report.incidentDate);
 const findings=Array.isArray(report.damageFindings)?report.damageFindings:[];
 if(!filled(report.title))issue('title',0,'Aktennummer / Bezeichnung fehlt.');
 if(!filled(report.claimant))issue('claimant',0,'Auftraggeber / Anspruchsteller fehlt.');
 if(!vehicle)issue('vehicle',1,'Kein Fahrzeug zugeordnet.');
 else if(!filled(vehicle.plate)&&!filled(vehicle.vin))issue('identity',1,'Kennzeichen oder FIN fehlt.');
 if(!inspection)issue('inspection-date',2,'Gültiges Besichtigungsdatum fehlt.');
 if(filled(report.incidentDate)&&!incident)issue('incident-date',0,'Schadendatum ist ungültig.');
 if(!filled(report.damage)&&!filled(report.condition)&&!zoneLabels(report.damageZones).length&&!validFindings(report).length)issue('damage',2,'Schaden oder Fahrzeugzustand fehlt.');
 if(!(report.photos?.length||0))issue('photos',3,'Keine Fotos im Gutachten erfasst.');
 if(findings.some(f=>!f?.id||findingValidation(f))||new Set(findings.map(f=>f?.id)).size!==findings.length)issue('invalid-findings',2,'Mindestens ein Befund ist unvollständig oder nicht eindeutig. Bitte prüfen.');
 if(incident&&inspection&&incident>inspection)hint('date-order',2,'Das Schadendatum liegt nach dem Besichtigungsdatum. Bitte Daten prüfen.');
 if(findings.some(f=>f?.zoneId!=='other'&&!report.damageZones?.includes(f?.zoneId)))hint('unmarked-findings',2,'Mindestens ein erfasster Befund ist nicht auf der Schadenskarte markiert.');
 if(report.type==='Schadengutachten'&&!filled(report.damage)&&!validFindings(report).length)hint('damage-detail',2,'Schadensart und Ausprägung sind noch nicht als Befund oder Freitext beschrieben.');
 const allPhotos=[...(report.photos||[]),...(vehicle?.photos||[])];
 const reportUnassigned=(report.photos||[]).filter(p=>!getCategory(p?.category)).length;
 const vehicleUnassigned=(vehicle?.photos||[]).filter(p=>!getCategory(p?.category)).length;
 if(reportUnassigned)hint('report-photo-category',3,reportUnassigned+' Gutachtenfoto(s) ohne zugeordnete Kategorie.');
 const currentPhotos=report.photos||[];
 const invalidLinks=currentPhotos.filter(p=>{const x=photoLinkInfo(p,report);return x.status==='invalid'||(x.status==='linked'&&x.unmarked);}).length;
 if(invalidLinks)hint('photo-links-review',3,invalidLinks+' Fotozuordnung(en) prüfen: Befund oder markierter Bereich fehlt.');
 const unlinkedDamage=currentPhotos.filter(p=>p?.category==='damage'&&photoLinkInfo(p,report).status==='none').length;
 if(unlinkedDamage)hint('damage-photo-unlinked',3,unlinkedDamage+' Schadenfoto(s) ohne Befund-/Bereichszuordnung. Bei Bedarf zuordnen.');
 const withoutPhotos=validFindings(report).filter(f=>!linkedPhotoNumbers(report,{kind:'finding',id:f.id}).length);
 if(withoutPhotos.length&&currentPhotos.some(p=>p?.category==='damage'))hint('findings-photo-coverage',3,withoutPhotos.length+' Einzelbefund(e) ohne direkt zugeordnetes Foto. Relevanz prüfen.');

 if(vehicleUnassigned)hint('vehicle-photo-category',1,vehicleUnassigned+' Fahrzeugfoto(s) ohne zugeordnete Kategorie.');
 if(report.type==='Schadengutachten'){
  const wanted=['front-center','front-left','front-right','rear-center','rear-left','rear-right','vin','mileage','damage'];
  if(filled(report.oldDamage))wanted.push('old-damage');
  if(filled(report.priorDamage))wanted.push('prior-damage');
  const absent=wanted.filter(id=>!allPhotos.some(p=>p?.category===id)).map(id=>PHOTO_CATEGORIES.find(c=>c.id===id).label);
  if(absent.length)hint('photo-coverage',3,'Noch nicht kategorisiert oder aufgenommen: '+absent.join(', ')+'. Relevanz beim konkreten Vorgang prüfen.');
  if(!filled(report.repairNotes))hint('repair-notes',2,'Reparaturweg / weitere Prüfungen noch nicht dokumentiert (falls relevant).');
 }
 const loss=lossOfUseResult(report,vehicle);
 if(loss.active&&loss.problem)issue('loss-of-use',4,'Nutzungsausfall: '+loss.problem);
 else if(loss.pending)hint('loss-of-use-days',4,'Nutzungsausfall: Tagessatz erfasst; Gesamtbetrag offen, weil keine geprüften Ausfalltage eingetragen sind.');
 if(!filled(report.assessment))hint('assessment',2,'Fachliche Zusammenfassung noch nicht erfasst.');
 return result;
}
function reviewIssues(report,vehicle){
 return reviewDetails(report,vehicle).filter(x=>x.severity==='blocking').map(x=>x.message);
}
function filterReports(reports, vehicles, query, filter = 'Alle') {
  const needle = String(query || '').trim().toLocaleLowerCase('de');
  return reports.filter(r => {
    if (filter === 'Zur Prüfung' && !isReviewed(r)) return false;
    if (filter === 'Entwürfe' && isReviewed(r)) return false;
    const v = vehicles.find(v => v.id === r.vehicleId);
    return [r.title, r.claimant, r.claimNumber, r.insurer, r.opponentDriverName, r.opponentHolderName, r.opponentPlate, r.opponentClaimNumber, r.type, v?.plate, v?.vin, v?.make, v?.model, v?.holderName, v?.holderFirstNames]
      .some(value => String(value || '').toLocaleLowerCase('de').includes(needle));
  });
}
module.exports = { STEPS, TYPES, draft, progress, reviewIssues, reviewDetails, filterReports, vehicleName, isReviewed };

