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

test('technical-only close-up cannot alter existing holder proposals or conflicts',()=>{
 const {scopedRecognition}=require('../src/scanReview');
 const input=suggested({holderName:'Muster',holderAddress:'Testweg 3',make:'TEST'},{holderFirstNames:['Anna','Anja'],hsn:['0000','1234']});
 assert.deepEqual(scopedRecognition(input,'technical'),suggested({make:'TEST'},{hsn:['0000','1234']}));
 assert.deepEqual(scopedRecognition(input,'holder'),suggested({holderName:'Muster',holderAddress:'Testweg 3'},{holderFirstNames:['Anna','Anja']}));
});
test('checked selections preserve unresolved conflicts and detect invalid KBA/FIN edits',()=>{
 const {scanSelection}=require('../src/scanReview');
 assert.deepEqual(scanSelection(suggested({holderName:'  Muster ',holderFirstNames:'',mileage:'12',tsnFull:'abc01234'})),{values:{holderName:'Muster',tsnFull:'ABC01234',tsn:'ABC'},error:''});
 assert.match(scanSelection(suggested({tsn:'DEF',tsnFull:'ABC01234'})).error,/passen/);
 assert.match(scanSelection(suggested({vin:'123'})).error,/17/);
 assert.match(scanSelection(suggested({tsnFull:'ABC01234'},{tsn:['ABC','DEF']})).error,/gemeinsam prüfen/);
});
test('replacing fields is recognized and old full code is safely cleared if TSN changes',()=>{
 const {scanPatch,replacementKeys}=require('../src/scanReview');
 const previous={holderName:'Alt',tsn:'AAA',tsnFull:'AAA01234',vin:'WVWZZZ1KZBW123456'};
 const values={holderName:'Neu',tsn:'BBB'};
 assert.deepEqual(scanPatch(previous,values),{...values,tsnFull:''});
 assert.deepEqual(replacementKeys(previous,values),['holderName','tsn','tsnFull']);
 assert.equal(scanPatch(previous,{tsn:'AAA'}).tsnFull,undefined);
});
