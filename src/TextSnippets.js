import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {TEXT_FIELDS,appendSnippet} from './reportContent';
import {favoriteKey,loadFavorites,saveFavorite,removeFavorite,containsFavorite,appendFavorite} from './textFavorites';

function Action({title,onPress,disabled=false,used=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.choice,(used||disabled)&&s.used]}><Text style={s.text}>{title}</Text></TouchableOpacity>;
}
export default function TextSnippets({field,value,onChange,disabled=false}){
 const [open,setOpen]=useState(false),[items,setItems]=useState(null),[error,setError]=useState(''),[editing,setEditing]=useState(false),[form,setForm]=useState({id:'',title:'',text:''}),[busy,setBusy]=useState(false);
 const lock=useRef(false),latest=useRef(value);latest.current=value;
 const choices=TEXT_FIELDS.find(f=>f.key===field)?.phrases||[];
 const key=favoriteKey(field);
 useEffect(()=>{
  if(!open)return;
  let alive=true;setItems(null);setError('');
  AsyncStorage.getItem(key).then(raw=>{const loaded=loadFavorites(field,raw);if(alive)setItems(loaded);}).catch(()=>{if(alive)setError('Eigene Textbausteine konnten nicht geladen werden. Keine Daten werden überschrieben.');});
  return()=>{alive=false;};
 },[open,key]);
 async function mutate(change){
  if(disabled||lock.current||!items)return false;
  lock.current=true;setBusy(true);
  try{
   // Reload before writing so other views do not overwrite saved favorites.
   const old=loadFavorites(field,await AsyncStorage.getItem(key));
   const next=change(old);await AsyncStorage.setItem(key,JSON.stringify(next));setItems(next);return true;
  }catch(e){Alert.alert('Nicht gespeichert',String(e.message||e));return false;}
  finally{lock.current=false;setBusy(false);}
 }
 function edit(item){setForm(item?{...item}:{id:'',title:'',text:''});setEditing(true);}
 async function save(){
  const id=form.id||Date.now().toString(36)+Math.random().toString(36).slice(2,9);
  if(await mutate(old=>saveFavorite(field,old,form,id))){setEditing(false);setForm({id:'',title:'',text:''});}
 }
 function remove(item){
  Alert.alert('Textbaustein löschen?','Der Baustein wird aus deinen Favoriten entfernt. Bereits verwendete Gutachtentexte bleiben erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Löschen',style:'destructive',onPress:async()=>{if(await mutate(old=>removeFavorite(field,old,item.id))&&form.id===item.id)setEditing(false);}}]);
 }
 const locked=disabled||busy;
 function insert(item,builtIn){
  Alert.alert('Textbaustein übernehmen?','Nur bei tatsächlich zutreffenden Angaben verwenden. Der vorhandene Freitext wird nicht ersetzt.',[{text:'Abbrechen',style:'cancel'},{text:'Übernehmen',onPress:()=>onChange(builtIn?appendSnippet(field,latest.current,item):appendFavorite(field,latest.current,item))}]);
 }
 return <View style={s.wrap}>
  <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:open,disabled:locked}} disabled={locked} onPress={()=>{if(open)setEditing(false);setOpen(!open);}} style={s.toggle}><Text style={s.toggleText}>{open?'− Textbausteine ausblenden':'+ Textbausteine & Favoriten'}</Text></TouchableOpacity>
  {open&&<>
   <Text style={s.hint}>Nur übernehmen, wenn die Formulierung für diesen Vorgang zutrifft. Keine echten Kundendaten in Bausteinen speichern.</Text>
   {!!choices.length&&<Text style={s.heading}>Vorlagen</Text>}
   {choices.map(phrase=>{const present=containsFavorite(value,phrase);return <Action key={phrase} title={(present?'✓ ':'')+phrase} used={present} disabled={locked||present} onPress={()=>insert(phrase,true)}/>;})}
   <Text style={s.heading}>Meine Favoriten</Text>
   {!!error?<Text style={s.hint}>{error}</Text>:items?<>{!items.length&&<Text style={s.hint}>Noch keine eigenen Bausteine für diesen Bereich.</Text>}{items.map(item=><View key={item.id} style={s.favorite}>
     <Action title={(containsFavorite(value,item.text)?'✓ ':'')+item.title+'\n'+item.text} disabled={locked||containsFavorite(value,item.text)} onPress={()=>insert(item,false)}/>
     <View style={s.row}><Action title="Bearbeiten" disabled={locked} onPress={()=>edit(item)}/><Action title="Löschen" disabled={locked} onPress={()=>remove(item)}/></View>
   </View>)}
   {!editing&&<Action title="+ Eigenen Baustein hinzufügen" disabled={locked} onPress={()=>edit(null)}/>}
   {editing&&<View style={s.favorite}>
     <Text style={s.heading}>{form.id?'Baustein bearbeiten':'Neuer Baustein'}</Text>
     <TextInput value={form.title} editable={!locked} onChangeText={title=>setForm(old=>({...old,title}))} maxLength={80} placeholder="Kurzer Titel" placeholderTextColor="#AAB9C8" accessibilityLabel="Textbausteintitel" style={s.input}/>
     <TextInput value={form.text} editable={!locked} onChangeText={text=>setForm(old=>({...old,text}))} maxLength={2500} multiline placeholder="Eigene Formulierung" placeholderTextColor="#AAB9C8" accessibilityLabel="Eigener Textbaustein" style={[s.input,s.multi]}/>
     <Action title={busy?'Speichert …':'Textbaustein speichern'} disabled={locked||!form.title.trim()||!form.text.trim()} onPress={save}/>
     <Action title="Abbrechen" disabled={locked} onPress={()=>setEditing(false)}/>
   </View>}</>:<ActivityIndicator color="#8BE0CD"/>}
  </>}
 </View>;
}
const s=StyleSheet.create({wrap:{marginTop:-7,marginBottom:15,gap:6},toggle:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},toggleText:{color:'#8BE0CD',fontWeight:'700',fontSize:14},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19},heading:{color:'#F4F7FA',fontSize:15,fontWeight:'700',marginVertical:6},favorite:{gap:8,padding:8,borderRadius:10,borderWidth:1,borderColor:'#344451'},row:{flexDirection:'row',flexWrap:'wrap',gap:8},choice:{borderWidth:1,borderColor:'#40515F',borderRadius:10,padding:12,minHeight:44},used:{opacity:.5},text:{color:'#DDE6ED',fontSize:14,lineHeight:20},input:{borderWidth:1,borderColor:'#40515F',borderRadius:10,color:'#F4F7FA',padding:12,fontSize:15,minHeight:44},multi:{minHeight:95,textAlignVertical:'top'}});
