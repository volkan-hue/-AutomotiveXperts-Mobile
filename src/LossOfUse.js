import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PERIODS,addRateTable,readRateTables,suggestGroup,pickRate,formatEuro,lossOfUseResult} from './lossOfUse';
const KEY='automotivexperts.local.loss-of-use-tables.v1';
const initialForm=()=>({source:'',version:'',rights:'',permission:'',rowsText:'',vehicleRowsText:''});
function Btn({title,onPress,disabled,selected=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:!!disabled,selected}} disabled={disabled} onPress={onPress} style={[s.btn,selected&&s.selected,disabled&&s.disabled]}><Text style={[s.btnText,selected&&s.selectedText]}>{title}</Text></TouchableOpacity>;
}
function Field({label,value,onChangeText,disabled,multi=false,keyboardType,placeholder}){
 return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} editable={!disabled} value={value??''} onChangeText={onChangeText} multiline={multi} keyboardType={keyboardType} placeholder={placeholder} placeholderTextColor="#81909E" autoCorrect={false} style={[s.input,multi&&s.multi]}/></View>;
}
const Hint=({children})=><Text style={s.hint}>{children}</Text>;
export default function LossOfUse({report,vehicle,disabled,onChange,onActivity}){
 const [tables,setTables]=useState(null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
 const [manage,setManage]=useState(false),[form,setForm]=useState(initialForm);
 const [tableId,setTableId]=useState(''),[group,setGroup]=useState('');
 const ref=useRef(null),lock=useRef(false);
 const result=lossOfUseResult(report,vehicle);
 const load=async()=>{setError('');try{const next=readRateTables(await AsyncStorage.getItem(KEY));ref.current=next;setTables(next);}catch{setError('Tabellen konnten nicht sicher geladen werden. Bestehende Daten werden nicht überschrieben.');}};
 useEffect(()=>{load();},[]);
 const change=(key,value)=>setForm(old=>({...old,[key]:value}));
 const table=tables?.find(t=>t.id===tableId);
 const selectedRow=table?.rows.find(r=>r.group===group);
 const suggestion=table?suggestGroup(table,vehicle):null;
 const locked=disabled||busy;
 function selectTable(t){setTableId(t.id);setGroup('');}
 async function saveTable(){
  if(locked||lock.current||!ref.current)return;
  lock.current=true;setBusy(true);onActivity?.(true);
  try{
   const next=addRateTable(ref.current,form);
   await AsyncStorage.setItem(KEY,JSON.stringify(next));ref.current=next;setTables(next);selectTable(next[0]);setForm(initialForm());setManage(false);
   Alert.alert('Tabellenstand gespeichert','Für ein Gutachten die zutreffende Gruppe fachlich prüfen und den Tagessatz übernehmen.');
  }catch(e){Alert.alert('Tabelle nicht gespeichert',String(e.message||e));}
  finally{lock.current=false;setBusy(false);onActivity?.(false);}
 }
 function applyRate(){
  try{
   if(!vehicle||vehicle.id!==report.vehicleId)throw Error('Zuerst das richtige Fahrzeug zuordnen.');
   const rate=pickRate(table,group,vehicle);
   Alert.alert('Geprüfte Gruppe übernehmen?',(vehicle.make||'')+' '+(vehicle.model||'')+' · '+(vehicle.plate||vehicle.vin||'')+'\nGruppe '+rate.group+' · '+formatEuro(rate.cents)+' pro Tag\n'+rate.source+' · '+rate.version+'\n\nGruppe und eventuelle alters-/zustandsbedingte Einordnung fachlich prüfen. Der bisherige Tagessatz dieses Gutachtens wird ersetzt.',[{text:'Abbrechen',style:'cancel'},{text:'Übernehmen',onPress:()=>onChange({lossOfUseRate:rate})}]);
  }catch(e){Alert.alert('Eingaben prüfen',String(e.message||e));}
 }
 function clear(){Alert.alert('Nutzungsausfall für dieses Gutachten entfernen?','Die hinterlegten Tabellen und andere Gutachten bleiben unverändert.',[{text:'Abbrechen',style:'cancel'},{text:'Entfernen',style:'destructive',onPress:()=>onChange({lossOfUseRate:null,lossOfUseDays:'',lossOfUsePeriod:'',lossOfUseNote:''})}]);}
 return <View>
  <Hint>Optionaler Entschädigungsentwurf: fachlich geprüfte Fahrzeuggruppe × Tagessatz × geprüfte Ausfalltage. Kein automatischer Anspruch und keine Honorar-/Rechnungsposition.</Hint>
  {vehicle?<Hint>Fahrzeug: {[vehicle.make,vehicle.model,vehicle.plate||vehicle.vin].filter(Boolean).join(' · ')} · HSN/TSN: {[vehicle.hsn,vehicle.tsn].filter(Boolean).join(' / ')||'nicht erfasst'}</Hint>:<Hint>Zuerst ein Fahrzeug zuordnen, dann die Gruppe bestimmen.</Hint>}
  {!!report.lossOfUseRate&&<View style={s.summary}>
   <Text style={s.value}>Gruppe {report.lossOfUseRate.group} · {formatEuro(report.lossOfUseRate.cents)} / Tag</Text>
   <Hint>{report.lossOfUseRate.source} · Tabellenstand {report.lossOfUseRate.version} · im Gutachten gespeichert</Hint>
  </View>}
  {tables===null?(error?<><Hint>{error}</Hint><Btn title="Erneut laden" disabled={locked} onPress={load}/></>:<ActivityIndicator color="#8BE0CD"/>):<>
   <Btn title={manage?'Tabellenverwaltung schließen':tables.length?'Neue Tabellenversion hinzufügen':'Nutzungsausfalltabelle hinterlegen'} disabled={locked} onPress={()=>setManage(!manage)}/>
   {manage&&<View style={s.summary}>
    <Hint>Nur eigene Werte oder ausdrücklich für Software-Nutzung erlaubte Daten hinterlegen. Keine Originalwerte sind mitgeliefert. Eine neue Revision verändert kein bestehendes Gutachten.</Hint>
    <View style={s.wrap}>{[{id:'own',label:'Eigene Tabelle'},{id:'licensed',label:'Autorisierte Fremdtabelle'}].map(t=><Btn key={t.id} title={t.label} disabled={locked} selected={form.rights===t.id} onPress={()=>change('rights',t.id)}/>)}</View>
    <Field label="Tabellenquelle / Herausgeber" value={form.source} disabled={locked} onChangeText={v=>change('source',v)}/>
    <Field label="Tabellenstand / Revision" value={form.version} disabled={locked} onChangeText={v=>change('version',v)}/>
    {form.rights==='licensed'&&<Field label="Nachweis der Software-Nutzungsfreigabe" value={form.permission} disabled={locked} onChangeText={v=>change('permission',v)}/>}
    <Field label="Gruppe;Tagessatz in Euro (eine Zeile pro Gruppe)" value={form.rowsText} disabled={locked} multi onChangeText={v=>change('rowsText',v)} placeholder={'TEST;12,34\nTEST2;23,45'}/>
    <Hint>Formatbeispiel (fiktiv). Daten aus einer berechtigten CSV oder Tabelle als Text einfügen. Jede Gruppe nur einmal.</Hint>
    <Field label="Optionale Fahrzeugzuordnungen: HSN;TSN;Gruppe" value={form.vehicleRowsText} disabled={locked} multi onChangeText={v=>change('vehicleRowsText',v)} placeholder="Nur ausdrücklich autorisierte exakte Fahrzeugschlüssel"/>
    <Hint>Wenn der Datenanbieter passende Fahrzeugschlüssel liefert, können sie hier eingefügt werden. Die App schlägt nur eindeutige Treffer aus diesen Daten vor.</Hint>
    <Btn title={busy?'Wird gespeichert …':'Tabellenstand speichern'} selected disabled={locked} onPress={saveTable}/>
   </View>}
   {!!tables.length&&<>
    <Text style={s.label}>Tabellenstand auswählen</Text>
    {tables.map(t=><Btn key={t.id} title={t.source+' · '+t.version} selected={tableId===t.id} disabled={locked} onPress={()=>selectTable(t)}/>)}
    {table&&<>
     {suggestion&&<Btn title={'Gruppenvorschlag '+suggestion.group+' aus '+suggestion.keys.join(' / ')+' auswählen'} selected={group===suggestion.group} disabled={locked} onPress={()=>setGroup(suggestion.group)}/>}
     <Text style={s.label}>Fachlich ermittelte Gruppe auswählen</Text>
     <View style={s.wrap}>{table.rows.map(row=><Btn key={row.group} title={row.group+' · '+formatEuro(row.cents)} selected={group===row.group} disabled={locked} onPress={()=>setGroup(row.group)}/>)}</View>
     <Hint>Keine Einstufung aus geschätzten Daten. Auch eindeutige Fahrzeugschlüssel-Treffer fachlich prüfen; bei Bedarf eine andere Gruppe wählen und begründen.</Hint>
     <Btn selected title="Tagessatz fürs Gutachten übernehmen" disabled={locked||!selectedRow||!vehicle} onPress={applyRate}/>
    </>}
   </>}
  </>}
  <Text style={s.label}>Geprüfter Ausfallzeitraum</Text>
  <View style={s.wrap}>{PERIODS.map(p=><Btn key={p.id} title={p.label} disabled={locked} selected={report.lossOfUsePeriod===p.id} onPress={()=>onChange({lossOfUsePeriod:p.id})}/>)}</View>
  <Field label="Geprüfte Ausfalltage (Kalendertage)" value={report.lossOfUseDays} onChangeText={v=>onChange({lossOfUseDays:v})} disabled={locked} keyboardType="number-pad"/>
  <Field label="Begründung / Hinweise (z. B. Gruppenkorrektur)" value={report.lossOfUseNote} onChangeText={v=>onChange({lossOfUseNote:v})} disabled={locked} multi/>
  {result.active&&(result.problem?<Text style={s.warning}>{result.problem}</Text>:result.pending?<Hint>Tagessatz gespeichert. Gesamtbetrag offen, solange keine geprüften Ausfalltage vorliegen.</Hint>:<View style={s.summary}><Hint>{result.days} Tage × {formatEuro(result.rate.cents)} / Tag</Hint><Text style={s.value}>{formatEuro(result.totalCents)} · rechnerischer Entwurf</Text></View>)}
  {result.active&&<Btn title="Nutzungsausfall aus Gutachten entfernen" disabled={locked} onPress={clear}/>}
 </View>;
}
const s=StyleSheet.create({btn:{padding:12,borderWidth:1,borderColor:'#40515F',borderRadius:10,marginVertical:4,backgroundColor:'#1C252E',minHeight:45,justifyContent:'center'},selected:{backgroundColor:'#8BE0CD'},btnText:{fontSize:14,color:'#F4F7FA',fontWeight:'600',textAlign:'center'},selectedText:{color:'#102B29'},disabled:{opacity:.45},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19,marginVertical:6},wrap:{flexDirection:'row',flexWrap:'wrap',gap:6,marginBottom:10},field:{marginVertical:8},label:{color:'#BFCBD6',fontSize:14,fontWeight:'600',marginBottom:6},input:{borderWidth:1,borderColor:'#3B4B5A',borderRadius:10,padding:12,color:'#FFFFFF',fontSize:16,backgroundColor:'#121A22',minHeight:50},multi:{minHeight:100,textAlignVertical:'top'},summary:{borderWidth:1,borderColor:'#3B4B5A',backgroundColor:'#121A22',padding:12,borderRadius:10,marginVertical:10},value:{color:'#8BE0CD',fontWeight:'700',fontSize:18},warning:{color:'#FFD1A1',fontSize:14,lineHeight:21,marginVertical:10}});
