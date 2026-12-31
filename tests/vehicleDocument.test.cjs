const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parseVehicleDocument,validateKba}=require('../src/vehicleDocument');
test('labeled fields, TSN first 3 characters', ()=>assert.deepEqual(parseVehicleDocument(['A: HH AB 1234','B: 14.06.2019','D.1: VOLKSWAGEN','D.3: GOLF','E: WVWZZZ1KZBW123456','2.1: 0603','2.2: BQX00001']), {hsn:'0603',tsn:'BQX',tsnFull:'BQX00001',vin:'WVWZZZ1KZBW123456',firstRegistration:'14.06.2019',plate:'HH AB 1234',make:'VOLKSWAGEN',model:'GOLF'}));
test('separate code lines', ()=>assert.deepEqual(parseVehicleDocument(['2.1','0603','2.2','BQX00001','E','WVWZZZ1KZBW123456']),{hsn:'0603',tsn:'BQX',tsnFull:'BQX00001',vin:'WVWZZZ1KZBW123456'}));
test('reject malformed values and invalid dates', ()=>assert.deepEqual(parseVehicleDocument(['2.1: 60O3','2.2: XY','E: WVWZZZIKZBW123456','B: 31.02.2020']),{}));
test('conflicting OCR candidates not guessed',()=>assert.deepEqual(parseVehicleDocument(['2.1: 0603','2.1: 0604','FIN: WVWZZZ1KZBW123456','FIN: WVWZZZ1KZBW123457']),{}));
test('no confusion with subsequent printed labels',()=>assert.deepEqual(parseVehicleDocument(['D.1','D.3','2.1','2.2','X']),{}));
test('KBA manual input validation',()=>{assert.equal(validateKba({hsn:'0000',tsn:'000'}),'');assert.ok(validateKba({hsn:'60O3',tsn:'ABC'}));assert.ok(validateKba({hsn:'0603',tsn:'ABCD'}));assert.equal(validateKba({}),'');});
const {parseVehicleDocumentDetailed,mergeRecognition}=require('../src/vehicleDocument');
const {FIELDS,emptyVehicleFields}=require('../src/vehicleFields');
test('holder, all principal technical fields and multiline address',()=>{
 const values=parseVehicleDocument([
  'A: B AX 1234','C 1.1: Muster GmbH','C.1.2: Erika','C.1.3: Musterstraße 12','12345 Musterstadt',
  'X: 06/2028','I: 05.01.2020','D.1: VOLKSWAGEN','D.2: AU','VAR01','D.3: GOLF','E: WVWZZZ1KZBW123456',
  'B: 14.06.2019','2.1: 0603','2.2: BQX00001','P.1: 1968','P.2/P.4: 110/4000','P.3: Diesel',
  'R: Grau','F.1: 2100','F.2: 2050','G: 1450','O.1: 1500','S.1: 5','(18) 4258','(19) 1799','(20) 1452',
  '(15.1) 205/55 R16 91V','(22) Anhängerkupplung','Eintragung Test','(21) -'
 ]);
 assert.equal(values.holderName,'Muster GmbH');assert.equal(values.holderFirstNames,'Erika');
 assert.equal(values.holderAddress,'Musterstraße 12\n12345 Musterstadt');assert.equal(values.nextInspection,'06/2028');
 assert.equal(values.vehicleType,'AU\nVAR01');assert.equal(values.powerKw,'110');assert.equal(values.powerRpm,'4000');
 assert.equal(values.displacement,'1968');assert.equal(values.fuel,'Diesel');assert.equal(values.maxWeight,'2050');
 assert.equal(values.length,'4258');assert.equal(values.width,'1799');assert.equal(values.tires1,'205/55 R16 91V');
 assert.equal(values.remarks,'Anhängerkupplung\nEintragung Test');assert.equal(values.tsnFull,'BQX00001');
});
test('recognizes several coded fields in a row',()=>{
 const found=parseVehicleDocument(['D.1: VOLKSWAGEN D.3: GOLF','2.1 0603 2.2 BQX00001','P.1: 1968 P.3: DIESEL']);
 assert.equal(found.make,'VOLKSWAGEN');assert.equal(found.model,'GOLF');assert.equal(found.hsn,'0603');assert.equal(found.tsn,'BQX');assert.equal(found.displacement,'1968');assert.equal(found.fuel,'DIESEL');
});
test('spatial labels associate values in the correct column',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([
 b('C.1.1',.1,.1,.03),b('D.1',.55,.1,.03),b('Muster GmbH',.16,.1,.25),b('VOLKSWAGEN',.61,.1,.19),
 b('C.1.2',.1,.17,.03),b('Erika',.16,.17,.1),b('P.1',.55,.17,.03),b('1968',.61,.17,.07),
 b('C.1.3',.1,.24,.03),b('Musterstraße 12',.16,.24,.24),b('12345 Musterstadt',.16,.268,.25),
 b('S.1',.55,.24,.03),b('5',.61,.24,.02)
 ]);
 assert.equal(found.holderName,'Muster GmbH');assert.equal(found.make,'VOLKSWAGEN');assert.equal(found.holderFirstNames,'Erika');
 assert.equal(found.displacement,'1968');assert.equal(found.holderAddress,'Musterstraße 12\n12345 Musterstadt');assert.equal(found.seats,'5');
});
test('several scans combine nonoverlapping fields, keep disagreements for manual choice',()=>{
 const merged=mergeRecognition([parseVehicleDocumentDetailed(['D.1: VOLKSWAGEN','2.1: 0603']),parseVehicleDocumentDetailed(['D.3: GOLF','2.1: 0604'])]);
 assert.deepEqual(merged.suggestions,{make:'VOLKSWAGEN',model:'GOLF'});assert.deepEqual(merged.conflicts,{hsn:['0603','0604']});
});
test('schema has unique keys and legacy-compatible default strings',()=>{
 assert.equal(new Set(FIELDS.map(f=>f.key)).size,FIELDS.length);assert.ok(FIELDS.length>55);
 for(const f of FIELDS)assert.equal(emptyVehicleFields()[f.key],'');
});
test('integer field 22 is not confused with TSN field 2.2',()=>{
 const values=parseVehicleDocument(['(22) Testvermerk','(2.2) AXA00001']);
 assert.equal(values.remarks,'Testvermerk');assert.equal(values.tsn,'AXA');
});
test('PDF export includes holder and technical values, escaped',()=>{
 const {reportHtml}=require('../src/reportPdf');
 const html=reportHtml({type:'Test',title:'AX-Test'},{holderName:'Muster & Beispiel',holderFirstNames:'Erika',holderAddress:'Testweg 3\n12345 Testort',fuel:'Diesel',powerKw:'110'});
 for(const value of ['Muster &amp; Beispiel','Erika','Testweg 3','Diesel','110'])assert.ok(html.includes(value));
});
