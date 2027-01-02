import React,{useRef,useState} from 'react';
import {Alert,Keyboard,KeyboardAvoidingView,Modal,Platform,Pressable,SafeAreaView,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import Svg,{Polyline,Circle} from 'react-native-svg';
import {WIDTH,HEIGHT,MAX_STROKES,MAX_POINTS,orderSnapshot,checkedStrokes,makeOrderSignature} from './orderSignature';

function Action({title,onPress,disabled,primary=false}){
 return <Pressable accessibilityRole="button" accessibilityState={{disabled:!!disabled}} onPress={onPress} disabled={disabled} style={[s.action,primary&&s.primary,disabled&&s.disabled]}><Text style={primary?s.primaryText:s.actionText}>{title}</Text></Pressable>;
}
// Test-only touch capture. No external service, picture upload or reusable stamp.
export default function OrderSignature({doc,issuer,onCancel,onSave,busy}){
 const snapshot=orderSnapshot(doc,issuer);
 const [signer,setSigner]=useState(''),[confirmed,setConfirmed]=useState(false),[strokes,setStrokes]=useState([]),[working,setWorking]=useState(false);
 const strokesRef=useRef([]),bounds=useRef({width:0,height:0}),active=useRef(false),saving=useRef(false);
 const locked=busy||working;
 function update(next){strokesRef.current=next;setStrokes(next);}
 function point(event){
  const {width,height}=bounds.current,{locationX,locationY}=event.nativeEvent;
  if(!width||!height||!Number.isFinite(locationX)||!Number.isFinite(locationY))return null;
  return [Math.round(Math.max(0,Math.min(WIDTH,locationX/width*WIDTH))),Math.round(Math.max(0,Math.min(HEIGHT,locationY/height*HEIGHT)))];
 }
 function start(event){
  active.current=false;if(locked||strokesRef.current.length>=MAX_STROKES||strokesRef.current.reduce((n,x)=>n+x.length,0)>=MAX_POINTS)return;
  const p=point(event);if(!p)return;
  active.current=true;update([...strokesRef.current,[p]]);
 }
 function move(event){
  const old=strokesRef.current;if(!active.current||locked||old.reduce((n,x)=>n+x.length,0)>=MAX_POINTS)return;
  const p=point(event),last=old[old.length-1],prev=last?.[last.length-1];if(!p||!prev||Math.hypot(p[0]-prev[0],p[1]-prev[1])<2)return;
  update([...old.slice(0,-1),[...last,p]]);
 }
 function end(){active.current=false;}
 function close(){
  if(locked)return;
  if(strokesRef.current.length||signer||confirmed)Alert.alert('Testunterschrift verwerfen?','Die noch nicht gespeicherten Testdaten werden verworfen.',[{text:'Weiter bearbeiten',style:'cancel'},{text:'Verwerfen',style:'destructive',onPress:onCancel}]);else onCancel();
 }
 async function save(){
  if(locked||saving.current)return;
  let signed;
  try{signed=makeOrderSignature(doc,issuer,{signer,confirmed,strokes:strokesRef.current});}
  catch(e){Alert.alert('Testunterschrift prüfen',String(e.message||e));return;}
  saving.current=true;setWorking(true);
  try{await onSave(signed);}
  catch(e){Alert.alert('Speichern fehlgeschlagen',String(e.message||e));}
  finally{saving.current=false;setWorking(false);}
 }
 let valid=false;try{checkedStrokes(strokes);valid=true;}catch{}
 const c=snapshot.context;
 return <Modal visible animationType="slide" onRequestClose={close}>
  <SafeAreaView style={s.root}><KeyboardAvoidingView style={s.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
    <Text style={s.title}>Testauftrag unterschreiben</Text>
    <Text style={s.warning}>Nur fiktive Daten und Testzeichnung. Keine Echtdaten, keine geprüfte rechtsverbindliche Signatur.</Text>
    <Text style={s.heading}>Auftrag zur Prüfung</Text>
    <View style={s.preview}>
     <Text style={s.copy}>{snapshot.issuer.name}{'\n'}{snapshot.issuer.address}{snapshot.issuer.email?'\n'+snapshot.issuer.email:''}</Text>
     <Text style={s.copy}>Auftraggeber: {snapshot.recipient}{'\n'}{snapshot.address}</Text>
     <Text style={s.copy}>Akte: {c.caseNumber}{'\n'}Fahrzeug: {[c.make,c.model,c.plate].filter(Boolean).join(' · ')||'—'}{c.vin?'\nFIN: '+c.vin:''}{'\n'}Auftragsdatum: {snapshot.date}</Text>
     <Text style={s.copy}>{snapshot.text}</Text>
    </View>
    <Text style={s.label}>Name der fiktiven unterzeichnenden Person</Text>
    <TextInput accessibilityLabel="Fiktiver Name der unterzeichnenden Person" value={signer} onChangeText={setSigner} editable={!locked} maxLength={160} placeholder="Testperson" placeholderTextColor="#AAB9C8" style={s.input}/>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:confirmed,disabled:!!locked}} disabled={locked} style={[s.checkbox,confirmed&&s.checked]} onPress={()=>{Keyboard.dismiss();setConfirmed(v=>!v);}}>
     <Text style={s.copy}>{confirmed?'☑':'☐'} Ich habe den angezeigten Testauftrag geprüft und zeichne die Testunterschrift selbst.</Text>
    </Pressable>
    <Text style={s.heading}>Mit dem Finger zeichnen</Text>
    <View accessible accessibilityLabel="Zeichenfläche für Testunterschrift" style={s.pad} onLayout={e=>{bounds.current=e.nativeEvent.layout;end();}} onStartShouldSetResponder={()=>!locked} onMoveShouldSetResponder={()=>!locked} onResponderGrant={start} onResponderMove={move} onResponderRelease={end} onResponderTerminate={end} onResponderTerminationRequest={()=>false}>
     <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width="100%" height="100%" viewBox={'0 0 '+WIDTH+' '+HEIGHT}>
      {strokes.map((line,i)=>line.length===1?<Circle key={i} cx={line[0][0]} cy={line[0][1]} r={3} fill="#16262E"/>:<Polyline key={i} points={line.map(p=>p.join(',')).join(' ')} stroke="#16262E" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" fill="none"/>)}
     </Svg></View>
    </View>
    {strokes.reduce((n,x)=>n+x.length,0)>=MAX_POINTS||strokes.length>=MAX_STROKES?<Text style={s.warning}>Zeichenlimit erreicht. Bei Bedarf letzte Linie entfernen oder neu beginnen.</Text>:null}
    <View style={s.row}><View style={s.flex}><Action title="Letzte Linie zurück" disabled={locked||!strokes.length} onPress={()=>{end();update(strokesRef.current.slice(0,-1));}}/></View><View style={s.flex}><Action title="Alles löschen" disabled={locked||!strokes.length} onPress={()=>{end();update([]);}}/></View></View>
    <Action title={working?'Speichert …':'Unterzeichneten Testauftrag speichern'} primary disabled={locked||!valid||!confirmed||!signer.trim()} onPress={save}/>
    <Action title="Abbrechen" disabled={locked} onPress={close}/>
   </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>
 </Modal>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#101318'},flex:{flex:1},content:{padding:20,paddingBottom:36},title:{color:'#F4F7FA',fontSize:25,fontWeight:'800',marginBottom:12},heading:{color:'#F4F7FA',fontSize:18,fontWeight:'700',marginVertical:10},warning:{color:'#FFD1A1',fontSize:13,lineHeight:19,marginBottom:10},preview:{backgroundColor:'#1A222C',borderRadius:12,padding:14,borderWidth:1,borderColor:'#344451',gap:12,marginBottom:14},copy:{color:'#E6EDF3',fontSize:14,lineHeight:21},label:{color:'#BFCBD6',fontSize:14,marginBottom:7},input:{borderWidth:1,borderColor:'#40515F',color:'#F4F7FA',borderRadius:10,minHeight:49,padding:12,marginBottom:12},checkbox:{padding:12,borderWidth:1,borderColor:'#40515F',borderRadius:10},checked:{borderColor:'#8BE0CD',backgroundColor:'#20332F'},pad:{backgroundColor:'#FFF',borderWidth:1,borderColor:'#9AAEB4',borderRadius:10,aspectRatio:WIDTH/HEIGHT,overflow:'hidden',marginBottom:12},row:{flexDirection:'row',gap:10},action:{borderWidth:1,borderColor:'#40515F',padding:13,borderRadius:12,minHeight:48,justifyContent:'center',alignItems:'center',marginBottom:10},primary:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},disabled:{opacity:.45},actionText:{color:'#F4F7FA',fontWeight:'700',textAlign:'center'},primaryText:{color:'#102B29',fontWeight:'800',textAlign:'center'}});
