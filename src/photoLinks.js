// An explicitly assigned link belongs to a report photo, never a vehicle record.
// A photo documents one finding OR one marked vehicle zone; findings may have many photos.
const {ZONES}=require('./damageZones');
const {findingDescription}=require('./reportContent');
const list=value=>Array.isArray(value)?value:[];
const sameTarget=(a,b)=>!!a&&!!b&&a.kind===b.kind&&a.id===b.id;
const zoneById=id=>ZONES.find(z=>z.id===id);
function uniqueFinding(report,id){
 const matches=list(report?.damageFindings).filter(f=>f?.id===id);
 return matches.length===1&&findingDescription(matches[0])?matches[0]:null;
}
function targetInfo(report,target){
 if(!target||typeof target.id!=='string'||!target.id.trim())return null;
 if(target.kind==='finding'){
  const f=uniqueFinding(report,target.id);
  if(!f)return null;
  const zone=zoneById(f.zoneId);
  return {kind:'finding',id:f.id,label:findingDescription(f),zoneId:zone?.id||'',unmarked:!!zone&&!list(report.damageZones).includes(zone.id)};
 }
 if(target.kind==='zone'){
  const z=zoneById(target.id);
  if(z)return {kind:'zone',id:z.id,label:z.label,zoneId:z.id,unmarked:!list(report.damageZones).includes(z.id)};
 }
 return null;
}
function linkTargets(report){
 const findings=list(report?.damageFindings).map(f=>targetInfo(report,{kind:'finding',id:f?.id})).filter(Boolean);
 const zones=ZONES.filter(z=>list(report?.damageZones).includes(z.id)).map(z=>targetInfo(report,{kind:'zone',id:z.id}));
 return [...findings,...zones];
}
function photoLinkInfo(photo,report){
 if(!photo?.damageLink)return {status:'none'};
 const uniquePhoto=typeof photo.id==='string'&&photo.id&&list(report?.photos).filter(p=>p?.id===photo.id).length===1;
 const target=photo.category==='damage'&&uniquePhoto?targetInfo(report,photo.damageLink):null;
 if(!target)return {status:'invalid',label:'Zuordnung nicht mehr gültig'};
 return {status:'linked',...target};
}
function allowedTarget(report,target){
 return linkTargets(report).find(t=>sameTarget(t,target))||null;
}
function stripLink(photo){
 if(!Object.prototype.hasOwnProperty.call(photo,'damageLink'))return photo;
 const {damageLink,...rest}=photo;return rest;
}
function setPhotoLink(photos,photoId,target,report){
 const matches=list(photos).filter(p=>p?.id===photoId);
 if(typeof photoId!=='string'||!photoId||matches.length!==1)throw Error('Foto nicht eindeutig vorhanden.');
 if(target&&matches[0].category!=='damage')throw Error('Nur aktuelle Schadenfotos können verknüpft werden.');
 const valid=target?allowedTarget(report,target):null;
 if(target&&!valid)throw Error('Befund oder markierter Fahrzeugbereich nicht mehr verfügbar.');
 return photos.map(p=>p.id!==photoId?p:valid?{...stripLink(p),damageLink:{kind:valid.kind,id:valid.id}}:stripLink(p));
}
function captureLink(report,target,category){
 if(!target||category!=='damage')return {};
 const valid=allowedTarget(report,target);
 if(!valid)throw Error('Bitte die Fotozuordnung erneut auswählen.');
 return {damageLink:{kind:valid.kind,id:valid.id}};
}
function linkedPhotoNumbers(report,target){
 return list(report?.photos).flatMap((p,i)=>{
  const info=photoLinkInfo(p,report);
  return info.status==='linked'&&sameTarget(info,target)?[i+1]:[];
 });
}
function zonePhotoCounts(report){
 const counts={};
 for(const p of list(report?.photos)){
  const info=photoLinkInfo(p,report);
  if(info.status==='linked'&&info.zoneId)counts[info.zoneId]=(counts[info.zoneId]||0)+1;
 }
 return counts;
}
// Remove links to a removed or substantively edited finding. Keep the photos,
// all other links, and the original captions. User must explicitly reconfirm.
function reconcileFindingLinks(report,nextFindings){
 const next={...report,damageFindings:nextFindings};
 return list(report.photos).map(p=>{
  const link=p?.damageLink;
  if(link?.kind!=='finding')return p;
  const before=uniqueFinding(report,link.id),after=uniqueFinding(next,link.id);
  if(!before&&!after)return p; // Leave an already invalid association visible for review.
  if(!before||!after||before.zoneId!==after.zoneId||before.kind!==after.kind||findingDescription(before)!==findingDescription(after))return stripLink(p);
  return p;
 });
}
// Export references use only the exact report photo ID, not a row number or the
// vehicle's similarly named photo. A corrupted duplicate ID cannot be resolved.
function exportedPhotoInfo(report,picture){
 if(picture?.source!=='Gutachten'||typeof picture.id!=='string'||!picture.id)return {status:'none'};
 const matches=list(report?.photos).filter(p=>p?.id===picture.id);
 return matches.length===1?photoLinkInfo(matches[0],report):matches.some(p=>p.damageLink)?{status:'invalid'}:{status:'none'};
}
function photoReferenceNarrative(report,pictures){
 const groups=new Map();
 list(pictures).forEach((p,i)=>{
  const info=exportedPhotoInfo(report,p);
  if(info.status!=='linked')return;
  const key=JSON.stringify([info.kind,info.id]);
  if(!groups.has(key))groups.set(key,{...info,numbers:[]});
  groups.get(key).numbers.push(i+1);
 });
 return [...groups.values()].map(g=>g.label+(g.unmarked?' (Bereich nicht markiert – prüfen)':'')+' – '+(g.numbers.length===1?'Bild ':'Bilder ')+g.numbers.join(', ')).join('\n');
}
module.exports={sameTarget,targetInfo,linkTargets,photoLinkInfo,allowedTarget,setPhotoLink,captureLink,linkedPhotoNumbers,zonePhotoCounts,reconcileFindingLinks,exportedPhotoInfo,photoReferenceNarrative};
