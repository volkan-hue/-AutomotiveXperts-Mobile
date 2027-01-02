import React, {useRef, useState} from 'react';
import {ActivityIndicator, Alert, Image, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FS from 'expo-file-system/legacy';
import {ImageManipulator, SaveFormat} from 'expo-image-manipulator';
// The native OCR module is not present in Expo Go; keep manual entry functional there.
let ocr;
try { ocr = require('expo-text-extractor'); } catch { ocr = null; }
import {parseVehicleDocumentDetailed,mergeRecognition,HOLDER_KEYS,needsHolderFallback,needsHolderField,holderOnly} from './vehicleDocument';
import {GROUPS,FIELD_BY_KEY,fieldLabel,CORE_KEYS} from './vehicleFields';
import {mergeScanReview,editScanField,unlockScanField,scopedRecognition,scanSelection,replacementKeys} from './scanReview';
let spatialOcr;
try { spatialOcr=require('expo-modules-core').requireOptionalNativeModule('AxDocumentOcr'); } catch { spatialOcr=null; }
import {PHOTO_GROUPS,PHOTO_CATEGORIES,getCategory,categoryLabel,photoMetadata,categorizePhoto,countCategory} from './photoCategories';
import {allowedTarget,captureLink,linkTargets,photoLinkInfo,sameTarget,setPhotoLink} from './photoLinks';
import {hasPhotoEdit,setPhotoEdit} from './photoEdits';
import PhotoEditor,{EditedPhotoPreview} from './PhotoEditor';
import {INSURANCE_FIELDS,insuranceRecognition,insurancePatch} from './quickIntake';

const MAX_PHOTOS = 30;
const id = () => Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
const relativePath = /^ax-photos\/[a-z0-9-]+\.(?:jpg|jpeg|png|heic|heif|webp)$/i;
const directory = () => {
  if (!FS.documentDirectory) throw new Error('Lokaler Gerätespeicher nicht verfügbar.');
  return FS.documentDirectory+'ax-photos/';
};
export const photoUri = p => p?.path && relativePath.test(p.path) ? FS.documentDirectory+p.path : p?.uri;
function extension(p) {
  const fromName = String(p.fileName || p.uri || '').match(/\.(jpe?g|png|heic|heif|webp)(?:\?|$)/i);
  return fromName ? fromName[1].toLowerCase() : 'jpg';
}
export async function removePhotoFiles(paths) {
  if (!FS.documentDirectory) return;
  for (const path of paths) if (relativePath.test(path)) {
    try { await FS.deleteAsync(FS.documentDirectory+path,{idempotent:true}); } catch { /* never fail a committed record over cleanup */ }
  }
}
export async function preparePhotos(photos=[]) {
  const created=[];
  try {
    if (photos.length > MAX_PHOTOS) throw new Error('Zu viele Fotos.');
    const result=[];
    for (const p of photos) {
      if (p.path && relativePath.test(p.path)) { result.push(photoMetadata(p,p.path)); continue; }
      if (!p.uri || !String(p.uri).startsWith('file://')) throw new Error('Bilddatei konnte nicht geöffnet werden.');
      const dir=directory();
      if (!(await FS.getInfoAsync(dir)).exists) await FS.makeDirectoryAsync(dir,{intermediates:true});
      const path='ax-photos/'+id()+'.'+extension(p);
      created.push(path);
      await FS.copyAsync({from:p.uri,to:FS.documentDirectory+path});
      result.push(photoMetadata(p,path));
    }
    return {photos:result,created};
  } catch(e) { await removePhotoFiles(created); throw e; }
}
export function unusedPhotoPaths(previous,next) {
  const paths = data => new Set([...data.vehicles,...data.reports].flatMap(record => (Array.isArray(record.photos) ? record.photos : []).map(p=>p?.path).filter(Boolean)));
  const used=paths(next); return [...paths(previous)].filter(p=>!used.has(p));
}
async function pickImages(source, {scan=false,limit=1}={}) {
  if(source==='camera') {
    const permission=await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) { Alert.alert('Kamerazugriff erforderlich','Erlaube den Zugriff in den iPhone-Einstellungen oder wähle ein Bild aus der Galerie.'); return []; }
    const result=await ImagePicker.launchCameraAsync({mediaTypes:['images'],quality:scan?1:0.85,exif:false,allowsEditing:false});
    return result.canceled?[]:(result.assets||[]);
  }
  const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:scan?1:0.85,exif:false,allowsEditing:false,allowsMultipleSelection:!scan,selectionLimit:limit});
  return result.canceled?[]:(result.assets||[]).slice(0,limit);
}
function Action({title,onPress,disabled,primary}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled:!!disabled}} disabled={disabled} onPress={onPress} style={[s.action,primary&&s.primary,disabled&&s.disabled]}><Text style={primary?s.primaryText:s.actionText}>{title}</Text></Pressable>;
}
function useMediaTask(onActivity,disabled) {
  const lock=useRef(false); const [working,setWorking]=useState(false);
  async function run(action) {
    if(disabled||lock.current) return;
    lock.current=true; setWorking(true); onActivity?.(true);
    try {await action();} catch(e) {Alert.alert('Aktion fehlgeschlagen','Bitte versuche es erneut oder nutze die manuelle Eingabe.');}
    finally {lock.current=false;setWorking(false);onActivity?.(false);}
  }
  return {working,run};
}
export function VehicleScan({onApply,disabled,onActivity,existing={},allowedKeys=null}) {
  const [review,setReview]=useState(null);
  const [showMissing,setShowMissing]=useState(false);
  const {working,run}=useMediaTask(onActivity,disabled);
  const scan=(source,scope='all')=>run(async()=>{
    if(!spatialOcr&&!ocr?.isSupported) {Alert.alert('Texterkennung nicht verfügbar','Bitte trage die Daten manuell ein oder nutze den AutomotiveXperts-TestFlight-Build.'); return;}
    const [image]=await pickImages(source,{scan:true});
    if(!image) return;
    let normalized;
    let result={suggestions:{},conflicts:{}};
    try {
      const context=ImageManipulator.manipulate(image.uri);
      const rendered=await context.renderAsync();
      normalized=await rendered.saveAsync({format:SaveFormat.JPEG,compress:1});
      let passes=[];
      if(spatialOcr){
        try {
          const observations=await spatialOcr.recognize(normalized.uri);
          if(Array.isArray(observations))passes=observations.map(pass=>parseVehicleDocumentDetailed(pass));
        } catch { /* use the existing on-device text scanner if Vision layout fails */ }
      }
      // A useful technical scan alone is not enough: explicitly check the
      // three holder fields and try the second local recognizer if needed.
      const spatialResult=mergeRecognition(passes);
      const hasTechnical=Object.keys(spatialResult.suggestions).filter(k=>!HOLDER_KEYS.includes(k)).length>=6;
      if((scope==='technical'||!hasTechnical||needsHolderFallback(spatialResult))&&ocr?.isSupported) {
        try {
          const fallback=parseVehicleDocumentDetailed(await ocr.extractTextFromImage(normalized.uri));
          passes.push(hasTechnical&&scope!=='technical'?holderOnly(fallback,spatialResult):fallback);
        } catch { if(!passes.length)throw new Error('OCR nicht verfügbar'); }
      }
      result=mergeRecognition(passes);
      result=scopedRecognition(result,scope);
      if(allowedKeys)result={suggestions:Object.fromEntries(Object.entries(result.suggestions||{}).filter(([k])=>allowedKeys.includes(k))),conflicts:Object.fromEntries(Object.entries(result.conflicts||{}).filter(([k])=>allowedKeys.includes(k)))};
    } finally {
      for (const uri of [normalized?.uri,image.uri]) {
        if (uri && FS.cacheDirectory && uri.startsWith(FS.cacheDirectory)) {
          try { await FS.deleteAsync(uri,{idempotent:true}); } catch {}
        }
      }
    }
    if(!Object.keys(result.suggestions).length&&!Object.keys(result.conflicts).length) {
      Alert.alert('Keine verlässlichen Daten erkannt',scope==='holder'?'Fotografiere die Felder C.1.1, C.1.2 und C.1.3 zusammen mit dem vollständigen Namen und der Anschrift.':'Fotografiere den Schein bei gutem Licht, flach und ohne Spiegelungen. Du kannst Halter- und Technikbereich auch einzeln fotografieren.');
      setReview(previous=>previous||{suggestions:{},conflicts:{},edits:{}});
      return;
    }
    setReview(previous=>mergeScanReview(previous,result));
  });
  const {values:selected,error:selectionError}=scanSelection(review);
  const missing=CORE_KEYS.filter(k=>(!allowedKeys||allowedKeys.includes(k))&&!selected[k]&&!existing[k]);
  const replacements=replacementKeys(existing,selected);
  function apply(){
    const accept=async()=>{try{if(await onApply(selected)===false)return;setReview(null);setShowMissing(false);}catch{Alert.alert('Übernahme fehlgeschlagen','Die geprüften Vorschläge bleiben geöffnet. Bitte erneut versuchen.');}};
    if(replacements.length){Alert.alert('Vorhandene Angaben ersetzen?',replacements.map(k=>fieldLabel(FIELD_BY_KEY[k])).join(', ')+'. Nur die bestätigten Werte ändern sich. Alle übrigen Angaben bleiben erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Ersetzen',onPress:accept}]);}
    else accept();
  }
  const resolve=(key,value)=>setReview(previous=>editScanField(previous,key,value));
  return <View style={s.section}>
    <Text style={s.title}>{allowedKeys?'Gegnerischen Fahrzeugschein scannen':'Fahrzeugschein scannen'}</Text>
    {!!allowedKeys&&<Text style={s.hint}>Nur Name und Anschrift des Halters sowie Kennzeichen, Marke, Modell und FIN übernehmen. Keine Fahrerzuordnung.</Text>}
    <Text style={s.hint}>Schein vollständig auffalten, gut ausleuchten und gerade fotografieren. Bei kleinen Schriften Halterbereich und technische Hälfte einzeln scannen. Die Vorschläge werden bis zur Übernahme gesammelt. Sicherheitsabdeckung geschlossen lassen.</Text>
    <Action title={review?'Weiteren Bereich fotografieren':'Fahrzeugschein fotografieren'} primary onPress={()=>scan('camera')} disabled={disabled||working}/>
    <Action title={review?'Weiteres Bild aus Galerie':'Fahrzeugschein aus Galerie'} onPress={()=>scan('gallery')} disabled={disabled||working}/>
    <>
      <Text style={s.hint}>Name oder Anschrift fehlt? Fotografiere C.1.1–C.1.3 als Nahaufnahme, inklusive Feldcodes und vollständiger Anschrift. Nur die Halterdaten werden ergänzt.</Text>
      <Action title="Halterbereich fotografieren" onPress={()=>scan('camera','holder')} disabled={disabled||working}/>
      <Action title="Halterbereich aus Galerie" onPress={()=>scan('gallery','holder')} disabled={disabled||working}/>
      <Text style={s.hint}>Technische Felder separat ergänzen – die Halterdaten bleiben unverändert.</Text>
      <Action title="Technikbereich fotografieren" onPress={()=>scan('camera','technical')} disabled={disabled||working}/>
      <Action title="Technikbereich aus Galerie" onPress={()=>scan('gallery','technical')} disabled={disabled||working}/>
    </>
    {working&&<ActivityIndicator color="#fff" accessibilityLabel="Fahrzeugschein wird verarbeitet"/>}
    {review&&<View style={s.preview}><Text style={s.title}>Daten prüfen ({Object.keys(selected).length} zur Übernahme)</Text>
      <Text style={s.hint}>Vergleiche jeden Vorschlag mit dem Original. Du kannst Werte korrigieren oder leeren. Manuell bearbeitete Werte bleiben bei weiteren Scans erhalten. Leere und nicht erkannte Felder werden nicht überschrieben.</Text>
      {Object.keys(review.conflicts).length>0&&<Text style={s.limit}>Mehrdeutige Werte: Bitte den richtigen Wert auswählen oder später manuell eintragen.</Text>}
      <Action title={showMissing?'Nur erkannte und bearbeitete Felder zeigen':'Alle Fahrzeugschein-Felder anzeigen / ergänzen'} disabled={disabled||working} onPress={()=>setShowMissing(v=>!v)}/>
      {GROUPS.map(group=>{
        const fields=group.fields.filter(f=>f.code&&(!allowedKeys||allowedKeys.includes(f.key))&&(showMissing||HOLDER_KEYS.includes(f.key)||Object.prototype.hasOwnProperty.call(review.suggestions,f.key)||Object.prototype.hasOwnProperty.call(review.conflicts,f.key)));
        if(!fields.length)return null;
        return <View key={group.title}><Text style={s.groupTitle}>{group.title}</Text>
          {fields.map(f=><View key={f.key} style={s.info}>
            <Text style={s.hint}>{fieldLabel(f)}</Text>
            {!!existing[f.key]&&<Text style={s.hint}>Bereits eingetragen: {existing[f.key]}</Text>}
            {replacements.includes(f.key)&&!!selected[f.key]&&<Action title="Bisherigen Wert beibehalten" disabled={disabled||working} onPress={()=>resolve(f.key,'')}/>}
            {review.conflicts[f.key]?.map(value=><Action key={value} title={value} disabled={disabled||working} onPress={()=>resolve(f.key,value)}/>)}
            <TextInput value={review.suggestions[f.key]||''} accessibilityLabel={fieldLabel(f)+' prüfen'} editable={!disabled&&!working}
              placeholder={review.conflicts[f.key]?'Korrekten Wert eingeben':HOLDER_KEYS.includes(f.key)?'Nicht erkannt – ergänzen oder erneut scannen':'Nicht übernehmen'} placeholderTextColor="#A2ACB8"
              autoCapitalize={['vin','plate','tsn','tsnFull'].includes(f.key)?'characters':'sentences'} keyboardType={f.keyboardType||'default'} multiline={!!f.multiline}
              style={s.scanInput} onChangeText={value=>resolve(f.key,value)}/>
            {Object.prototype.hasOwnProperty.call(review.edits||{},f.key)&&<Action title="Manuelle Korrektur lösen – erneut scannen" disabled={disabled||working} onPress={()=>setReview(previous=>unlockScanField(previous,f.key))}/>}
          </View>)}
        </View>;
      })}
      {selected.holderAddress&&needsHolderField({suggestions:selected},'holderAddress')&&<Text style={s.limit}>Anschrift: PLZ und Ort nicht sicher erkannt. Bitte mit dem Original vergleichen oder den Halterbereich erneut scannen.</Text>}
      {!!missing.length&&<Text style={s.hint}>Noch nicht erkannt: {missing.map(k=>FIELD_BY_KEY[k].label).join(', ')}. Vornamen können bei Firmen fehlen. Weitere Felder findest du im Fahrzeugformular.</Text>}
      {!!selectionError&&<Text style={s.limit}>{selectionError}</Text>}
      <Action title="Geprüfte Daten übernehmen" primary disabled={disabled||working||!!selectionError||!Object.keys(selected).length} onPress={apply}/>
      <Action title="Vorschläge verwerfen" disabled={disabled||working} onPress={()=>{setReview(null);setShowMissing(false);}}/>
    </View>}
    <Text style={s.hint}>Erkennung auf dem Gerät. Nicht erkannte oder nicht vorhandene Angaben bleiben leer oder unverändert; die Beta ist nur für Testdaten vorgesehen.</Text>
  </View>;
}
// Local, conservative letter OCR: only named fields, with manual review.
export function InsuranceScan({onApply,disabled,onActivity,existing={}}) {
  const [review,setReview]=useState(null);
  const [values,setValues]=useState({});
  const {working,run}=useMediaTask(onActivity,disabled);
  const locked=disabled||working;
  const scan=source=>run(async()=>{
    if(!spatialOcr&&!ocr?.isSupported){Alert.alert('Texterkennung nicht verfügbar','Bitte die Versicherungsangaben manuell eintragen.');return;}
    const [image]=await pickImages(source,{scan:true});if(!image)return;
    let normalized,result={suggestions:{},conflicts:{}};
    try {
      normalized=await (await ImageManipulator.manipulate(image.uri).renderAsync()).saveAsync({format:SaveFormat.JPEG,compress:1});
      if(spatialOcr){
        try{const passes=await spatialOcr.recognize(normalized.uri);result=insuranceRecognition(passes?.[0]||[]);}catch{}
      }
      if(!Object.keys(result.suggestions).length&&!Object.keys(result.conflicts).length&&ocr?.isSupported){
        result=insuranceRecognition(await ocr.extractTextFromImage(normalized.uri));
      }
    }finally{
      for(const uri of [normalized?.uri,image.uri])if(uri&&FS.cacheDirectory&&uri.startsWith(FS.cacheDirectory))try{await FS.deleteAsync(uri,{idempotent:true});}catch{}
    }
    setReview(result);setValues(result.suggestions);
  });
  const start=source=>{if(review)Alert.alert('Neue Aufnahme?','Die bisherigen unverbindlichen Vorschläge werden durch die neue Aufnahme ersetzt.',[{text:'Abbrechen',style:'cancel'},{text:'Neu scannen',onPress:()=>scan(source)}]);else scan(source);};
  async function apply(){
    try{
      const patch=insurancePatch(values);
      if(!Object.keys(patch).length)throw Error('Bitte mindestens einen geprüften Wert eingeben.');
      if(await onApply(patch)===false)return;
      setReview(null);setValues({});
    }catch(e){Alert.alert('Angaben prüfen',String(e.message||e));}
  }
  return <View style={s.section}>
    <Text style={s.title}>Versicherungsschreiben scannen</Text>
    <Action title="Schreiben fotografieren" primary disabled={locked} onPress={()=>start('camera')}/>
    <Action title="Schreiben aus Galerie" disabled={locked} onPress={()=>start('gallery')}/>
    <Text style={s.hint}>Lokale Texterkennung für ausdrücklich beschriftete Versicherungsdaten. Kein automatischer Import von Vertragsnummern, Briefdatum oder Gegnerdaten.</Text>
    {working&&<ActivityIndicator color="#fff"/>}
    {review&&<View style={s.preview}>
      <Text style={s.title}>Vorschläge prüfen</Text>
      <Text style={s.hint}>Mit dem Original vergleichen. Leere Felder bleiben unverändert. Mehrdeutige Werte bitte bewusst auswählen oder korrigieren.</Text>
      {INSURANCE_FIELDS.map(({key,label})=><View key={key} style={s.info}>
        <Text style={s.hint}>{label}{existing[key]?' · bisher: '+existing[key]:''}</Text>
        {review.conflicts[key]?.map(v=><Action key={v} title={v} disabled={locked} onPress={()=>setValues(old=>({...old,[key]:v}))}/>)}
        <TextInput value={values[key]||''} accessibilityLabel={label+' prüfen'} placeholder="Nicht übernehmen" placeholderTextColor="#A2ACB8" editable={!locked} style={s.scanInput} onChangeText={v=>setValues(old=>({...old,[key]:v}))}/>
      </View>)}
      <Action title="Geprüfte Angaben übernehmen" primary disabled={locked} onPress={apply}/>
      <Action title="Vorschläge verwerfen" disabled={locked} onPress={()=>{setReview(null);setValues({});}}/>
    </View>}
  </View>;
}
function CategoryRow({category,count,selected,onPress,disabled}) {
  return <Pressable accessibilityRole="button" accessibilityState={{expanded:!!selected,disabled:!!disabled}}
    accessibilityLabel={category.label+', '+(count?count+' Foto'+(count===1?'':'s'):'noch offen')}
    onPress={onPress} disabled={disabled} style={[s.categoryRow,selected&&s.categorySelected,disabled&&s.disabled]}>
    <View style={[s.statusDot,count>0&&s.statusDone]}><Text style={count>0?s.statusDoneText:s.statusText}>{count>0?'✓':'○'}</Text></View>
    <Text style={s.categoryLabel}>{category.label}</Text>
    <Text style={s.categoryCount}>{count>0?count+' Foto'+(count===1?'':'s'):'Offen'}</Text>
    <Text style={s.chevron}>{selected?'⌃':'›'}</Text>
  </Pressable>;
}
export function PhotoSection({photos=[],onChange,disabled,onActivity,title='Fotos',reportContext=null,initialDamageTarget=null}) {
  const {working,run}=useMediaTask(onActivity,disabled);
  const [selected,setSelected]=useState(()=>reportContext&&allowedTarget(reportContext,initialDamageTarget)?'damage':null);
  const [captureTarget,setCaptureTarget]=useState(()=>reportContext&&allowedTarget(reportContext,initialDamageTarget)?initialDamageTarget:null);
  const [linking,setLinking]=useState(null);
  const [expanded,setExpanded]=useState(null);
  const [showOriginal,setShowOriginal]=useState(false);
  const [relabel,setRelabel]=useState(null);
  const [editingPhoto,setEditingPhoto]=useState(null);
  const locked=disabled||working;
  const atLimit=photos.length>=MAX_PHOTOS;
  const complete=PHOTO_CATEGORIES.filter(c=>c.id!=='other'&&countCategory(photos,c.id)>0).length;
  const total=PHOTO_CATEGORIES.filter(c=>c.id!=='other').length;
  const targets=reportContext?linkTargets(reportContext):[];
  const captureGroups=initialDamageTarget?[...PHOTO_GROUPS.filter(g=>g.categories.some(c=>c.id==='damage')),...PHOTO_GROUPS.filter(g=>!g.categories.some(c=>c.id==='damage'))]:PHOTO_GROUPS;
  const activeCapture=reportContext?allowedTarget(reportContext,captureTarget):null;
  const captureInvalid=!!captureTarget&&!activeCapture;
  const linkedPhoto=linking?.type==='photo'?photos.find(p=>p.id===linking.id):null;
  function chooseLink(target){
    if(locked)return;
    try{
      if(linking?.type==='capture')setCaptureTarget(target?{kind:target.kind,id:target.id}:null);
      else if(linking?.type==='photo')onChange(setPhotoLink(photos,linking.id,target,reportContext));
      setLinking(null);
    }catch(e){Alert.alert('Fotozuordnung prüfen',String(e.message||e));}
  }
  const linkLabel=p=>{
    const info=photoLinkInfo(p,reportContext);
    return info.status==='linked'?info.label+(info.unmarked?' · Bereich nicht markiert – prüfen':''):info.status==='invalid'?info.label:'Noch keinem Befund oder Bereich zugeordnet';
  };
  const add=(source,category)=>run(async()=>{
    if(!getCategory(category))return;
    const metadata=reportContext?captureLink(reportContext,captureTarget,category):{};
    const remaining=MAX_PHOTOS-photos.length;
    if(remaining<=0){Alert.alert('Fotolimit erreicht','Pro Eintrag sind bis zu 30 Fotos möglich.');return;}
    const assets=await pickImages(source,{limit:remaining});
    if(assets.length)onChange([...photos,...assets.slice(0,remaining).map(a=>({id:id(),uri:a.uri,fileName:a.fileName||null,category,...metadata}))]);
  });
  const preview=photos.find(p=>p.id===expanded);
  const editing=photos.find(p=>p.id===editingPhoto);
  return <View style={s.section}>
    <Text style={s.title}>{title} ({photos.length}/{MAX_PHOTOS})</Text>
    <View style={s.progressBox}>
      <Text style={s.progressText}>{complete} von {total} Ansichten dokumentiert</Text>
      <View style={s.progressTrack}><View style={[s.progressFill,{width:(complete/total*100)+'%'}]}/></View>
    </View>
    <Text style={s.hint}>Wähle die Ansicht vor der Aufnahme. Links und rechts beziehen sich immer auf die Fahrtrichtung. Mehrere Bilder pro Kategorie sind möglich; offene Ansichten sind optional.</Text>
    {atLimit&&<Text style={s.limit}>Fotolimit erreicht. Entferne ein Foto, um weitere aufzunehmen.</Text>}
    {captureGroups.map(group=><View key={group.title} style={s.categoryGroup}>
      <Text style={s.groupTitle}>{group.title}</Text>
      {group.categories.map(category=>{
        const active=selected===category.id;
        return <View key={category.id} style={s.categoryBlock}>
          <CategoryRow category={category} count={countCategory(photos,category.id)} selected={active} disabled={locked} onPress={()=>setSelected(active?null:category.id)}/>
          {active&&<View style={s.capturePanel}>
            <Text style={s.hint}>{category.hint}</Text>
            {category.id==='damage'&&reportContext&&<View style={s.linkBox}>
              <Text style={s.groupTitle}>Zuordnung für neue Schadenfotos</Text>
              <Text style={captureInvalid?s.limit:s.hint}>{activeCapture?activeCapture.label+(activeCapture.unmarked?' · Bereich nicht markiert – prüfen':''):captureInvalid?'Zuordnung nicht mehr verfügbar. Bitte erneut auswählen.':'Keine Zuordnung gewählt'}</Text>
              <Action title="Befund / Fahrzeugbereich wählen" disabled={locked} onPress={()=>setLinking({type:'capture'})}/>
            </View>}
            <Action title="Foto aufnehmen" primary disabled={locked||atLimit||(category.id==='damage'&&captureInvalid)} onPress={()=>add('camera',category.id)}/>
            <Action title="Aus Galerie hinzufügen" disabled={locked||atLimit||(category.id==='damage'&&captureInvalid)} onPress={()=>add('gallery',category.id)}/>
          </View>}
        </View>;
      })}
    </View>)}
    {working&&<ActivityIndicator color="#fff" accessibilityLabel="Foto wird geöffnet"/>}
    {!!photos.length&&<>
      <Text style={[s.title,{marginTop:16}]}>Aufgenommene Fotos</Text>
      <View style={s.gallery}>{photos.map((p,i)=>{
        const label=categoryLabel(p.category);
        return <View key={p.id} style={s.thumbnail}>
          <Pressable accessibilityRole="button" accessibilityLabel={label+' vergrößern'} disabled={locked} onPress={()=>{setShowOriginal(false);setExpanded(expanded===p.id?null:p.id);}}><Image style={s.image} source={{uri:photoUri(p)}} resizeMode="cover"/></Pressable>
          <Text style={s.photoLabel}>{'Bild '+(i+1)+' · '+label}</Text>
          {hasPhotoEdit(p.photoEdit)&&<Text style={s.linkLabel}>Bearbeitet · Miniatur zeigt Original</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={label+' bearbeiten'} disabled={locked} onPress={()=>setEditingPhoto(p.id)} style={s.photoAction}><Text style={s.relabelText}>Foto bearbeiten</Text></Pressable>
          {reportContext&&p.category==='damage'&&<>
            <Text style={s.linkLabel}>{linkLabel(p)}</Text>
            <Pressable accessibilityRole="button" disabled={locked} onPress={()=>setLinking({type:'photo',id:p.id})} style={s.photoAction}><Text style={s.relabelText}>Befund / Bereich zuordnen</Text></Pressable>
          </>}
          <Pressable accessibilityRole="button" accessibilityLabel={label+' neu zuordnen'} disabled={locked} onPress={()=>setRelabel(p.id)} style={s.photoAction}><Text style={s.relabelText}>Ansicht ändern</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={label+' entfernen'} disabled={locked} onPress={()=>Alert.alert('Foto entfernen?','Die Zuordnung wird beim Speichern entfernt. Das Original in deiner Galerie bleibt erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Entfernen',style:'destructive',onPress:()=>{setExpanded(null);onChange(photos.filter(x=>x.id!==p.id));}}])} style={s.photoAction}><Text style={s.remove}>Entfernen</Text></Pressable>
        </View>;
      })}</View>
    </>}
    {preview&&<View><Text style={s.photoLabel}>{categoryLabel(preview.category)}</Text>{reportContext&&preview.category==='damage'&&<Text style={s.linkLabel}>{linkLabel(preview)}</Text>}{hasPhotoEdit(preview.photoEdit)&&!showOriginal?<EditedPhotoPreview uri={photoUri(preview)} raw={preview.photoEdit}/>:<Image source={{uri:photoUri(preview)}} style={s.fullImage} resizeMode="contain"/>}{hasPhotoEdit(preview.photoEdit)&&<Action title={showOriginal?'Bearbeitete Aufnahme anzeigen':'Unverändertes Original anzeigen'} disabled={locked} onPress={()=>setShowOriginal(!showOriginal)}/>}<Action title="Foto bearbeiten" disabled={locked} onPress={()=>setEditingPhoto(preview.id)}/><Action title="Vorschau schließen" disabled={locked} onPress={()=>setExpanded(null)}/></View>}
    {editing&&<PhotoEditor key={editing.id} uri={photoUri(editing)} raw={editing.photoEdit} onClose={()=>setEditingPhoto(null)} onSave={recipe=>{onChange(setPhotoEdit(photos,editing.id,recipe));setShowOriginal(false);setEditingPhoto(null);}}/>}
    <Modal visible={relabel!==null} animationType="slide" onRequestClose={()=>setRelabel(null)}>
      <SafeAreaView style={s.modal}>
        <View style={s.modalHeader}><Text style={s.title}>Foto neu zuordnen</Text><Action title="Abbrechen" onPress={()=>setRelabel(null)}/></View>
        <ScrollView contentContainerStyle={s.modalContent}>
          {PHOTO_GROUPS.map(group=><View key={group.title} style={s.categoryGroup}>
            <Text style={s.groupTitle}>{group.title}</Text>
            {group.categories.map(c=><Action key={c.id} title={c.label} primary={photos.find(p=>p.id===relabel)?.category===c.id} disabled={locked} onPress={()=>{onChange(categorizePhoto(photos,relabel,c.id));setRelabel(null);}}/>)}
          </View>)}
        </ScrollView>
      </SafeAreaView>
    </Modal>
    {reportContext&&<Modal visible={linking!==null} animationType="slide" onRequestClose={()=>setLinking(null)}>
      <SafeAreaView style={s.modal}>
        <View style={s.modalHeader}><Text style={s.title}>{linking?.type==='capture'?'Neue Schadenfotos zuordnen':'Schadenfoto zuordnen'}</Text><Action title="Abbrechen" onPress={()=>setLinking(null)}/></View>
        <ScrollView contentContainerStyle={s.modalContent}>
          <Text style={s.hint}>Wähle einen bestätigten Einzelbefund oder einen markierten Bereich. Die App bewertet den Bildinhalt nicht automatisch.</Text>
          {linkedPhoto&&<Image source={{uri:photoUri(linkedPhoto)}} style={s.fullImage} resizeMode="contain"/>}
          <Action title="Ohne Befund- oder Bereichszuordnung" primary={!((linking?.type==='capture'?captureTarget:linkedPhoto?.damageLink))} disabled={locked} onPress={()=>chooseLink(null)}/>
          {!targets.length&&<Text style={s.hint}>Noch kein Befund oder markierter Fahrzeugbereich vorhanden. Erfasse ihn zuerst im Schadenschritt.</Text>}
          {['finding','zone'].map(kind=>{
            const options=targets.filter(t=>t.kind===kind);
            return options.length>0&&<View key={kind} style={s.categoryGroup}>
              <Text style={s.groupTitle}>{kind==='finding'?'Bestätigte Einzelbefunde':'Markierte Fahrzeugbereiche'}</Text>
              {options.map(t=><Action key={t.kind+':'+t.id} title={t.label+(t.unmarked?' · Bereich nicht markiert – prüfen':'')} primary={sameTarget(t,linking?.type==='capture'?captureTarget:linkedPhoto?.damageLink)} disabled={locked} onPress={()=>chooseLink(t)}/>)}
            </View>;
          })}
        </ScrollView>
      </SafeAreaView>
    </Modal>}
    <Text style={s.hint}>{reportContext?'Die Beschriftung und bestätigte Zuordnung werden dauerhaft lokal gespeichert. Bei Wechsel zu Alt-/Vorschaden oder einer anderen Ansicht wird die Befundzuordnung entfernt.':'Die Beschriftung wird mit jedem Bild dauerhaft lokal gespeichert.'} Verwende in dieser Beta nur Testdaten.</Text>
  </View>;
}
const s=StyleSheet.create({
  linkBox:{borderWidth:1,borderColor:'#485466',borderRadius:10,padding:10,marginBottom:10},
  linkLabel:{color:'#BFC9D6',fontSize:12,lineHeight:17,paddingHorizontal:8,paddingBottom:6},
  scanInput:{backgroundColor:"#101318",borderWidth:1,borderColor:"#536276",borderRadius:8,color:"#FFFFFF",fontSize:16,padding:12,minHeight:44},
  progressBox:{backgroundColor:'#101318',padding:12,borderRadius:10,marginBottom:12},
  progressText:{color:'#D7E2EE',fontSize:13,fontWeight:'600',marginBottom:8},
  progressTrack:{height:5,borderRadius:5,backgroundColor:'#34404D',overflow:'hidden'},
  progressFill:{height:5,borderRadius:5,backgroundColor:'#68C6B0'},
  categoryGroup:{marginTop:10,marginBottom:6},
  groupTitle:{color:'#BFC9D6',fontSize:14,fontWeight:'700',marginBottom:6},
  categoryBlock:{marginBottom:5},
  categoryRow:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'#202833',borderWidth:1,borderColor:'#374554',borderRadius:10,paddingHorizontal:9,paddingVertical:12,minHeight:52},
  categorySelected:{borderColor:'#A4B7C9',backgroundColor:'#2B3947'},
  categoryLabel:{flex:1,color:'#FFF',fontSize:14,fontWeight:'600'},
  categoryCount:{color:'#C5D0DC',fontSize:11},
  statusDot:{width:22,height:22,borderRadius:11,backgroundColor:'#303E4C',alignItems:'center',justifyContent:'center'},
  statusDone:{backgroundColor:'#68C6B0'},
  statusDoneText:{color:'#102B24',fontSize:14,fontWeight:'800'},
  statusText:{color:'#D0D9E5',fontSize:16},
  chevron:{color:'#CFD9E0',fontSize:19,width:12,textAlign:'center'},
  capturePanel:{padding:10,paddingBottom:2,marginTop:4,backgroundColor:'#101318',borderRadius:10},
  limit:{color:'#FFB6A8',fontSize:13,marginBottom:8},
  photoLabel:{color:'#FFFFFF',fontSize:13,lineHeight:18,fontWeight:'700',padding:8},
  photoAction:{minHeight:40,justifyContent:'center'},
  relabelText:{color:'#B8DEFF',fontSize:13,padding:8,textAlign:'center'},
  modal:{flex:1,backgroundColor:'#101318'},
  modalHeader:{paddingHorizontal:24,paddingTop:20,paddingBottom:4},
  modalContent:{paddingHorizontal:24,paddingBottom:24},
  section:{padding:16,borderRadius:14,backgroundColor:'#171D25',marginBottom:20},title:{color:'#fff',fontSize:18,fontWeight:'700',marginBottom:12},hint:{color:'#BFC9D6',fontSize:13,lineHeight:19,marginBottom:12},action:{borderWidth:1,borderColor:'#485466',paddingVertical:14,paddingHorizontal:12,borderRadius:10,marginBottom:10,alignItems:'center'},actionText:{color:'#fff',fontSize:15,fontWeight:'600',textAlign:'center'},primary:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},primaryText:{color:'#102B29',fontSize:15,fontWeight:'700',textAlign:'center'},disabled:{opacity:.5},preview:{marginTop:8,borderTopWidth:1,borderColor:'#485466',paddingTop:14},info:{paddingVertical:6},gallery:{flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:12},thumbnail:{width:'47%',backgroundColor:'#101318',borderRadius:9,overflow:'hidden'},image:{width:'100%',height:112},remove:{color:'#FFB6A8',fontSize:13,padding:8,textAlign:'center'},fullImage:{width:'100%',height:300,backgroundColor:'#101318',borderRadius:10,marginBottom:12}});
