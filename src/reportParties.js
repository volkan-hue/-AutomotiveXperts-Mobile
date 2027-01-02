// The registration document identifies the registered keeper, not necessarily
// the claimant, driver, invoice recipient or person responsible for a collision.
const clean=x=>String(x??'').trim();
const holderFullName=vehicle=>[clean(vehicle?.holderFirstNames),clean(vehicle?.holderName)].filter(Boolean).join(' ');
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
function claimantFromVehicle(vehicle){
 const name=clean(vehicle?.holderName)?holderFullName(vehicle):'',address=clean(vehicle?.holderAddress);
 return {...(name?{claimant:name}:{}),...(address?{claimantAddress:address}:{})};
}
const OPPONENT_GROUPS=[
 {title:'Unfallgegner – Fahrer / angegebener Unfallverursacher',fields:[
  {key:'opponentDriverName',label:'Name / Firma des Fahrers (ggf. benannter Unfallverursacher)'},
  {key:'opponentDriverAddress',label:'Anschrift des Fahrers',multiline:true},
  {key:'opponentDriverPhone',label:'Telefon des Fahrers',keyboardType:'phone-pad'},
  {key:'opponentDriverEmail',label:'E-Mail des Fahrers',keyboardType:'email-address',autoCapitalize:'none'},
  {key:'opponentResponsibilityNote',label:'Angaben zur Unfallverursachung / Quelle (nicht automatisch festgestellt)',multiline:true},
 ]},
 {title:'Unfallgegner – Fahrzeughalter',fields:[
  {key:'opponentHolderName',label:'Haltername / Firma'},
  {key:'opponentHolderAddress',label:'Anschrift des Halters',multiline:true},
  {key:'opponentHolderPhone',label:'Telefon des Halters',keyboardType:'phone-pad'},
  {key:'opponentHolderEmail',label:'E-Mail des Halters',keyboardType:'email-address',autoCapitalize:'none'},
 ]},
 {title:'Unfallgegner – Fahrzeug und Versicherung',fields:[
  {key:'opponentPlate',label:'Amtliches Kennzeichen'},
  {key:'opponentMake',label:'Hersteller / Marke'},
  {key:'opponentModel',label:'Handelsbezeichnung / Modell'},
  {key:'opponentVin',label:'FIN (falls bekannt)'},
  {key:'opponentInsurer',label:'Haftpflichtversicherung des Unfallgegners'},
  {key:'opponentPolicyNumber',label:'Versicherungsnummer'},
  {key:'opponentClaimNumber',label:'Schadennummer beim gegnerischen Versicherer'},
 ]},
];
const OPPONENT_FIELDS=OPPONENT_GROUPS.flatMap(g=>g.fields);
const emptyOpponent=()=>Object.fromEntries(OPPONENT_FIELDS.map(f=>[f.key,'']));
const OPPONENT_SCAN_KEYS=['holderName','holderFirstNames','holderAddress','plate','make','model','vin'];
function opponentScanPatch(report,values){
 const patch={};
 // The OCR review uses separate name fields. Store the components only when
 // available so a subsequent partial scan cannot replace the other component.
 const hasName=!!clean(values.holderName)||!!clean(values.holderFirstNames);
 if(hasName){
  const scannedSurname=clean(values.holderName),previousSurname=clean(report.opponentHolderScanSurname);
  const surname=scannedSurname||previousSurname;
  // Never reuse an earlier first name if a different surname is scanned.
  const sameSurname=!scannedSurname||scannedSurname===previousSurname;
  const given=clean(values.holderFirstNames)||(sameSurname?clean(report.opponentHolderScanGiven):'');
  if(surname){
   patch.opponentHolderName=[given,surname].filter(Boolean).join(' ');
   patch.opponentHolderScanSurname=surname;
   patch.opponentHolderScanGiven=given;
  }
 }
 for(const [key,dest] of [['holderAddress','opponentHolderAddress'],['plate','opponentPlate'],['make','opponentMake'],['model','opponentModel'],['vin','opponentVin']])
  if(own(values,key)&&clean(values[key]))patch[dest]=clean(values[key]);
 return patch;
}
function opponentScanExisting(report){
 return {holderName:report.opponentHolderScanSurname||'',holderFirstNames:report.opponentHolderScanGiven||'',holderAddress:report.opponentHolderAddress||'',plate:report.opponentPlate||'',make:report.opponentMake||'',model:report.opponentModel||'',vin:report.opponentVin||''};
}
function holderToOpponentDriver(report){
 return Object.fromEntries([['opponentHolderName','opponentDriverName'],['opponentHolderAddress','opponentDriverAddress'],['opponentHolderPhone','opponentDriverPhone'],['opponentHolderEmail','opponentDriverEmail']].filter(([from])=>clean(report[from])).map(([from,to])=>[to,clean(report[from])]));
}
module.exports={holderFullName,claimantFromVehicle,OPPONENT_GROUPS,OPPONENT_FIELDS,emptyOpponent,OPPONENT_SCAN_KEYS,opponentScanPatch,opponentScanExisting,holderToOpponentDriver};
