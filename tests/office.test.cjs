const test=require('node:test');
const assert=require('node:assert/strict');
const o=require('../src/officeLedger');
const office=()=>({...o.freshOffice(),profile:{name:'Musterbüro',address:'Teststraße 1\n12345 Testort',taxId:'TEST-123',iban:'TEST',email:'test@example.invalid'}});
const form=()=>({recipient:'Muster GmbH',address:'Testweg 3\n12345 Testort',reportId:'A',caseNumber:'AX-Test',serviceDate:'01.12.2026',issueDate:'01.12.2026',dueDate:'15.12.2026',items:[{label:'Grundhonorar',quantity:'1',unit:'543,21'},{label:'Fotos',quantity:'17',unit:'2,00'}],vat:'19',taxNote:'',feeSource:'eigene Testtabelle'});
const now=new Date(2026,11,1);
test('German currency exact cents and rejects malformed/negative input',()=>{
 assert.equal(o.money('1.234,56'),123456);assert.equal(o.money('1234.56'),123456);assert.equal(o.money('1.234'),123400);
 for(const x of ['','-1','1,234','1e3','1.23.4','€15'])assert.throws(()=>o.money(x));
});
test('own table bracket lookup, boundaries, no extrapolation',()=>{
 const rows=o.parseTable('1000;250\n2000;350\n5000;600');
 assert.equal(o.suggestFee(rows,100000),25000);assert.equal(o.suggestFee(rows,100001),35000);
 assert.throws(()=>o.suggestFee(rows,500001));assert.throws(()=>o.parseTable('2000;350\n1000;250'));assert.throws(()=>o.parseTable('1000;0'));
});
test('separate repair and total loss basis',()=>{
 const r={repairCost:'1.234,56',depreciation:'200',replacementValue:'6500',residualValue:'1000'};
 assert.equal(o.feeBasis(r,'repair'),143456);assert.equal(o.feeBasis(r,'total'),650000);assert.throws(()=>o.feeBasis({repairCost:''},'repair'));
});
test('invoice snapshot, cent rounding, VAT, local unique number',()=>{
 const db=office(),i=o.createInvoice(db,form(),now);
 assert.equal(i.net,57721);assert.equal(i.tax,10967);assert.equal(i.gross,68688);assert.equal(i.number,'RE-2026-0001');
 db.profile.name='Changed';assert.equal(i.issuer.name,'Musterbüro');
 assert.equal(o.createInvoice({...db,invoices:[i]},form(),now).number,'RE-2026-0002');
 assert.throws(()=>o.createInvoice(db,{...form(),vat:0},now));assert.throws(()=>o.createInvoice(db,{...form(),address:''},now));assert.throws(()=>o.createInvoice(db,{...form(),dueDate:'30.11.2026'},now));
});
test('fractional quantity rounded to cents; cannot enter malformed quantities',()=>{
 assert.equal(o.lineItem('Fahrtkosten','1,5','0,75').total,113);
 assert.throws(()=>o.lineItem('Fahrtkosten','-1','50'));assert.throws(()=>o.lineItem('','1','50'));
});
test('partial payment immutable, overpayment rejected, status',()=>{
 const i=o.createInvoice(office(),form(),now);
 const part=o.recordPayment(i,{amount:'100,00',date:'02.12.2026'},'03.12.2026');
 assert.equal(i.payments.length,0);assert.equal(o.paid(part),10000);assert.equal(o.status(part,'03.12.2026'),'Teilbezahlt');assert.equal(o.status(part,'16.12.2026'),'Überfällig');
 assert.throws(()=>o.recordPayment(part,{amount:'600',date:'03.12.2026'},'03.12.2026'));
 assert.throws(()=>o.recordPayment(part,{amount:'1',date:'04.12.2026'},'03.12.2026'));
 const all=o.recordPayment(part,{amount:o.amount(o.outstanding(part)),date:'03.12.2026'},'03.12.2026');assert.equal(o.status(all,'16.12.2026'),'Bezahlt');
});
test('dunning drafts only overdue open invoice; no automatic sending',()=>{
 const i=o.createInvoice(office(),form(),now);
 assert.throws(()=>o.reminderDraft(i,'15.12.2026','1. Mahnung','22.12.2026'));
 const rem=o.reminderDraft(i,'16.12.2026','Zahlungserinnerung','23.12.2026','0');
 assert.equal(rem.balance,i.gross);assert.equal(rem.stage,'Zahlungserinnerung');assert.equal(i.reminders.length,0);
 assert.match(o.reminderHtml(i,rem),/TESTDOKUMENT/);
});
test('specific provider types, dates and reference validation',()=>{
 const f={provider:'CARTV',reportId:'R',reference:'test',date:'01.12.2026',validUntil:'08.12.2026',amount:'1234'};
 assert.equal(o.createOffer(f).kind,'Restwert');assert.equal(o.createOffer({...f,provider:'VALUEpilot'}).kind,'Wiederbeschaffungswert');
 assert.throws(()=>o.createOffer({...f,reference:''}));assert.throws(()=>o.createOffer({...f,validUntil:'30.11.2026'}));
});
test('test PDFs escape user inputs and carry test watermark',()=>{
 const i=o.createInvoice(office(),{...form(),recipient:'<Muster & GmbH>'},now);
 assert.match(o.invoiceHtml(i),/&lt;Muster &amp; GmbH&gt;/);assert.match(o.invoiceHtml(i),/TESTDOKUMENT/);
 const doc=o.saveDocument({title:'MwSt.',recipient:'Test',text:'a < b\nTest'});
 assert.match(o.extraHtml(doc,office().profile),/a &lt; b<br>Test/);
});
