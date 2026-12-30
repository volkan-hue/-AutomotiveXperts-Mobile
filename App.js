import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PhotoSection, VehicleScan, preparePhotos, removePhotoFiles, unusedPhotoPaths} from './src/MediaFeatures';
import {validateKba} from './src/vehicleDocument';

const STORAGE_KEY = 'automotivexperts.local.drafts.v1';
const emptyVehicle = () => ({ plate: '', make: '', model: '', vin: '', mileage: '', firstRegistration: '', hsn: '', tsn: '', photos: [] });
const emptyReport = () => ({ title: '', vehicleId: '', damage: '', notes: '', status: 'Entwurf', photos: [] });
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function Button({ title, onPress, primary = false, disabled = false }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[s.button, primary ? s.primary : s.secondary, disabled && s.disabled]} activeOpacity={0.75}>
    <Text style={primary ? s.primaryText : s.buttonText}>{title}</Text>
  </TouchableOpacity>;
}
function Field({ label, value, onChangeText, multiline, keyboardType, autoCapitalize = 'sentences' }) {
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} keyboardType={keyboardType} autoCapitalize={autoCapitalize} placeholderTextColor="#818B9B" style={[s.input, multiline && s.multiline]} />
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
    setReport(entry ? { ...emptyReport(), ...entry, photos:Array.isArray(entry.photos) ? entry.photos : [] } : emptyReport()); setReportReturnScreen(from); setScreen('reportForm');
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
      if (returnScreen === 'reportForm') setReport(r => ({ ...r, vehicleId: item.id }));
      setScreen(returnScreen);
    }
  }
  async function saveReport() {
    if (!report.title.trim()) { Alert.alert('Bezeichnung fehlt', 'Gib eine Bezeichnung oder Aktennummer ein.'); return; }
    const item = { ...report, id: report.id || makeId(), title: report.title.trim(), updatedAt: new Date().toISOString() };
    if (await persistRecord('reports',item)) setScreen('reports');
  }
  function back() {
    if (busy || mediaBusy || saveLock.current) return;
    if (screen === 'vehicleForm' || screen === 'reportForm') {
      const target = screen === 'vehicleForm' ? returnScreen : reportReturnScreen;
      Alert.alert('Bearbeitung verlassen?', 'Nicht gespeicherte Änderungen gehen verloren.', [{ text: 'Weiter bearbeiten', style: 'cancel' }, { text: 'Verlassen', style: 'destructive', onPress: () => setScreen(target) }]);
    } else if (screen === 'vehicleDetail') setScreen('vehicles');
    else setScreen('home');
  }
  const vehicleFields = [{ key: 'plate', label: 'Kennzeichen' }, { key: 'make', label: 'Hersteller' }, { key: 'model', label: 'Modell' }, { key: 'vin', label: 'Fahrgestellnummer (FIN)' }, { key: 'mileage', label: 'Kilometerstand', keyboardType: 'number-pad' }, {key:'firstRegistration',label:'Erstzulassung (TT.MM.JJJJ)'}, {key:'hsn',label:'HSN · Feld 2.1 (4 Ziffern)',keyboardType:'number-pad'}, {key:'tsn',label:'TSN · Feld 2.2 (erste 3 Zeichen)'}];
  let body;
  if (!ready) body = <View style={s.center}>{error ? <><Text style={s.description}>{error}</Text><Button title="Erneut laden" primary onPress={load}/></> : <ActivityIndicator size="large" color="#fff"/>}</View>;
  else if (screen === 'home') body = <View style={s.center}>
    <Text style={s.welcome}>Willkommen</Text><Text style={s.description}>Schäden dokumentieren, Fahrzeuge erfassen und Gutachten vorbereiten.</Text>
    <Button primary title="Neues Gutachten" onPress={() => openReport(null, 'home')}/>
    <Button title={'Fahrzeuge (' + data.vehicles.length + ')'} onPress={() => setScreen('vehicles')}/>
    <Button title={'Gutachten (' + data.reports.length + ')'} onPress={() => setScreen('reports')}/>
    <Text style={s.hint}>Testversion · Daten werden lokal auf diesem Gerät gespeichert. Nur Testdaten verwenden. Noch keine Synchronisierung oder PDF-Freigabe.</Text>
  </View>;
  else if (screen === 'vehicles') body = <><Text style={s.welcome}>Fahrzeuge</Text><Button primary title="Fahrzeug erfassen" onPress={() => openVehicle(null)}/>
    {data.vehicles.length === 0 && <Text style={s.description}>Noch keine Fahrzeuge erfasst.</Text>}
    {data.vehicles.map(v => <TouchableOpacity accessibilityRole="button" key={v.id} style={s.card} onPress={() => {setSelectedVehicle(v.id); setScreen('vehicleDetail');}}><Text style={s.cardTitle}>{vehicleName(v)}</Text><Text style={s.hint}>{v.vin || 'FIN nicht erfasst'}</Text></TouchableOpacity>)}
  </>;
  else if (screen === 'vehicleDetail') {
    const entry = data.vehicles.find(v => v.id === selectedVehicle);
    body = entry ? <><Text style={s.welcome}>{vehicleName(entry)}</Text>{vehicleFields.map(f => <View key={f.key} style={s.card}><Text style={s.label}>{f.label}</Text><Text style={s.cardTitle}>{entry[f.key] || 'Nicht erfasst'}</Text></View>)}<Button primary title="Bearbeiten" onPress={() => openVehicle(entry, 'vehicleDetail')}/></> : <Text style={s.description}>Fahrzeug nicht gefunden.</Text>;
  } else if (screen === 'vehicleForm') body = <><Text style={s.welcome}>{vehicle.id ? 'Fahrzeug bearbeiten' : 'Fahrzeug erfassen'}</Text>
    <VehicleScan disabled={busy || mediaBusy} onActivity={setMediaBusy} onApply={values=>setVehicle(v=>({...v,...values}))}/>
    {vehicleFields.map(f => <Field key={f.key} label={f.label} value={vehicle[f.key]} keyboardType={f.keyboardType} autoCapitalize={['plate','vin','tsn'].includes(f.key) ? 'characters' : 'sentences'} onChangeText={val => setVehicle(v => ({...v, [f.key]: val}))}/>)}
    <PhotoSection title="Fahrzeugfotos" disabled={busy || mediaBusy} onActivity={setMediaBusy} photos={vehicle.photos} onChange={photos=>setVehicle(v=>({...v,photos}))}/>
    <Button primary title={busy ? 'Speichert …' : 'Fahrzeug speichern'} disabled={busy || mediaBusy} onPress={saveVehicle}/>
  </>;
  else if (screen === 'reports') body = <><Text style={s.welcome}>Gutachten</Text><Button primary title="Neues Gutachten" onPress={() => openReport(null)}/>
    {data.reports.length === 0 && <Text style={s.description}>Noch keine Gutachten angelegt.</Text>}
    {data.reports.map(r => <TouchableOpacity accessibilityRole="button" key={r.id} style={s.card} onPress={() => openReport(r)}><Text style={s.cardTitle}>{r.title}</Text><Text style={s.hint}>{r.status} · {data.vehicles.some(v => v.id === r.vehicleId) ? vehicleName(data.vehicles.find(v => v.id === r.vehicleId)) : 'Ohne Fahrzeug'}</Text></TouchableOpacity>)}
  </>;
  else if (screen === 'reportForm') body = <><Text style={s.welcome}>{report.id ? 'Gutachten bearbeiten' : 'Neues Gutachten'}</Text>
    <Field label="Bezeichnung / Aktennummer *" value={report.title} onChangeText={title => setReport(r => ({...r,title}))}/>
    <Text style={s.label}>Fahrzeug auswählen (optional)</Text>
    <Button title="Ohne Fahrzeug" primary={!report.vehicleId} onPress={() => setReport(r => ({...r,vehicleId:''}))}/>
    {data.vehicles.map(v => <Button key={v.id} title={vehicleName(v)} primary={report.vehicleId === v.id} onPress={() => setReport(r => ({...r,vehicleId:v.id}))}/>)}
    <Button title="Neues Fahrzeug erfassen" disabled={busy || mediaBusy} onPress={() => openVehicle(null, 'reportForm')}/>
    <Field label="Schadenbeschreibung" value={report.damage} multiline onChangeText={damage => setReport(r => ({...r,damage}))}/>
    <Field label="Notizen / Feststellungen" value={report.notes} multiline onChangeText={notes => setReport(r => ({...r,notes}))}/>
    <PhotoSection title="Schadenfotos" disabled={busy || mediaBusy} onActivity={setMediaBusy} photos={report.photos} onChange={photos=>setReport(r=>({...r,photos}))}/>
    <Button primary disabled={busy || mediaBusy} title={busy ? 'Speichert …' : 'Entwurf speichern'} onPress={saveReport}/>
  </>;
  return <SafeAreaView style={s.container}><StatusBar barStyle="light-content"/><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}><Text style={s.brand}>AutomotiveXperts</Text><Text style={s.subtitle}>Kfz-Sachverständigen App</Text>{screen !== 'home' && <TouchableOpacity accessibilityRole="button" disabled={busy || mediaBusy} onPress={back} style={s.back}><Text style={s.buttonText}>‹ Zurück</Text></TouchableOpacity>}</View>
    <ScrollView key={screen} style={s.flex} contentContainerStyle={[s.content, screen === 'home' && s.homeContent]} keyboardShouldPersistTaps="handled">{body}</ScrollView>
    <Text style={s.footer}>AutomotiveXperts • Mobile</Text>
  </KeyboardAvoidingView></SafeAreaView>;
}
const s = StyleSheet.create({
  container:{ flex:1, backgroundColor:'#101318' }, flex:{flex:1}, header:{paddingHorizontal:24,paddingTop:20,paddingBottom:16}, brand:{color:'#FFFFFF',fontSize:29,fontWeight:'800'}, subtitle:{color:'#AEB6C2',fontSize:15,marginTop:5}, back:{paddingTop:20,paddingBottom:6,alignSelf:'flex-start'}, content:{paddingHorizontal:24,paddingVertical:16}, homeContent:{flexGrow:1,justifyContent:'center'}, center:{justifyContent:'center'}, welcome:{color:'#FFFFFF',fontSize:28,fontWeight:'700',marginBottom:16}, description:{color:'#C7CDD6',fontSize:16,lineHeight:24,marginBottom:24}, button:{padding:17,borderRadius:14,alignItems:'center',marginBottom:12}, primary:{backgroundColor:'#FFFFFF'}, secondary:{borderWidth:1,borderColor:'#3B424D'}, disabled:{opacity:0.5}, primaryText:{color:'#101318',fontSize:16,fontWeight:'700',textAlign:'center'}, buttonText:{color:'#FFFFFF',fontSize:16,fontWeight:'600',textAlign:'center'}, field:{marginBottom:18}, label:{color:'#C7CDD6',fontSize:15,fontWeight:'600',marginBottom:8}, input:{borderWidth:1,borderColor:'#3B424D',borderRadius:12,padding:14,color:'#FFFFFF',fontSize:17,backgroundColor:'#1A2028',minHeight:50}, multiline:{minHeight:110,textAlignVertical:'top'}, card:{backgroundColor:'#1A2028',padding:16,borderRadius:12,marginBottom:12}, cardTitle:{color:'#FFFFFF',fontSize:17,fontWeight:'700'}, hint:{color:'#AEB6C2',fontSize:13,lineHeight:19,marginTop:8}, footer:{color:'#727B88',textAlign:'center',paddingVertical:12}
});
