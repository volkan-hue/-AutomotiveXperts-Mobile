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
const HOLDER_KEYS=['holderName','holderFirstNames','holderAddress'];
const isHolder=f=>HOLDER_KEYS.includes(f?.key);
// Vision often reads the tiny printed 1 as I/l, drops dots, or outputs
// the parenthesized code without spaces. Only tolerate this at a field
// boundary; never rewrite the actual name or street.
function holderLabel(line){
  const m=line.match(/^\(?\s*[C©][.,·:\s]*[1Il|][.,·:\s]*([1Il|23])(?:\s*\)\s*[:=]?\s*|[.:=]\s*|\s+|$)(.*)$/i);
  if(!m)return null;
  const key=HOLDER_KEYS[m[1]==='2'?1:m[1]==='3'?2:0];
  const descriptors={
    holderName:/^(?:NACHNAME(?:\s*\/\s*FIRMENNAME)?|NAME\s+ODER\s+FIRMENNAME|NAME\s*,\s*FIRMENNAME)\s*(?::\s*|$)/i,
    holderFirstNames:/^VORNAME(?:\(N\)|N)?\s*(?::\s*|$)/i,
    holderAddress:/^(?:ANSCHRIFT|ADRESSE)\s*(?::\s*|$)/i,
  };
  return {field:FIELD_BY_KEY[key],rest:m[2].replace(descriptors[key],'').trim()};
}
const holderBoilerplate=/^(?:NAME ODER FIRMENNAME|NACHNAME\s*\/\s*FIRMENNAME|VORNAME\(N\)|ANSCHRIFT|ADRESSE|NICHT ALS EIGENTÜMER|NICHT DER EIGENTÜMER|DER INHABER|IST NICHT|DIESE BESCHEINIGUNG|ZULASSUNGSBEHÖRDE|UNTERSCHRIFT|DIENSTSIEGEL|AUSSTELLUNG|DATUM|SICHERHEITSCODE)(?:\s*[:=]?\s*$|\s+)/i;
const holderText=v=>!holderBoilerplate.test(v)&&!headings.test(v)&&!VIN.test(norm(v))&&!validators.plate(norm(v));
const postalLine=v=>/^\s*(?:[A-Z]{1,3}[- ])?\d{4,5}\s+\p{L}/u.test(v);
const addressLine=v=>holderText(v)&&/\p{L}/u.test(v)&&(!/^\d/.test(v)||postalLine(v));

