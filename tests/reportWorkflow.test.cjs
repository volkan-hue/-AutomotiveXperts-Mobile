const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeReport,reviseReport,decimalHundredths,feeTotals,numericIssues,stepChecks,reviewIssues,filterReports}=require('../src/reportWorkflow');
test('legacy records retain linked vehicle, images, text and unknown metadata',()=>{
  const existing={id:'a',title:'AX-01',vehicleId:'v1',damage:'Befund',notes:'Notiz',status:'Entwurf',photos:[{id:'p',path:'ax-photos/p.jpg',category:'damage'}],custom:'keep'};
  const r=normalizeReport(existing);
  for (const key of Object.keys(existing)) assert.deepEqual(r[key],existing[key]);
  assert.equal(r.client,''); assert.equal(r.vatRate,'19'); assert.equal(r.type,'');
});
test('editing a reviewed report returns it to in-progress',()=>{
  assert.equal(reviseReport({status:'Zur Prüfung'},{damage:'neu'}).status,'In Bearbeitung');
  assert.equal(reviseReport({status:'Entwurf'},{damage:'neu'}).status,'Entwurf');
});
test('money amounts are decimal cents; ambiguous or negative input is rejected',()=>{
  assert.equal(decimalHundredths('12,34'),1234);
  assert.equal(decimalHundredths('12.3'),1230);
  assert.equal(decimalHundredths('0'),0);
  assert.equal(decimalHundredths(''),null);
  for(const v of ['-2','1.000,00','1,000','abc','1e3']) assert.ok(Number.isNaN(decimalHundredths(v)));
});
test('fees show calculated net, editable tax and gross; missing values are not invented',()=>{
  assert.equal(feeTotals(normalizeReport()),null);
  assert.deepEqual(feeTotals(normalizeReport({baseFee:'100,05',photoFee:'10',vatRate:'19'})),{net:11005,vat:2091,gross:13096});
  assert.deepEqual(feeTotals(normalizeReport({baseFee:'100',vatRate:'0'})),{net:10000,vat:0,gross:10000});
  assert.equal(feeTotals(normalizeReport({baseFee:'100',vatRate:''})),null);
  assert.equal(feeTotals(normalizeReport({baseFee:'100',vatRate:'101'})),null);
  assert.ok(numericIssues(normalizeReport({repairNet:'abc',repairDays:'3.5'})).length===2);
});
test('review does not require fee or optional photo slots and does not invent a vehicle',()=>{
  const r=normalizeReport({type:'Haftpflichtschaden',title:'AX-01',inspectionDate:'31.12.2026',client:'Demo',condition:'gut',damage:'Stoßfänger',repairNet:'0'});
  assert.ok(reviewIssues(r,null).includes('Fahrzeug'));
  assert.deepEqual(reviewIssues(r,{plate:'DE-MO 1'}),[]);
  assert.equal(stepChecks(r,{plate:'DE-MO 1'}).fee,false);
  assert.ok(reviewIssues({...r,repairNet:'abc'},{plate:'DE-MO 1'}).length);
  assert.ok(reviewIssues({...r,inspectionDate:'31.02.2026'},{plate:'DE-MO 1'}).includes('Auftrag'));
  assert.ok(reviewIssues({...r,type:''},{plate:'DE-MO 1'}).includes('Auftrag'));
  assert.ok(numericIssues({...r,baseFee:'100',vatRate:''}).includes('Umsatzsteuer (0–100 %)'));
});
test('valuation requires manually entered market value, not repair costs',()=>{
  const r=normalizeReport({type:'Wertgutachten',title:'Wert',inspectionDate:'31.12.2026',client:'Demo',condition:'gut',notes:'Bewertung',marketValue:'12000'});
  assert.deepEqual(reviewIssues(r,{vin:'test'}),[]);
  assert.ok(reviewIssues({...r,marketValue:''},{vin:'test'}).includes('Kalkulation & Werte'));
});
test('search filters case fields and linked vehicle while honoring status',()=>{
  const reports=[normalizeReport({id:'1',title:'AX-01',vehicleId:'v',status:'Entwurf'}),normalizeReport({id:'2',title:'AX-02',status:'Zur Prüfung'})];
  assert.deepEqual(filterReports(reports,[{id:'v',plate:'B-TEST 1'}],'test').map(r=>r.id),['1']);
  assert.deepEqual(filterReports(reports,[],'ax','Zur Prüfung').map(r=>r.id),['2']);
});
