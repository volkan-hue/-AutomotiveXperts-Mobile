// The legacy draft schema stays readable. New fields have non-destructive defaults.
const REPORT_TYPES = ['Haftpflichtschaden', 'Kaskoschaden', 'Wertgutachten', 'Kurzgutachten', 'Fahrzeugbewertung', 'Reparaturbestätigung', 'Stellungnahme'];
const STATUSES = ['Entwurf', 'In Bearbeitung', 'Zur Prüfung'];
const STEPS = [
  { id: 'case', title: 'Auftrag', hint: 'Art, Aktenzeichen und Besichtigung' },
  { id: 'contacts', title: 'Beteiligte', hint: 'Auftraggeber, Versicherung, Werkstatt' },
  { id: 'vehicle', title: 'Fahrzeug', hint: 'Stammdaten, Zustand und Historie' },
  { id: 'evidence', title: 'Befund & Bilder', hint: 'Schadenaufnahme und Fotodokumentation' },
  { id: 'values', title: 'Kalkulation & Werte', hint: 'Kosten, Fahrzeugwerte und Reparatur' },
  { id: 'fee', title: 'Honorar', hint: 'Manuelle Honorarkalkulation' },
  { id: 'review', title: 'Prüfung', hint: 'Erfassung kontrollieren und speichern' },
];
const FIELDS = {
  case: [['title','Aktenzeichen / Bezeichnung *'],['accidentDate','Schadentag'],['accidentLocation','Schadenort'],['inspectionDate','Besichtigung am'],['inspectionLocation','Besichtigungsort'],['accidentDescription','Auftrag / Hergang',true]],
  contacts: [['client','Auftraggeber / Anspruchsteller *'],['clientAddress','Anschrift',true],['clientPhone','Telefon'],['clientEmail','E-Mail'],['opponent','Unfallgegner'],['opponentPlate','Gegnerisches Kennzeichen'],['insurance','Versicherung'],['claimNumber','Schadennummer'],['lawyer','Rechtsbeistand'],['workshop','Werkstatt']],
  vehicle: [['condition','Allgemeinzustand',true],['roadworthiness','Fahrbereitschaft / Verkehrssicherheit',true],['oldDamage','Altschäden (unrepariert)',true],['priorDamage','Vorschäden / frühere Reparaturen',true],['equipment','Ausstattung / Besonderheiten',true]],
  evidence: [['damage','Schadenbeschreibung / Befund',true],['notes','Weitere Feststellungen',true]],
  values: [['repairNet','Reparaturkosten netto (€)'],['replacementValue','Wiederbeschaffungswert (€)'],['residualValue','Restwert (€)'],['diminution','Wertminderung (€)'],['marketValue','Marktwert (€)'],['repairDays','Reparaturdauer (Tage)'],['lossOfUse','Nutzungsausfall (€ / Tag)'],['calculationSource','Kalkulationsquelle / Referenz'],['repairAdvice','Reparaturweg / Bewertung',true]],
  fee: [['baseFee','Grundhonorar netto (€)'],['travelFee','Fahrtkosten netto (€)'],['photoFee','Fotokosten netto (€)'],['otherFee','Nebenkosten netto (€)'],['vatRate','Umsatzsteuer (%)']],
};
const strings = Object.values(FIELDS).flat().map(([key]) => key);
const MONEY_KEYS = ['repairNet','replacementValue','residualValue','diminution','marketValue','lossOfUse','baseFee','travelFee','photoFee','otherFee'];
const FEE_KEYS = ['baseFee','travelFee','photoFee','otherFee'];
const filled = value => String(value ?? '').trim().length > 0;
function validDate(value) {
  const match=String(value??'').trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return false;
  const [,day,month,year]=match.map(Number);
  if (year<1900||year>2200||month<1||month>12||day<1) return false;
  const date=new Date(Date.UTC(year,month-1,day));
  return date.getUTCDate()===day&&date.getUTCMonth()===month-1&&date.getUTCFullYear()===year;
}
const isValuation = r => ['Wertgutachten','Fahrzeugbewertung'].includes(r.type);