// Recognize printed code with parentheses, dot (also OCR comma/space) or
// descriptive prefix. Bare integers without colon are deliberately not labels:
// 18/19/20 etc. also occur as completely legitimate numbers in other fields.
function matchLabel(raw,{inline=false}={}){
  const line=clean(raw);
  if(!line)return null;
  const holder=holderLabel(line);if(holder)return holder;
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
  if(!f||!v||empty.test(v)||headings.test(v)||isHolder(f)&&!holderText(v))return {};
  if(f.key==='holderAddress'&&(!v.split(/\r?\n/).every(addressLine)||!/[\p{L}]/u.test(v)))return {};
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
        if(m.field.key==='holderAddress'&&(!addressLine(next)||postalLine(v.split('\n').at(-1))))break;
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
  const anchors=[],values=[],allLabels=[];
  const cy=b=>b.y+b.height/2;
  const sameRow=(a,b)=>Math.abs(cy(a)-cy(b))<=Math.max(.008,Math.max(a.height,b.height)*.68);
  for(const box of boxes){
    const pieces=splitLabeledLine(clean(box.text));
    const m=matchLabel(pieces[0]||'');
    if(m){
      const label={...box,...m};
      allLabels.push(label);
      // Holder address needs the same continuation logic even if Vision
      // joined the field code with the first line into a single observation.
      if(m.field&&isHolder(m.field)&&pieces.length===1)anchors.push(label);
      else {
        if(m.field&&m.rest)add(map,valuesFor(m.field,m.rest,m.combined));
        if(m.field&&!m.rest)anchors.push(label);
      }
      for(const piece of pieces.slice(1)){const p=matchLabel(piece);if(p?.field&&p.rest)add(map,valuesFor(p.field,p.rest,p.combined));}
    }else if(!headings.test(box.text)&&!empty.test(box.text))values.push({...box,text:clean(box.text)});
  }
  function distance(a,b){
    const dy=cy(b)-cy(a);
    const dx=b.x-(a.x+a.width);
    if(dx>=-.009&&dx<.14&&sameRow(a,b))
      return Math.max(0,dx)+Math.abs(dy)*3;
    const gap=b.y-(a.y+a.height);
    if(gap>=-.005&&gap<.045&&Math.abs(b.x-a.x)<.035)
      return .035+Math.max(0,gap)*1.6+Math.abs(b.x-a.x)*2;
    return Infinity;
  }
  // Work within the holder's own column. Other printed labels, including
  // those already carrying their value, delimit that column and block it.
  function holderSpatial(a){
    const rightEdge=Math.min(a.x+.52,...allLabels.filter(o=>o!==a&&sameRow(a,o)&&o.x>a.x+.015).map(o=>o.x-.005));
    const later=allLabels.filter(o=>o!==a&&o.y>a.y+Math.max(.007,a.height*.60)&&o.x>=a.x-.04&&o.x<Math.min(rightEdge,a.x+.13));
    const bottom=Math.min(a.y+.17,...later.map(o=>o.y-.003));
    const usable=b=>b.x>=a.x-.035&&b.x<rightEdge&&b.y<bottom&&holderText(b.text)&&
      !allLabels.some(o=>o!==a&&o.x>a.x+.02&&o.x<=b.x+.004&&sameRow(o,b)&&o.y<bottom);
    const plausible=b=>Object.keys(valuesFor(a.field,b.text)).length>0;
    // Join adjacent OCR fragments on one text line, including house number
    // and postal-code fragments, before validating a holder value.
    const fragments=values.filter(usable).sort((b,c)=>b.x-c.x||b.y-c.y);
    const rows=[];
    for(const b of fragments){
      const row=rows.find(r=>sameRow(r,b)&&b.x>=r.x+r.width-.008&&b.x-(r.x+r.width)<=Math.max(.026,r.height*2.0));
      if(row){
        row.text+=' '+b.text;row.width=b.x+b.width-row.x;
      }else rows.push({...b});
    }
    let v=a.rest,first=a;
    if(v){
      // Vision sometimes puts the printed code and the beginning of a
      // holder value into one box but leaves a surname/company suffix or
      // house number in the next box. Join only tightly adjacent fragments
      // on that row, inside the column boundaries, before validation.
      let edge=a.x+a.width;
      for(const row of rows.filter(b=>sameRow(a,b)&&b.x>=edge-.005).sort((b,c)=>b.x-c.x)){
        const gap=row.x-edge;
        if(gap<-.005||gap>Math.min(.025,Math.max(.009,a.height*.9))||row.x+row.width>rightEdge+.004)break;
        const joined=v+' '+row.text;
        if(!Object.keys(valuesFor(a.field,joined)).length)break;
        v=joined;edge=row.x+row.width;
      }
    }
    if(!v){
      let candidates=rows.filter(b=>plausible(b)&&sameRow(a,b)&&b.x>=a.x+a.width-.012)
        .sort((b,c)=>b.x-c.x||Math.abs(cy(a)-cy(b))-Math.abs(cy(a)-cy(c)));
      if(!candidates.length)candidates=rows.filter(b=>plausible(b)&&b.y>=a.y+a.height-.006&&b.y-a.y<Math.max(.085,a.height*4.5)&&
        !allLabels.some(o=>o!==a&&distance(o,b)<.055)).sort((b,c)=>b.y-c.y||b.x-c.x);
      if(!candidates.length)return;
      first=candidates.shift();v=first.text;
    }
    if(a.field.key==='holderAddress'){
      let lastY=first.y,lastH=first.height;
      const minX=a.rest?a.x-.02:first.x-.045;
      const maxX=a.rest?Math.min(rightEdge,a.x+a.width+.045):Math.min(rightEdge,first.x+.075);
      const rest=rows.filter(b=>b!==first&&b.y>first.y+Math.max(.006,first.height*.55)&&b.x>=minX&&b.x<=maxX&&addressLine(b.text))
        .sort((b,c)=>b.y-c.y||b.x-c.x);
      for(const b of rest){
        if(b.y-lastY>Math.max(.055,lastH*3.2)||b.y-lastY<Math.max(.005,lastH*.55)||postalLine(v.split('\n').at(-1)))break;
        v+='\n'+b.text;lastY=b.y;lastH=b.height;
        if(v.split('\n').length>=3)break;
      }
    }
    add(map,valuesFor(a.field,v,a.combined));
  }
  for(const a of anchors){
    if(isHolder(a.field)){holderSpatial(a);continue;}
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
// Crops can split the same address into a street-only or town-only fragment.
// Prefer a full OCR value only when it contains the other value verbatim as
// whole words; real contradictions remain explicit review choices.
function distinctCandidates(key,values){
  const options=[...values.values()];
  if(key!=='holderAddress')return options;
  const compact=v=>norm(v).replace(/\s+/g,' ');
  const unique=new Map();
  for(const v of options){
    const k=compact(v),old=unique.get(k);
    if(!old||v.split('\n').length>old.split('\n').length)unique.set(k,v);
  }
  return [...unique.entries()].filter(([short])=>!(/\d/.test(short)&&[...unique.keys()].some(full=>full.length>short.length&&(' '+full+' ').includes(' '+short+' ')))).map(([,v])=>v);
}
function parseVehicleDocumentDetailed(recognized){
  const map=new Map();
  if(Array.isArray(recognized)&&recognized.some(v=>v&&typeof v==='object')) spatialCandidates(recognized,map);
  else flatCandidates(recognized,map);
  const suggestions={},conflicts={};
  for(const [k,values] of map){
    const options=distinctCandidates(k,values);
    if(options.length===1)suggestions[k]=options[0];else conflicts[k]=options;
  }
  return {suggestions,conflicts};
}
function parseVehicleDocument(recognized){return parseVehicleDocumentDetailed(recognized).suggestions;}
function mergeRecognition(results) {
  const map=new Map();
  for(const r of results){add(map,r.suggestions||{});for(const [k,vs] of Object.entries(r.conflicts||{}))for(const v of vs)add(map,{[k]:v});}
  const suggestions={},conflicts={};
  for(const [k,vs] of map){const options=distinctCandidates(k,vs);if(options.length===1)suggestions[k]=options[0];else conflicts[k]=options;}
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
// Use a fallback even if technical fields are plentiful: holder completeness
// is independently important. When general OCR is already useful, only use
// fallback candidates for holder fields so technical values stay unchanged.
function needsHolderField(result,key){
  const v=result.suggestions?.[key];
  return !v||key==='holderAddress'&&!/(?:^|\s)\d{4,5}\s+\p{L}/u.test(v);
}
function needsHolderFallback(result){return HOLDER_KEYS.some(k=>needsHolderField(result,k));}
function holderOnly(result,missingFrom){
  return Object.fromEntries(['suggestions','conflicts'].map(section=>[section,Object.fromEntries(Object.entries(result[section]||{}).filter(([k])=>HOLDER_KEYS.includes(k)&&(!missingFrom||needsHolderField(missingFrom,k))))]));
}
module.exports={parseVehicleDocument,parseVehicleDocumentDetailed,mergeRecognition,validateKba,validators,HOLDER_KEYS,needsHolderField,needsHolderFallback,holderOnly};

