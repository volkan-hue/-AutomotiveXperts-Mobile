const test=require('node:test');
const assert=require('node:assert/strict');
const p=require('../src/casePacket');
const o=require('../src/officeLedger');
const s=require('../src/orderSignature');
const {draft}=require('../src/reportWorkflow');
const now=new Date('2027-01-02T10:00:00Z');
const r=()=>draft({id:'R-TEST',title:'AX-TEST-1',claimant:'Testperson <A>',claimantAddress:'Testweg 1',vehicleId:'V1',insurer:'Fiktive Versicherung',claimNumber:'TEST-456',opponentInsurer:'Nicht zur Anschrift übernehmen',incidentDate:'01.01.2027',inspectionDate:'02.01.2027',damage:'Fiktiver Kratzer',photos:[{id:'p1',category:'damage'}]});
const v=()=>({id:'V1',make:'Muster',model:'Fahrzeug',plate:'HH-XX 123',vin:'TESTVIN1234567890',photos:[]});
const profile={name:'Testbüro',address:'Musterweg 1',email:'test@example.invalid',taxId:'TEST-1'};
const db=()=>({...o.freshOffice(),profile:{...profile}});
const letter=()=>({...p.prepareCoverLetter(r(),now),address:'Testallee 1',text:'Fiktives <Anschreiben>.'});
const invoice=(caseId='R-TEST',caseNumber='AX-TEST-1')=>o.createInvoice(db(),{reportId:caseId,caseNumber,recipient:'Test Zahler',address:'Testweg 1',serviceDate:'02.01.2027',issueDate:'02.01.2027',dueDate:'16.01.2027',vat:'19',items:[{label:'Testhonorar',quantity:'1',unit:'100,00'}]},now);
const document=(extra={})=>({...o.saveDocument({title:'Freies Dokument',recipient:'Testperson',text:'Fiktiver Zusatz',reportId:'R-TEST',...extra},db()),issuer:{...profile}});
function signedOrder(){
 const order={...s.prepareOrderDraft(r(),now),text:'Fiktiver Testauftrag mit Testvergütung.',orderContext:s.orderContext(r(),v())};
 const sig=s.makeOrderSignature(order,profile,{signer:'Fiktiv',confirmed:true,strokes:[[[0,0],[100,100],[200,0]]]},now);
 return o.saveDocument({...order,orderSignature:sig},db());
}
test('cover proposes correct stored insurance and reference, never guesses recipient address or opponent',()=>{
 const form=p.prepareCoverLetter(r(),now);
 assert.equal(form.recipient,'Fiktive Versicherung');assert.equal(form.address,'');assert.equal(form.reportId,'R-TEST');
 assert.match(form.subject,/TEST-456/);assert.doesNotMatch(JSON.stringify(form),/Nicht zur Anschrift/);
 assert.equal(p.prepareCoverLetter({...r(),insurer:''},now).recipient,'');
 assert.match(p.coverProblem(r(),form,profile),/Anschrift/);
});
test('local letter draft restores only same case, can be incomplete, never stores attachment selection',()=>{
 const raw={...letter(),address:'',text:'Testentwurf',selected:['doc:foo']};
 const next=p.savePacketLetter(db(),r(),raw);
 assert.equal(next.packetLetters[0].address,'');assert.equal(next.packetLetters[0].selected,undefined);
 assert.equal(p.coverLetterDraft(next,r()).text,'Testentwurf');
 assert.notEqual(p.coverLetterDraft(next,{...r(),id:'OTHER'}).text,'Testentwurf');
 assert.throws(()=>p.savePacketLetter(db(),{...r(),id:'OTHER'},raw));
 assert.equal(p.savePacketLetter(next,r(),{...raw,text:'Neu'}).packetLetters.length,1);
});
test('only same-case saved invoices and documents are candidates; unsigned invoice drafts and unrelated cases excluded',()=>{
 const doc=document(),other=document({reportId:'OTHER',text:'Fremde Akte'}),without=document({reportId:''}),oldCover=document({title:'Anschreiben Versicherung'}),i=invoice(),otherInvoice=invoice('OTHER');
 const office={...db(),documents:[doc,other,without,oldCover],invoices:[i,otherInvoice],invoiceDrafts:[{id:'DRAFT',reportId:'R-TEST'}]};
 const entries=p.packetCandidates(r(),v(),office);
 assert.deepEqual(entries.map(c=>c.key),['doc:'+doc.id,'invoice:'+i.id]);assert.equal(entries[0].problem,'');
 assert.deepEqual(p.preparePacket(r(),v(),office,letter()).entries,[]); // no implicit extras
 assert.throws(()=>p.preparePacket(r(),v(),office,letter(),['doc:'+other.id]));
 assert.throws(()=>p.preparePacket(r(),v(),office,letter(),['invoice:DRAFT']));
 assert.throws(()=>p.preparePacket(r(),v(),office,letter(),['doc:'+doc.id,'doc:'+doc.id]));
});
test('incomplete report, missing linked vehicle, wrong cover and placeholders block combined export',()=>{
 for(const bad of [{claimant:''},{inspectionDate:''},{photos:[]}]){
  assert.throws(()=>p.preparePacket({...r(),...bad},v(),db(),letter()));
 }
 assert.throws(()=>p.preparePacket(r(),{...v(),id:'WRONG'},db(),letter()));
 assert.throws(()=>p.preparePacket(r(),v(),db(),{...letter(),reportId:'OTHER'}));
 assert.throws(()=>p.preparePacket(r(),v(),db(),{...letter(),text:'[ergänzen]'}));
 assert.throws(()=>p.preparePacket(r(),v(),db(),{...letter(),date:'31.02.2027'}));
});
test('invalid docs, changed signed order context and mismatched invoice case are blocked',()=>{
 const broken=document({text:'[ergänzen]'}),wrong=invoice('R-TEST','AX-OTHER'),signed=signedOrder();
 const office={...db(),documents:[broken,signed],invoices:[wrong]};
 const entries=p.packetCandidates(r(),v(),office);
 assert.match(entries.find(e=>e.key==='doc:'+broken.id).problem,/Platzhalter/);
 assert.match(entries.find(e=>e.kind==='invoice').problem,/Aktenzeichen/);
 assert.equal(entries.find(e=>e.signed).problem,'');
 assert.ok(p.packetCandidates(r(),{...v(),plate:'HH-YY 123'},office).find(e=>e.signed).problem);
 assert.ok(p.packetCandidates({...r(),claimant:'Andere Testperson'},v(),office).find(e=>e.signed).problem);
 assert.throws(()=>p.preparePacket(r(),v(),office,letter(),['doc:'+broken.id]));
 const corrupted={...signed,orderSignature:{...signed.orderSignature,snapshot:null}};
 assert.ok(p.packetCandidates(r(),v(),{...office,documents:[corrupted]})[0].problem);
});
test('one combined local test HTML with exact checked manifest, escaped text, photos, and explicit signed attachment',()=>{
 const doc=document({text:'AUSGEWÄHLTER TESTBELEG'}),unselected=document({text:'NICHT AUSGEWÄHLTER TESTBELEG'}),inv=invoice(),signed=signedOrder();
 const office={...db(),documents:[doc,unselected,signed],invoices:[inv]};
 const pictures=[{base64:'YQ==',width:100,height:100,category:'damage',source:'Gutachten',id:'p1'}];
 const plan=p.preparePacket(r(),v(),office,letter(),['invoice:'+inv.id,'doc:'+doc.id]);
 const html=p.packetHtml(plan,pictures,'02.01.2027');
 assert.equal((html.match(/<html\b/g)||[]).length,1);assert.equal((html.match(/<body>/g)||[]).length,1);
 assert.match(html,/NICHT ZUM VERSAND IM ECHTBETRIEB/);assert.match(html,/Fiktives &lt;Anschreiben&gt;/);
 assert.match(html,/data:image\/jpeg;base64,YQ==/);assert.match(html,/AUSGEWÄHLTER TESTBELEG/);assert.doesNotMatch(html,/NICHT AUSGEWÄHLTER TESTBELEG|Fiktive Testunterschrift/);
 assert.ok(html.indexOf('Anschreiben Versicherung')<html.indexOf('Schadengutachten – Entwurf'));
 assert.ok(html.indexOf('Schadengutachten – Entwurf')<html.indexOf('<h1>Rechnung'));
 assert.deepEqual(plan.manifest,['Gutachtenentwurf einschließlich Fotodokumentation','Testrechnung '+inv.number,'Freies Dokument']);
 const withSignature=p.packetHtml(p.preparePacket(r(),v(),office,letter(),['doc:'+signed.id]),pictures);
 assert.match(withSignature,/Fiktive Testunterschrift/);assert.match(withSignature,/<polyline/);
});
