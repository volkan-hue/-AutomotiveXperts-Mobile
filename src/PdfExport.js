import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FS from 'expo-file-system/legacy';
import {renderPhoto,removeRenderedPhoto} from './photoRendering';
import {projectMarks,hasPhotoEdit} from './photoEdits';
import {photoUri} from './MediaFeatures';
import {formatGermanDate} from './reportDates';
import {reportHtml} from './reportPdf';
import {preparePacket,packetHtml} from './casePacket';
// Use only existing local images. Never send input to a network service.
async function reportPictures(report,vehicle) {
  const attachments=[...(report.photos||[]).map(p=>({...p,source:'Gutachten'})),...(vehicle?.photos||[]).map(p=>({...p,source:'Fahrzeug'}))];
  const pictures=[];
  for(const p of attachments) {
    const uri=photoUri(p);
    if(!uri||!uri.startsWith('file://'))throw new Error('Mindestens ein Foto kann nicht lokal geöffnet werden.');
    let tmp;
    try {
      tmp=await renderPhoto(uri,p.photoEdit,{maxEdge:1250,base64:true});
      if(!tmp.base64)throw new Error('Bild konnte nicht eingebettet werden.');
      pictures.push({id:p.id,base64:tmp.base64,width:tmp.width,height:tmp.height,marks:projectMarks(p.photoEdit),edited:hasPhotoEdit(p.photoEdit),source:p.source,category:p.category});
    } finally {await removeRenderedPhoto(tmp?.uri);}
  }
  return pictures;
}
async function shareLocalPdf(html,title,suffix,dialogTitle) {
  if(!(await Sharing.isAvailableAsync()))throw new Error('Dateifreigabe auf diesem Gerät nicht verfügbar.');
  const pdf=await Print.printToFileAsync({html,width:595,height:842,margins:{top:36,bottom:36,left:36,right:36}});
  const name=String(title||'Gutachten').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,70);
  const dir=FS.cacheDirectory+'ax-export-'+Date.now()+'/';
  const dest=dir+name+suffix;
  try {
    await FS.makeDirectoryAsync(dir,{intermediates:true});await FS.moveAsync({from:pdf.uri,to:dest});
    await Sharing.shareAsync(dest,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle});
  } finally {await FS.deleteAsync(dir,{idempotent:true}).catch(()=>{});await FS.deleteAsync(pdf.uri,{idempotent:true}).catch(()=>{});}
}

export async function exportReportPdf(report,vehicle){
  if(!(await Sharing.isAvailableAsync()))throw new Error('Dateifreigabe auf diesem Gerät nicht verfügbar.');
  const pictures=await reportPictures(report,vehicle);
  return shareLocalPdf(reportHtml(report,vehicle,pictures,formatGermanDate(new Date())),report.title,'-Entwurf.pdf','PDF-Entwurf speichern oder teilen');
}
export async function exportCasePacket(report,vehicle,office,letter,keys){
  if(!(await Sharing.isAvailableAsync()))throw new Error('Dateifreigabe auf diesem Gerät nicht verfügbar.');
  const plan=preparePacket(report,vehicle,office,letter,keys);
  const pictures=await reportPictures(report,vehicle);
  return shareLocalPdf(packetHtml(plan,pictures,formatGermanDate(new Date())),report.title,'-Test-Dokumentenpaket.pdf','Test-Dokumentenpaket speichern oder teilen');
}
