const test=require('node:test');
const assert=require('node:assert/strict');
const {contactMatches,contactPatch,insuranceRecognition,insurancePatch,nextReportStep,scheduleOverview,invoiceOverview}=require('../src/quickIntake');
const {draft}=require('../src/reportWorkflow');
const date=new Date(2027,0,2,12);

test('reuse contact alone, explicitly clears absent fields and never carries prior claim data',()=>{
 const old={id:'a',claimant:'Test Person',claimantAddress:'Testweg 1',phone:'',email:'test@example.invalid',claimNumber:'ALTE-123',insurer:'Alt',opponentPlate:'HH-AA 123'};
 assert.deepEqual(contactPatch(old),{claimant:'Test Person',claimantAddress:'Testweg 1',phone:'',email:'test@example.invalid'});
 assert.throws(()=>contactPatch({phone:'123'}));
 assert.deepEqual(contactMatches([old,{id:'b',claimant:'Test Person'}],'b','test'),[old]);
 assert.deepEqual(contactMatches([old],'b','t'),[]);
});
test('only explicit insurance fields are suggested; ignores letter date, policy and sender',()=>{
 const result=insuranceRecognition('ABC Versicherung GmbH\nVersicherung: Test Versicherung AG\nVertragsnummer: 123000\nDatum: 04.01.2027\nSchaden-Nr.: AX-12/34\nSchadendatum: 2.1.2027\nGegner: Test\n');
 assert.deepEqual(result,{suggestions:{insurer:'Test Versicherung AG',claimNumber:'AX-12/34',incidentDate:'02.01.2027'},conflicts:{}});
 assert.deepEqual(insuranceRecognition('Versicherungsnummer: 1234\nBriefdatum: 01.01.2027\nSchadendatum: 31.02.2027'),{suggestions:{},conflicts:{}});
});
test('OCR conflicting values never preselect; duplicates stay unique',()=>{
 const result=insuranceRecognition([{text:'Schadennummer: A123'},{text:'Schadennummer: B234'},{text:'Schadennummer: A123'},{text:'Versicherer: Test AG'}]);
 assert.deepEqual(result,{suggestions:{insurer:'Test AG'},conflicts:{claimNumber:['A123','B234']}});
 assert.deepEqual(insurancePatch({insurer:'Test AG',claimNumber:'',incidentDate:'',opponentPlate:'A'}),{insurer:'Test AG'});
 assert.throws(()=>insurancePatch({incidentDate:'29.02.2027'}));
 assert.throws(()=>insurancePatch({claimNumber:'kein Wert'}));
});
test('resume next actual blocker rather than copying steps or treating review as release',()=>{
 const r=draft({title:'AX-1',claimant:'Test'});
 assert.equal(nextReportStep(r,null),1);
 assert.equal(nextReportStep(r,{plate:'HH-TEST 1'}),2);
 assert.equal(nextReportStep({...r,status:'Zur Prüfung'},null),4);
});
test('schedule separately tracks planned inspection and follow-up with local date, never actual inspection',()=>{
 const reports=[
  {id:'a',title:'AX-A',plannedInspectionDate:'02.01.2027',inspectionDate:'31.12.2026',followUpDate:'01.01.2027',followUpNote:'Test'},
  {id:'b',title:'AX-B',plannedInspectionDate:'03.01.2027',followUpDate:'02.01.2027'},
  {id:'c',inspectionDate:'02.01.2027',followUpDate:'31.02.2027'},
  {id:'d',followUpDate:''},
 ];
 const result=scheduleOverview(reports,date);
 assert.equal(result.today,1);assert.equal(result.due,2);
 assert.equal(result.tasks.length,4);assert.equal(result.tasks[0].reportId,'a');assert.equal(result.tasks[0].kind,'Wiedervorlage');
 assert.equal(result.tasks[3].isToday,false);
 assert.equal(scheduleOverview([{...reports[0],followUpDate:''}],date).due,0);
});
test('dashboard reads genuine test balances and overdue status, deducts partial payments, never counts drafts',()=>{
 const result=invoiceOverview({version:1,invoices:[
  {gross:11900,dueDate:'01.01.2027',payments:[{amount:1900}]},
  {gross:2000,dueDate:'02.01.2027',payments:[]},
  {gross:900,dueDate:'01.01.2027',payments:[{amount:900}]}
 ],invoiceDrafts:[{gross:100000}]},date);
 assert.deepEqual(result,{balance:12000,overdue:1,open:2});
 assert.deepEqual(invoiceOverview({version:1,invoices:[]},date),{balance:0,overdue:0,open:0});
 assert.throws(()=>invoiceOverview({version:1,invoices:[{gross:100,payments:[{amount:101}],dueDate:'01.01.2027'}]},date));
 assert.throws(()=>invoiceOverview({version:1,invoices:[{gross:100,payments:[],dueDate:'?'}]},date));
});
