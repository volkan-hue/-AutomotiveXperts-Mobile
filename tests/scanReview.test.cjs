const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mergeScanReview, editScanField, unlockScanField}=require('../src/scanReview');
const suggested=(suggestions,conflicts={})=>({suggestions,conflicts});
test('manual holder correction survives later OCR conflicts and other fields get added',()=>{
 let review=mergeScanReview(null,suggested({holderName:'Mustcr'}));
 review=editScanField(review,'holderName','Muster');
 review=mergeScanReview(review,suggested({holderName:'Mustar',holderAddress:'Testweg 5\n12345 Testort',vin:'WVWZZZ1KZBW123456'}));
 assert.equal(review.suggestions.holderName,'Muster');assert.equal(review.conflicts.holderName,undefined);
 assert.equal(review.suggestions.holderAddress,'Testweg 5\n12345 Testort');assert.equal(review.suggestions.vin,'WVWZZZ1KZBW123456');
});
test('cleared field stays excluded until intentionally unlocked for a new scan',()=>{
 let review=mergeScanReview(null,suggested({holderFirstNames:'Anna'}));
 review=editScanField(review,'holderFirstNames','');
 review=mergeScanReview(review,suggested({holderFirstNames:'Anna'}));
 assert.equal(review.suggestions.holderFirstNames,'');assert.equal(review.conflicts.holderFirstNames,undefined);
 review=unlockScanField(review,'holderFirstNames');
 review=mergeScanReview(review,suggested({holderFirstNames:'Erika'}));
 assert.equal(review.suggestions.holderFirstNames,'Erika');assert.deepEqual(review.edits,{});
});
test('without manual edits competing OCR values remain separate choices',()=>{
 let review=mergeScanReview(null,suggested({holderName:'Muster'}));
 review=mergeScanReview(review,suggested({holderName:'Musterfrau'}));
 assert.deepEqual(review.conflicts.holderName,['Muster','Musterfrau']);
 assert.equal(review.suggestions.holderName,undefined);
});
