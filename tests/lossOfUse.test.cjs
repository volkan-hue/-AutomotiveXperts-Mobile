const test=require('node:test');
const assert=require('node:assert/strict');
const {rateCents,parseRateRows,parseVehicleRows,suggestGroup,createRateTable,addRateTable,readRateTables,pickRate,dayCount,formatEuro,lossOfUseResult,lossOfUsePdfRows}=require('../src/lossOfUse');
const {draft,reviewDetails}=require('../src/reportWorkflow');
const {reportHtml}=require('../src/reportPdf');
const v={id:'v1',plate:'AX TEST',hsn:'1234',tsn:'ABC',tsnFull:'ABC12345',make:'Fiktiv',model:'Test'};
const fakeForm={source:'Fiktive Prüftabelle',version:'TEST-1',rights:'own',rowsText:'TEST;12,34\nTEST2;23.45'};
const complete=()=>draft({vehicleId:'v1',lossOfUseRate:pickRate(createRateTable(fakeForm),'TEST',v),lossOfUseDays:'6',lossOfUsePeriod:'repair'});
test('positive exact cent rates and whole days; reject ambiguous or invalid inputs',()=>{
 assert.equal(rateCents('12,34'),1234);assert.equal(rateCents('12.3'),1230);assert.equal(rateCents('12'),1200);
 for(const x of ['','-1','0','1.200,00','12,345','12e3','1.','.1'])assert.throws(()=>rateCents(x));
 assert.equal(dayCount('0'),0);assert.equal(dayCount('006'),6);
 for(const x of ['', '-1','1,5','1.5','2e1'])assert.throws(()=>dayCount(x));
});
test('table parsing rejects ambiguous or duplicate groups and invalid rows',()=>{
 assert.deepEqual(parseRateRows(fakeForm.rowsText),[{group:'TEST',cents:1234},{group:'TEST2',cents:2345}]);
 for(const x of ['A;12\na;13','<>;12','A;0','A;12;13','A,12',''])assert.throws(()=>parseRateRows(x));
});
test('third-party table requires documented software permission and version',()=>{
 assert.throws(()=>createRateTable({...fakeForm,rights:'licensed'}),/freigabe/i);
 assert.throws(()=>createRateTable({...fakeForm,version:''}),/Tabellenstand/);
 assert.throws(()=>createRateTable({...fakeForm,rights:''}),/autorisierte/);
 assert.equal(createRateTable({...fakeForm,rights:'licensed',permission:'Fiktiver Nachweis'}).permission,'Fiktiver Nachweis');
});
test('no bundled tables, persistent version history, no overwrite of same source and version',()=>{
 assert.deepEqual(readRateTables(null),[]);
 let tables=addRateTable([],fakeForm);
 assert.throws(()=>addRateTable(tables,{...fakeForm,version:'test-1',rowsText:'TEST;99'}),/bereits gespeichert/);
 tables=addRateTable(tables,{...fakeForm,version:'TEST-2',rowsText:'TEST;99'});
 assert.equal(tables.length,2);
 assert.deepEqual(readRateTables(JSON.stringify(tables)),tables);
 assert.throws(()=>readRateTables('{"invalid":true}'));
 assert.throws(()=>readRateTables(JSON.stringify([{...tables[0],rows:[{group:'TEST',cents:-1}]}])));
});
test('exact selected group and assigned vehicle required',()=>{
 const table=createRateTable(fakeForm);
 assert.throws(()=>pickRate(table,'MISSING',v),/Gruppe fehlt/);
 assert.throws(()=>pickRate(table,'TEST',null),/Fahrzeug/);
 assert.equal(pickRate(table,'test',v).cents,1234);
});
test('case snapshot is immutable against later table revisions and calculates exact cents',()=>{
 const r=complete();
 const later=pickRate(createRateTable({...fakeForm,version:'TEST-2',rowsText:'TEST;99'}),'TEST',v);
 assert.equal(later.cents,9900);
 assert.equal(lossOfUseResult(r,v).totalCents,7404);
 assert.equal(formatEuro(7404),'74,04 €');
 assert.equal(lossOfUseResult({...r,lossOfUseDays:'0'},v).totalCents,0);
 assert.equal(r.lossOfUseRate.version,'TEST-1');
});
test('partial, malformed and stale vehicle assignments never show a total',()=>{
 const r=complete();
 for(const patch of [{lossOfUsePeriod:''},{lossOfUseRate:null},{lossOfUseDays:'2,5'},{vehicleId:'v2'},{lossOfUsePeriod:'other'},{lossOfUseRate:{...r.lossOfUseRate,cents:0}}]){
  const result=lossOfUseResult({...r,...patch},v);assert.equal(result.totalCents,null);assert.ok(result.problem);
 }
 assert.equal(lossOfUseResult({...r,lossOfUsePeriod:'other',lossOfUseNote:'Fiktive Begründung'},v).totalCents,7404);
});
test('legacy cases not forced to calculate, active incomplete input flagged for review',()=>{
 assert.equal(lossOfUseResult(draft({id:'old'})).active,false);
 assert.equal(reviewDetails(draft(),null).filter(x=>x.code==='loss-of-use').length,0);
 assert.equal(reviewDetails(draft({lossOfUseDays:'5'}),null).find(x=>x.code==='loss-of-use').step,4);
 assert.equal(reviewDetails(complete(),v).filter(x=>x.code==='loss-of-use').length,0);
});
test('PDF shows case group, version, days, amount and explicit draft status; invalid amount not printed',()=>{
 const r=complete(),html=reportHtml(r,v);
 for(const v of ['Nutzungsausfall (Berechnungsentwurf)','Fiktive Prüftabelle','TEST-1','12,34 €','74,04 €','Geprüfte Ausfalltage'])assert.ok(html.includes(v),v);
 const wrong=reportHtml({...r,vehicleId:'other'},v);assert.ok(wrong.includes('Nicht berechnet'));assert.ok(!wrong.includes('74,04 €'));
 assert.equal(lossOfUsePdfRows(draft()).length,0);
});