function normalizeReport(entry) {
  const defaults = Object.fromEntries(strings.map(key=>[key,'']));
  const result = {...defaults, type:'', vehicleId:'', status:'Entwurf', photos:[], vatRate:'19', ...entry};
  for (const key of strings) result[key] = String(result[key] ?? '');
  result.photos = Array.isArray(result.photos) ? result.photos : [];
  return result;
}
function reviseReport(entry, patch) {
  // Any material edit invalidates an earlier readiness marker.
  const next = {...entry,...patch};
  if (entry.status === 'Zur Prüfung' && !Object.prototype.hasOwnProperty.call(patch,'status')) next.status = 'In Bearbeitung';
  return next;
}
// German decimal separator or decimal point; grouping separators are intentionally
// not accepted so ambiguous inputs never silently turn into different money amounts.
function decimalHundredths(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (!/^\d{1,9}(?:[,.]\d{1,2})?$/.test(text)) return NaN;
  const [whole,fraction=''] = text.replace(',','.').split('.');
  return Number(whole)*100 + Number(fraction.padEnd(2,'0'));
}
function feeTotals(report) {
  const values = FEE_KEYS.map(key=>decimalHundredths(report[key]));
  const rate = decimalHundredths(report.vatRate);
  if (!values.some(v=>v!==null) || values.some(Number.isNaN) || rate===null || !Number.isFinite(rate) || rate>10000) return null;
  const net = values.reduce((sum,v)=>sum+(v??0),0);
  // Round the total VAT to the nearest cent; not a tax determination.
  const vat = Math.round(net*rate/10000);
  return {net, vat, gross:net+vat};
}
function numericIssues(report) {
  const issues = MONEY_KEYS.filter(key=>Number.isNaN(decimalHundredths(report[key]))).map(key=>FIELDS.values.concat(FIELDS.fee).find(([k])=>k===key)[1]);
  const rate=decimalHundredths(report.vatRate);
  if ((filled(report.vatRate)||FEE_KEYS.some(key=>filled(report[key]))) && (!Number.isFinite(rate)||rate>10000)) issues.push('Umsatzsteuer (0–100 %)');
  if (filled(report.repairDays) && !/^\d{1,4}$/.test(report.repairDays.trim())) issues.push('Reparaturdauer (ganze Tage)');
  return issues;
}
function stepChecks(report, vehicle) {
  return {
    case: filled(report.title) && REPORT_TYPES.includes(report.type) && validDate(report.inspectionDate) && (!filled(report.accidentDate)||validDate(report.accidentDate)),
    contacts: filled(report.client),
    vehicle: !!vehicle && (filled(vehicle.plate)||filled(vehicle.vin)||filled(vehicle.make)) && filled(report.condition),
    evidence: isValuation(report) ? filled(report.notes) || filled(report.damage) : filled(report.damage),
    values: isValuation(report) ? filled(report.marketValue)&&!Number.isNaN(decimalHundredths(report.marketValue)) : filled(report.repairNet)&&!Number.isNaN(decimalHundredths(report.repairNet)),
    fee: feeTotals(report)!==null,
  };
}
function reviewIssues(report, vehicle) {
  const checks=stepChecks(report,vehicle);
  const required=['case','contacts','vehicle','evidence'];
  if (['Haftpflichtschaden','Kaskoschaden','Kurzgutachten','Wertgutachten','Fahrzeugbewertung'].includes(report.type)) required.push('values');
  return [...required.filter(id=>!checks[id]).map(id=>STEPS.find(step=>step.id===id).title), ...numericIssues(report)];
}
function filterReports(reports, vehicles, query='', status='Alle') {
  const search=query.trim().toLocaleLowerCase('de');
  return reports.filter(r=>{
    if (status!=='Alle' && r.status!==status) return false;
    const v=vehicles.find(item=>item.id===r.vehicleId);
    return !search||[r.title,r.type,r.client,r.insurance,r.claimNumber,v?.plate,v?.make,v?.model,v?.vin].some(val=>String(val??'').toLocaleLowerCase('de').includes(search));
  });
}
module.exports={REPORT_TYPES,STATUSES,STEPS,FIELDS,MONEY_KEYS,normalizeReport,reviseReport,decimalHundredths,feeTotals,numericIssues,stepChecks,reviewIssues,filterReports};
