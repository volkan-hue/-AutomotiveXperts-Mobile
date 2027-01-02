const {TEXT_FIELDS}=require('./reportContent');
const EXTRA_FIELDS=['coverLetter'];
const allowed=field=>TEXT_FIELDS.some(f=>f.key===field)||EXTRA_FIELDS.includes(field);
const trim=v=>String(v??'').trim();
const normalized=v=>trim(v).replace(/\r\n?/g,'\n');
function ensureField(field){if(!allowed(field))throw Error('Unbekannter Textbausteinbereich.');}
function favoriteKey(field){ensureField(field);return 'automotivexperts.local.textfavorites.v1:'+field;}
function normalizeFavorite(item){
 const id=trim(item?.id),title=trim(item?.title),text=normalized(item?.text);
 if(!id||!title||!text||id.length>80||title.length>80||text.length>2500)throw Error('Titel (max. 80 Zeichen) und Text (max. 2.500 Zeichen) eingeben.');
 return {id,title,text};
}
function loadFavorites(field,raw){
 ensureField(field);
 if(raw==null)return [];
 const items=JSON.parse(raw);
 if(!Array.isArray(items)||items.length>40)throw Error('Ungültige Textbaustein-Daten.');
 const result=items.map(normalizeFavorite);
 if(new Set(result.map(x=>x.id)).size!==result.length)throw Error('Doppelte Textbaustein-ID.');
 return result;
}
function saveFavorite(field,items,form,id){
 ensureField(field);
 const item=normalizeFavorite({...form,id});
 if(items.some(x=>x.id!==item.id&&x.title.toLocaleLowerCase('de')===item.title.toLocaleLowerCase('de')))throw Error('Ein Baustein mit diesem Titel existiert bereits.');
 if(items.some(x=>x.id===item.id))return items.map(x=>x.id===item.id?item:x);
 if(items.length>=40)throw Error('Höchstens 40 eigene Textbausteine pro Bereich.');
 return [item,...items];
}
function removeFavorite(field,items,id){ensureField(field);return items.filter(x=>x.id!==id);}
function containsFavorite(current,text){
 const value=normalized(current),block=normalized(text);
 return !!block&&('\n'+value+'\n').includes('\n'+block+'\n');
}
function appendFavorite(field,current,item){
 ensureField(field);const {text}=normalizeFavorite(item),existing=String(current??'');
 if(containsFavorite(existing,text))return existing;
 return existing.trimEnd()+(existing.trim()?'\n':'')+text;
}
module.exports={favoriteKey,loadFavorites,saveFavorite,removeFavorite,containsFavorite,appendFavorite};
