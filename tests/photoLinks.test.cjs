const test=require('node:test');
const assert=require('node:assert/strict');
const {draft,reviewDetails}=require('../src/reportWorkflow');
const {applyFinding,removeFinding}=require('../src/reportContent');
const {photoMetadata,categorizePhoto}=require('../src/photoCategories');
const {linkTargets,photoLinkInfo,setPhotoLink,captureLink,linkedPhotoNumbers,zonePhotoCounts,reconcileFindingLinks,photoReferenceNarrative}=require('../src/photoLinks');
const {createRecordWriter}=require('../src/localRecords');
const {reportHtml}=require('../src/reportPdf');
const f={kind:'finding',id:'f1'},z={kind:'zone',id:'hood'};
function sample(){
 let r=draft({title:'AX-Foto-Test',damageZones:['hood'],oldDamage:'Alt separat',priorDamage:'Vor separat',photos:[{id:'p1',category:'damage',path:'ax-photos/a.jpg'},{id:'p2',category:'damage',path:'ax-photos/b.jpg'},{id:'p3',category:'old-damage',path:'ax-photos/c.jpg'}]});
 r={...r,...applyFinding(r,{zoneId:'door-fl',kind:'dent',note:'Türkante & <Test>'},'f1')};
 return r;
}
const assign=(r,id,target)=>({...r,photos:setPhotoLink(r.photos,id,target,r)});