test('optional authorized HSN/TSN mapping gives only exact unambiguous groups',()=>{
 const t=createRateTable({...fakeForm,vehicleRowsText:'1234;ABC;TEST\n4321;AAA;TEST2'});
 assert.deepEqual(suggestGroup(t,v),{group:'TEST',keys:['1234/ABC']});
 assert.equal(suggestGroup(t,{...v,hsn:'9999'}),null);
 assert.equal(suggestGroup(t,{...v,tsn:'ABX',tsnFull:'ABX12345'}),null);
 assert.equal(suggestGroup(t,{...v,tsnFull:'ZZZ12345'}),null);
 const conflict=createRateTable({...fakeForm,vehicleRowsText:'1234;ABC;TEST\n1234;ABC12345;TEST2'});
 assert.equal(suggestGroup(conflict,v),null);
 assert.throws(()=>createRateTable({...fakeForm,vehicleRowsText:'1234;ABC;MISSING'}));
 assert.throws(()=>createRateTable({...fakeForm,vehicleRowsText:'1234;ABC;TEST\n1234;ABC;TEST'}));
 assert.equal(suggestGroup(createRateTable(fakeForm),v),null);
});
test('day rate can appear in the report without guessing an unknown total',()=>{
 const r={...complete(),lossOfUseDays:''};
 assert.equal(lossOfUseResult(r,v).pending,true);
 assert.equal(lossOfUseResult(r,v).totalCents,null);
 assert.ok(reportHtml(r,v).includes('Gesamtbetrag offen'));
 assert.ok(!reviewDetails(r,v).some(x=>x.code==='loss-of-use'));
 assert.ok(reviewDetails(r,v).some(x=>x.code==='loss-of-use-days'));
});
test('vehicle identity changes invalidate the old selected rate; loss is separate from billing',()=>{
 const r=complete();
 assert.equal(lossOfUseResult(r,{...v,tsn:'XYZ'}).totalCents,null);
 assert.ok(lossOfUseResult(r,{...v,firstRegistration:'01.01.2012'}).problem);
 const {feeBasis}=require('../src/officeLedger');
 const invoiceReport={...r,repairCost:'1000',depreciation:'100'};
 assert.equal(feeBasis(invoiceReport,'repair'),110000);
});
