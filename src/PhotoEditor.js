import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Alert,Image,Modal,Pressable,SafeAreaView,ScrollView,StyleSheet,Text,View} from 'react-native';
import Svg,{Rect,Line,Polygon,Circle} from 'react-native-svg';
import {blankPhotoEdit,normalizePhotoEdit,hasPhotoEdit,rotatePhotoEdit,cropPhotoEdit,addPhotoMark,projectMarks,markGeometry} from './photoEdits';
import {renderPhoto,removeRenderedPhoto} from './photoRendering';
const red='#F44336';
function Button({title,onPress,selected=false,disabled=false}){
 return <Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} onPress={onPress} disabled={disabled} style={[s.button,selected&&s.active,disabled&&s.disabled]}><Text style={[s.buttonText,selected&&s.activeText]}>{title}</Text></Pressable>;
}
function MarkOverlay({marks,width,height,crop,pending}){
 return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
  <Svg width={width} height={height} viewBox={'0 0 '+width+' '+height}>
   {crop&&(crop.x||crop.y||crop.w!==1||crop.h!==1)?<Rect x={crop.x*width} y={crop.y*height} width={crop.w*width} height={crop.h*height} stroke="#8BE0CD" strokeWidth={2} strokeDasharray="6 4" fill="none"/>:null}
   {marks.map((m,i)=>{
    const g=markGeometry(m,width,height);
    return g.kind==='box'?<Rect key={i} x={g.x} y={g.y} width={g.width} height={g.height} stroke={red} strokeWidth={2.5} fill="none"/>:<React.Fragment key={i}><Line x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke={red} strokeWidth={2.5}/><Polygon points={g.points} fill={red}/></React.Fragment>;
   })}
   {!!pending&&<Circle cx={pending.x*width} cy={pending.y*height} r={5} fill="#8BE0CD" stroke="#142630" strokeWidth={1}/>}
  </Svg>
 </View>;
}
function useRendered(uri,edit,full,maxEdge){
 const [result,setResult]=useState(null),[error,setError]=useState('');
 const rotation=edit.rotation,crop=edit.crop;
 const key=full?String(rotation):JSON.stringify([rotation,crop]);
 useEffect(()=>{
  let alive=true,local=null;
  setResult(null);setError('');
  renderPhoto(uri,edit,{full,maxEdge}).then(image=>{local=image.uri;if(alive)setResult({...image,key,source:uri});else removeRenderedPhoto(local);}).catch(()=>{if(alive)setError('Bild konnte nicht bearbeitet werden. Das Original bleibt erhalten.');});
  return()=>{alive=false;if(local)removeRenderedPhoto(local);};
 },[uri,key,full,maxEdge]);
 return {image:result?.key===key&&result?.source===uri?result:null,error};
}
// Full preview of the edited image. Thumbnails intentionally remain originals.
export function EditedPhotoPreview({uri,raw}){
 const edit=normalizePhotoEdit(raw),{image,error}=useRendered(uri,edit,false,1000);
 const [available,setAvailable]=useState(0);
 const width=image&&available?Math.min(available,350*image.width/image.height):0,height=width?width*image.height/image.width:0;
 return <View onLayout={e=>setAvailable(e.nativeEvent.layout.width)} style={s.previewWrap}>
  {error?<Text style={s.warning}>{error}</Text>:width>0?<View style={{width,height}}><Image source={{uri:image.uri}} style={{width,height}} resizeMode="stretch"/><MarkOverlay marks={projectMarks(edit)} width={width} height={height}/></View>:<ActivityIndicator color="#8BE0CD"/>}
 </View>;
}
export default function PhotoEditor({uri,raw,onSave,onClose}){
 const [edit,setEdit]=useState(()=>normalizePhotoEdit(raw));
 const [mode,setMode]=useState('arrow'),[start,setStart]=useState(null);
 const [available,setAvailable]=useState(0);
 const {image,error}=useRendered(uri,edit,true,1100);
 const width=image&&available?Math.min(available,390*image.width/image.height):0,height=width?width*image.height/image.width:0;
 const dirty=JSON.stringify(edit)!==JSON.stringify(normalizePhotoEdit(raw));
 function close(){
  if(!dirty){onClose();return;}
  Alert.alert('Bearbeitung verwerfen?','Die bisherigen gespeicherten Angaben und das Original bleiben erhalten.',[{text:'Weiter bearbeiten',style:'cancel'},{text:'Verwerfen',style:'destructive',onPress:onClose}]);
 }
 function tap(event){
  const {locationX,locationY}=event.nativeEvent;
  if(!width||!height)return;
  const p={x:Math.max(0,Math.min(1,locationX/width)),y:Math.max(0,Math.min(1,locationY/height))};
  if(!start){setStart(p);return;}
  try{setEdit(mode==='crop'?cropPhotoEdit(edit,start,p):addPhotoMark(edit,mode,start,p));setStart(null);}
  catch(e){setStart(null);Alert.alert('Bearbeitung prüfen',String(e.message||e));}
 }
 const choose=next=>{setMode(next);setStart(null);};
 function apply(){try{onSave(edit);}catch(e){Alert.alert('Bearbeitung konnte nicht gespeichert werden',String(e.message||e));}}
 return <Modal visible animationType="slide" onRequestClose={close}>
  <SafeAreaView style={s.root}>
   <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>Foto bearbeiten</Text>
    <Text style={s.hint}>Original bleibt unverändert. Wähle eine Funktion und tippe zweimal ins Bild.</Text>
    <View style={s.row}><Button title="Pfeil" selected={mode==='arrow'} onPress={()=>choose('arrow')}/><Button title="Rahmen" selected={mode==='box'} onPress={()=>choose('box')}/><Button title="Zuschneiden" selected={mode==='crop'} onPress={()=>choose('crop')}/></View>
    <Text style={s.hint}>{mode==='crop'?'Zwei gegenüberliegende Ecken des Ausschnitts wählen (Markierungen außerhalb werden entfernt).':mode==='box'?'Zwei gegenüberliegende Ecken des Rahmens wählen.':'Startpunkt und dann Pfeilspitze wählen.'} {start?'Zweiten Punkt wählen.':''}</Text>
    <View onLayout={e=>setAvailable(e.nativeEvent.layout.width)} style={s.previewWrap}>
     {error?<Text style={s.warning}>{error}</Text>:width>0?<Pressable accessibilityRole="button" accessibilityLabel="Foto bearbeiten, zwei Bildpunkte antippen" style={{width,height}} onPress={tap}>
       <Image pointerEvents="none" source={{uri:image.uri}} style={{width,height}} resizeMode="stretch"/>
       <MarkOverlay marks={edit.marks} crop={edit.crop} pending={start} width={width} height={height}/>
      </Pressable>:<ActivityIndicator color="#8BE0CD"/>}
    </View>
    <View style={s.row}>
     <Button title="90° drehen" disabled={!image} onPress={()=>{setStart(null);setEdit(rotatePhotoEdit(edit));}}/>
     <Button title="Letzte Markierung entfernen" disabled={!edit.marks.length} onPress={()=>{setStart(null);setEdit({...edit,marks:edit.marks.slice(0,-1)});}}/>
     <Button title="Ausschnitt zurücksetzen" onPress={()=>{setStart(null);setEdit({...edit,crop:{x:0,y:0,w:1,h:1}});}}/>
     <Button title="Alles zurücksetzen" disabled={!hasPhotoEdit(edit)} onPress={()=>{setStart(null);setEdit(blankPhotoEdit());}}/>
    </View>
    <Text style={s.hint}>Im Gutachten wird nur der gewählte Ausschnitt mit deinen Markierungen gezeigt. Die Bearbeitung verändert nicht den Originalbefund.</Text>
    <Button title="Bearbeitung speichern" selected disabled={!image||!!start} onPress={apply}/>
    <Button title="Abbrechen" onPress={close}/>
   </ScrollView>
  </SafeAreaView>
 </Modal>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#101318'},content:{padding:18,gap:12},title:{fontSize:21,fontWeight:'700',color:'#F4F7FA'},hint:{fontSize:13,lineHeight:19,color:'#BFC9D6'},warning:{fontSize:14,color:'#FFCA8B'},row:{flexDirection:'row',flexWrap:'wrap',gap:8},button:{borderWidth:1,borderColor:'#485466',borderRadius:10,padding:12,minHeight:44,justifyContent:'center',maxWidth:'100%'},buttonText:{color:'#F4F7FA',fontSize:14,fontWeight:'600',textAlign:'center'},active:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},activeText:{color:'#102B29'},disabled:{opacity:.4},previewWrap:{width:'100%',minHeight:70,alignItems:'center',justifyContent:'center',backgroundColor:'#0A1017',borderRadius:8,overflow:'hidden'}});
