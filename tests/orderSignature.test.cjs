const test=require('node:test');
const assert=require('node:assert/strict');
const o=require('../src/officeLedger');
const s=require('../src/orderSignature');
const now=new Date('2027-01-02T10:00:00.000Z');
const r={id:'R-TEST',title:'AX-TEST-1',claimant:'Fiktive Testperson',claimantAddress:'Testweg 1\n12345 Testort',vehicleId:'V-TEST'};
const v={id:'V-TEST',make:'Muster',model:'Testwagen',plate:'HH-XX 123',vin:'TESTVIN1234567890'};
const issuer={name:'Testbüro',address:'Musterweg 2\n12345 Testort',email:'test@example.invalid'};
const office=()=>({...o.freshOffice(),profile:{...issuer}});
const doc=()=>({...s.prepareOrderDraft(r,now),text:'Fiktiver Auftrag zur Schadendokumentation. Testvergütung: 100 EUR.',orderContext:s.orderContext(r,v)});
const strokes=()=>[[[100,200],[230,120],[360,280]],[[450,160],[620,220]]];
const sign=(d=doc(),i=issuer)=>s.makeOrderSignature(d,i,{signer:'Fiktive Testperson',confirmed:true,strokes:strokes()},now);

test('order template proposes current case contact and vehicle, never claims real signature',()=>{
 const draft=s.prepareOrderDraft(r,now);
 assert.equal(draft.reportId,r.id);assert.equal(draft.recipient,r.claimant);assert.equal(draft.address,r.claimantAddress);
 assert.match(s.orderProblem({...draft,orderContext:s.orderContext(r,v)},issuer),/Platzhalter/);
 assert.equal(s.orderContext(r,{...v,id:'WRONG'}).vehicleId,'');
 assert.equal(s.orderContext(r,{...v,id:'WRONG'}).plate,'');
 assert.match(s.orderProblem({...doc(),orderContext:s.orderContext(r,null)},issuer),/Fahrzeug/);
 assert.match(s.orderProblem(doc(),{}),/Büroname/);
 assert.match(s.orderProblem({...doc(),address:''},issuer),/Anschrift/);
 assert.match(s.orderProblem({...doc(),date:'31.02.2027'},issuer),/datum/i);
});
test('signature requires explicit confirmation, named test signer and a nontrivial bounded drawing',()=>{
 const input={signer:'Test',confirmed:true,strokes:strokes()};
 for(const bad of [{confirmed:false},{signer:''},{strokes:[]},{strokes:[[[1,1]]]},{strokes:[[[1,1],[2,2]]]},{strokes:[[[1,1],[1001,1]]]},{strokes:[[[1,1],[42.5,50]]]},{strokes:[[[0,0],[100,NaN]]]},{strokes:Array.from({length:49},()=>[[0,0],[500,100]])},{strokes:[Array.from({length:2001},(_,i)=>[i%1000,100])]}]){
  assert.throws(()=>s.makeOrderSignature(doc(),issuer,{...input,...bad},now));
 }
 const inputStrokes=strokes(),signature=s.makeOrderSignature(doc(),issuer,{...input,strokes:inputStrokes},now);
 inputStrokes[0][0][0]=999;assert.equal(signature.strokes[0][0][0],100);
 assert.equal(signature.testConfirmed,true);assert.equal(signature.capturedAt,now.toISOString());
});
test('signed snapshot cannot be reused for changed content, context, recipient, issuer, title or date',()=>{
 const original=doc(),sig=sign(original),signed={...original,orderSignature:sig};
 assert.equal(s.signatureProblem(signed,issuer),'');
 for(const patch of [{recipient:'Andere Testperson'},{address:'Anderer Testweg'},{text:'Anderer Auftrag'},{date:'03.01.2027'},{reportId:'NEU'},{title:'Abtretungserklärung'},{orderContext:{...original.orderContext,plate:'HH-YY 123'}},{orderContext:{...original.orderContext,caseNumber:'AX-TEST-2'}}]){
  assert.ok(s.signatureProblem({...signed,...patch},issuer));assert.throws(()=>o.saveDocument({...signed,...patch},office()));
 }
 assert.ok(s.signatureProblem(signed,{...issuer,name:'Anderes Büro'}));
 assert.throws(()=>o.saveDocument(signed,{...office(),profile:{...issuer,address:'Anderer Ort'}}));
});
test('signed order is saved with fixed issuer, date, case context, and signature; exports after restart',()=>{
 const form=doc(),signature=sign(form),db=office();
 const saved=o.saveDocument({...form,orderSignature:signature},db);
 const restored=JSON.parse(JSON.stringify(saved));
 db.profile.name='Neues Büro';form.text='Neu';signature.strokes[0][0][0]=999;
 assert.equal(restored.issuer.name,'Testbüro');assert.equal(restored.orderContext.caseNumber,r.title);
 assert.equal(restored.orderSignature.strokes[0][0][0],100);
 assert.equal(o.documentLinkProblem(db,restored),'');
 const html=o.extraHtml(restored,restored.issuer);
 assert.match(html,/TESTDOKUMENT/);assert.match(html,/AX-TEST-1/);assert.match(html,/HH-XX 123/);assert.match(html,/Fiktive Testunterschrift/);assert.match(html,/<polyline points="100,200 230,120 360,280"/);assert.match(html,/2027-01-02T10:00:00.000Z/);
 assert.doesNotMatch(html,/Neues Büro/);
 assert.throws(()=>o.extraHtml(restored,db.profile));
 assert.ok(o.documentLinkProblem(db,{...restored,issuer:null}));
});
test('invalid saved signature is blocked from export even if modified outside test UI',()=>{
 const stored=o.saveDocument({...doc(),orderSignature:sign()},office());
 for(const corrupt of [{version:2},{testConfirmed:false},{capturedAt:'invalid'},{strokes:[[[1,2],['<script>',3]]]},{snapshot:null}]){
  const bad={...stored,orderSignature:{...stored.orderSignature,...corrupt}};
  assert.ok(o.documentLinkProblem(office(),bad));
  assert.throws(()=>o.extraHtml(bad,bad.issuer));
 }
});
test('signature and all user content are escaped, never attached to unsigned or unrelated docs',()=>{
 const d={...doc(),recipient:'Test <Person>',text:'Fiktiv <Auftrag> & Test.'};
 const sig=s.makeOrderSignature(d,issuer,{signer:'<Test>',confirmed:true,strokes:strokes()},now);
 const signed=o.saveDocument({...d,orderSignature:sig},office()),html=o.extraHtml(signed,signed.issuer);
 assert.match(html,/&lt;Test&gt;/);assert.match(html,/Test &lt;Person&gt;/);assert.match(html,/&lt;Auftrag&gt; &amp; Test/);
 assert.doesNotMatch(html,/<Test>/);
 const unsigned=o.saveDocument(d,office());
 assert.equal(unsigned.orderSignature,undefined);assert.doesNotMatch(o.extraHtml(unsigned,issuer),/<svg/);
 const other=o.saveDocument({title:'Freies Dokument',recipient:'Fiktiv',text:'Fiktiver Test'},office());
 assert.doesNotMatch(o.extraHtml(other,issuer),/Testunterschrift|<svg/);
 assert.equal(o.freshOffice().documents.length,0);
});
