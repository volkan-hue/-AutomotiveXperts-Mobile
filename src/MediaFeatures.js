import React, {useRef, useState} from 'react';
import {ActivityIndicator, Alert, Image, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FS from 'expo-file-system/legacy';
import {ImageManipulator, SaveFormat} from 'expo-image-manipulator';
// The native OCR module is not present in Expo Go; keep manual entry functional there.
let ocr;
try { ocr = require('expo-text-extractor'); } catch { ocr = null; }
import {parseVehicleDocument} from './vehicleDocument';
import {PHOTO_GROUPS,PHOTO_CATEGORIES,getCategory,categoryLabel,photoMetadata,categorizePhoto,countCategory} from './photoCategories';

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
const names={plate:'Kennzeichen',vin:'Fahrgestellnummer (FIN)',make:'Hersteller',model:'Modell',firstRegistration:'Erstzulassung',hsn:'HSN · Feld 2.1',tsn:'TSN · Feld 2.2'};
export function VehicleScan({onApply,disabled,onActivity}) {
  const [suggestions,setSuggestions]=useState(null);
  const {working,run}=useMediaTask(onActivity,disabled);
  const scan=source=>run(async()=>{
    if(!ocr?.isSupported) {Alert.alert('Texterkennung nicht verfügbar','Bitte trage die Daten manuell ein oder nutze den AutomotiveXperts-TestFlight-Build.'); return;}
    const [image]=await pickImages(source,{scan:true});
    if(!image) return;
    setSuggestions(null);
    // Normalize image orientation and convert HEIC to JPEG before Apple Vision reads it.
    // OCR input is temporary and not attached to the vehicle.
    let normalized;
    let recognized;
    try {
      const context=ImageManipulator.manipulate(image.uri);
      const rendered=await context.renderAsync();
      normalized=await rendered.saveAsync({format:SaveFormat.JPEG,compress:1});
      recognized=await ocr.extractTextFromImage(normalized.uri);
    } finally {
      for (const uri of [normalized?.uri,image.uri]) {
        if (uri && FS.cacheDirectory && uri.startsWith(FS.cacheDirectory)) {
          try { await FS.deleteAsync(uri,{idempotent:true}); } catch {}
        }
      }
    }
    const values=parseVehicleDocument(recognized);
    if(!Object.keys(values).length) {setSuggestions(null); Alert.alert('Keine verlässlichen Daten erkannt','Fotografiere den Fahrzeugschein erneut bei gutem Licht und ohne Spiegelungen oder trage die Daten manuell ein.');return;}
    setSuggestions(values);
  });
  return <View style={s.section}>
    <Text style={s.title}>Fahrzeugschein scannen</Text>
    <Text style={s.hint}>Text wird auf dem Gerät erkannt. Kontrolliere die Vorschläge; nicht erkannte Felder bleiben unverändert.</Text>
    <Action title="Fahrzeugschein fotografieren" primary onPress={()=>scan('camera')} disabled={disabled||working}/>
    <Action title="Fahrzeugschein aus Galerie" onPress={()=>scan('gallery')} disabled={disabled||working}/>
    {working&&<ActivityIndicator color="#fff" accessibilityLabel="Fahrzeugschein wird verarbeitet"/>}
    {suggestions&&<View style={s.preview}><Text style={s.title}>Erkannte Daten prüfen</Text>
      {Object.entries(suggestions).map(([k,v])=><View key={k} style={s.info}><Text style={s.hint}>{names[k]}</Text><Text selectable style={s.actionText}>{v}</Text></View>)}
      <Text style={s.hint}>Übernehmen ersetzt nur die oben aufgeführten Felder. Anschließend kannst du sie bearbeiten.</Text>
      <Action title="Erkannte Daten übernehmen" primary disabled={disabled||working} onPress={()=>{onApply(suggestions);setSuggestions(null);}}/>
      <Action title="Vorschläge verwerfen" disabled={disabled||working} onPress={()=>setSuggestions(null)}/>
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
export function PhotoSection({photos=[],onChange,disabled,onActivity,title='Fotos'}) {
  const {working,run}=useMediaTask(onActivity,disabled);
  const [selected,setSelected]=useState(null);
  const [expanded,setExpanded]=useState(null);
  const [relabel,setRelabel]=useState(null);
  const locked=disabled||working;
  const atLimit=photos.length>=MAX_PHOTOS;
  const complete=PHOTO_CATEGORIES.filter(c=>c.id!=='other'&&countCategory(photos,c.id)>0).length;
  const total=PHOTO_CATEGORIES.filter(c=>c.id!=='other').length;
  const add=(source,category)=>run(async()=>{
    if(!getCategory(category))return;
    const remaining=MAX_PHOTOS-photos.length;
    if(remaining<=0){Alert.alert('Fotolimit erreicht','Pro Eintrag sind bis zu 30 Fotos möglich.');return;}
    const assets=await pickImages(source,{limit:remaining});
    if(assets.length)onChange([...photos,...assets.slice(0,remaining).map(a=>({id:id(),uri:a.uri,fileName:a.fileName||null,category}))]);
  });
  const preview=photos.find(p=>p.id===expanded);
  return <View style={s.section}>
    <Text style={s.title}>{title} ({photos.length}/{MAX_PHOTOS})</Text>
    <View style={s.progressBox}>
      <Text style={s.progressText}>{complete} von {total} Ansichten dokumentiert</Text>
      <View style={s.progressTrack}><View style={[s.progressFill,{width:(complete/total*100)+'%'}]}/></View>
    </View>
    <Text style={s.hint}>Wähle die Ansicht vor der Aufnahme. Links und rechts beziehen sich immer auf die Fahrtrichtung. Mehrere Bilder pro Kategorie sind möglich; offene Ansichten sind optional.</Text>
    {atLimit&&<Text style={s.limit}>Fotolimit erreicht. Entferne ein Foto, um weitere aufzunehmen.</Text>}
    {PHOTO_GROUPS.map(group=><View key={group.title} style={s.categoryGroup}>
      <Text style={s.groupTitle}>{group.title}</Text>
      {group.categories.map(category=>{
        const active=selected===category.id;
        return <View key={category.id} style={s.categoryBlock}>
          <CategoryRow category={category} count={countCategory(photos,category.id)} selected={active} disabled={locked} onPress={()=>setSelected(active?null:category.id)}/>
          {active&&<View style={s.capturePanel}>
            <Text style={s.hint}>{category.hint}</Text>
            <Action title="Foto aufnehmen" primary disabled={locked||atLimit} onPress={()=>add('camera',category.id)}/>
            <Action title="Aus Galerie hinzufügen" disabled={locked||atLimit} onPress={()=>add('gallery',category.id)}/>
          </View>}
        </View>;
      })}
    </View>)}
    {working&&<ActivityIndicator color="#fff" accessibilityLabel="Foto wird geöffnet"/>}
    {!!photos.length&&<>
      <Text style={[s.title,{marginTop:16}]}>Aufgenommene Fotos</Text>
      <View style={s.gallery}>{photos.map(p=>{
        const label=categoryLabel(p.category);
        return <View key={p.id} style={s.thumbnail}>
          <Pressable accessibilityRole="button" accessibilityLabel={label+' vergrößern'} disabled={locked} onPress={()=>setExpanded(expanded===p.id?null:p.id)}><Image style={s.image} source={{uri:photoUri(p)}} resizeMode="cover"/></Pressable>
          <Text style={s.photoLabel}>{label}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={label+' neu zuordnen'} disabled={locked} onPress={()=>setRelabel(p.id)} style={s.photoAction}><Text style={s.relabelText}>Ansicht ändern</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={label+' entfernen'} disabled={locked} onPress={()=>Alert.alert('Foto entfernen?','Die Zuordnung wird beim Speichern entfernt. Das Original in deiner Galerie bleibt erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Entfernen',style:'destructive',onPress:()=>{setExpanded(null);onChange(photos.filter(x=>x.id!==p.id));}}])} style={s.photoAction}><Text style={s.remove}>Entfernen</Text></Pressable>
        </View>;
      })}</View>
    </>}
    {preview&&<View><Text style={s.photoLabel}>{categoryLabel(preview.category)}</Text><Image source={{uri:photoUri(preview)}} style={s.fullImage} resizeMode="contain"/><Action title="Vorschau schließen" disabled={locked} onPress={()=>setExpanded(null)}/></View>}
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
    <Text style={s.hint}>Die Beschriftung wird mit jedem Bild beim Speichern des Fahrzeugs oder Gutachtens dauerhaft lokal gespeichert. Verwende in dieser Beta nur Testdaten.</Text>
  </View>;
}
const s=StyleSheet.create({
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
