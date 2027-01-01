// The OCR is a suggestion, not the authority. A manual correction (including
// clearing a value) survives further scans until explicitly unlocked.
const {mergeRecognition}=require('./vehicleDocument');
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
module.exports={mergeScanReview,editScanField,unlockScanField};
