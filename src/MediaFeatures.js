import React, {useRef, useState} from 'react';
import {ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FS from 'expo-file-system/legacy';
import {ImageManipulator, SaveFormat} from 'expo-image-manipulator';
// The native OCR module is not present in Expo Go; keep manual entry functional there.
let ocr;
try { ocr = require('expo-text-extractor'); } catch { ocr = null; }
import {parseVehicleDocument} from './vehicleDocument';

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
      if (p.path && relativePath.test(p.path)) { result.push({id:p.id,path:p.path}); continue; }
      if (!p.uri || !String(p.uri).startsWith('file://')) throw new Error('Bilddatei konnte nicht geöffnet werden.');
      const dir=directory();
      if (!(await FS.getInfoAsync(dir)).exists) await FS.makeDirectoryAsync(dir,{intermediates:true});
      const path='ax-photos/'+id()+'.'+extension(p);
      created.push(path);
      await FS.copyAsync({from:p.uri,to:FS.documentDirectory+path});
      result.push({id:p.id,path});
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
export function PhotoSection({photos=[],onChange,disabled,onActivity,title='Fotos'}) {
  const {working,run}=useMediaTask(onActivity,disabled);
  const [expanded,setExpanded]=useState(null);
  const add=source=>run(async()=>{
    const remaining=MAX_PHOTOS-photos.length;
    if(remaining<=0){Alert.alert('Fotolimit erreicht','Pro Eintrag sind bis zu 30 Fotos möglich.');return;}
    const assets=await pickImages(source,{limit:remaining});
    if(assets.length)onChange([...photos,...assets.map(a=>({id:id(),uri:a.uri,fileName:a.fileName||null}))]);
  });
  return <View style={s.section}>
    <Text style={s.title}>{title} ({photos.length}/{MAX_PHOTOS})</Text>
    <Action title="Foto aufnehmen" primary disabled={disabled||working||photos.length>=MAX_PHOTOS} onPress={()=>add('camera')}/>
    <Action title="Fotos aus Galerie hinzufügen" disabled={disabled||working||photos.length>=MAX_PHOTOS} onPress={()=>add('gallery')}/>
    {!!photos.length&&<View style={s.gallery}>{photos.map((p,i)=><View key={p.id} style={s.thumbnail}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Foto '+(i+1)+' vergrößern'} disabled={disabled||working} onPress={()=>setExpanded(expanded===p.id?null:p.id)}><Image style={s.image} source={{uri:photoUri(p)}} resizeMode="cover"/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={'Foto '+(i+1)+' entfernen'} disabled={disabled||working} onPress={()=>Alert.alert('Foto entfernen?','Die Zuordnung wird beim Speichern entfernt. Das Original in deiner Galerie bleibt erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Entfernen',style:'destructive',onPress:()=>{setExpanded(null);onChange(photos.filter(x=>x.id!==p.id));}}])}><Text style={s.remove}>Entfernen</Text></Pressable>
    </View>)}</View>}
    {expanded&&photos.some(p=>p.id===expanded)&&<Image source={{uri:photoUri(photos.find(p=>p.id===expanded))}} style={s.fullImage} resizeMode="contain"/>}
    <Text style={s.hint}>Bilder werden erst mit dem Fahrzeug oder Gutachten dauerhaft lokal gespeichert. Verwende in dieser Beta nur Testdaten.</Text>
    {working&&<ActivityIndicator color="#fff"/>}
  </View>;
}
const s=StyleSheet.create({section:{padding:16,borderRadius:14,backgroundColor:'#171D25',marginBottom:20},title:{color:'#fff',fontSize:18,fontWeight:'700',marginBottom:12},hint:{color:'#BFC9D6',fontSize:13,lineHeight:19,marginBottom:12},action:{borderWidth:1,borderColor:'#485466',paddingVertical:14,paddingHorizontal:12,borderRadius:10,marginBottom:10,alignItems:'center'},actionText:{color:'#fff',fontSize:15,fontWeight:'600',textAlign:'center'},primary:{backgroundColor:'#FFF',borderColor:'#FFF'},primaryText:{color:'#101318',fontSize:15,fontWeight:'700',textAlign:'center'},disabled:{opacity:.5},preview:{marginTop:8,borderTopWidth:1,borderColor:'#485466',paddingTop:14},info:{paddingVertical:6},gallery:{flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:12},thumbnail:{width:'47%',backgroundColor:'#101318',borderRadius:9,overflow:'hidden'},image:{width:'100%',height:112},remove:{color:'#FFB6A8',fontSize:13,padding:8,textAlign:'center'},fullImage:{width:'100%',height:300,backgroundColor:'#101318',borderRadius:10,marginBottom:12}});
