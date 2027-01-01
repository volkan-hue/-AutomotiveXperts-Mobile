const {parseGermanDate}=require('./reportDates');
const {zoneLabels}=require('./damageZones');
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
  condition: '', damage: '', oldDamage: '', priorDamage: '', notes: '',
  repairCost: '', replacementValue: '', residualValue: '', depreciation: '',
  billingMode:'',billingBasis:'',billingTravelKm:'',billingWritingPages:'',billingCopyPages:'',billingSecondPhotoCount:'',billingAxleAlignment:'',billingBodyMeasurement:'',billingDiagnostics:'',billingExternalCost:'',
  status: 'Entwurf', photos: [], damageZones: [],
};
const filled = value => String(value ?? '').trim().length > 0;
const draft = entry => ({
  ...DRAFT_FIELDS, ...entry,
  photos: Array.isArray(entry?.photos) ? entry.photos : [],
  damageZones: Array.isArray(entry?.damageZones) ? entry.damageZones : [],
});
const isReviewed = report => report.status === 'Zur Prüfung';
const vehicleName = v => v ? [v.make, v.model, v.plate].filter(Boolean).join(' · ') || v.vin || 'Fahrzeug' : 'Ohne Fahrzeug';
function progress(report, vehicle) {
  // A progress indicator measures captured information, not expert approval.
  return [
    { ...STEPS[0], complete: filled(report.title) && filled(report.claimant) },
    { ...STEPS[1], complete: !!vehicle && (filled(vehicle.plate) || filled(vehicle.vin)) },
    { ...STEPS[2], complete: !!parseGermanDate(report.inspectionDate) && (filled(report.damage) || filled(report.condition) || zoneLabels(report.damageZones).length > 0) },
    { ...STEPS[3], complete: (report.photos?.length || 0) > 0 },
    { ...STEPS[4], complete: isReviewed(report) },
  ];
}
function reviewIssues(report, vehicle) {
  const issues = [];
  if (!filled(report.title)) issues.push('Aktennummer / Bezeichnung fehlt.');
  if (!filled(report.claimant)) issues.push('Auftraggeber / Anspruchsteller fehlt.');
  if (!vehicle) issues.push('Kein Fahrzeug zugeordnet.');
  else if (!filled(vehicle.plate) && !filled(vehicle.vin)) issues.push('Kennzeichen oder FIN fehlt.');
  if (!parseGermanDate(report.inspectionDate)) issues.push('Gültiges Besichtigungsdatum fehlt.');
  if (filled(report.incidentDate) && !parseGermanDate(report.incidentDate)) issues.push('Schadendatum ist ungültig.');
  if (!filled(report.damage) && !filled(report.condition) && !zoneLabels(report.damageZones).length) issues.push('Schaden oder Fahrzeugzustand fehlt.');
  if (!(report.photos?.length || 0)) issues.push('Keine Fotos im Gutachten erfasst.');
  return issues;
}
function filterReports(reports, vehicles, query, filter = 'Alle') {
  const needle = String(query || '').trim().toLocaleLowerCase('de');
  return reports.filter(r => {
    if (filter === 'Zur Prüfung' && !isReviewed(r)) return false;
    if (filter === 'Entwürfe' && isReviewed(r)) return false;
    const v = vehicles.find(v => v.id === r.vehicleId);
    return [r.title, r.claimant, r.claimNumber, r.insurer, r.type, v?.plate, v?.vin, v?.make, v?.model, v?.holderName, v?.holderFirstNames]
      .some(value => String(value || '').toLocaleLowerCase('de').includes(needle));
  });
}
module.exports = { STEPS, TYPES, draft, progress, reviewIssues, filterReports, vehicleName, isReviewed };

