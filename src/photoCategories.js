const {hasPhotoEdit,normalizePhotoEdit}=require('./photoEdits');
// Stable category IDs are stored on each photo; labels can evolve without data migration.
const PHOTO_GROUPS = [
  { title: 'Frontansichten', categories: [
    {id:'front-center', label:'Frontansicht Mitte', hint:'Das Fahrzeug mittig und gerade von vorne aufnehmen.'},
    {id:'front-left', label:'Frontansicht links', hint:'Vordere linke Ecke schräg aufnehmen; Front und linke Fahrzeugseite sichtbar.'},
    {id:'front-right', label:'Frontansicht rechts', hint:'Vordere rechte Ecke schräg aufnehmen; Front und rechte Fahrzeugseite sichtbar.'},
  ]},
  { title: 'Heckansichten', categories: [
    {id:'rear-center', label:'Heckansicht Mitte', hint:'Das Fahrzeug mittig und gerade von hinten aufnehmen.'},
    {id:'rear-left', label:'Heckansicht links', hint:'Hintere linke Ecke schräg aufnehmen; Heck und linke Fahrzeugseite sichtbar.'},
    {id:'rear-right', label:'Heckansicht rechts', hint:'Hintere rechte Ecke schräg aufnehmen; Heck und rechte Fahrzeugseite sichtbar.'},
  ]},
  { title: 'Fahrzeugdaten', categories: [
    {id:'vin', label:'Fahrgestellnummer (FIN)', hint:'Die Fahrgestellnummer am Fahrzeug vollständig und gut lesbar fotografieren.'},
    {id:'mileage', label:'Kilometerstand', hint:'Den Gesamtkilometerstand im Kombiinstrument gut lesbar fotografieren.'},
  ]},
  { title: 'Schadendokumentation', categories: [
    {id:'damage', label:'Schadensbereiche', hint:'Betroffene Bereiche in der Übersicht und mit Detailaufnahmen dokumentieren.'},
    {id:'old-damage', label:'Altschaden', hint:'Bereits vorhandene Schäden separat dokumentieren.'},
    {id:'prior-damage', label:'Vorschaden', hint:'Hinweise auf frühere Schäden bzw. Reparaturen separat dokumentieren.'},
  ]},
  { title: 'Weitere Aufnahmen', categories: [
    {id:'other', label:'Sonstige Fotos', hint:'Weitere für die Dokumentation relevante Aufnahmen.'},
  ]},
];
const PHOTO_CATEGORIES = PHOTO_GROUPS.flatMap(g=>g.categories);
const getCategory = id => PHOTO_CATEGORIES.find(c=>c.id===id);
const categoryLabel = id => getCategory(id)?.label || 'Nicht zugeordnet';
const photoMetadata = (photo,path) => {
  // Retain legacy attachments exactly; unknown categories are not silently reassigned.
  const category = typeof photo.category==='string' && photo.category ? photo.category : undefined;
  const link=photo.damageLink;
  const damageLink=category==='damage'&&link&&['finding','zone'].includes(link.kind)&&typeof link.id==='string'&&link.id.trim()?{kind:link.kind,id:link.id}:null;
  return {id:photo.id,path,...(category ? {category} : {}),...(damageLink?{damageLink}:{}),...(hasPhotoEdit(photo.photoEdit)?{photoEdit:normalizePhotoEdit(photo.photoEdit)}:{})};
};
const categorizePhoto = (photos,photoId,category) => {
  if (!getCategory(category)) throw new Error('Unbekannte Fotokategorie.');
  return photos.map(photo=>{
    if(photo.id!==photoId)return photo;
    if(category==='damage'&&photo.category==='damage')return {...photo,category};
    const {damageLink,...rest}=photo;
    return {...rest,category};
  });
};
const countCategory = (photos,category) => photos.filter(photo=>photo.category===category).length;
module.exports = {PHOTO_GROUPS,PHOTO_CATEGORIES,getCategory,categoryLabel,photoMetadata,categorizePhoto,countCategory};
