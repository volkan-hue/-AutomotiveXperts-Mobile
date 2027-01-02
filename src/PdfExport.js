import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FS from 'expo-file-system/legacy';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import {photoUri} from './MediaFeatures';
import {formatGermanDate} from './reportDates';
import {reportHtml} from './reportPdf';
// Use only existing local images. Never send input to a network service.
export async function exportReportPdf(report,vehicle) {
  if(!(await Sharing.isAvailableAsync()))throw new Error('Dateifreigabe auf diesem Gerät nicht verfügbar.');
  const attachments=[...(report.photos||[]).map(p=>({...p,source:'Gutachten'})),...(vehicle?.photos||[]).map(p=>({...p,source:'Fahrzeug'}))];
  const pictures=[];
  for(const p of attachments) {
    const uri=photoUri(p);
    if(!uri||!uri.startsWith('file://'))throw new Error('Mindestens ein Foto kann nicht lokal geöffnet werden.');
    let tmp;
    try {
      const context=ImageManipulator.manipulate(uri);const original=await context.renderAsync();
      if(Math.max(original.width,original.height)>1250)context.resize(original.width>=original.height?{width:1250}:{height:1250});
      const resized=await context.renderAsync();
      tmp=await resized.saveAsync({format:SaveFormat.JPEG,compress:.68,base64:true});
      if(!tmp.base64)throw new Error('Bild konnte nicht eingebettet werden.');
      pictures.push({id:p.id,base64:tmp.base64,source:p.source,category:p.category});
    } finally {if(tmp?.uri&&FS.cacheDirectory&&tmp.uri.startsWith(FS.cacheDirectory))await FS.deleteAsync(tmp.uri,{idempotent:true}).catch(()=>{});}
  }
  const html=reportHtml(report,vehicle,pictures,formatGermanDate(new Date()));
  const pdf=await Print.printToFileAsync({html,width:595,height:842,margins:{top:36,bottom:36,left:36,right:36}});
  const name=String(report.title||'Gutachten').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,70);
  const dir=FS.cacheDirectory+'ax-export-'+Date.now()+'/';
  const dest=dir+name+'-Entwurf.pdf';
  try {
    await FS.makeDirectoryAsync(dir,{intermediates:true});await FS.moveAsync({from:pdf.uri,to:dest});
    await Sharing.shareAsync(dest,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:'PDF-Entwurf speichern oder teilen'});
  } finally {await FS.deleteAsync(dir,{idempotent:true}).catch(()=>{});await FS.deleteAsync(pdf.uri,{idempotent:true}).catch(()=>{});}
}
