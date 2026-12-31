import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PhotoSection, VehicleScan, preparePhotos, removePhotoFiles, unusedPhotoPaths} from './src/MediaFeatures';
import {validateKba} from './src/vehicleDocument';
import ReportWorkspace from './src/ReportWorkspace';
import {STATUSES,normalizeReport,reviseReport,reviewIssues,filterReports} from './src/reportWorkflow';

const STORAGE_KEY = 'automotivexperts.local.drafts.v1';
const emptyVehicle = () => ({ plate: '', make: '', model: '', vin: '', mileage: '', firstRegistration: '', hsn: '', tsn: '', photos: [] });
const emptyReport = () => normalizeReport();
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function Button({ title, onPress, primary = false, disabled = false }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[s.button, primary ? s.primary : s.secondary, disabled && s.disabled]} activeOpacity={0.75}>
    <Text style={primary ? s.primaryText : s.buttonText}>{title}</Text>
  </TouchableOpacity>;
}
function Field({ label, value, onChangeText, multiline, keyboardType, autoCapitalize = 'sentences', disabled = false }) {
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} editable={!disabled} value={value} onChangeText={onChangeText} multiline={multiline} keyboardType={keyboardType} autoCapitalize={autoCapitalize} placeholderTextColor="#818B9B" style={[s.input, multiline && s.multiline]} />
  </View>;
}
const vehicleName = v => [v.make, v.model, v.plate].filter(Boolean).join(' · ') || 'Fahrzeug';

