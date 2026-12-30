// Conservative German registration certificate OCR; suggestions are never saved automatically.
const VIN = /^[A-HJ-NPR-Z0-9]{17}$/;
const norm = s => String(s || '').trim().toUpperCase();
const validators = {
  hsn: v => /^\d{4}$/.test(v),
  tsn: v => /^[A-Z0-9]{3}$/.test(v),
  vin: v => VIN.test(v),
  firstRegistration: v => {
    if (!/^\d{2}\.\d{2}\.\d{4}$/.test(v)) return false;
    const [day, month, year] = v.split('.').map(Number);
    const d = new Date(Date.UTC(year, month - 1, day));
    return year >= 1900 && year <= new Date().getFullYear() && d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
  },
  plate: v => /^[A-ZÄÖÜ]{1,3}[- ]+[A-Z]{1,2}[- ]*\d{1,4}[EH]?$/.test(v),
  make: v => /^[\p{L}\p{N}][\p{L}\p{N} .&+-]{1,39}$/u.test(v),
  model: v => /^[\p{L}\p{N}][\p{L}\p{N} .&+/-]{1,64}$/u.test(v),
};
const fields = [
  { key: 'hsn', label: /^(?:\(?2[.,]1\)?|HSN)(?:\s*[:=]\s*|\s+|$)/i, convert: v => norm(v) },
  { key: 'tsn', label: /^(?:\(?2[.,]2\)?|TSN)(?:\s*[:=]\s*|\s+|$)/i, convert: v => { const s = norm(v).replace(/\s+/g,''); return /^[A-Z0-9]{3,8}$/.test(s) ? s.slice(0,3) : ''; } },
  { key: 'vin', label: /^(?:\(?E\)?|FIN|VIN)(?:\s*[:=]\s*|\s+|$)/i, convert: v => norm(v).replace(/\s+/g,'') },
  { key: 'firstRegistration', label: /^(?:\(?B\)?|ERSTZULASSUNG)(?:\s*[:=]\s*|\s+|$)/i, convert: v => v.trim().replace(/\//g,'.') },
  { key: 'plate', label: /^(?:\(?A\)?|KENNZEICHEN)(?:\s*[:=]\s*|\s+|$)/i, convert: v => norm(v).replace(/\s+/g,' ') },
  { key: 'make', label: /^(?:\(?D[.,]1\)?|MARKE|HERSTELLER)(?:\s*[:=]\s*|\s+|$)/i, convert: v => v.trim() },
  { key: 'model', label: /^(?:\(?D[.,]3\)?|HANDELSBEZEICHNUNG|MODELL)(?:\s*[:=]\s*|\s+|$)/i, convert: v => v.trim() },
];
const labels = /^(?:\(?[A-Z](?:[.,]\d+)?\)?|\(?\d+[.,]\d+\)?)(?:\s*[:=]\s*|\s+|$)/i;
const headings = /ZULASSUNGSBESCHEINIGUNG|FAHRZEUGSCHEIN|HERSTELLER|SCHLÜSSELNUMMER|^MARKE$|^MODELL$|^HANDELSBEZEICHNUNG$|^FIN$|^VIN$|^KENNZEICHEN$/i;
function parseVehicleDocument(recognized) {
  const lines = (Array.isArray(recognized) ? recognized : [recognized]).flatMap(v => String(v || '').split(/\r?\n/)).map(v=>v.trim()).filter(Boolean);
  const suggestions = {};
  for (const f of fields) {
    const candidates = new Set();
    for (let i=0; i<lines.length; i++) {
      const match = lines[i].match(f.label);
      if (!match) continue;
      let value = lines[i].slice(match[0].length).trim();
      if (!value) {
        value = lines[i+1] || '';
        // Do not mistake the next printed field label for its value.
        if (labels.test(value)) continue;
      }
      if (!value || headings.test(value)) continue;
      const converted = f.convert(value);
      if (validators[f.key](converted)) candidates.add(converted);
    }
    if (f.key === 'vin' && candidates.size === 0) {
      // A standalone, unique, well-formed VIN can be suggested without a field label.
      for (const line of lines) if (VIN.test(norm(line))) candidates.add(norm(line));
    }
    if (candidates.size === 1) suggestions[f.key] = [...candidates][0];
  }
  return suggestions;
}
function validateKba({hsn='',tsn=''}) {
  const h = norm(hsn), t = norm(tsn);
  if (h && !validators.hsn(h)) return 'HSN muss aus vier Ziffern bestehen (Feld 2.1).';
  if (t && !validators.tsn(t)) return 'TSN muss aus drei Buchstaben/Ziffern bestehen (erste drei Zeichen in Feld 2.2).';
  return '';
}
module.exports = {parseVehicleDocument, validateKba, validators};
