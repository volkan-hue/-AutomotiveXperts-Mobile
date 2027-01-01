const test=require('node:test');const assert=require('node:assert/strict');
const {ZONES,toggleZone,zoneLabels}=require('../src/damageZones');
const {parseGermanDate,formatGermanDate,nextCaseNumber}=require('../src/reportDates');
const {draft,progress,reviewIssues}=require('../src/reportWorkflow');
const {reportHtml}=require('../src/reportPdf');
test('unique damage zones, multi-selection and deselection do not mutate old report',()=>{
 assert.equal(ZONES.length,15);assert.equal(new Set(ZONES.map(z=>z.id)).size,ZONES.length);
 const a=toggleZone([],'hood');const b=toggleZone(a,'door-fl');assert.deepEqual(a,['hood']);assert.deepEqual(zoneLabels(b),['Motorhaube','Tür vorne links']);assert.deepEqual(toggleZone(b,'hood'),['door-fl']);assert.deepEqual(toggleZone(b,'invalid'),b);
});
test('legacy drafts default to no selected zones, selected zones remain in saved draft',()=>{
 assert.deepEqual(draft({title:'Alt',id:'1'}).damageZones,[]);const r=draft({title:'Test',inspectionDate:'31.12.2026',damageZones:['hood']});assert.equal(progress(r,null)[2].complete,true);assert.ok(!reviewIssues(r,null).some(x=>x.includes('Schaden oder')));
});
test('calendar accepts a valid leap date and rejects invalid dates',()=>{
 assert.equal(formatGermanDate(parseGermanDate('29.02.2028')),'29.02.2028');assert.equal(parseGermanDate('29.02.2026'),null);assert.equal(parseGermanDate('31.04.2026'),null);assert.equal(parseGermanDate('foo'),null);
});
test('case numbers advance within a local year even if labels are edited',()=>{
 const today=new Date(2026,11,31);assert.equal(nextCaseNumber([],today),'AX-2026-0001');assert.equal(nextCaseNumber([{title:'AX-2025-0131'},{title:'AX-2026-0010'},{title:'Mein Gutachten',assignedNumber:'AX-2026-0012'}],today),'AX-2026-0013');assert.equal(nextCaseNumber([{title:'AX-2026-0012'}],new Date(2027,0,1)),'AX-2027-0001');
});
test('PDF template escapes entered content, includes damage zones and label, and embeds supplied images',()=>{
 const html=reportHtml(draft({title:'<script>evil</script>',claimant:'Test & Co',damageZones:['door-fl'],repairCost:'0'}),{plate:'TEST'},[{base64:'YWJjZA==',source:'Gutachten',category:'damage'}],'31.12.2026');
 assert.ok(!html.includes('<script>'));for (const value of ['&lt;script&gt;evil&lt;/script&gt;','Test &amp; Co','Tür vorne links','0 €','NICHT FREIGEGEBEN','data:image/jpeg;base64,YWJjZA==','Schadensbereiche'])assert.ok(html.includes(value),value);
});
const {createRecordWriter}=require('../src/localRecords');
test('autosave serializes queued report and vehicle writes without losing new data or copying the same photo again',async()=>{
 let data={vehicles:[],reports:[]},copies=0;const deleted=[];
 const save=createRecordWriter({getData:()=>data,preparePhotos:async photos=>({photos:photos.map(p=>p.path?p:{id:p.id,path:'photo-'+(++copies),category:p.category}),created:[]}),write:async()=>new Promise(r=>setTimeout(r,5)),onCommit:next=>{data=next},removePhotoFiles:async paths=>deleted.push(...paths),unusedPhotoPaths:()=>[]});
 const photo={id:'p',uri:'file://s',category:'damage'};
 await Promise.all([save('reports',{id:'r',title:'old',photos:[photo]}),save('vehicles',{id:'v',plate:'TEST'}),save('reports',{id:'r',title:'new',vehicleId:'v',photos:[{...photo,category:'old-damage'}]})]);
 assert.equal(data.reports.length,1);assert.equal(data.reports[0].title,'new');assert.equal(data.reports[0].photos[0].category,'old-damage');assert.equal(data.vehicles[0].id,'v');assert.equal(copies,1);
});
test('failed write cleans only uncommitted photos and subsequent save can succeed',async()=>{
 let data={vehicles:[],reports:[{id:'r',title:'old',photos:[{id:'existing',path:'existing'}]}]},fail=true;const deleted=[];
 const save=createRecordWriter({getData:()=>data,preparePhotos:async()=>({photos:[{id:'new',path:'new'}],created:['new']}),write:async()=>{if(fail)throw Error('disk')},onCommit:next=>{data=next},unusedPhotoPaths:()=>['existing'],removePhotoFiles:async paths=>deleted.push(...paths)});
 await assert.rejects(save('reports',{id:'r',title:'new',photos:[]}));assert.equal(data.reports[0].title,'old');assert.deepEqual(deleted,['new']);fail=false;await save('reports',{id:'r',title:'new',photos:[]});assert.equal(data.reports[0].title,'new');assert.deepEqual(deleted,['new','existing']);
});

test('report PDF retains value source tax basis and does not invent a basis for older offers',()=>{
 const html=reportHtml(draft({title:'AX-Test',replacementValue:'5000',replacementValueSource:{provider:'VALUEpilot',reference:'T',date:'01.12.2026',taxBasis:'net'},residualValue:'1000',residualValueSource:{provider:'CARTV',reference:'R'}}),null);
 assert.match(html,/VALUEpilot · T · 01\.12\.2026 · Steuerbasis: Netto/);
 assert.match(html,/CARTV · R · Steuerbasis: Nicht eindeutig/);
});
