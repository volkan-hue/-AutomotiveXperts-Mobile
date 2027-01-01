import React,{useState} from 'react';
import {Alert,StyleSheet,Text,TouchableOpacity,View} from 'react-native';
import {TEXT_FIELDS,appendSnippet} from './reportContent';

export default function TextSnippets({field,value,onChange,disabled=false}){
 const [open,setOpen]=useState(false);
 const choices=TEXT_FIELDS.find(f=>f.key===field)?.phrases||[];
 if(!choices.length)return null;
 return <View style={s.wrap}>
  <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:open,disabled}} disabled={disabled} onPress={()=>setOpen(!open)} style={s.toggle}><Text style={s.toggleText}>{open?'− Textbausteine ausblenden':'+ Textbausteine einfügen'}</Text></TouchableOpacity>
  {open&&<>
   <Text style={s.hint}>Nur übernehmen, wenn die Formulierung für diese Besichtigung zutrifft.</Text>
   {choices.map(phrase=>{
    const present=String(value??'').split('\n').some(line=>line.trim()===phrase);
    return <TouchableOpacity key={phrase} accessibilityRole="button" accessibilityState={{disabled:disabled||present}} disabled={disabled||present} style={[s.choice,present&&s.used]} onPress={()=>Alert.alert('Textbaustein übernehmen?','Nur bei tatsächlich zutreffenden Angaben verwenden. Der vorhandene Freitext wird nicht ersetzt.',[{text:'Abbrechen',style:'cancel'},{text:'Übernehmen',onPress:()=>onChange(appendSnippet(field,value,phrase))}])}><Text style={s.text}>{present?'✓ ':''}{phrase}</Text></TouchableOpacity>;
   })}
  </>}
 </View>;
}
const s=StyleSheet.create({wrap:{marginTop:-7,marginBottom:15,gap:6},toggle:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},toggleText:{color:'#8BE0CD',fontWeight:'700',fontSize:14},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19},choice:{borderWidth:1,borderColor:'#40515F',borderRadius:10,padding:12,minHeight:44},used:{opacity:.5},text:{color:'#DDE6ED',fontSize:14,lineHeight:20}});
