import React,{useState} from 'react';
import {Alert,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {ZONES} from './damageZones';
import DictationAssist from './DictationAssist';
import {linkedPhotoNumbers} from './photoLinks';
import {DAMAGE_KINDS,applyFinding,removeFinding,findingDescription,findingValidation,damageNarrative} from './reportContent';

const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const initial=(report)=>({zoneId:report.damageZones?.length===1?report.damageZones[0]:'',otherLocation:'',kind:'',note:''});
function Btn({title,onPress,disabled=false,active=false}){return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled,selected:active}} disabled={disabled} onPress={onPress} style={[s.btn,active&&s.active,disabled&&s.disabled]}><Text style={[s.label,active&&s.activeText]}>{title}</Text></TouchableOpacity>;}
function Input({label,value,onChangeText,disabled,multi=false}){return <View><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} editable={!disabled} value={value||''} onChangeText={onChangeText} multiline={multi} style={[s.input,multi&&s.multi]}/></View>;}

export default function DamageFindings({report,onChange,onEditingChange,onOpenPhotos,disabled=false}){
 const [editing,setEditing]=useState(null);
 const [dictating,setDictating]=useState(false);
 const [form,setForm]=useState(()=>initial(report));
 const findings=Array.isArray(report.damageFindings)?report.damageFindings:[];
 const selectedZones=ZONES.filter(z=>report.damageZones?.includes(z.id));
 const sortedZones=[...selectedZones,...ZONES.filter(z=>!report.damageZones?.includes(z.id)),{id:'other',label:'Anderer Fahrzeugbereich'}];
 const narrative=damageNarrative(report);
 const update=(key,value)=>setForm(old=>({...old,[key]:value}));
 function start(f){setForm(f?{...f}:initial(report));setEditing(f?.id||newId());onEditingChange?.(true);}
 function close(){setEditing(null);onEditingChange?.(false);}
 function startDictation(){setDictating(true);onEditingChange?.(true);}
 function closeDictation(){setDictating(false);onEditingChange?.(false);}
 function save(){
  try{onChange(applyFinding(report,form,editing));close();}
  catch(e){Alert.alert('Befund prüfen',String(e.message||e));}
 }
 function remove(f){
  Alert.alert('Befund entfernen?','Die Markierung und Fotos bleiben erhalten. Fotoverknüpfungen zu diesem Befund werden entfernt.',[{text:'Abbrechen',style:'cancel'},{text:'Entfernen',style:'destructive',onPress:()=>{onChange(removeFinding(report,f.id));if(editing===f.id)close();}}]);
 }
 return <View style={s.container}>
  <Text style={s.hint}>Befunde einzeln nach Bereich und beobachteter Art dokumentieren. Die App leitet weder Ursache noch Reparaturbedarf aus einer Markierung ab.</Text>
  {findings.map((item,i)=>{const numbers=linkedPhotoNumbers(report,{kind:'finding',id:item.id});return <View key={item.id||i} style={s.card}>
    <Text style={s.title}>{findingDescription(item)||'Unvollständiger Befund – bitte bearbeiten'}</Text>
    {item.zoneId!=='other'&&!report.damageZones?.includes(item.zoneId)&&<Text style={s.warning}>Bereich zurzeit nicht auf der Schadenskarte markiert.</Text>}
    <Text style={s.hint}>{numbers.length?'Verknüpft: '+(numbers.length===1?'Bild ':'Bilder ')+numbers.join(', '):'Noch kein Foto zugeordnet'}</Text>
    <View style={s.row}>{!!onOpenPhotos&&!findingValidation(item)&&<Btn title="Fotos aufnehmen / zuordnen" disabled={disabled||!!editing||dictating} onPress={()=>onOpenPhotos(item.id)}/>}<Btn title="Bearbeiten" disabled={disabled||!!editing||dictating} onPress={()=>start(item)}/><Btn title="Entfernen" disabled={disabled||!!editing||dictating} onPress={()=>remove(item)}/></View>
  </View>})}
  {!editing&&!dictating&&<>
   <Btn title="+ Beobachteten Befund erfassen" active disabled={disabled} onPress={()=>start()}/>
   <Btn title="Befunde diktieren / strukturiert eingeben" disabled={disabled} onPress={startDictation}/>
  </>}
  {dictating&&<DictationAssist report={report} onChange={onChange} onClose={closeDictation} disabled={disabled}/>}
  {!!editing&&<View style={s.card}>
    <Text style={s.title}>Befund erfassen / bearbeiten</Text>
    <Text style={s.label}>Fahrzeugbereich</Text>
    <View style={s.row}>{sortedZones.map(z=><Btn key={z.id} title={z.label} active={form.zoneId===z.id} disabled={disabled} onPress={()=>update('zoneId',z.id)}/>)}</View>
    {form.zoneId==='other'&&<Input label="Bereich genauer bezeichnen" value={form.otherLocation} onChangeText={v=>update('otherLocation',v)} disabled={disabled}/>}
    <Text style={s.label}>Beobachtete Befundart</Text>
    <View style={s.row}>{DAMAGE_KINDS.map(k=><Btn key={k.id} title={k.label} active={form.kind===k.id} disabled={disabled} onPress={()=>update('kind',k.id)}/>)}</View>
    <Input label="Lage / Ausprägung / Bemerkung (optional, bei sonstigem Befund erforderlich)" value={form.note} onChangeText={v=>update('note',v)} disabled={disabled} multi/>
    <Text style={s.hint}>Nur tatsächlich beobachtete Angaben eintragen. Angaben werden mit „Befund übernehmen“ gespeichert. Bei geänderten Befundangaben bleiben Fotos erhalten, müssen aber neu zugeordnet werden.</Text>
    {!!findingValidation(form)&&<Text style={s.hint}>{findingValidation(form)}</Text>}
    <Btn title="Befund übernehmen" active disabled={disabled||!!findingValidation(form)} onPress={save}/>
    <Btn title="Abbrechen" disabled={disabled} onPress={close}/>
  </View>}
  {!!narrative&&<View style={s.card}><Text style={s.title}>Automatische Befundbeschreibung</Text><Text style={s.body}>{narrative}</Text><Text style={s.hint}>Wird bei Änderung der übernommenen Befunde aktualisiert und separat ins Test-PDF übernommen.</Text></View>}
 </View>;
}
const s=StyleSheet.create({container:{gap:10,marginBottom:12},card:{backgroundColor:'#131D25',borderWidth:1,borderColor:'#344451',borderRadius:12,padding:12,gap:8},title:{color:'#F4F7FA',fontSize:16,fontWeight:'700'},body:{color:'#DDE6ED',fontSize:15,lineHeight:22},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19},warning:{color:'#FFCA8B',fontSize:13},label:{color:'#D6E1E9',fontSize:14,fontWeight:'600'},row:{flexDirection:'row',flexWrap:'wrap',gap:8},btn:{borderWidth:1,borderColor:'#40515F',borderRadius:10,padding:10,minHeight:44,justifyContent:'center',maxWidth:'100%'},active:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},activeText:{color:'#102B29'},disabled:{opacity:.4},input:{backgroundColor:'#101720',color:'#F4F7FA',fontSize:16,borderWidth:1,borderColor:'#40515F',borderRadius:10,minHeight:48,padding:10,marginTop:5},multi:{minHeight:92,textAlignVertical:'top'}});
