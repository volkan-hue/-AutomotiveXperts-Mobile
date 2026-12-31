// Local OCR suggestions: only recognized values are returned; conflicting
// values are not guessed. All fields are reviewed before applying.
const {SCAN_FIELDS,FIELD_BY_KEY}=require('./vehicleFields');
const VIN=/^[A-HJ-NPR-Z0-9]{17}$/;
const norm=s=>String(s??'').trim().toUpperCase();
const clean=s=>String(s??'').replace(/[\u00a0\t]+/g,' ').replace(/ +/g,' ').trim();
const dateValue=v=>{
  const m=String(v).match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if(!m)return '';
  const [,day,month,year]=m;const d=new Date(Date.UTC(+year,+month-1,+day));
  return +year>=1900&&+year<=new Date().getFullYear()+30&&d.getUTCFullYear()===+year&&d.getUTCMonth()===+month-1&&d.getUTCDate()===+day
    ?day.padStart(2,'0')+'.'+month.padStart(2,'0')+'.'+year:'';
};
const validators={
  hsn:v=>/^\d{4}$/.test(v),tsn:v=>/^[A-Z0-9]{3}$/.test(v),vin:v=>VIN.test(v),
  firstRegistration:v=>!!dateValue(v)&&v===dateValue(v)&&+v.slice(-4)<=new Date().getFullYear(),
  plate:v=>/^[A-ZÄÖÜ]{1,3}[- ]+[A-Z]{1,2}[- ]*\d{1,4}[EH]?$/.test(v),
  make:v=>/^[\p{L}\p{N}][\p{L}\p{N} .&+-]{1,39}$/u.test(v),
  model:v=>/^[\p{L}\p{N}][\p{L}\p{N} .&+/-]{1,64}$/u.test(v),
};
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const codePattern=code=>code.split('.').map((part,i)=>i===0?esc(part):((i===1&&/^[A-Z]$/.test(code.split('.')[0]))?'[., ]*':'[., ]+')+esc(part)).join('');
const aliases=SCAN_FIELDS.flatMap(f=>f.aliases.map(a=>[a,f])).sort((a,b)=>b[0].length-a[0].length);
const ordered=[...SCAN_FIELDS].sort((a,b)=>b.code.length-a.code.length);
const headings=/ZULASSUNGSBESCHEINIGUNG\s*(TEIL|PART)|^FAHRZEUGSCHEIN$|^BUNDESREPUBLIK|^EUROPÄISCHE GEMEINSCHAFT|^SCHLÜSSELNUMMER|^DER INHABER|^ZUR BEACHTUNG|^DEFINITION DER FELDER|^DOKUMENT NICHT MEHR GÜLTIG|^NUR FÜR INTERNETBASIERTE|^SICHERHEITSCODE/i;
const empty=/^(?:[-–—*]+|N\/?A|NICHT ERFASST|NICHT VORHANDEN)$/i;
const isIntegerCode=f=>/^\d+$/.test(f.code);
// Recognize printed code with parentheses, dot (also OCR comma/space) or
// descriptive prefix. Bare integers without colon are deliberately not labels:
// 18/19/20 etc. also occur as completely legitimate numbers in other fields.
function matchLabel(raw,{inline=false}={}){
  const line=clean(raw);
  if(!line)return null;
  const combined=line.match(/^\(?P[., ]?2\)?\s*\/\s*\(?P[., ]?4\)?\s*[:=]?\s*(.*)$/i);
  if(combined)return {field:FIELD_BY_KEY.powerKw,rest:combined[1],combined:true};
  for(const [a,f] of aliases){
    const re=new RegExp('^'+esc(a)+(inline?'\\s*[:=]\\s*':'(?:\\s*[:=]\\s*|\\s+|$)'),'i');
    const m=line.match(re);if(m)return {field:f,rest:line.slice(m[0].length)};
  }
  for(const f of ordered){
    const p=codePattern(f.code);
    const explicit=new RegExp('^(?:\\(\\s*'+p+'\\s*\\)|'+p+'\\s*[:=])\\s*','i');
    const m=line.match(explicit);
    if(m)return {field:f,rest:line.slice(m[0].length)};
    if(isIntegerCode(f)||inline)continue;
    const bare=new RegExp('^'+p+'(?:\\s+|$)','i');
    const b=line.match(bare);if(b)return {field:f,rest:line.slice(b[0].length)};
  }
  // C.4c identifies the legal notice and is never treated as a holder name.
  if(/^\(?C[., ]?4[., ]?C\)?(?:\s|:|$)/i.test(line))return {field:null,rest:''};
  return null;
}
function splitLabeledLine(line){
  // Separate labels joined by OCR into one row without splitting a personal
  // name, street or numeric value merely because it contains a letter.
  const pieces=[];let start=0;
  for(const match of line.matchAll(/\s+(?=\(?[A-Z0-9]|[A-ZÄÖÜ])/gi)){
    const i=match.index+match[0].length;
    const next=line.slice(i);
    if(matchLabel(next,{inline:true})||/^(?:C[., ]?1[., ]?[123]|D[.,][123]|[FPOSUV][.,]\d|(?:2|7|8|14|15)[.,]\d)(?:\s|:)/i.test(next)){
      pieces.push(line.slice(start,match.index));start=i;
    }
  }
  pieces.push(line.slice(start));return pieces.map(clean).filter(Boolean);
}
function valuesFor(f,raw,combined=false){
  let v=clean(raw).replace(/^[:=]\s*/,'').trim();
  if(!f||!v||empty.test(v)||headings.test(v))return {};
  if(combined){
    const m=v.match(/^(\d{1,4})\s*[/ ]\s*(\d{2,6})$/);
    if(m)return {powerKw:m[1],powerRpm:m[2]};
    return {};
  }
  switch(f.kind){
    case 'hsn':v=norm(v);break;
    case 'tsn':{
      const s=norm(v).replace(/\s+/g,'');
      if(!/^[A-Z0-9]{3,8}$/.test(s))return {};
      return s.length>3?{tsn:s.slice(0,3),tsnFull:s}:{tsn:s};
    }
    case 'vin':v=norm(v).replace(/\s+/g,'');break;
    case 'plate':v=norm(v);break;
    case 'date':v=dateValue(v);break;
    case 'month':{
      const m=v.match(/^(0?[1-9]|1[0-2])[./ -](\d{4})$/);
      if(!m)return {};v=m[1].padStart(2,'0')+'/'+m[2];break;
    }
    case 'number':
      if(!/^\d{1,6}(?:[.,]\d{1,3})?(?:\s*[-–]\s*\d{1,6})?$/.test(v))return {};
      break;
    case 'code':
      if(!/^[\p{L}\p{N}][\p{L}\p{N} ./*+_-]{0,80}$/u.test(v))return {};
      break;
    case 'name':
      if(!/\p{L}/u.test(v)||v.length>140||/^\d/.test(v))return {};
      break;
    case 'long':
      if(v.length>1500||!/[\p{L}\p{N}]/u.test(v))return {};
      break;
    default:
      if(v.length>100||!/[\p{L}\p{N}]/u.test(v))return {};
  }
  if(!v||validators[f.key]&&!validators[f.key](v))return {};
  return {[f.key]:v};
}
const add=(map,values)=>{for(const [k,v] of Object.entries(values)){if(!map.has(k))map.set(k,new Map());map.get(k).set(norm(v),v);}};
function flatCandidates(recognized,map){
  const lines=(Array.isArray(recognized)?recognized:[recognized]).flatMap(v=>String(v||'').split(/\r?\n/)).map(clean).filter(Boolean).flatMap(splitLabeledLine);
  for(let i=0;i<lines.length;i++){
    const m=matchLabel(lines[i]);if(!m?.field)continue;
    let v=m.rest;let end=i;
    if(!v){
      const next=lines[i+1];
      if(!next||matchLabel(next)||headings.test(next))continue;
      v=next;end=i+1;
    }
    if(m.field.kind==='long'){
      // Continuation rows for address, type/variant and remarks. Stop at
      // any next field and never collect the standard boilerplate.
      const max=m.field.key==='remarks'?6:2;
      for(let j=end+1;j<lines.length&&j<=end+max;j++){
        const next=lines[j];
        if(matchLabel(next)||headings.test(next)||empty.test(next)||VIN.test(norm(next)))break;
        if(m.field.key==='holderAddress'&&!/[\p{L}]/u.test(next))break;
        v+='\n'+next;
      }
    }
    add(map,valuesFor(m.field,v,m.combined));
  }
  // A unique standalone VIN is the only unlabeled global fallback.
  if(!map.has('vin'))for(const line of lines)if(VIN.test(norm(line)))add(map,{vin:norm(line)});
}
// Vision observations use normalized top-left coordinates. Pair standalone
// field labels with nearby text on the same row or directly below. Do not
// borrow text when there is another field label closer to it.
function spatialCandidates(observations,map){
  const boxes=observations.filter(o=>o&&typeof o.text==='string'&&[o.x,o.y,o.width,o.height].every(Number.isFinite));
  const anchors=[],values=[];
  for(const box of boxes){
    const pieces=splitLabeledLine(clean(box.text));
    const m=matchLabel(pieces[0]||'');
    if(m){
      if(m.field&&m.rest)add(map,valuesFor(m.field,m.rest,m.combined));
      if(m.field&&!m.rest)anchors.push({...box,...m});
      for(const piece of pieces.slice(1)){const p=matchLabel(piece);if(p?.field&&p.rest)add(map,valuesFor(p.field,p.rest,p.combined));}
    }else if(!headings.test(box.text)&&!empty.test(box.text))values.push(box);
  }
  function distance(a,b){
    const dy=(b.y+b.height/2)-(a.y+a.height/2);
    const dx=b.x-(a.x+a.width);
    if(dx>=-.009&&dx<.14&&Math.abs(dy)<Math.max(.009,Math.max(a.height,b.height)*.68))
      return Math.max(0,dx)+Math.abs(dy)*3;
    const gap=b.y-(a.y+a.height);
    if(gap>=-.005&&gap<.045&&Math.abs(b.x-a.x)<.035)
      return .035+Math.max(0,gap)*1.6+Math.abs(b.x-a.x)*2;
    return Infinity;
  }
  for(const a of anchors){
    const options=values.map(b=>({b,d:distance(a,b)})).filter(({b,d})=>Number.isFinite(d)&&!anchors.some(other=>other!==a&&distance(other,b)+.004<d)).sort((x,y)=>x.d-y.d);
    const first=options[0];
    if(!first||options[1]&&options[1].d-first.d<.005)continue;
    let v=first.b.text;
    if(a.field.kind==='long'){
      const continuations=values.filter(b=>b!==first.b&&b.y>first.b.y&&b.y-first.b.y<.045&&Math.abs(b.x-first.b.x)<.035&&!anchors.some(other=>other!==a&&distance(other,b)<.06)).sort((b,c)=>b.y-c.y);
      for(const b of continuations.slice(0,a.field.key==='remarks'?5:2))v+='\n'+b.text;
    }
    add(map,valuesFor(a.field,v,a.combined));
  }
  if(!map.has('vin'))for(const b of boxes){const v=norm(b.text);if(VIN.test(v))add(map,{vin:v});}
}
function parseVehicleDocumentDetailed(recognized){
  const map=new Map();
  if(Array.isArray(recognized)&&recognized.some(v=>v&&typeof v==='object')) spatialCandidates(recognized,map);
  else flatCandidates(recognized,map);
  const suggestions={},conflicts={};
  for(const [k,values] of map){
    const options=[...values.values()];
    if(options.length===1)suggestions[k]=options[0];else conflicts[k]=options;
  }
  return {suggestions,conflicts};
}
function parseVehicleDocument(recognized){return parseVehicleDocumentDetailed(recognized).suggestions;}
function mergeRecognition(results) {
  const map=new Map();
  for(const r of results){add(map,r.suggestions||{});for(const [k,vs] of Object.entries(r.conflicts||{}))for(const v of vs)add(map,{[k]:v});}
  const suggestions={},conflicts={};
  for(const [k,vs] of map){const options=[...vs.values()];if(options.length===1)suggestions[k]=options[0];else conflicts[k]=options;}
  // Never apply a full TSN when its derived first three characters disagree.
  if(suggestions.tsnFull&&suggestions.tsn!==suggestions.tsnFull.slice(0,3)){
    conflicts.tsnFull=[suggestions.tsnFull];delete suggestions.tsnFull;
  }
  return {suggestions,conflicts};
}
function validateKba({hsn='',tsn='',tsnFull=''}) {
  const h=norm(hsn),t=norm(tsn),full=norm(tsnFull);
  if(h&&!validators.hsn(h))return 'HSN muss aus vier Ziffern bestehen (Feld 2.1).';
  if(t&&!validators.tsn(t))return 'TSN muss aus drei Buchstaben/Ziffern bestehen (erste drei Zeichen in Feld 2.2).';
  if(full&&(!/^[A-Z0-9]{3,8}$/.test(full)||t&&full.slice(0,3)!==t))return 'Der vollständige Code 2.2 muss zur TSN passen.';
  return '';
}
module.exports={parseVehicleDocument,parseVehicleDocumentDetailed,mergeRecognition,validateKba,validators};
