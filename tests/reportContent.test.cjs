const test=require('node:test');
const assert=require('node:assert/strict');
const {DAMAGE_KINDS,TEXT_FIELDS,findingValidation,applyFinding,removeFinding,damageNarrative,appendSnippet}=require('../src/reportContent');
const {draft,reviewDetails,reviewIssues,progress}=require('../src/reportWorkflow');
const {reportHtml}=require('../src/reportPdf');
const {PHOTO_CATEGORIES}=require('../src/photoCategories');

test('zone selection alone does not invent an observed damage description',()=>{
 const r=draft({damageZones:['hood','door-fl'],oldDamage:'alter Kratzer',priorDamage:'frühere Reparatur'});
 assert.equal(damageNarrative(r),'');
 assert.ok(reviewDetails(r,null).some(x=>x.code==='damage-detail'));
});
test('confirmed individual observations automatically mark the relevant vehicle zone',()=>{
 const legacy=draft({damage:'Eigener Text',oldDamage:'separater Altschaden',damageZones:['hood']});
 const patch=applyFinding(legacy,{zoneId:'door-fl',kind:'dent',note:'  Kante vorne  '},'b1');
 assert.deepEqual(patch.damageZones,['hood','door-fl']);
 assert.deepEqual(legacy.damageZones,['hood']);assert.equal(legacy.damageFindings.length,0);
 const updated={...legacy,...patch};
 assert.equal(damageNarrative(updated),'• Tür vorne links – Delle: Kante vorne');
 assert.equal(updated.damage,'Eigener Text');assert.equal(updated.oldDamage,'separater Altschaden');
 assert.ok(!damageNarrative(updated).includes('Altschaden'));
});
test('editing keeps the stable finding identity and order; removal leaves map marks',()=>{
 let r=draft();
 r={...r,...applyFinding(r,{zoneId:'hood',kind:'scratch',note:'vorne'},'a')};
 r={...r,...applyFinding(r,{zoneId:'door-rr',kind:'crack'},'b')};
 const edited={...r,...applyFinding(r,{zoneId:'roof',kind:'paint',note:'neuer Befundtext'},'a')};
 assert.deepEqual(edited.damageFindings.map(x=>x.id),['a','b']);
 assert.equal(r.damageFindings[0].kind,'scratch');assert.equal(edited.damageFindings[0].kind,'paint');
 assert.ok(!damageNarrative(edited).includes('Kratzer'));
 const removed={...edited,...removeFinding(edited,'a')};
 assert.equal(removed.damageFindings.length,1);assert.ok(removed.damageZones.includes('roof'));
 assert.match(damageNarrative(removed),/Tür hinten rechts – Riss/);
});
test('other locations and observations require specific details, no invented maps or conclusions',()=>{
 assert.ok(findingValidation({zoneId:'other',kind:'dent'}));
 assert.ok(findingValidation({zoneId:'hood',kind:'other'}));
 assert.throws(()=>applyFinding(draft(),{zoneId:'invalid',kind:'dent'},'id'));
 assert.throws(()=>applyFinding(draft(),{zoneId:'hood',kind:'missing'},'id'));
 const r={...draft(),...applyFinding(draft(),{zoneId:'other',otherLocation:'Außenspiegel links',kind:'other',note:'Gehäuse lose'},'id')};
 assert.deepEqual(r.damageZones,[]);
 assert.equal(damageNarrative(r),'• Außenspiegel links – Sonstiger Befund: Gehäuse lose');
 assert.equal(new Set(DAMAGE_KINDS.map(k=>k.id)).size,DAMAGE_KINDS.length);
});
test('snippets append only to matching field, are editable and not duplicated',()=>{
 const phrase=TEXT_FIELDS.find(x=>x.key==='inspectionLimits').phrases[0];
 assert.equal(appendSnippet('inspectionLimits','Eigene Angaben  ',phrase),'Eigene Angaben\n'+phrase);
 assert.equal(appendSnippet('inspectionLimits',phrase,phrase),phrase);
 assert.throws(()=>appendSnippet('repairNotes','',phrase),/Unbekannter Textbaustein/);
 const blank=draft();
 assert.equal(blank.inspectionLimits,'');assert.equal(blank.repairNotes,'');assert.equal(blank.assessment,'');
 assert.notEqual(blank.damageFindings,draft().damageFindings);
});
test('legacy findings are preserved with separate IDs and invalid content stays visible for repair',()=>{
 const original={id:'legacy',damage:'Unverändert',photos:[{id:'p',category:'damage'}],damageFindings:[{id:'one',zoneId:'hood',kind:'dent'},{id:'one',zoneId:'roof',kind:'scratch'},null]};
 const r=draft(original);
 assert.equal(r.damage,'Unverändert');assert.deepEqual(r.photos,original.photos);
 assert.equal(r.damageFindings.length,3);assert.equal(new Set(r.damageFindings.map(x=>x.id)).size,3);
 assert.ok(reviewIssues(r,null).some(x=>x.includes('Befund')));
});
test('review keeps blockers separate from optional checks and links to the correct report steps',()=>{
 const vehicle={plate:'AX-TEST',photos:[{id:'p',category:'front-center'},{id:'q'}]};
 const r={...draft({title:'AX-Test',claimant:'Test',inspectionDate:'01.12.2026',incidentDate:'02.12.2026',photos:[{id:'r'}]}),...applyFinding(draft(),{zoneId:'hood',kind:'dent'},'a')};
 assert.deepEqual(reviewIssues(r,vehicle),[]);
 assert.ok(progress(r,vehicle)[2].complete);
 const hints=reviewDetails(r,vehicle);
 assert.equal(hints.find(x=>x.code==='date-order').severity,'hint');
 assert.equal(hints.find(x=>x.code==='vehicle-photo-category').step,1);
 assert.equal(hints.find(x=>x.code==='report-photo-category').step,3);
 assert.ok(!hints.find(x=>x.code==='photo-coverage').message.includes('Frontansicht Mitte'));
 assert.equal(reviewDetails({...r,damageZones:[]},vehicle).find(x=>x.code==='unmarked-findings').step,2);
 assert.equal(reviewDetails({...r,claimant:''},vehicle).find(x=>x.code==='claimant').severity,'blocking');
 const full={...r,incidentDate:'01.12.2026',photos:PHOTO_CATEGORIES.map(c=>({id:c.id,category:c.id,...(c.id==='damage'?{damageLink:{kind:'finding',id:'a'}}:{})})),repairNotes:'Geprüft',assessment:'Test'};
 assert.deepEqual(reviewDetails(full,{plate:'AX-TEST'}),[]);
});
test('PDF includes escaped structured findings, user-written narrative and expert notes',()=>{
 let r=draft({title:'AX-Test',damage:'Manueller Text <b>',oldDamage:'Altschaden',priorDamage:'Vorschaden',inspectionLimits:'Sichtprüfung',repairNotes:'Weitere Prüfung',assessment:'Test & Co'});
 r={...r,...applyFinding(r,{zoneId:'hood',kind:'dent',note:'<script>test</script>'},'a')};
 const html=reportHtml(r,null,[],'01.12.2026');
 for(const text of ['Dokumentierte Schadensbefunde','Motorhaube – Delle: &lt;script&gt;test&lt;/script&gt;','Manueller Text &lt;b&gt;','Altschaden','Vorschaden','Sachverständige Beurteilung','Sichtprüfung','Weitere Prüfung','Test &amp; Co','NICHT FREIGEGEBEN'])assert.ok(html.includes(text),text);
 assert.ok(!html.includes('<script>'));assert.equal(reportHtml(draft({damageZones:['hood']}),null).includes('Motorhaube – Delle'),false);
});
