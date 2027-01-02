import React,{useState} from 'react';
import {Alert,Platform,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {MAX_LINES,MAX_TEXT_LENGTH,prepareDictatedFindings,appendDictatedFindings} from './dictatedFindings';
import {findingDescription} from './reportContent';

const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);

function Button({title,onPress,disabled=false,selected=false,primary=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled,selected}} disabled={disabled} onPress={onPress} style={[s.button,(selected||primary)&&s.active,disabled&&s.disabled]}><Text style={[s.buttonText,(selected||primary)&&s.activeText]}>{title}</Text></TouchableOpacity>;
}

export default function DictationAssist({report,onChange,onClose,disabled=false}){
 const [raw,setRaw]=useState('');
 const [review,setReview]=useState(false);
 const [selected,setSelected]=useState([]);
 const prepared=review?prepareDictatedFindings(raw,report):{rows:[],error:''};
 const valid=prepared.rows.filter(r=>!!r.form&&!r.error);
 const checked=valid.filter(r=>selected.includes(r.index)).length;
 const updateText=value=>{setRaw(value);setReview(false);setSelected([]);};
 const toggle=index=>setSelected(old=>old.includes(index)?old.filter(i=>i!==index):[...old,index]);
 function save(){
  try{
   const patch=appendDictatedFindings(report,raw,selected,newId);
   onChange(patch);
   onClose();
  }catch(e){Alert.alert('Befunde prüfen',String(e.message||e));}
 }
 function confirm(){
  const omitted=prepared.rows.length-checked;
  Alert.alert('Befunde übernehmen?',checked+' ausgewählte Befunde werden in diesem Entwurf gespeichert.'+(omitted?' '+omitted+' nicht ausgewählte oder nicht erkannte Zeilen werden nicht übernommen.':'')+' Bitte nur tatsächlich beobachtete aktuelle Schäden bestätigen.',[
   {text:'Weiter prüfen',style:'cancel'},{text:'Übernehmen',onPress:save}
  ]);
 }
 function cancel(){
  if(!raw.trim()){onClose();return;}
  Alert.alert('Diktat verwerfen?','Noch nicht übernommener Text geht verloren.',[{text:'Weiter bearbeiten',style:'cancel'},{text:'Verwerfen',style:'destructive',onPress:onClose}]);
 }
 return <View style={s.card}>
  <Text style={s.title}>Befunde per Diktat erfassen</Text>
  <Text style={s.hint}>{Platform.OS==='ios'?'Nutze das Mikrofon der iPhone-Tastatur. Diktiere bei Bedarf „Komma“ und „neue Zeile“.':'Text eingeben oder die Diktierfunktion deiner Tastatur verwenden.'} Ein aktueller Befund pro Zeile, maximal {MAX_LINES}.</Text>
  <Text style={s.example}>Tür vorne links, Delle, an der Türkante{ '\n' }Stoßfänger hinten, Kratzer, 5 cm lang</Text>
  <TextInput accessibilityLabel="Diktat der aktuellen Befunde" value={raw} onChangeText={updateText} editable={!disabled} maxLength={MAX_TEXT_LENGTH+1} multiline style={s.input} placeholder="Bereich, Befundart, optionale Beschreibung" placeholderTextColor="#AAB9C8"/>
  <Text style={s.hint}>Die App verarbeitet eingegebenen Text lokal nach festen Regeln. Keine zusätzliche Audioaufnahme oder KI-Übertragung. Die System-Diktierfunktion hängt von deinen Geräteeinstellungen ab. Alt-/Vorschäden und unklare Feststellungen separat erfassen.</Text>
  <Button title="Prüfvorschläge anzeigen" primary disabled={disabled||!raw.trim()} onPress={()=>{setSelected([]);setReview(true);}}/>
  {review&&!!prepared.error&&<Text accessibilityRole="alert" style={s.warning}>{prepared.error}</Text>}
  {review&&prepared.rows.length>0&&<>
   <Text style={s.title}>Vorschläge prüfen ({checked}/{valid.length} ausgewählt)</Text>
   <Text style={s.hint}>Vergleiche jeden Vorschlag mit deinem Diktat. Korrigiere falsch erkannte oder unklare Zeilen im Eingabefeld. Nichts ist vorausgewählt.</Text>
   {prepared.rows.map(row=><View key={row.index} style={s.result}>
    <Text style={s.hint}>Original: {row.raw}</Text>
    {row.form?<><Text style={s.body}>{findingDescription(row.form)}</Text><Button title={selected.includes(row.index)?'Ausgewählt – abwählen':'Befund bestätigen'} selected={selected.includes(row.index)} disabled={disabled} onPress={()=>toggle(row.index)}/></>:<Text style={s.warning}>{row.error}</Text>}
   </View>)}
   <Button title={checked+' ausgewählte Befunde übernehmen'} primary disabled={disabled||!checked||checked!==selected.length} onPress={confirm}/>
  </>}
  <Button title="Diktat abbrechen" disabled={disabled} onPress={cancel}/>
 </View>;
}
const s=StyleSheet.create({
 card:{backgroundColor:'#131D25',borderColor:'#344451',borderWidth:1,borderRadius:12,padding:12,gap:10},
 title:{color:'#F4F7FA',fontSize:16,fontWeight:'700'},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19},
 example:{color:'#DDE6ED',fontSize:14,lineHeight:21,backgroundColor:'#101720',padding:10,borderRadius:8},
 input:{backgroundColor:'#101720',color:'#F4F7FA',fontSize:16,borderWidth:1,borderColor:'#40515F',borderRadius:10,minHeight:128,padding:10,textAlignVertical:'top'},
 result:{borderWidth:1,borderColor:'#40515F',borderRadius:10,padding:10,gap:8},
 body:{color:'#F4F7FA',fontSize:15,lineHeight:21,fontWeight:'600'},warning:{color:'#FFCA8B',fontSize:14,lineHeight:20},
 button:{borderWidth:1,borderColor:'#40515F',borderRadius:10,padding:10,minHeight:44,justifyContent:'center'},
 buttonText:{color:'#D6E1E9',fontSize:14,fontWeight:'600'},active:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},activeText:{color:'#102B29'},disabled:{opacity:.4},
});
