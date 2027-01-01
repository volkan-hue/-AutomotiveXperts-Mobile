// The OCR is a suggestion, not the authority. A manual correction (including
// clearing a value) survives further scans until explicitly unlocked.
const {mergeRecognition,validateKba,validators,HOLDER_KEYS}=require('./vehicleDocument');
const {FIELD_BY_KEY}=require('./vehicleFields');
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function mergeScanReview(previous,result){
  const edits={...previous?.edits};
  const merged=mergeRecognition(previous?[previous,result]:[result]);
  for(const [key,value] of Object.entries(edits)){
    merged.suggestions[key]=value;
    delete merged.conflicts[key];
  }
  return {...merged,edits};
}
function editScanField(review,key,value){
  if(!review||!own(FIELD_BY_KEY,key))return review;
  const conflicts={...review.conflicts};delete conflicts[key];
  return {suggestions:{...review.suggestions,[key]:String(value??'')},conflicts,edits:{...review.edits,[key]:String(value??'')}};
}
function unlockScanField(review,key){
  if(!review||!own(review.edits||{},key))return review;
  const edits={...review.edits};delete edits[key];
  const suggestions={...review.suggestions};delete suggestions[key];
  return {...review,edits,suggestions};
}
// A close-up of the technical half must never replace a reviewed name/address.
function scopedRecognition(result,scope='all'){
  if(scope==='all')return result;
  if(scope!=='holder'&&scope!=='technical')throw Error('Unbekannter Scanbereich');
  return Object.fromEntries(['suggestions','conflicts'].map(section=>[section,Object.fromEntries(
    Object.entries(result[section]||{}).filter(([key])=>scope==='holder'?HOLDER_KEYS.includes(key):!HOLDER_KEYS.includes(key))
  )]));
}
// Do not accept conflicting or blank values. The full code and short TSN
// must agree, including after explicit manual corrections in the preview.
function scanSelection(review){
  const values={};
  for(const [key,raw] of Object.entries(review?.suggestions||{})){
    const field=FIELD_BY_KEY[key];
    if(!field?.code||own(review?.conflicts||{},key))continue;
    const value=typeof raw==='string'?raw.trim():'';
    if(value)values[key]=['vin','hsn','tsn','tsnFull','plate'].includes(key)?value.toUpperCase():value;
  }
  if(values.tsnFull&&!values.tsn){
    if(own(review?.conflicts||{},'tsn')||own(review?.edits||{},'tsn'))return {values,error:'Bitte den vollständigen Code 2.2 und die TSN gemeinsam prüfen oder den Vollcode leeren.'};
    values.tsn=values.tsnFull.slice(0,3);
  }
  const error=validateKba(values)||(values.vin&&!validators.vin(values.vin)?'FIN muss aus 17 gültigen Zeichen bestehen. Bitte korrigieren oder leer lassen.':'');
  return {values,error};
}
function scanPatch(existing,values){
  const patch={...values};
  if(values.tsn&&!values.tsnFull&&existing?.tsnFull&&String(existing.tsnFull).slice(0,3).toUpperCase()!==values.tsn)patch.tsnFull='';
  return patch;
}
function replacementKeys(existing,values){
  const patch=scanPatch(existing,values);
  return Object.keys(patch).filter(key=>String(existing?.[key]??'').trim()&&String(existing[key]).trim()!==patch[key]);
}
module.exports={mergeScanReview,editScanField,unlockScanField,scopedRecognition,scanSelection,scanPatch,replacementKeys};