test('only confirmed valid findings and marked zones are selectable, no automatic link',()=>{
 const r=sample();
 assert.deepEqual(linkTargets(r).map(t=>[t.kind,t.id]),[['finding','f1'],['zone','hood'],['zone','door-fl']]);
 assert.equal(photoLinkInfo(r.photos[0],r).status,'none');
 assert.throws(()=>setPhotoLink(r.photos,'p1',{kind:'zone',id:'roof'},r),/nicht mehr verfügbar/);
 assert.throws(()=>setPhotoLink(r.photos,'missing',f,r),/nicht eindeutig/);
 const dup={...r,damageFindings:[...r.damageFindings,r.damageFindings[0]]};
 assert.equal(linkTargets(dup).some(t=>t.kind==='finding'),false);
});
test('multiple photos per finding, map counts, precise reassignment and clearing',()=>{
 let r=sample();
 const original=r;
 r=assign(r,'p1',f);r=assign(r,'p2',f);
 assert.deepEqual(linkedPhotoNumbers(r,f),[1,2]);
 assert.deepEqual(zonePhotoCounts(r),{'door-fl':2});
 r=assign(r,'p2',z);
 assert.deepEqual(linkedPhotoNumbers(r,f),[1]);
 assert.deepEqual(zonePhotoCounts(r),{'door-fl':1,hood:1});
 r=assign(r,'p1',null);
 assert.deepEqual(zonePhotoCounts(r),{hood:1});
 assert.deepEqual(r.photos[0],original.photos[0]);
 assert.deepEqual(r.photos[2],original.photos[2]);
});
test('capture metadata checked and assignment never carries into old/prior or other photo categories',()=>{
 const r=sample();
 assert.deepEqual(captureLink(r,f,'damage'),{damageLink:f});
 assert.deepEqual(captureLink(r,f,'old-damage'),{});
 assert.deepEqual(captureLink(r,null,'damage'),{});
 assert.throws(()=>captureLink(r,{kind:'zone',id:'roof'},'damage'),/erneut auswählen/);
 assert.throws(()=>setPhotoLink(r.photos,'p3',f,r),/Nur aktuelle Schadenfotos/);
 let linked=assign(r,'p1',f).photos;
 for(const category of ['old-damage','prior-damage','front-left']){
  const changed=categorizePhoto(linked,'p1',category);
  assert.equal(changed[0].damageLink,undefined);
  assert.equal(photoMetadata({...linked[0],category},linked[0].path).damageLink,undefined);
 }
});
test('saved photo metadata preserves exact report link, IDs and paths; legacy photos unchanged',()=>{
 const r=assign(sample(),'p1',f);
 assert.deepEqual(photoMetadata(r.photos[0],r.photos[0].path),r.photos[0]);
 assert.deepEqual(photoMetadata(r.photos[1],r.photos[1].path),r.photos[1]);
 const stored=JSON.parse(JSON.stringify(draft(r)));
 assert.equal(photoLinkInfo(stored.photos[0],stored).label,'Tür vorne links – Delle: Türkante & <Test>');
 assert.equal(photoLinkInfo(stored.photos[1],stored).status,'none');
});
test('queued save preserves link on existing stored photo and does not lose path or copy a new file',async()=>{
 let r=sample(),data={vehicles:[],reports:[{...r,id:'r'}]};
 const writer=createRecordWriter({getData:()=>data,preparePhotos:async photos=>({photos:photos.map(p=>photoMetadata(p,p.path)),created:[]}),write:async()=>{},onCommit:next=>{data=next},removePhotoFiles:async()=>{},unusedPhotoPaths:()=>[]});
 const altered={...assign(r,'p1',f),id:'r'};
 await writer('reports',altered);
 assert.deepEqual(data.reports[0].photos[0],altered.photos[0]);
 assert.equal(data.reports[0].photos[0].path,'ax-photos/a.jpg');
});
test('editing/removing a finding resets its photo links without deleting the photos; same finding retains',()=>{
 let r=assign(assign(sample(),'p1',f),'p2',z);
 const same=applyFinding(r,r.damageFindings[0],'f1');
 assert.deepEqual(reconcileFindingLinks(r,same.damageFindings),r.photos);
 const changed=applyFinding(r,{zoneId:'door-fr',kind:'dent'},'f1');
 const renamed=applyFinding(r,{...r.damageFindings[0],note:'geändert'},'f1');
 for(const patch of [changed,renamed,removeFinding(r,'f1')]){
  const photos=reconcileFindingLinks(r,patch.damageFindings);
  assert.equal(photos.length,3);assert.equal(photos[0].damageLink,undefined);
  assert.equal(photos[0].path,r.photos[0].path);
  assert.deepEqual(photos[1],r.photos[1]);assert.deepEqual(photos[2],r.photos[2]);
 }
});
test('stale or duplicate links stay visible for review rather than silently referring to a different finding',()=>{
 let r=assign(sample(),'p1',f);
 const stale={...r,damageFindings:[]};
 assert.equal(photoLinkInfo(stale.photos[0],stale).status,'invalid');
 assert.deepEqual(linkedPhotoNumbers(stale,f),[]);
 assert.ok(reviewDetails(stale,null).some(x=>x.code==='photo-links-review'));
 assert.deepEqual(reconcileFindingLinks(stale,[]),stale.photos);
 const dup={...r,photos:[...r.photos,r.photos[0]]};
 assert.equal(photoLinkInfo(dup.photos[0],dup).status,'invalid');
 assert.throws(()=>setPhotoLink(dup.photos,'p1',null,dup),/nicht eindeutig/);
});
test('removing a map mark does not delete documentation but flags the association and PDF caption',()=>{
 let r=assign(sample(),'p1',z);
 r={...r,damageZones:r.damageZones.filter(x=>x!=='hood')};
 assert.equal(photoLinkInfo(r.photos[0],r).unmarked,true);
 assert.equal(linkTargets(r).some(t=>t.kind==='zone'&&t.id==='hood'),false);
 assert.ok(reviewDetails(r,null).some(x=>x.code==='photo-links-review'));
 const html=reportHtml(r,null,[{id:'p1',source:'Gutachten',category:'damage',base64:'YWJjZA=='}]);
 assert.match(html,/Motorhaube \(Bereich nicht markiert – prüfen\) – Bild 1/);
});
test('export links are resolved by exact report-photo identity; numbered cross references follow export ordering',()=>{
 let r=assign(assign(sample(),'p1',f),'p2',f);
 const pictures=[{id:'p2',source:'Gutachten',category:'damage',base64:'YWJjZA=='},{id:'p1',source:'Fahrzeug',category:'damage',base64:'YWJjZA=='},{id:'p1',source:'Gutachten',category:'damage',base64:'YWJjZA=='},{id:'p3',source:'Gutachten',category:'old-damage',base64:'YWJjZA=='}];
 assert.equal(photoReferenceNarrative(r,pictures),'Tür vorne links – Delle: Türkante & <Test> – Bilder 1, 3');
 const html=reportHtml(r,null,pictures);
 assert.match(html,/Fotoverweise/);
 assert.match(html,/Türkante &amp; &lt;Test&gt; – Bilder 1, 3/);
 assert.match(html,/1\. Gutachten – Schadensbereiche · Tür vorne links/);
 assert.match(html,/3\. Gutachten – Schadensbereiche · Tür vorne links/);
 assert.doesNotMatch(html,/2\. Fahrzeug – Schadensbereiche · Tür vorne links/);
 assert.doesNotMatch(html,/4\. Gutachten – Altschaden · Tür vorne links/);
 assert.doesNotMatch(html,/<Test>/);
 assert.doesNotMatch(reportHtml(r,null,[]),/Fotoverweise/);
});
test('review reports general damage photos without assignment, but does not block optional photo linkage',()=>{
 let r=sample();
 const hint=reviewDetails(r,null).find(x=>x.code==='damage-photo-unlinked');
 assert.equal(hint.severity,'hint');assert.equal(hint.step,3);
 r=assign(assign(r,'p1',f),'p2',z);
 assert.equal(reviewDetails(r,null).some(x=>x.code==='damage-photo-unlinked'||x.code==='findings-photo-coverage'),false);
});
test('deleting a picture removes its reference and renumbers remaining pictures from actual export',()=>{
 let r=assign(assign(sample(),'p1',f),'p2',f);
 r={...r,photos:r.photos.filter(p=>p.id!=='p1')};
 assert.deepEqual(linkedPhotoNumbers(r,f),[1]);
 const pictures=r.photos.map(p=>({id:p.id,source:'Gutachten',category:p.category,base64:'YWJjZA=='}));
 assert.match(photoReferenceNarrative(r,pictures),/– Bild 1$/);
 const html=reportHtml(r,null,pictures);
 assert.match(html,/Bild 1\. Gutachten – Schadensbereiche · Tür vorne links/);
 assert.doesNotMatch(html,/Bild 2\. Gutachten – Altschaden · Tür vorne links/);
});
