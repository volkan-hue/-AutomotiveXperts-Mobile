const {formatGermanDate,parseGermanDate}=require('./reportDates');
const ORDER_TITLE='Gutachtenauftrag';
const ORDER_TEMPLATE='Auftrag zur Erstellung eines Kfz-Gutachtens.\n\nLeistungsumfang: [ergänzen und abstimmen]\nVergütung und Nebenkosten: [ergänzen und abstimmen]';
const WIDTH=1000,HEIGHT=400,MAX_STROKES=48,MAX_POINTS=2000;
const clean=v=>String(v??'').trim();
const fields=(src,keys)=>Object.fromEntries(keys.map(k=>[k,clean(src?.[k])]));
function orderContext(report,vehicle){
 return {reportId:clean(report?.id),caseNumber:clean(report?.title),vehicleId:vehicle&&clean(vehicle.id)===clean(report?.vehicleId)?clean(vehicle.id):'',...fields(vehicle&&clean(vehicle.id)===clean(report?.vehicleId)?vehicle:null,['make','model','plate','vin'])};
}
const normalizeContext=c=>fields(c,['reportId','caseNumber','vehicleId','make','model','plate','vin']);
function prepareOrderDraft(report,now=new Date()){
 return {title:ORDER_TITLE,reportId:clean(report?.id),recipient:clean(report?.claimant),address:clean(report?.claimantAddress),text:ORDER_TEMPLATE,date:formatGermanDate(now)};
}
function orderSnapshot(doc,issuer){
 return {title:clean(doc?.title),recipient:clean(doc?.recipient),address:clean(doc?.address),text:clean(doc?.text),date:clean(doc?.date),reportId:clean(doc?.reportId),context:normalizeContext(doc?.orderContext),issuer:fields(issuer,['name','address','email'])};
}
function orderProblem(doc,issuer){
 const s=orderSnapshot(doc,issuer),c=s.context;
 if(s.title!==ORDER_TITLE||doc?.invoiceLink)return 'Nur ein Gutachtenauftrag ohne Rechnungsbezug kann testweise unterschrieben werden.';
 if(!s.reportId||c.reportId!==s.reportId||!c.caseNumber||!c.vehicleId||(!c.plate&&!c.vin))return 'Bitte ein gespeichertes Gutachten mit Aktennummer und zugeordnetem Fahrzeug (Kennzeichen oder FIN) auswählen.';
 if(!s.recipient||!s.address)return 'Bitte Auftraggebername und Anschrift prüfen und vervollständigen.';
 if(!s.issuer.name||!s.issuer.address)return 'Bitte zuerst Test-Büroname und Anschrift in den Büro-Einstellungen speichern.';
 if(!parseGermanDate(s.date))return 'Bitte ein gültiges Auftragsdatum verwenden.';
 if(!s.text||/\[[^\]\n]*\]/.test(s.text))return 'Bitte den Auftragsinhalt vollständig ausfüllen und alle Platzhalter ersetzen.';
 if(s.text.length>12000||[s.recipient,s.address,s.issuer.name,s.issuer.address,s.issuer.email,c.caseNumber,c.make,c.model,c.plate,c.vin].some(v=>v.length>1000))return 'Auftragstext oder Angaben sind zu lang.';
 return '';
}
function checkedStrokes(strokes){
 if(!Array.isArray(strokes)||!strokes.length||strokes.length>MAX_STROKES)throw Error('Bitte eine Testunterschrift zeichnen.');
 let count=0,length=0;
 const copy=strokes.map(stroke=>{
  if(!Array.isArray(stroke)||!stroke.length)throw Error('Unvollständige Signaturspur.');
  let previous=null;
  return stroke.map(point=>{
   if(!Array.isArray(point)||point.length!==2||!Number.isInteger(point[0])||!Number.isInteger(point[1])||point[0]<0||point[0]>WIDTH||point[1]<0||point[1]>HEIGHT)throw Error('Ungültiger Signaturpunkt.');
   if(++count>MAX_POINTS)throw Error('Signatur zu umfangreich. Bitte neu zeichnen.');
   if(previous)length+=Math.hypot(point[0]-previous[0],point[1]-previous[1]);
   previous=point;return [point[0],point[1]];
  });
 });
 if(length<60)throw Error('Die Testunterschrift ist zu kurz. Bitte zeichnen, nicht nur antippen.');
 return copy;
}
function makeOrderSignature(doc,issuer,input,now=new Date()){
 const problem=orderProblem(doc,issuer);if(problem)throw Error(problem);
 const signer=clean(input?.signer);
 if(!signer||signer.length>160)throw Error('Bitte den Namen der fiktiven unterzeichnenden Person eingeben.');
 if(input?.confirmed!==true)throw Error('Bitte den angezeigten Testauftrag ausdrücklich bestätigen.');
 return {version:1,testConfirmed:true,signer,capturedAt:now.toISOString(),snapshot:orderSnapshot(doc,issuer),strokes:checkedStrokes(input.strokes)};
}
function signatureProblem(doc,issuer){
 if(!doc?.orderSignature)return '';
 try{
  const sig=doc.orderSignature,problem=orderProblem(doc,issuer);if(problem)throw Error(problem);
  if(sig.version!==1||sig.testConfirmed!==true||!clean(sig.signer)||sig.signer!==clean(sig.signer)||sig.signer.length>160||typeof sig.capturedAt!=='string'||new Date(sig.capturedAt).toISOString()!==sig.capturedAt)throw Error('Testunterschrift ist unvollständig.');
  checkedStrokes(sig.strokes);
  if(JSON.stringify(sig.snapshot)!==JSON.stringify(orderSnapshot(doc,issuer)))throw Error('Testunterschrift gehört nicht zu diesem Dokumentstand. Bitte neu erfassen.');
  return '';
 }catch(e){return String(e.message||e);}
}
function copyOrderSignature(doc,issuer){
 const problem=signatureProblem(doc,issuer);if(problem)throw Error(problem);
 return doc.orderSignature?JSON.parse(JSON.stringify(doc.orderSignature)):null;
}
module.exports={ORDER_TITLE,ORDER_TEMPLATE,WIDTH,HEIGHT,MAX_STROKES,MAX_POINTS,orderContext,normalizeContext,prepareOrderDraft,orderSnapshot,orderProblem,checkedStrokes,makeOrderSignature,signatureProblem,copyOrderSignature};
