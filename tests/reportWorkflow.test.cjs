const test = require('node:test');
const assert = require('node:assert/strict');
const {draft, progress, reviewIssues, filterReports, isReviewed} = require('../src/reportWorkflow');
test('legacy drafts keep existing fields, attachments, IDs and data',()=>{
  const existing={id:'a',title:'AX-12',damage:'Tür',photos:[{id:'p',path:'x'}],unknown:'preserved'};
  const r=draft(existing); assert.equal(r.id,'a'); assert.equal(r.unknown,'preserved'); assert.equal(r.damage,'Tür'); assert.deepEqual(r.photos,existing.photos); assert.equal(r.claimant,'');
});
test('new drafts have independent photo arrays',()=>{const a=draft();const b=draft();assert.notEqual(a.photos,b.photos);});
test('review does not imply a complete or finalized report',()=>{
  const r=draft({title:'AX-12',claimant:'Test',inspectionDate:'31.12.2026',damage:'Tür',photos:[{id:'p'}]}); const v={plate:'B-AX 7'};
  assert.deepEqual(reviewIssues(r,v),[]); assert.equal(progress(r,v).filter(x=>x.complete).length,4); assert.equal(isReviewed(r),false);
  assert.equal(progress({...r,status:'Zur Prüfung'},v).filter(x=>x.complete).length,5);
  assert.ok(reviewIssues({...r,photos:[]},v).some(x=>x.includes('Fotos')));
});
test('search and filters cover case, contact, vehicle, insurer and status',()=>{
  const reports=[draft({id:'1',title:'AX-17',claimant:'Müller',vehicleId:'v'}),draft({id:'2',title:'AX-18',insurer:'Beispiel',status:'Zur Prüfung'})];
  const vehicles=[{id:'v',plate:'B-AX 10',vin:'WVW123'}];
  assert.deepEqual(filterReports(reports,vehicles,'müller').map(r=>r.id),['1']);
  assert.deepEqual(filterReports(reports,vehicles,'b-ax').map(r=>r.id),['1']);
  assert.deepEqual(filterReports(reports,vehicles,'beispiel','Zur Prüfung').map(r=>r.id),['2']);
  assert.deepEqual(filterReports(reports,vehicles,'ax','Entwürfe').map(r=>r.id),['1']);
});
