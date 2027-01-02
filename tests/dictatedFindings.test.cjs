const test=require('node:test');
const assert=require('node:assert/strict');
const {prepareDictatedFindings,appendDictatedFindings,MAX_LINES,MAX_TEXT_LENGTH}=require('../src/dictatedFindings');
const {draft}=require('../src/reportWorkflow');
const {reportHtml}=require('../src/reportPdf');
const {damageNarrative,applyFinding}=require('../src/reportContent');
const ids=()=>{let n=0;return ()=> 'dict-'+(++n);};

test('explicit German zone and damage names, aliases and original note punctuation',()=>{
 const text='Tür vorne links, Delle, Türkante, 5 cm\nHeckstoßfänger: Kratzer; waagerecht: 2 cm.\nRechte Vordertür; Beule.';
 const {rows,error}=prepareDictatedFindings(text);
 assert.equal(error,'');
 assert.deepEqual(rows.map(r=>[r.form.zoneId,r.form.kind,r.form.note]),[
 ['door-fl','dent','Türkante, 5 cm'],['rear-bumper','scratch','waagerecht: 2 cm.'],['door-fr','dent','']]);
});
test('unknown, negated, historical and ambiguous observations stay outside proposals',()=>{
 const lines=['Tür vorne links, keine Delle','Tür, Delle','Fahrertür, Kratzer','Dach, Lackbeschädigung, möglicherweise alter Schaden','Motorhaube, Delle, Vorschaden','Frontscheibe, Bruch, kein Riss','Tür vorne links, Delle und Kratzer','Heck beschädigt','Alt: Tür vorne links, Delle'];
 const {rows}=prepareDictatedFindings(lines.join('\n'));
 assert.ok(rows.every(r=>r.error&&!r.form),JSON.stringify(rows));
});
test('empty, excessive lines or oversized input cannot be silently truncated',()=>{
 for(const raw of ['',' '.repeat(2),Array(MAX_LINES+1).fill('Dach, Delle').join('\n'),'x'.repeat(MAX_TEXT_LENGTH+1)])
  assert.ok(prepareDictatedFindings(raw).error);
 assert.ok(prepareDictatedFindings('Dach, Delle, '+ 'x'.repeat(301)).rows[0].error);
});
test('duplicates against existing and same dictation are visible and not selectable',()=>{
 const initial=draft();
 const r={...initial,...applyFinding(initial,{zoneId:'hood',kind:'dent',note:'Vorne'},'old')};
 const text='Motorhaube, Delle, vorne\nDach, Kratzer\nDach, Kratzer\nDach, Kratzer, links';
 const {rows}=prepareDictatedFindings(text,r);
 assert.deepEqual(rows.map(row=>!!row.form),[false,true,false,true]);
 assert.match(rows[0].error,/Gleichlautender/);
 assert.throws(()=>appendDictatedFindings(r,text,[0,1],ids()),/nicht übernehmbare/);
});
test('only individually selected proposals are appended; map, report, PDF and legacy text remain consistent',()=>{
 const r=draft({title:'AX-Test',damage:'Eigener Text',oldDamage:'gesonderter alter Schaden',priorDamage:'frühere Reparatur',damageZones:['roof']});
 const text='Dach, Kratzer\nTür vorne links, Delle, Türkante\nMotorhaube, Verformung, <test>\nUnbekannter Text';
 const patch=appendDictatedFindings(r,text,[1,2],ids());
 assert.deepEqual(r.damageZones,['roof']);assert.equal(r.damageFindings.length,0);
 assert.deepEqual(patch.damageZones,['roof','door-fl','hood']);
 const updated={...r,...patch};
 assert.equal(updated.damage,'Eigener Text');assert.equal(updated.oldDamage,r.oldDamage);assert.equal(updated.priorDamage,r.priorDamage);
 assert.equal(damageNarrative(updated),'• Tür vorne links – Delle: Türkante\n• Motorhaube – Verformung: <test>');
 const html=reportHtml(updated,null,[],'02.01.2027');
 assert.match(html,/Motorhaube – Verformung: &lt;test&gt;/);
 assert.doesNotMatch(html,/Dach – Kratzer/);
 assert.doesNotMatch(html,/Unbekannter Text/);
});
test('invalid, empty or repeated selection, stale duplicate and colliding ids are rejected atomically',()=>{
 const r=draft();const text='Dach, Delle\nMotorhaube, Kratzer';
 for(const selection of [[],[5],[0,0]])assert.throws(()=>appendDictatedFindings(r,text,selection,ids()));
 assert.throws(()=>appendDictatedFindings(r,text,[0,1],()=> 'same'),/ID/);
 const latest={...r,...applyFinding(r,{zoneId:'roof',kind:'dent'},'existing')};
 assert.throws(()=>appendDictatedFindings(latest,text,[0],ids()),/nicht übernehmbare/);
 assert.throws(()=>appendDictatedFindings(latest,text,[1],()=> 'existing'),/ID/);
 assert.equal(r.damageFindings.length,0);
});
