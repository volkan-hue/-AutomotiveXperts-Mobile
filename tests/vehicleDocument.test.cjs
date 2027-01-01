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
test('holder fields tolerate OCR code errors without changing values',()=>{
 const found=parseVehicleDocument(['(C.l.I) Muster & Söhne GmbH','C I 2. Anna Maria','C13: Testweg 17','27404 Beispielstadt','D.1: TEST']);
 assert.equal(found.holderName,'Muster & Söhne GmbH');
 assert.equal(found.holderFirstNames,'Anna Maria');
 assert.equal(found.holderAddress,'Testweg 17\n27404 Beispielstadt');
 assert.equal(found.make,'TEST');
});
test('spatial holder labels can be well left of separately recognized names and address',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([
 b('C.1.I',.05,.10,.045), b('Beispiel',.27,.10,.12), b('GmbH',.40,.10,.07),
 b('D.1: TEST',.60,.10,.25), b('C.1.2',.05,.18,.045), b('Anna Maria',.27,.18,.19),
 b('C.1.3',.05,.26,.045), b('Musterweg 100',.27,.26,.20), b('27404 Beispielstadt',.28,.302,.23),
 b('P.1: 1968',.60,.26,.17),b('C.4c',.05,.38,.04),b('Der Inhaber ist nicht Eigentümer',.27,.38,.30)
 ]);
 assert.equal(found.holderName,'Beispiel GmbH');assert.equal(found.holderFirstNames,'Anna Maria');
 assert.equal(found.holderAddress,'Musterweg 100\n27404 Beispielstadt');
 assert.equal(found.make,'TEST');assert.equal(found.displacement,'1968');
});
test('inline C.1.3 keeps separately recognized postal continuation',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([
 b('C.1.3 Musterstraße 99',.05,.30,.40),b('27404 Musterstadt',.20,.34,.25),
 b('D.1: TEST',.58,.30,.23),b('C.4c',.05,.40,.05),b('Der Inhaber der Zulassungsbescheinigung',.20,.40,.35)
 ]);
 assert.equal(found.holderAddress,'Musterstraße 99\n27404 Musterstadt');
});
test('holder values below their field labels stay in the holder column',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([
 b('C.1.1',.06,.10,.045,.014),b('Musterfrau',.06,.128,.26),b('D.1',.55,.10,.04),b('TEST',.62,.10,.16),
 b('C.1.2',.06,.19,.045,.014),b('Erika',.06,.215,.12),
 b('C.1.3',.06,.28,.045,.014),b('Beispielweg 5',.06,.31,.23),b('27404 Testort',.06,.35,.23)
 ]);
 assert.equal(found.holderName,'Musterfrau');assert.equal(found.holderFirstNames,'Erika');
 assert.equal(found.holderAddress,'Beispielweg 5\n27404 Testort');
});
test('do not treat a boilerplate header or other column as a holder value',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([
 b('C.1.1',.05,.10,.04),b('D.1',.30,.10,.04),b('TEST',.38,.10,.17),
 b('C.1.2',.05,.20,.04),b('C.1.3',.05,.30,.04),b('C.4c',.05,.35,.04),
 b('Der Inhaber darf nicht als Eigentümer angesehen werden',.16,.35,.4)
 ]);
 assert.equal(found.holderName,undefined);assert.equal(found.holderFirstNames,undefined);assert.equal(found.holderAddress,undefined);
 assert.equal(found.make,'TEST');
});
test('address crops merge only if identical words are contained in longer candidate',()=>{
 const merged=mergeRecognition([parseVehicleDocumentDetailed(['C.1.3: Musterweg 12']),parseVehicleDocumentDetailed(['C.1.3: Musterweg 12','27404 Musterstadt'])]);
 assert.equal(merged.suggestions.holderAddress,'Musterweg 12\n27404 Musterstadt');
 const conflict=mergeRecognition([parseVehicleDocumentDetailed(['C.1.3: Musterweg 12']),parseVehicleDocumentDetailed(['C.1.3: Musterweg 13','27404 Musterstadt'])]);
 assert.equal(conflict.suggestions.holderAddress,undefined);assert.equal(conflict.conflicts.holderAddress.length,2);
});
test('technical scan with no holder still requests fallback; holder-only scan cannot change FIN',()=>{
 const {needsHolderFallback,holderOnly}=require('../src/vehicleDocument');
 const technical=parseVehicleDocumentDetailed(['A: HH AB 1234','B: 14.06.2019','D.1: TEST','D.3: DEMO','E: WVWZZZ1KZBW123456','2.1: 0603','2.2: BQX00001']);
 assert.ok(Object.keys(technical.suggestions).length>=6);assert.ok(needsHolderFallback(technical));
 const holder=holderOnly(parseVehicleDocumentDetailed(['C.1.1: Muster','C.1.2: Erika','C.1.3: Musterweg 12','27404 Testort','E: WVWZZZ1KZBW123457']));
 assert.equal(needsHolderFallback(holder),false);assert.equal(holder.suggestions.vin,undefined);
 assert.equal(mergeRecognition([technical,holder]).suggestions.vin,'WVWZZZ1KZBW123456');
});
test('holder address combines adjacent house number, postal code and town OCR fragments',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([
 b('C.1.3',.05,.25,.04),b('Beispielstraße',.21,.25,.19),b('13b',.41,.25,.05),
 b('27404',.21,.29,.075),b('Testort',.30,.29,.15),b('D.1: TEST',.59,.25,.20),b('C.4c',.05,.36,.04)
 ]);
 assert.equal(found.holderAddress,'Beispielstraße 13b\n27404 Testort');
});
test('fallback supplements missing or incomplete holder fields, not complete primary names',()=>{
 const {needsHolderFallback,holderOnly}=require('../src/vehicleDocument');
 const primary={suggestions:{holderName:'Musterfrau',holderFirstNames:'Erika',holderAddress:'Testweg 4'}};
 const fallback={suggestions:{holderName:'Musterfran',holderFirstNames:'Erika',holderAddress:'Testweg 4\n27404 Testort',vin:'WVWZZZ1KZBW123456'}};
 assert.equal(needsHolderFallback(primary),true);
 assert.deepEqual(holderOnly(fallback,primary),{suggestions:{holderAddress:'Testweg 4\n27404 Testort'},conflicts:{}});
 assert.equal(needsHolderFallback(mergeRecognition([primary,holderOnly(fallback,primary)])),false);
});

test('inline holder code and value can be completed by an adjacent name suffix or house number',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([
 b('C.1.1 Beispiel',.05,.10,.27), b('GmbH',.329,.10,.09), b('D.1: TEST',.57,.10,.19),
 b('C.1.2 Anna',.05,.20,.25), b('Maria',.309,.20,.10),
 b('C.1.3 Testweg',.05,.30,.27), b('13b',.329,.30,.06), b('27404 Testort',.20,.34,.23), b('C.4c',.05,.40,.05)
 ]);
 assert.equal(found.holderName,'Beispiel GmbH');
 assert.equal(found.holderFirstNames,'Anna Maria');
 assert.equal(found.holderAddress,'Testweg 13b\n27404 Testort');
 assert.equal(found.make,'TEST');
});
test('inline holder fragments never extend across the next field label',()=>{
 const b=(text,x,y,width=.09,height=.02)=>({text,x,y,width,height});
 const found=parseVehicleDocument([b('C.1.1 Muster',.05,.10,.25),b('D.1',.31,.10,.04),b('TEST',.36,.10,.13)]);
 assert.equal(found.holderName,'Muster');assert.equal(found.make,'TEST');
});