export default function App() {
  const [data, setData] = useState({ vehicles: [], reports: [] });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const saveLock = useRef(false);
  const [screen, setScreen] = useState('home');
  const [vehicle, setVehicle] = useState(emptyVehicle);
  const [report, setReport] = useState(emptyReport);
  const [reportStep, setReportStep] = useState('overview');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Alle');
  const [returnScreen, setReturnScreen] = useState('vehicles');
  const [reportReturnScreen, setReportReturnScreen] = useState('reports');
  const [selectedVehicle, setSelectedVehicle] = useState(null);

  async function load() {
    setError(''); setReady(false);
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.vehicles) || !Array.isArray(parsed.reports)) throw new Error('Datenformat');
        setData(parsed);
      }
      setReady(true);
    } catch { setError('Lokale Entwürfe konnten nicht geladen werden. Bitte erneut versuchen.'); }
  }
  useEffect(() => { load(); }, []);
  async function persistRecord(key, record) {
    if (!ready || busy || mediaBusy || saveLock.current) return false;
    saveLock.current = true; setBusy(true);
    let prepared, committed=false;
    try {
      prepared = await preparePhotos(record.photos || []);
      const item = {...record, photos:prepared.photos};
      const next = {...data, [key]:[item, ...data[key].filter(old=>old.id!==item.id)]};
      if (key === 'vehicles') next.reports = next.reports.map(r=>r.vehicleId===item.id && r.status==='Zur Prüfung' ? {...r,status:'In Bearbeitung'} : r);
      // Commit metadata first; never delete existing attachments before a successful commit.
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      committed=true; setData(next);
      await removePhotoFiles(unusedPhotoPaths(data,next));
      return true;
    } catch {
      if (committed) return true;
      if (prepared) await removePhotoFiles(prepared.created);
      Alert.alert('Speichern fehlgeschlagen','Bitte versuche es erneut. Deine Eingaben bleiben geöffnet.');
      return false;
    } finally { saveLock.current=false; setBusy(false); }
  }
  function openVehicle(entry, from = 'vehicles') {
    setVehicle(entry ? { ...emptyVehicle(), ...entry, photos:Array.isArray(entry.photos) ? entry.photos : [] } : emptyVehicle()); setReturnScreen(from); setScreen('vehicleForm');
  }
  function openReport(entry, from = 'reports') {
    setReport(normalizeReport(entry)); setReportStep('overview'); setReportReturnScreen(from); setScreen('reportForm');
  }
  async function saveVehicle() {
    if (!vehicle.plate.trim() && !vehicle.make.trim() && !vehicle.vin.trim() && !(vehicle.hsn.trim() && vehicle.tsn.trim())) {
      Alert.alert('Fahrzeugdaten fehlen', 'Gib mindestens Kennzeichen, Hersteller, FIN oder HSN und TSN ein.'); return;
    }
    const kbaError = validateKba(vehicle);
    if (kbaError) { Alert.alert('KBA-Schlüsselnummer prüfen',kbaError); return; }
    const item = { ...vehicle, id: vehicle.id || makeId(), updatedAt: new Date().toISOString() };
    for (const key of ['plate', 'make', 'model', 'vin', 'mileage', 'firstRegistration', 'hsn', 'tsn']) item[key] = String(item[key] || '').trim();
    item.tsn = item.tsn.toUpperCase();
    if (await persistRecord('vehicles',item)) {
      if (returnScreen === 'reportForm') setReport(r => reviseReport(r,{vehicleId:item.id}));
      setScreen(returnScreen);
    }
  }
  async function saveReport(review = false) {
    if (!report.title.trim()) { Alert.alert('Bezeichnung fehlt', 'Gib unter Auftrag eine Bezeichnung oder Aktennummer ein.'); setReportStep('case'); return; }
    if (review && reviewIssues(report,data.vehicles.find(v=>v.id===report.vehicleId)).length) {
      Alert.alert('Prüfung noch offen','Ergänze die aufgeführten Bereiche.'); return;
    }
    const status = review ? 'Zur Prüfung' : report.status==='Zur Prüfung' ? 'Zur Prüfung' : 'In Bearbeitung';
    const item = { ...report, status, id: report.id || makeId(), title: report.title.trim(), updatedAt: new Date().toISOString() };
    if (await persistRecord('reports',item)) { setFilter('Alle'); setQuery(''); setScreen('reports'); }
  }
  function back() {
    if (busy || mediaBusy || saveLock.current) return;
    if (screen === 'vehicleForm' || screen === 'reportForm') {
      if (screen === 'reportForm' && reportStep !== 'overview') {setReportStep('overview');return;}
      const target = screen === 'vehicleForm' ? returnScreen : reportReturnScreen;
      Alert.alert('Bearbeitung verlassen?', 'Nicht gespeicherte Änderungen gehen verloren.', [{ text: 'Weiter bearbeiten', style: 'cancel' }, { text: 'Verlassen', style: 'destructive', onPress: () => setScreen(target) }]);
    } else if (screen === 'vehicleDetail') setScreen('vehicles');
    else setScreen('home');
  }
  const vehicleFields = [{ key: 'plate', label: 'Kennzeichen' }, { key: 'make', label: 'Hersteller' }, { key: 'model', label: 'Modell' }, { key: 'vin', label: 'Fahrgestellnummer (FIN)' }, { key: 'mileage', label: 'Kilometerstand', keyboardType: 'number-pad' }, {key:'firstRegistration',label:'Erstzulassung (TT.MM.JJJJ)'}, {key:'hsn',label:'HSN · Feld 2.1 (4 Ziffern)',keyboardType:'number-pad'}, {key:'tsn',label:'TSN · Feld 2.2 (erste 3 Zeichen)'}];
  let body;
  if (!ready) body = <View style={s.center}>{error ? <><Text style={s.description}>{error}</Text><Button title="Erneut laden" primary onPress={load}/></> : <ActivityIndicator size="large" color="#fff"/>}</View>;
  else if (screen === 'home') body = <>
    <Text style={s.welcome}>Mein Gutachterbüro</Text><Text style={s.description}>Aufträge erfassen und laufende Vorgänge bearbeiten.</Text>
    <Button primary title="+ Neues Gutachten" onPress={() => openReport(null, 'home')}/>
    <View style={s.stats}>
      <TouchableOpacity accessibilityRole="button" style={s.stat} onPress={()=>{setFilter('Alle');setQuery('');setScreen('reports');}}><Text style={s.statNumber}>{data.reports.length}</Text><Text style={s.hint}>Gutachten</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" style={s.stat} onPress={()=>{setFilter('Zur Prüfung');setQuery('');setScreen('reports');}}><Text style={s.statNumber}>{data.reports.filter(r=>r.status==='Zur Prüfung').length}</Text><Text style={s.hint}>Zur Prüfung</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" style={s.stat} onPress={()=>setScreen('vehicles')}><Text style={s.statNumber}>{data.vehicles.length}</Text><Text style={s.hint}>Fahrzeuge</Text></TouchableOpacity>
    </View>
    <Text style={s.sectionTitle}>Zuletzt bearbeitet</Text>
    {data.reports.length===0 ? <Text style={s.description}>Noch keine Vorgänge. Lege dein erstes Gutachten an.</Text> : data.reports.slice(0,4).map(r=><TouchableOpacity accessibilityRole="button" key={r.id} style={s.card} onPress={()=>openReport(r,'home')}><Text style={s.cardTitle}>{r.title}</Text><Text style={s.hint}>{r.type||'Gutachtenart offen'} · {r.status}</Text></TouchableOpacity>)}
    <Button title="Alle Gutachten" onPress={()=>{setFilter('Alle');setQuery('');setScreen('reports');}}/>
    <Button title="Fahrzeug erfassen" onPress={()=>openVehicle(null,'home')}/>
    <Text style={s.hint}>Beta · Lokale Speicherung auf diesem Gerät. Nur fiktive Testdaten verwenden.</Text>
  </>;
  else if (screen === 'vehicles') body = <><Text style={s.welcome}>Fahrzeuge</Text><Button primary title="Fahrzeug erfassen" onPress={() => openVehicle(null)}/>
    {data.vehicles.length === 0 && <Text style={s.description}>Noch keine Fahrzeuge erfasst.</Text>}
    {data.vehicles.map(v => <TouchableOpacity accessibilityRole="button" key={v.id} style={s.card} onPress={() => {setSelectedVehicle(v.id); setScreen('vehicleDetail');}}><Text style={s.cardTitle}>{vehicleName(v)}</Text><Text style={s.hint}>{v.vin || 'FIN nicht erfasst'}</Text></TouchableOpacity>)}
  </>;
  else if (screen === 'vehicleDetail') {
    const entry = data.vehicles.find(v => v.id === selectedVehicle);
    body = entry ? <><Text style={s.welcome}>{vehicleName(entry)}</Text>{vehicleFields.map(f => <View key={f.key} style={s.card}><Text style={s.label}>{f.label}</Text><Text style={s.cardTitle}>{entry[f.key] || 'Nicht erfasst'}</Text></View>)}<Button primary title="Bearbeiten" onPress={() => openVehicle(entry, 'vehicleDetail')}/></> : <Text style={s.description}>Fahrzeug nicht gefunden.</Text>;
  } else if (screen === 'vehicleForm') body = <><Text style={s.welcome}>{vehicle.id ? 'Fahrzeug bearbeiten' : 'Fahrzeug erfassen'}</Text>
    <VehicleScan disabled={busy || mediaBusy} onActivity={setMediaBusy} onApply={values=>setVehicle(v=>({...v,...values}))}/>
    {vehicleFields.map(f => <Field key={f.key} label={f.label} disabled={busy || mediaBusy} value={vehicle[f.key]} keyboardType={f.keyboardType} autoCapitalize={['plate','vin','tsn'].includes(f.key) ? 'characters' : 'sentences'} onChangeText={val => setVehicle(v => ({...v, [f.key]: val}))}/>)}
    <PhotoSection title="Fahrzeugfotos" disabled={busy || mediaBusy} onActivity={setMediaBusy} photos={vehicle.photos} onChange={photos=>setVehicle(v=>({...v,photos}))}/>
    <Button primary title={busy ? 'Speichert …' : 'Fahrzeug speichern'} disabled={busy || mediaBusy} onPress={saveVehicle}/>
  </>;
  else if (screen === 'reports') {
    const visible=filterReports(data.reports,data.vehicles,query,filter);
    body=<><Text style={s.welcome}>Gutachten</Text><Button primary title="+ Neues Gutachten" onPress={() => openReport(null)}/>
      <Field label="Suchen (Aktenzeichen, Name, Kennzeichen, FIN …)" value={query} onChangeText={setQuery}/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{['Alle',...STATUSES].map(status=><TouchableOpacity accessibilityRole="button" accessibilityState={{selected:status===filter}} style={[s.filter,status===filter&&s.filterActive]} onPress={()=>setFilter(status)} key={status}><Text style={[s.filterText,status===filter&&s.filterTextActive]}>{status}</Text></TouchableOpacity>)}</ScrollView>
      <Text style={s.hint}>{visible.length} Vorgänge</Text>
      {visible.length === 0 && <Text style={s.description}>Keine passenden Gutachten.</Text>}
      {visible.map(r => <TouchableOpacity accessibilityRole="button" key={r.id} style={s.card} onPress={() => openReport(r)}><Text style={s.cardTitle}>{r.title}</Text><Text style={s.hint}>{r.type||'Gutachtenart offen'} · {r.status}</Text><Text style={s.hint}>{r.client||'Ohne Auftraggeber'} · {data.vehicles.some(v => v.id === r.vehicleId) ? vehicleName(data.vehicles.find(v => v.id === r.vehicleId)) : 'Ohne Fahrzeug'}</Text></TouchableOpacity>)}
    </>;
  } else if (screen === 'reportForm') body = <ReportWorkspace report={report} vehicles={data.vehicles} step={reportStep} onStep={setReportStep} onChange={patch=>setReport(r=>reviseReport(r,patch))} onReview={()=>saveReport(true)} onVehicle={entry=>openVehicle(entry,'reportForm')} Field={Field} Button={Button} locked={busy||mediaBusy} onActivity={setMediaBusy} vehicleName={vehicleName}/>;
  return <SafeAreaView style={s.container}><StatusBar barStyle="light-content"/><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}><Text style={s.brand}>AutomotiveXperts</Text><Text style={s.subtitle}>Kfz-Sachverständigen App</Text>{screen !== 'home' && <TouchableOpacity accessibilityRole="button" disabled={busy || mediaBusy} onPress={back} style={s.back}><Text style={s.buttonText}>‹ Zurück</Text></TouchableOpacity>}</View>
    <ScrollView key={screen==='reportForm'?screen+reportStep:screen} style={s.flex} contentContainerStyle={[s.content, screen === 'home' && s.homeContent]} keyboardShouldPersistTaps="handled">{body}</ScrollView>
    {ready&&screen==='reportForm'?<View style={s.savebar}><Button primary title={busy?'Speichert …':'Speichern & zur Übersicht'} disabled={busy||mediaBusy} onPress={()=>saveReport()}/></View>:ready&&['home','reports','vehicles'].includes(screen)?<View style={s.tabbar}>{[['home','Übersicht'],['reports','Gutachten'],['vehicles','Fahrzeuge']].map(([id,label])=><TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:screen===id}} key={id} onPress={()=>{if(id==='reports'){setFilter('Alle');setQuery('');}setScreen(id);}} style={s.tab}><View style={[s.tabLine,screen===id&&s.tabLineActive]}/><Text style={[s.tabText,screen===id&&s.tabActive]}>{label}</Text></TouchableOpacity>)}</View>:<Text style={s.footer}>AutomotiveXperts • Mobile</Text>}
  </KeyboardAvoidingView></SafeAreaView>;
}
const s = StyleSheet.create({
  container:{ flex:1, backgroundColor:'#101318' }, flex:{flex:1}, header:{paddingHorizontal:24,paddingTop:20,paddingBottom:16}, brand:{color:'#FFFFFF',fontSize:29,fontWeight:'800'}, subtitle:{color:'#AEB6C2',fontSize:15,marginTop:5}, back:{paddingTop:20,paddingBottom:6,alignSelf:'flex-start'}, content:{paddingHorizontal:24,paddingVertical:16}, homeContent:{flexGrow:1}, center:{justifyContent:'center'}, welcome:{color:'#FFFFFF',fontSize:28,fontWeight:'700',marginBottom:16}, description:{color:'#C7CDD6',fontSize:16,lineHeight:24,marginBottom:24}, button:{padding:17,borderRadius:14,alignItems:'center',marginBottom:12}, primary:{backgroundColor:'#68C6B0'}, secondary:{borderWidth:1,borderColor:'#3B424D'}, disabled:{opacity:0.5}, primaryText:{color:'#102B24',fontSize:16,fontWeight:'700',textAlign:'center'}, buttonText:{color:'#FFFFFF',fontSize:16,fontWeight:'600',textAlign:'center'}, field:{marginBottom:18}, label:{color:'#C7CDD6',fontSize:15,fontWeight:'600',marginBottom:8}, input:{borderWidth:1,borderColor:'#3B424D',borderRadius:12,padding:14,color:'#FFFFFF',fontSize:17,backgroundColor:'#1A2028',minHeight:50}, multiline:{minHeight:110,textAlignVertical:'top'}, card:{backgroundColor:'#1A2028',padding:16,borderRadius:12,marginBottom:12}, cardTitle:{color:'#FFFFFF',fontSize:17,fontWeight:'700'}, hint:{color:'#AEB6C2',fontSize:13,lineHeight:19,marginTop:8}, sectionTitle:{fontSize:20,fontWeight:'700',color:'#fff',marginTop:9,marginBottom:12},stats:{flexDirection:'row',gap:8,marginBottom:20,marginTop:8},stat:{flex:1,borderWidth:1,borderColor:'#3B515A',borderRadius:14,backgroundColor:'#192B31',padding:10,minHeight:82},statNumber:{color:'#95DAD0',fontSize:24,fontWeight:'800'},filters:{gap:8,paddingBottom:12},filter:{paddingVertical:12,paddingHorizontal:13,borderWidth:1,borderColor:'#445362',borderRadius:10},filterActive:{backgroundColor:'#68C6B0',borderColor:'#68C6B0'},filterText:{fontSize:13,color:'#C7CDD6',fontWeight:'600'},filterTextActive:{color:'#102B24'},savebar:{paddingHorizontal:24,paddingTop:10,borderTopWidth:1,borderColor:'#36434C',backgroundColor:'#151C22'},tabbar:{flexDirection:'row',borderTopWidth:1,borderColor:'#36434C',paddingHorizontal:12,backgroundColor:'#151C22'},tab:{flex:1,alignItems:'center',paddingBottom:14},tabLine:{width:'70%',height:3,backgroundColor:'transparent',borderRadius:3,marginBottom:10},tabLineActive:{backgroundColor:'#68C6B0'},tabText:{color:'#AEB6C2',fontSize:13,fontWeight:'600'},tabActive:{color:'#95DAD0'},footer:{color:'#AEB6C2',textAlign:'center',paddingVertical:12}
});
