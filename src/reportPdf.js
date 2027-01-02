const {zoneLabels}=require('./damageZones');
const {categoryLabel}=require('./photoCategories');
const {GROUPS,fieldLabel}=require('./vehicleFields');
const {offerTaxLabel}=require('./officeLedger');
const {damageNarrative}=require('./reportContent');
const {exportedPhotoInfo,photoReferenceNarrative}=require('./photoLinks');
const {OPPONENT_GROUPS}=require('./reportParties');
const {markGeometry,normalizePhotoEdit}=require('./photoEdits');
const {lossOfUsePdfRows}=require('./lossOfUse');
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cell = value => String(value??'').trim()?esc(value):'Nicht erfasst';
const rows=items=>items.map(([label,value])=>`<div class="row"><b>${esc(label)}</b><span>${cell(value)}</span></div>`).join('');
const section=(title,items)=>`<section><h2>${esc(title)}</h2>${rows(items)}</section>`;
const valueSource=x=>x?[x.provider,x.reference,x.date,x.validUntil?'gültig bis '+x.validUntil:'','Steuerbasis: '+offerTaxLabel(x),x.note].filter(Boolean).join(' · '):'';
const textBlock=(label,value)=>`<div class="narrative"><h3>${esc(label)}</h3><div>${cell(value)}</div></div>`;
const textSection=(title,items)=>`<section><h2>${esc(title)}</h2>${items.map(([label,value])=>textBlock(label,value)).join('')}</section>`;
const money=value=>String(value??'').trim()?`${value} €`:'';
function pictureMarkup(p){
 const src=/^[A-Za-z0-9+/=]+$/.test(p.base64||'')?p.base64:'';
 const image='<img alt="'+esc(categoryLabel(p.category))+'" src="data:image/jpeg;base64,'+src+'">';
 if(!Number.isFinite(p.width)||!Number.isFinite(p.height)||p.width<=0||p.height<=0)return image;
 const scale=Math.min(470/p.width,220/p.height),w=Number((p.width*scale).toFixed(3)),h=Number((p.height*scale).toFixed(3));
 const marks=normalizePhotoEdit({marks:p.marks}).marks.map(m=>{
  const g=markGeometry(m,w,h);
  return g.kind==='box'?'<rect x="'+g.x+'" y="'+g.y+'" width="'+g.width+'" height="'+g.height+'" stroke="#F44336" stroke-width="2.5" fill="none"/>':'<line x1="'+g.x1+'" y1="'+g.y1+'" x2="'+g.x2+'" y2="'+g.y2+'" stroke="#F44336" stroke-width="2.5"/><polygon points="'+g.points+'" fill="#F44336"/>';
 }).join('');
 return '<div class="photo-frame"><div class="photo-layer" style="width:'+w+'pt;height:'+h+'pt">'+image+(marks?'<svg class="photo-markup" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'">'+marks+'</svg>':'')+'</div></div>';
}
function reportHtml(r,v,pictures=[],generatedAt='') {
  const zones=zoneLabels(r.damageZones);
  const lossRows=lossOfUsePdfRows(r,v);
  const references=photoReferenceNarrative(r,pictures);
  const captionLink=p=>{
    const info=exportedPhotoInfo(r,p);
    if(info.status==='linked'){
      const label=info.label.replace(/\s+/g,' ');
      return ' · '+esc(label.length>180?label.slice(0,177)+'…':label)+(info.unmarked?' (Bereich nicht markiert – prüfen)':'');
    }
    if(info.status==='invalid')return ' · Zuordnung prüfen';
    return '';
  };
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
  @page{size:A4;margin:25mm 16mm} *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#142630;font-size:11pt;margin:0} header{border-bottom:3px solid #22806e;padding-bottom:12pt} h1{font-size:23pt;margin:7pt 0} h2{color:#17665a;font-size:15pt;margin:12pt 0 6pt;page-break-after:avoid} .brand{font-size:18pt;font-weight:bold}.brand span{color:#22806e}.draft{padding:9pt;background:#fdf0dd;color:#905016;font-weight:bold;margin:10pt 0} section{margin-bottom:10pt}.row{display:flex;border-bottom:1px solid #dce5e8;padding:5pt 0;page-break-inside:avoid;gap:8pt}.row b{flex:0 0 35%;font-size:10pt}.row span{flex:1;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0}.narrative h3{font-size:11pt;color:#142630;margin:8pt 0 3pt;page-break-after:avoid}.narrative>div{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45;margin-bottom:8pt}.foot{margin-top:20pt;color:#53656e;font-size:10pt}.photo-page{page-break-before:always}.photo{page-break-inside:avoid;margin:12pt 0 18pt}.photo img{display:block;width:100%;height:220pt;object-fit:contain;background:#f2f5f6}.photo-frame{height:220pt;display:flex;align-items:center;justify-content:center}.photo-layer{position:relative}.photo-layer img{width:100%;height:100%;object-fit:fill}.photo-markup{position:absolute;inset:0;width:100%;height:100%}.caption{font-size:10pt;margin:5pt 0;overflow-wrap:anywhere}.meta{color:#59707b}
  </style></head><body><header><div class="brand">Automotive<span>Xperts</span></div><h1>${cell(r.type)} – Entwurf</h1><div class="meta">Aktenzeichen: ${cell(r.title)} · Erstellt: ${cell(generatedAt)}</div></header><div class="draft">TESTDATEN · ENTWURF · NICHT FREIGEGEBEN</div>
  ${section('Auftrag',[['Auftraggeber / Anspruchsteller',r.claimant],['Anschrift Auftraggeber',r.claimantAddress],['Telefon',r.phone],['E-Mail',r.email],['Versicherung',r.insurer],['Schadennummer',r.claimNumber],['Schadendatum',r.incidentDate],['Schadenort',r.incidentPlace],['Unfallhergang / Auftrag',r.incidentDescription]])}
  ${OPPONENT_GROUPS.map(g=>{const populated=g.fields.filter(f=>String(r[f.key]??'').trim());return populated.length?section(g.title,populated.map(f=>[f.label,r[f.key]])):'';}).join('')}
  ${GROUPS.map(g=>section(g.title,g.fields.filter(f=>String(v?.[f.key]??'').trim()||['plate','make','model','vin','mileage','firstRegistration','hsn','tsn','holderName','holderFirstNames','holderAddress'].includes(f.key)).map(f=>[fieldLabel(f),v?.[f.key]]))).join('')}
  ${section('Besichtigung und Schaden',[['Besichtigungsdatum',r.inspectionDate],['Besichtigungsort',r.inspectionPlace],['Fahrzeugzustand',r.condition],['Markierte Schadensbereiche',zones.join(', ')]])}
  ${textSection('Dokumentierte Schadensbefunde',[['Erfasste Einzelbefunde',damageNarrative(r)],...(references?[['Fotoverweise',references]]:[]),['Ergänzende Schadensbeschreibung',r.damage],['Altschäden (unrepariert)',r.oldDamage],['Vorschäden / frühere Reparaturen',r.priorDamage],['Feststellungen',r.notes]])}
  ${textSection('Sachverständige Beurteilung',[['Besichtigungsumfang / Einschränkungen',r.inspectionLimits],['Reparaturweg / weitere Prüfungen',r.repairNotes],['Fachliche Zusammenfassung',r.assessment]])}
  ${section('Manuell erfasste Werte (keine automatische Kalkulation)',[['Reparaturkosten netto',money(r.repairCost)],['Wiederbeschaffungswert',money(r.replacementValue)],...(r.replacementValueSource?[['Quelle Wiederbeschaffungswert',valueSource(r.replacementValueSource)]]:[]),['Restwert',money(r.residualValue)],...(r.residualValueSource?[['Restwertangebot / Quelle',valueSource(r.residualValueSource)]]:[]),['Wertminderung',money(r.depreciation)]])}
  ${lossRows.length?section('Nutzungsausfall (Berechnungsentwurf)',lossRows):''}
  <div class="foot">Dieser lokale Entwurf wurde zur Prüfung vorbereitet. Angaben, Fotos und Beträge müssen durch die sachverständige Person geprüft werden.</div>
  ${pictures.length?Array.from({length:Math.ceil(pictures.length/2)},(_,i)=>`<div class="photo-page"><h2>Fotodokumentation</h2><div class="meta">${cell(r.title)} · Entwurf · Testdaten</div>${pictures.slice(i*2,i*2+2).map((p,j)=>`<div class="photo">${pictureMarkup(p)}<div class="caption">Bild ${i*2+j+1}. ${esc(p.source)} – ${esc(categoryLabel(p.category))}${captionLink(p)}${p.edited?' · Bearbeitete Aufnahme (Original erhalten)':''}</div></div>`).join('')}</div>`).join(''):''}
  </body></html>`;
}
module.exports={reportHtml,esc};

