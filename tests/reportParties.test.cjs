const test=require('node:test');
const assert=require('node:assert/strict');
const {draft,filterReports}=require('../src/reportWorkflow');
const {claimantFromVehicle,opponentScanPatch,opponentScanExisting,holderToOpponentDriver,OPPONENT_FIELDS,OPPONENT_SCAN_KEYS}=require('../src/reportParties');
const {reportHtml}=require('../src/reportPdf');
test('claimant name and address come from the confirmed registered keeper; no telephone, email or opponent inferred',()=>{
 const vehicle={holderName:' Muster ',holderFirstNames:' Erika Maria ',holderAddress:'Testweg 1\n20000 Teststadt',plate:'TEST'};
 const r=draft({phone:'0123',email:'test@example.invalid',opponentDriverName:'Andere Person'});
 const patch=claimantFromVehicle(vehicle);
 assert.deepEqual(patch,{claimant:'Erika Maria Muster',claimantAddress:'Testweg 1\n20000 Teststadt'});
 assert.equal({...r,...patch}.phone,'0123');
 assert.equal({...r,...patch}.opponentDriverName,'Andere Person');
 assert.deepEqual(claimantFromVehicle({holderName:'Test GmbH'}),{claimant:'Test GmbH'});
 assert.deepEqual(claimantFromVehicle({holderFirstNames:'nur Vorname'}),{});
 assert.deepEqual(claimantFromVehicle({holderAddress:'Teststraße'}),{claimantAddress:'Teststraße'});
});
test('opponent registration scan maps only verified keeper and limited vehicle data, not driver, claimant or liability',()=>{
 const r=draft({claimant:'Auftraggeber',opponentDriverName:'Testfahrer',opponentResponsibilityNote:'Angabe Dritter'});
 const values={holderFirstNames:'Alex',holderName:'Beispiel',holderAddress:'Testweg 2',plate:'AX TEST',make:'Testmarke',model:'Testmodell',vin:'TESTVIN',powerKw:'120'};
 const patch=opponentScanPatch(r,values);
 const updated={...r,...patch};
 assert.equal(updated.opponentHolderName,'Alex Beispiel');
 assert.equal(updated.opponentHolderAddress,'Testweg 2');
 assert.equal(updated.opponentPlate,'AX TEST');
 assert.equal(updated.opponentDriverName,'Testfahrer');
 assert.equal(updated.opponentResponsibilityNote,'Angabe Dritter');
 assert.equal(updated.claimant,'Auftraggeber');
 assert.equal(patch.powerKw,undefined);
 assert.ok(OPPONENT_SCAN_KEYS.includes('holderAddress'));
});
test('partial rescans retain the confirmed name components but a changed surname cannot inherit a previous given name',()=>{
 let r={...draft(),...opponentScanPatch(draft(),{holderFirstNames:'Alex',holderName:'Beispiel'})};
 assert.equal(opponentScanExisting(r).holderName,'Beispiel');
 assert.equal(opponentScanPatch(r,{holderFirstNames:'Andra'}).opponentHolderName,'Andra Beispiel');
 assert.equal(opponentScanPatch(r,{holderName:'Andere GmbH'}).opponentHolderName,'Andere GmbH');
 assert.deepEqual(opponentScanPatch(r,{holderAddress:''}),{});
 assert.deepEqual(opponentScanPatch(draft(),{holderFirstNames:'Unvollständig'}),{});
});
test('explicit same-person copy keeps roles separate until applied and never copies claimant or responsibility',()=>{
 const r=draft({opponentHolderName:'Testhalter',opponentHolderAddress:'Testweg',opponentDriverName:'Testfahrer',opponentResponsibilityNote:'Nicht geklärt'});
 assert.deepEqual(holderToOpponentDriver(r),{opponentDriverName:'Testhalter',opponentDriverAddress:'Testweg'});
 assert.equal(r.opponentDriverName,'Testfahrer');
});
test('new fields are optional for older drafts, persist independently, are searchable and escaped in separate PDF sections',()=>{
 const legacy=draft({title:'Alt',claimant:'Eigener Kunde'});
 assert.ok(OPPONENT_FIELDS.every(f=>legacy[f.key]===''));
 assert.doesNotMatch(reportHtml(legacy,null),/Unfallgegner – Fahrzeughalter/);
 const stored=draft(JSON.parse(JSON.stringify(draft({title:'AX-Fall',claimant:'Mein Kunde',opponentHolderName:'Halter & Co',opponentDriverName:'Fahrer <Test>',opponentDriverAddress:'Testweg 3',opponentPlate:'TEST-2',opponentInsurer:'Versicherung Test',opponentClaimNumber:'TEST-77',opponentResponsibilityNote:'Ungeklärt'}))));
 const html=reportHtml(stored,{holderName:'Eigener Halter'});
 for(const value of ['Mein Kunde','Eigener Halter','Unfallgegner – Fahrer / angegebener Unfallverursacher','Fahrer &lt;Test&gt;','Unfallgegner – Fahrzeughalter','Halter &amp; Co','Unfallgegner – Fahrzeug und Versicherung','TEST-77','Ungeklärt'])assert.ok(html.includes(value),value);
 assert.doesNotMatch(html,/<Test>/);
 assert.equal(filterReports([stored],[],'TEST-77','Alle').length,1);
});
