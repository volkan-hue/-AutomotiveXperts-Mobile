import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PhotoSection, VehicleScan, InsuranceScan, preparePhotos, removePhotoFiles, unusedPhotoPaths} from './src/MediaFeatures';
import {validateKba} from './src/vehicleDocument';
import {scanPatch} from './src/scanReview';
import {GROUPS,FIELDS,emptyVehicleFields,fieldLabel} from './src/vehicleFields';
import {STEPS,TYPES,draft,progress,reviewIssues,reviewDetails,filterReports,vehicleName,isReviewed} from './src/reportWorkflow';
import CalendarField from './src/CalendarField';
import DamageMap from './src/DamageMap';
import DamageFindings from './src/DamageFindings';
import TextSnippets from './src/TextSnippets';
import {damageNarrative} from './src/reportContent';
import {zoneLabels} from './src/damageZones';
import {reconcileFindingLinks,zonePhotoCounts} from './src/photoLinks';
import {claimantFromVehicle,OPPONENT_GROUPS,OPPONENT_SCAN_KEYS,opponentScanPatch,opponentScanExisting,holderToOpponentDriver} from './src/reportParties';
import {nextCaseNumber} from './src/reportDates';
import {exportReportPdf} from './src/PdfExport';
import {createRecordWriter} from './src/localRecords';
import Office from './src/Office';
import LossOfUse from './src/LossOfUse';
import {amount,euro,offerTaxLabel,offerImportProblem,freshOffice} from './src/officeLedger';
import {contactPatch,contactMatches,nextReportStep,scheduleOverview,invoiceOverview,INSURANCE_FIELDS} from './src/quickIntake';

const STORAGE_KEY = 'automotivexperts.local.drafts.v1';
const emptyVehicle = () => ({ ...emptyVehicleFields(), photos: [] });
const emptyReport = () => draft();
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function Button({ title, onPress, primary = false, disabled = false }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[s.button, primary ? s.primary : s.secondary, disabled && s.disabled]} activeOpacity={0.75}>
    <Text style={primary ? s.primaryText : s.buttonText}>{title}</Text>
  </TouchableOpacity>;
}
function Field({ label, value, onChangeText, multiline, keyboardType, autoCapitalize = 'sentences', placeholder, disabled = false }) {
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} editable={!disabled} placeholder={placeholder} value={String(value ?? '')} onChangeText={onChangeText} multiline={multiline} keyboardType={keyboardType} autoCapitalize={autoCapitalize} placeholderTextColor="#818B9B" style={[s.input, multiline && s.multiline]} />
    {multiline&&Platform.OS==='ios'&&<Text style={s.dictation}>Tipp: Mikrofon der iPhone-Tastatur zum Diktieren verwenden.</Text>}
  </View>;
}
function Section({title,children}) {
  return <View style={s.panel}><Text style={s.sectionTitle}>{title}</Text>{children}</View>;
}
function VehicleFieldGroup({group,vehicle,renderField,initiallyOpen=false}) {
  const [open,setOpen]=useState(initiallyOpen);
  const count=group.fields.filter(f=>String(vehicle[f.key]||'').trim()).length;
  return <View style={s.panel}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={s.rowBetween}>
      <Text style={[s.sectionTitle,s.grow]}>{group.title}</Text>
      <Text style={s.hint}>{count}/{group.fields.length} {open?'⌃':'⌄'}</Text>
    </TouchableOpacity>
    {open&&group.fields.map(renderField)}
  </View>;
}
function Fact({label,value}) {
  return <View style={s.fact}><Text style={s.hint}>{label}</Text><Text style={s.factValue}>{String(value || 'Nicht erfasst')}</Text></View>;
}
function Chip({title,selected,onPress,disabled}) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{selected,disabled:!!disabled}} disabled={disabled} onPress={onPress} style={[s.chip,selected&&s.chipActive,disabled&&s.disabled]}><Text style={[s.chipText,selected&&s.chipActiveText]}>{title}</Text></TouchableOpacity>;
}
const dateLabel = iso => { try {return iso ? new Date(iso).toLocaleDateString('de-DE') : '';} catch {return ''; } };

export default function App() {
  const [data, setData] = useState({ vehicles: [], reports: [] });
  const dataRef=useRef({vehicles:[],reports:[]});
  const writer=useRef(null);
  const pendingAutosave=useRef(null);
  const autoTimer=useRef(null);
  const revision=useRef(0);
  const [saveState,setSaveState]=useState('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const saveLock = useRef(false);
  const [screen, setScreen] = useState('home');
  const [officeReportId,setOfficeReportId]=useState('');
  const [officeFilter,setOfficeFilter]=useState('');
  const [officeOrder,setOfficeOrder]=useState(false);
  const [officePacket,setOfficePacket]=useState(false);
  const [officeSummary,setOfficeSummary]=useState(null);
  const [summaryError,setSummaryError]=useState(false);
  const [allSchedule,setAllSchedule]=useState(false);
  const [officeBusy,setOfficeBusy]=useState(false);
  const [vehicle, setVehicle] = useState(emptyVehicle);
  const [report, setReport] = useState(emptyReport);
  const reportRef=useRef(report);
  const [returnScreen, setReturnScreen] = useState('vehicles');
  const [reportReturnScreen, setReportReturnScreen] = useState('reports');
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [step, setStep] = useState(0);
  const [findingEditorOpen,setFindingEditorOpen]=useState(false);
  const [photoTarget,setPhotoTarget]=useState(null);
  const [importHolderOnSave,setImportHolderOnSave]=useState(false);
  const [opponentScan,setOpponentScan]=useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Alle');
  const [vehicleQuery, setVehicleQuery] = useState('');
  const [contactQuery,setContactQuery]=useState('');
  const [showContacts,setShowContacts]=useState(false);
  const locked = busy || mediaBusy || officeBusy;
  const scroll = useRef(null);

  async function load() {
    setError(''); setReady(false);
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.vehicles) || !Array.isArray(parsed.reports)) throw new Error('Datenformat');
        dataRef.current=parsed;setData(parsed);
      }
      setReady(true);
    } catch { setError('Lokale Entwürfe konnten nicht geladen werden. Bitte erneut versuchen.'); }
  }
  useEffect(() => { load(); }, []);
  // Read-only dashboard; failure is not displayed as zero receivables.
  useEffect(()=>{
    if(screen!=='home'||!ready)return;
    let active=true;
    setOfficeSummary(null);setSummaryError(false);
    AsyncStorage.getItem('automotivexperts.local.office.v1').then(raw=>{
      const summary=invoiceOverview(raw?JSON.parse(raw):freshOffice());
      if(active)setOfficeSummary(summary);
    }).catch(()=>{if(active)setSummaryError(true);});
    return()=>{active=false;};
  },[screen,ready]);
  if(!writer.current)writer.current=createRecordWriter({
    getData:()=>dataRef.current,preparePhotos,removePhotoFiles,unusedPhotoPaths,
    write:next=>AsyncStorage.setItem(STORAGE_KEY,JSON.stringify(next)),
    onCommit:next=>{dataRef.current=next;setData(next);},
  });
  const queueRecord=(key,record)=>writer.current(key,record);
  function cancelTimer() { if(autoTimer.current)clearTimeout(autoTimer.current);autoTimer.current=null; }
  function flushAutosave() {
    cancelTimer();
    const pending=pendingAutosave.current;
    if(!pending)return;
    pendingAutosave.current=null;
    queueRecord('reports',pending.item).then(saved=>{
      if(reportRef.current.id===saved.id&&revision.current===pending.version) {
        reportRef.current=saved;setReport(saved);setSaveState('Lokal gespeichert');
      }
    }).catch(()=>{
      if(reportRef.current.id===pending.item.id&&revision.current===pending.version) {
        pendingAutosave.current=pending;setSaveState('Sicherung fehlgeschlagen – erneut speichern');
      }
    });
  }
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>{if(state!=='active')flushAutosave();});
    return()=>{subscription.remove();cancelTimer();};
  },[]);
  async function persistRecord(key,record) {
    if(!ready||saveLock.current||mediaBusy)return false;
    saveLock.current=true;setBusy(true);
    try {return await queueRecord(key,record);}
    catch {Alert.alert('Speichern fehlgeschlagen','Bitte versuche es erneut. Deine Eingaben bleiben geöffnet.');return false;}
    finally {saveLock.current=false;setBusy(false);}
  }
  function openVehicle(entry, from = 'vehicles',importHolder=false) {
    setImportHolderOnSave(importHolder);
    if(from==='reportForm')flushAutosave();
    setVehicle(entry ? { ...emptyVehicle(), ...entry, photos:Array.isArray(entry.photos) ? entry.photos : [] } : emptyVehicle()); setReturnScreen(from); setScreen('vehicleForm');
  }
  function openReport(entry, from = 'reports',startStep=0) {
    cancelTimer();pendingAutosave.current=null;revision.current++;
    const assignedNumber=entry?null:nextCaseNumber(dataRef.current.reports);
    const item=draft(entry||{id:makeId(),title:assignedNumber,assignedNumber,createdAt:new Date().toISOString()});
    reportRef.current=item;setReport(item);setSaveState(entry?'Lokal gespeichert':'Noch nicht gespeichert');
    setStep(startStep);setFindingEditorOpen(false);setPhotoTarget(null);setOpponentScan(false);setVehicleQuery('');setShowContacts(false);setContactQuery('');setReportReturnScreen(from);setScreen('reportForm');
  }
  function quickReport(from='home'){
    if(locked||saveLock.current)return;
    openReport(null,from);
    openVehicle(null,'reportForm',true);
  }
  function openOfficeInvoices(filter=''){
    setOfficeReportId('');setOfficeFilter(filter);setOfficeOrder(false);setOfficePacket(false);setScreen('office');
  }
  function reuseContact(source){
    const patch=contactPatch(source);
    // All four contact fields belong to the same person. Do not mix a new
    // contact with old phone/address; nothing outside the four fields changes.
    const summary=[patch.claimant,patch.claimantAddress,patch.phone,patch.email].filter(Boolean).join('\n');
    confirmPartyPatch(patch,'Auftraggeber erneut verwenden?',summary+'\n\nNur bestätigen, wenn dies tatsächlich der Auftraggeber dieses Vorgangs ist. Name, Anschrift, Telefon und E-Mail werden zusammen ersetzt; fehlende Werte bleiben leer. Keine alten Schaden-, Versicherungs- oder Gegnerdaten übernehmen.').then(ok=>{if(ok){setShowContacts(false);setContactQuery('');}});
  }
  function applyInsurance(patch){
    const labels=INSURANCE_FIELDS.filter(f=>patch[f.key]).map(f=>f.label+': '+patch[f.key]).join('\n');
    return confirmPartyPatch(patch,'Versicherungsdaten übernehmen?',labels+'\n\nNur geprüfte Angaben für diesen Vorgang übernehmen. Andere Angaben bleiben unverändert.');
  }
  function confirmPartyPatch(patch,title,description) {
    const changes=Object.entries(patch).filter(([key,value])=>String(reportRef.current[key]??'')!==String(value??''));
    if(!changes.length){Alert.alert('Keine neuen Angaben','Keine weiteren geprüften Angaben zur Übernahme vorhanden.');return Promise.resolve(true);}
    return new Promise(resolve=>Alert.alert(title,description,[{text:'Nicht übernehmen',style:'cancel',onPress:()=>resolve(false)},{text:'Übernehmen',onPress:()=>{updateReport(patch);resolve(true);}}],{cancelable:true,onDismiss:()=>resolve(false)}));
  }
  function importHolder(vehicleData) {
    const patch=claimantFromVehicle(vehicleData);
    if(!Object.keys(patch).length){Alert.alert('Halterdaten fehlen','Bitte den Halterbereich C.1.1–C.1.3 erneut scannen oder die Angaben ergänzen.');return;}
    const summary=[patch.claimant&&'Name: '+patch.claimant,patch.claimantAddress&&'Anschrift: '+patch.claimantAddress].filter(Boolean).join('\n');
    confirmPartyPatch(patch,'Halterdaten als Auftraggeber übernehmen?',summary+'\n\nNur bestätigen, wenn der Halter tatsächlich Auftraggeber / Anspruchsteller ist. Geänderte Namens- und Anschriftfelder werden ersetzt. Nicht erkannte Felder, Telefon und E-Mail bleiben unverändert – bitte prüfen.');
  }
  function importOpponent(values){
    const patch=opponentScanPatch(reportRef.current,values);
    if(!Object.keys(patch).length){Alert.alert('Keine vollständigen Angaben zur Übernahme','Bitte den Namen bzw. die Fahrzeugangaben ergänzen oder erneut scannen.');return false;}
    const visible=OPPONENT_GROUPS.flatMap(g=>g.fields).filter(f=>patch[f.key]).map(f=>f.label+': '+patch[f.key]);
    return confirmPartyPatch(patch,'Gegnerische Halter- und Fahrzeugdaten übernehmen?',visible.join('\n')+'\n\nFahrer und Unfallverursachung werden aus dem Fahrzeugschein nicht abgeleitet. Nicht erkannte vorhandene Angaben bleiben unverändert – bitte Zugehörigkeit prüfen.');
  }
  async function saveVehicle() {
    if (!vehicle.plate.trim() && !vehicle.make.trim() && !vehicle.vin.trim() && !(vehicle.hsn.trim() && vehicle.tsn.trim())) {
      Alert.alert('Fahrzeugdaten fehlen', 'Gib mindestens Kennzeichen, Hersteller, FIN oder HSN und TSN ein.'); return;
    }
    const kbaError = validateKba(vehicle);
    if (kbaError) { Alert.alert('KBA-Schlüsselnummer prüfen',kbaError); return; }
    const item = { ...vehicle, id: vehicle.id || makeId(), updatedAt: new Date().toISOString() };
    for (const {key} of FIELDS) item[key] = String(item[key] || '').trim();
    item.tsn = item.tsn.toUpperCase();
    item.tsnFull = item.tsnFull.toUpperCase();
    if (await persistRecord('vehicles',item)) {
      if (returnScreen === 'reportForm') updateReport({vehicleId:item.id});
      setScreen(returnScreen);
      if(returnScreen==='reportForm'&&importHolderOnSave)importHolder(item);
    }
  }
  function updateReport(patch) {
    if(patch.damageFindings&&!patch.photos){
      const photos=reconcileFindingLinks(reportRef.current,patch.damageFindings);
      if(photos.some((p,i)=>p!==reportRef.current.photos?.[i]))patch={...patch,photos};
    }
    const item={...reportRef.current,...patch,status:'Entwurf',updatedAt:new Date().toISOString()};
    reportRef.current=item;setReport(item);setSaveState('Änderungen werden gesichert …');
    const version=++revision.current;pendingAutosave.current={item,version};
    cancelTimer();
    if(patch.photos)flushAutosave();else autoTimer.current=setTimeout(flushAutosave,400);
  }
  function changeStep(index,target=null) {
    if (locked || saveLock.current) return;
    if(findingEditorOpen){Alert.alert('Befund noch nicht übernommen','Bitte die Befunderfassung oder das Diktat übernehmen oder bewusst abbrechen, bevor du den Bereich wechselst.');return;}
    setPhotoTarget(target);setStep(index); scroll.current?.scrollTo({y:0,animated:false});
  }
  async function saveReport(status='Entwurf',target='reports') {
    if(saveLock.current||mediaBusy)return;
    if(findingEditorOpen){Alert.alert('Befunde noch nicht übernommen','Bitte die Befunderfassung oder das Diktat übernehmen oder bewusst abbrechen.');return;}
    const current=reportRef.current;
    const linked=dataRef.current.vehicles.find(v=>v.id===current.vehicleId);
    if(status==='Zur Prüfung'&&reviewIssues(current,linked).length) {
      Alert.alert('Vorgang noch unvollständig','Bitte zuerst die offenen Angaben im Prüfschritt ergänzen.');return;
    }
    cancelTimer();pendingAutosave.current=null;revision.current++;
    const item={...current,status,id:current.id||makeId(),title:String(current.title||'').trim()||current.assignedNumber||nextCaseNumber(dataRef.current.reports),updatedAt:new Date().toISOString()};
    const saved=await persistRecord('reports',item);
    if(saved){reportRef.current=saved;setReport(saved);setSaveState('Lokal gespeichert');setFilter('Alle');setQuery('');setScreen(target);}
    else setSaveState('Sicherung fehlgeschlagen – erneut speichern');
  }
  async function shareDraft() {
    if(saveLock.current||mediaBusy)return;
    cancelTimer();pendingAutosave.current=null;revision.current++;
    saveLock.current=true;setBusy(true);setSaveState('PDF wird erstellt …');
    let committed=false;
    try {
      const current=reportRef.current;
      const item={...current,title:String(current.title||'').trim()||current.assignedNumber||nextCaseNumber(dataRef.current.reports),updatedAt:new Date().toISOString()};
      const saved=await queueRecord('reports',item);
      committed=true;reportRef.current=saved;setReport(saved);
      await exportReportPdf(saved,dataRef.current.vehicles.find(v=>v.id===saved.vehicleId));setSaveState('Lokal gespeichert');
    } catch(e) {setSaveState(committed?'Lokal gespeichert · PDF fehlgeschlagen':'Sicherung fehlgeschlagen – erneut versuchen');Alert.alert('PDF konnte nicht erstellt werden','Bitte prüfe den Gerätespeicher und ob alle Fotos geöffnet werden können.');}
    finally {saveLock.current=false;setBusy(false);}
  }
  async function applyOfficeOffer(offer){
    const current=dataRef.current.reports.find(r=>r.id===offer.reportId);
    if(!current)return false;
    const issue=offerImportProblem(offer);if(issue)throw Error(issue);
    const key=offer.kind==='Wiederbeschaffungswert'?'replacementValue':'residualValue';
    return !!(await persistRecord('reports',{...current,[key]:amount(offer.amount),[key+'Source']:{provider:offer.provider,reference:offer.reference,date:offer.date,validUntil:offer.validUntil,taxBasis:offer.taxBasis,note:offer.note},status:'Entwurf',updatedAt:new Date().toISOString()}));
  }
  function back() {
    if (busy || mediaBusy || saveLock.current) return;
    if(screen==='reportForm'){
      if(findingEditorOpen){Alert.alert('Befund noch nicht übernommen','Bitte die Befunderfassung oder das Diktat übernehmen oder bewusst abbrechen.');return;}
      if(saveState==='Noch nicht gespeichert'){setScreen(reportReturnScreen);return;}
      saveReport(isReviewed(reportRef.current)&&!reviewIssues(reportRef.current,dataRef.current.vehicles.find(v=>v.id===reportRef.current.vehicleId)).length?'Zur Prüfung':'Entwurf',reportReturnScreen);return;
    }
    if (screen === 'vehicleForm') {
      const target = returnScreen;
      Alert.alert('Bearbeitung verlassen?', 'Nicht gespeicherte Änderungen gehen verloren.', [{ text: 'Weiter bearbeiten', style: 'cancel' }, { text: 'Verlassen', style: 'destructive', onPress: () => setScreen(target) }]);
    } else if (screen === 'vehicleDetail') setScreen('vehicles');
    else setScreen('home');
  }
  const vehicleFields = FIELDS;
  const setVehicleField=(key,value)=>setVehicle(v=>({...v,[key]:value,
    ...(key==='tsn'&&v.tsnFull?.slice(0,3)!==String(value).toUpperCase()?{tsnFull:''}:{}),
    ...(key==='tsnFull'&&/^[A-Z0-9]{3,8}$/i.test(value)?{tsn:value.slice(0,3).toUpperCase()}:{}),
  }));
  const applyVehicleScan=values=>setVehicle(v=>({...v,...scanPatch(v,values)}));
  const vehicleEditor=f=>f.key==='firstRegistration'||f.kind==='date'
    ?<CalendarField key={f.key} label={fieldLabel(f)} value={vehicle[f.key]} disabled={locked} onChangeText={val=>setVehicleField(f.key,val)}/>
    :<Field key={f.key} label={fieldLabel(f)} value={vehicle[f.key]} disabled={locked} multiline={f.multiline} keyboardType={f.keyboardType}
      autoCapitalize={['plate','vin','tsn','tsnFull'].includes(f.key)?'characters':'sentences'} onChangeText={val=>setVehicleField(f.key,val)}/>;
  const linkedVehicle = data.vehicles.find(v=>v.id===report.vehicleId);
  const schedule=scheduleOverview(data.reports);
  const stages = progress(report,linkedVehicle);
  const checks = reviewDetails(report,linkedVehicle);
  const issues = checks.filter(c=>c.severity==='blocking');
  const hints = checks.filter(c=>c.severity==='hint');
  const reportRows = rows => rows.map(r=>{
    const v=data.vehicles.find(v=>v.id===r.vehicleId);
    const done=progress(r,v).filter(x=>x.complete).length;
    return <TouchableOpacity accessibilityRole="button" key={r.id} style={s.card} onPress={()=>openReport(r,screen,nextReportStep(r,v))}>
      <View style={s.rowBetween}><Text style={[s.cardTitle,s.grow]}>{r.title}</Text><Text style={[s.pill,isReviewed(r)&&s.pillReady]}>{isReviewed(r)?'Zur Prüfung':'Entwurf'}</Text></View>
      <Text style={s.cardLine}>{vehicleName(v)}</Text>
      {!!r.claimant&&<Text style={s.hint}>{r.claimant}</Text>}
      <View style={s.rowBetween}><Text style={s.hint}>{r.type || TYPES[0]} · {dateLabel(r.updatedAt)}</Text><Text style={s.hint}>{done}/5 Bereiche</Text></View>
      <View style={s.track}><View style={[s.fill,{width:(done/5*100)+'%'}]}/></View>
    </TouchableOpacity>;
  });
  const df=(key,label)=><CalendarField key={key} label={label} value={report[key]} onChangeText={value=>updateReport({[key]:value})} disabled={locked}/>;
  const rf = (key,label,options={}) => <Field key={key} label={label} value={report[key]} onChangeText={value=>updateReport({[key]:value,...(['residualValue','replacementValue'].includes(key)?{[key+'Source']:null}:{})})} disabled={locked} {...options}/>;
  const tf=(key,label)=><View key={key}>{rf(key,label,{multiline:true})}<TextSnippets field={key} value={report[key]} onChange={value=>updateReport({[key]:value})} disabled={locked}/></View>;
  const checkLink=c=><TouchableOpacity key={c.code} accessibilityRole="button" accessibilityLabel={c.message+' '+STEPS[c.step].title+' öffnen'} disabled={locked} onPress={()=>changeStep(c.step)} style={s.checkLink}><Text style={c.severity==='blocking'?s.issue:s.hint}>{c.message}</Text><Text style={s.link}>{STEPS[c.step].short} öffnen ›</Text></TouchableOpacity>;
  let body;
  if (!ready) body = <View style={s.center}>{error ? <><Text style={s.description}>{error}</Text><Button title="Erneut laden" primary onPress={load}/></> : <ActivityIndicator size="large" color="#8fe0cc"/>}</View>;
  else if (screen === 'home') body = <>
    <Text style={s.welcome}>Arbeitsübersicht</Text>
    <Button primary title="+ Schnellaufnahme · Fahrzeugschein" disabled={locked} onPress={()=>quickReport('home')}/>
    <Button title="+ Neues Gutachten manuell" disabled={locked} onPress={() => openReport(null,'home')}/>
    <View style={s.statRow}>
      <TouchableOpacity accessibilityRole="button" style={s.stat} onPress={()=>{setFilter('Entwürfe');setQuery('');setScreen('reports')}}><Text style={s.statValue}>{data.reports.filter(r=>!isReviewed(r)).length}</Text><Text style={s.label}>Entwürfe</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" style={s.stat} onPress={()=>{setFilter('Zur Prüfung');setQuery('');setScreen('reports')}}><Text style={s.statValue}>{data.reports.filter(isReviewed).length}</Text><Text style={s.label}>Zur Prüfung</Text></TouchableOpacity>
    </View>
    <Section title="Heute & Wiedervorlagen">
      <View style={s.statRow}>
        <View style={s.stat}><Text style={s.statValue}>{schedule.today}</Text><Text style={s.label}>Besichtigungen heute</Text></View>
        <View style={s.stat}><Text style={s.statValue}>{schedule.due}</Text><Text style={s.label}>Fällige Wiedervorlagen</Text></View>
      </View>
      {!schedule.tasks.length&&<Text style={s.hint}>Keine Termine oder Wiedervorlagen erfasst.</Text>}
      {schedule.tasks.slice(0,allSchedule?schedule.tasks.length:8).map(task=><TouchableOpacity key={task.id} accessibilityRole="button" disabled={locked} style={s.checkLink} onPress={()=>{const r=data.reports.find(x=>x.id===task.reportId);if(r)openReport(r,'home',0);}}>
        <Text style={task.due?s.issue:s.cardTitle}>{task.date} · {task.kind}{task.due&&!task.isToday?' · fällig / offen':''}</Text>
        <Text style={s.cardLine}>{task.title}{task.claimant?' · '+task.claimant:''}</Text>{!!task.note&&<Text style={s.hint}>{task.note}</Text>}
      </TouchableOpacity>)}
      {schedule.tasks.length>8&&<Button title={allSchedule?'Weniger anzeigen':'Alle '+schedule.tasks.length+' Termine und Aufgaben anzeigen'} disabled={locked} onPress={()=>setAllSchedule(v=>!v)}/>}
    </Section>
    <Section title="Offene Testrechnungen">
      {summaryError?<Text style={s.issue}>Bürodaten konnten nicht gelesen werden; Beträge unbekannt.</Text>:officeSummary?<View style={s.statRow}>
        <TouchableOpacity accessibilityRole="button" disabled={locked} style={s.stat} onPress={()=>openOfficeInvoices('Unbezahlt')}><Text style={s.cardTitle}>{euro(officeSummary.balance)}</Text><Text style={s.label}>{officeSummary.open} offene Belege</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={locked} style={s.stat} onPress={()=>openOfficeInvoices('Überfällig')}><Text style={s.statValue}>{officeSummary.overdue}</Text><Text style={s.label}>Überfällig</Text></TouchableOpacity>
      </View>:<ActivityIndicator color="#8FE0CC"/>}
      <Text style={s.hint}>Lokale Testbelege, keine tatsächlichen Forderungen oder automatisch versandten Mahnungen.</Text>
    </Section>
    <View style={s.rowBetween}><Text style={s.sectionTitle}>Letzte Gutachten</Text><TouchableOpacity accessibilityRole="button" onPress={()=>{setFilter('Alle');setQuery('');setScreen('reports')}}><Text style={s.link}>Alle anzeigen</Text></TouchableOpacity></View>
    {data.reports.length ? reportRows(data.reports.slice(0,4)) : <View style={s.panel}><Text style={s.cardTitle}>Noch kein Gutachten</Text><Text style={s.hint}>Lege einen neuen Vorgang an und erfasse Auftrag, Fahrzeug und Schaden.</Text></View>}
    <Button title="Büro · Honorar, Rechnungen, Mahnwesen" onPress={()=>openOfficeInvoices()}/>
    <Button title={'Fahrzeuge verwalten ('+data.vehicles.length+')'} onPress={()=>setScreen('vehicles')}/>
    <Text style={s.hint}>Beta · Lokale Speicherung auf diesem Gerät. Nur fiktive Testdaten verwenden.</Text>
  </>;
  else if (screen === 'office') body=<Office reports={data.reports} vehicles={data.vehicles} initialReportId={officeReportId} initialInvoiceFilter={officeFilter} initialOrder={officeOrder} initialPacket={officePacket} onReturnOrder={()=>{const r=dataRef.current.reports.find(x=>x.id===officeReportId);if(r)openReport(r,'reports',officePacket?4:0);else setScreen('reports');}} onApplyOffer={applyOfficeOffer} onActivity={setOfficeBusy}/>;
  else if (screen === 'vehicles') body = <><Text style={s.welcome}>Fahrzeuge</Text><Button primary title="Fahrzeug erfassen" onPress={() => openVehicle(null)}/>
    {data.vehicles.length === 0 && <Text style={s.description}>Noch keine Fahrzeuge erfasst.</Text>}
    {data.vehicles.map(v => <TouchableOpacity accessibilityRole="button" key={v.id} style={s.card} onPress={() => {setSelectedVehicle(v.id); setScreen('vehicleDetail');}}><Text style={s.cardTitle}>{vehicleName(v)}</Text><Text style={s.hint}>{v.vin || 'FIN nicht erfasst'}</Text></TouchableOpacity>)}
  </>;
  else if (screen === 'vehicleDetail') {
    const entry = data.vehicles.find(v => v.id === selectedVehicle);
    body = entry ? <><Text style={s.welcome}>{vehicleName(entry)}</Text>{GROUPS.map(g=><Section key={g.title} title={g.title}>{g.fields.filter(f=>String(entry[f.key]||'').trim()).map(f=><Fact key={f.key} label={fieldLabel(f)} value={entry[f.key]}/>)}</Section>)}<Button primary title="Bearbeiten" onPress={() => openVehicle(entry, 'vehicleDetail')}/></> : <Text style={s.description}>Fahrzeug nicht gefunden.</Text>;
  } else if (screen === 'vehicleForm') body = <><Text style={s.welcome}>{vehicle.id ? 'Fahrzeug bearbeiten' : 'Fahrzeug erfassen'}</Text>
    <VehicleScan key={vehicle.id||'new'} existing={vehicle} disabled={busy || mediaBusy} onActivity={setMediaBusy} onApply={applyVehicleScan}/>
    {returnScreen==='reportForm'&&importHolderOnSave&&<Button primary title={busy?'Speichert …':'Fahrzeug speichern und Halterdaten übernehmen'} disabled={busy||mediaBusy} onPress={saveVehicle}/>}
    {GROUPS.map((group,i)=><VehicleFieldGroup key={group.title} group={group} vehicle={vehicle} renderField={vehicleEditor} initiallyOpen={i<2}/>)}
    <PhotoSection title="Fahrzeugfotos" disabled={busy || mediaBusy} onActivity={setMediaBusy} photos={vehicle.photos} onChange={photos=>setVehicle(v=>({...v,photos}))}/>
    <Button primary title={busy ? 'Speichert …' : 'Fahrzeug speichern'} disabled={busy || mediaBusy} onPress={saveVehicle}/>
  </>;
  else if (screen === 'reports') {
    const results=filterReports(data.reports,data.vehicles,query,filter);
    body=<><Text style={s.welcome}>Gutachten</Text><Button primary title="+ Schnellaufnahme · Fahrzeugschein" disabled={locked} onPress={()=>quickReport('reports')}/><Button title="+ Neues Gutachten manuell" disabled={locked} onPress={()=>openReport(null)}/>
      <Field label="Vorgang suchen" placeholder="Aktennummer, Name, Kennzeichen …" value={query} onChangeText={setQuery}/>
      <View style={s.wrap}>{['Alle','Entwürfe','Zur Prüfung'].map(f=><Chip key={f} title={f} selected={filter===f} onPress={()=>setFilter(f)}/>)}</View>
      <Text style={s.hint}>{results.length} Vorgänge</Text>{reportRows(results)}
      {!results.length&&<Text style={s.description}>{data.reports.length?'Keine passenden Vorgänge.':'Noch keine Gutachten angelegt.'}</Text>}</>;
  } else if (screen === 'reportForm') body=<>
    <Text style={s.welcome}>{report.title.trim() || 'Neues Gutachten'}</Text>
    <Text style={s.hint}>{isReviewed(report)?'Zur Prüfung':'Entwurf'} · {stages.filter(x=>x.complete).length} von 5 Bereichen</Text><Text accessibilityLiveRegion="polite" style={[s.saveStatus,saveState.includes('fehlgeschlagen')&&s.issue]}>{saveState}</Text>
    <View style={s.track}><View style={[s.fill,{width:(stages.filter(x=>x.complete).length/5*100)+'%'}]}/></View>
    <View style={s.steps}>
      {stages.map((stage,i)=><TouchableOpacity key={stage.id} accessibilityRole="button" accessibilityState={{selected:step===i,disabled:locked}} disabled={locked} onPress={()=>changeStep(i)} style={[s.step,step===i&&s.stepActive]}>
        <Text style={[s.stepNumber,stage.complete&&s.stepDone]}>{stage.complete?'✓':i+1}</Text><Text style={[s.stepText,step===i&&s.stepActiveText]}>{stage.short}</Text></TouchableOpacity>)}
    </View>
    <Text style={s.sectionTitle}>{STEPS[step].title}</Text>
    {step===0&&<>
      <Section title="Vorgang">{rf('title','Aktennummer / Bezeichnung *')}<Text style={s.hint}>Automatisch vorgeschlagen, lokal und editierbar.</Text>
        <Text style={s.label}>Gutachtenart</Text><View style={s.wrap}>{TYPES.map(type=><Chip key={type} title={type} selected={report.type===type} disabled={locked} onPress={()=>updateReport({type})}/>)}</View>
      </Section><Section title="Auftraggeber / Anspruchsteller">
        <Button primary title="Fahrzeugschein scannen – Fahrzeug und Halterdaten" disabled={locked} onPress={()=>openVehicle(linkedVehicle||null,'reportForm',true)}/>
        {linkedVehicle&&<Button title="Halterdaten aus verknüpftem Fahrzeug übernehmen" disabled={locked} onPress={()=>importHolder(linkedVehicle)}/>}
        <Text style={s.hint}>Name und Anschrift nach Kontrolle übernehmen. Telefon und E-Mail stehen nicht im Fahrzeugschein.</Text>
        {!!data.reports.some(r=>r.id!==report.id&&r.claimant)&&<Button title={showContacts?'Kundensuche schließen':'Vorhandenen Auftraggeber suchen'} disabled={locked} onPress={()=>{setShowContacts(!showContacts);setContactQuery('');}}/>}
        {showContacts&&<><Field label="Auftraggeber suchen" placeholder="Name, Aktennummer, Telefon …" disabled={locked} value={contactQuery} onChangeText={setContactQuery}/>
          {contactMatches(data.reports,report.id,contactQuery).map(r=><Button key={r.id} title={[r.claimant,r.title,r.claimantAddress].filter(Boolean).join(' · ')} disabled={locked} onPress={()=>reuseContact(r)}/>)}
          <Text style={s.hint}>{contactQuery.trim().length<2?'Mindestens zwei Zeichen eingeben.':'Nur die ausgewählten Kontaktdaten werden auf Nachfrage kopiert (max. 12 Treffer).'} </Text>
        </>}

        {rf('claimant','Name / Firma')}{rf('claimantAddress','Anschrift des Auftraggebers',{multiline:true})}{rf('phone','Telefon',{keyboardType:'phone-pad'})}{rf('email','E-Mail',{keyboardType:'email-address',autoCapitalize:'none'})}</Section>
      <Section title="Gutachtenauftrag">
        <Button primary title="Auftrag vorbereiten / Testunterschrift" disabled={locked} onPress={()=>{setOfficeReportId(report.id);setOfficeFilter('');setOfficeOrder(true);setOfficePacket(false);saveReport(isReviewed(report)&&issues.length===0?'Zur Prüfung':'Entwurf','office');}}/>
        <Text style={s.hint}>Auftraggeber und Fahrzeug werden aus diesem Vorgang vorgeschlagen. Nur fiktive Testdaten verwenden.</Text>
      </Section>
      <Section title="Versicherung & Ereignis"><InsuranceScan key={report.id} existing={report} disabled={locked} onActivity={setMediaBusy} onApply={applyInsurance}/>{rf('insurer','Versicherung')}{rf('claimNumber','Schadennummer')}{df('incidentDate','Schadendatum')}{rf('incidentPlace','Schadenort')}{rf('incidentDescription','Unfallhergang / Auftrag',{multiline:true})}</Section>
      <Section title="Unfallgegner">
        <Text style={s.hint}>Fahrer (ggf. angegebener Unfallverursacher), Halter und Fahrzeug getrennt erfassen. Angaben zur Unfallverursachung sind keine automatische Haftungsentscheidung.</Text>
        <Button title={opponentScan?'Gegnerischen Scanner schließen':'Fahrzeugschein des Unfallgegners scannen'} disabled={locked} onPress={()=>setOpponentScan(!opponentScan)}/>
        {opponentScan&&<VehicleScan key={'opponent-'+report.id} existing={opponentScanExisting(report)} allowedKeys={OPPONENT_SCAN_KEYS} disabled={locked} onActivity={setMediaBusy} onApply={importOpponent}/>}
      </Section>
      {OPPONENT_GROUPS.map((group,i)=><Section key={group.title} title={group.title}>
        {i===0&&!!report.opponentHolderName&&<Button title="Halter als Fahrer übernehmen (nur wenn identisch)" disabled={locked} onPress={()=>confirmPartyPatch(holderToOpponentDriver(report),'Halter ist auch Fahrer?','Nur bestätigen, wenn die Personen tatsächlich identisch sind. Die vorhandenen Fahrerfelder werden durch die verfügbaren Halterangaben ersetzt.')}/>}
        {group.fields.map(({key,label,...options})=>rf(key,label,{...options,onChangeText:value=>updateReport({[key]:value,...(key==='opponentHolderName'?{opponentHolderScanSurname:'',opponentHolderScanGiven:''}:{})})}))}
      </Section>)}
      <Section title="Termine & Wiedervorlage">
        {df('plannedInspectionDate','Geplanter Besichtigungstermin')}{rf('plannedInspectionNote','Terminnotiz (Ort / Uhrzeit)')}
        {!!report.plannedInspectionDate&&<Button title="Termin aus Planung entfernen" disabled={locked} onPress={()=>updateReport({plannedInspectionDate:'',plannedInspectionNote:''})}/>}
        {df('followUpDate','Wiedervorlage am')}{rf('followUpNote','Nächste Aufgabe')}
        {!!report.followUpDate&&<Button title="Wiedervorlage erledigt" disabled={locked} onPress={()=>updateReport({followUpDate:'',followUpNote:''})}/>}
        <Text style={s.hint}>Nur lokale Büroplanung; geplante Termine sind nicht das tatsächliche Besichtigungsdatum. Keine Push-Benachrichtigungen.</Text>
      </Section>
    </>}
    {step===1&&<>
      {linkedVehicle ? <Section title="Zugeordnetes Fahrzeug">
        {vehicleFields.filter(f=>String(linkedVehicle[f.key]||'').trim()).map(f=><Fact key={f.key} label={fieldLabel(f)} value={linkedVehicle[f.key]}/>)}
        <Button title="Fahrzeugdaten bearbeiten" disabled={locked} onPress={()=>openVehicle(linkedVehicle,'reportForm')}/>
        <Button title="Zuordnung entfernen" disabled={locked} onPress={()=>updateReport({vehicleId:''})}/>
      </Section>: <Text style={s.description}>Erfasse das Fahrzeug mit dem Fahrzeugschein-Scanner, KBA-Schlüssel oder manueller Eingabe.</Text>}
      <Button primary title="+ Fahrzeug erfassen / scannen" disabled={locked} onPress={()=>openVehicle(null,'reportForm')}/>
      {!!data.vehicles.length&&<Section title="Vorhandenes Fahrzeug zuordnen"><Field label="Fahrzeug suchen" value={vehicleQuery} onChangeText={setVehicleQuery} placeholder="Kennzeichen, FIN, Hersteller …" disabled={locked}/>
        {data.vehicles.filter(v=>[vehicleName(v),v.vin,v.holderName,v.holderFirstNames].some(x=>String(x||'').toLowerCase().includes(vehicleQuery.toLowerCase().trim()))).map(v=><Button key={v.id} title={vehicleName(v)} disabled={locked} primary={report.vehicleId===v.id} onPress={()=>updateReport({vehicleId:v.id})}/>)}
      </Section>}
    </>}
    {step===2&&<>
      <Section title="Besichtigung">{df('inspectionDate','Besichtigungsdatum')}{rf('inspectionPlace','Besichtigungsort')}{tf('condition','Allgemeiner Fahrzeugzustand')}</Section>
      <Section title="Schadensaufnahme">
        <DamageMap value={report.damageZones} photoCounts={zonePhotoCounts(report)} onOpenPhotos={id=>changeStep(3,{kind:'zone',id})} photosDisabled={findingEditorOpen} disabled={locked} onChange={damageZones=>updateReport({damageZones})}/>
        <DamageFindings key={report.id} report={report} disabled={locked} onChange={updateReport} onEditingChange={setFindingEditorOpen} onOpenPhotos={id=>changeStep(3,{kind:'finding',id})}/>
        {rf('damage','Ergänzende Schadensbeschreibung (Freitext)',{multiline:true})}{tf('oldDamage','Altschäden (unrepariert)')}{tf('priorDamage','Vorschäden / frühere Reparaturen')}{rf('notes','Feststellungen / Notizen',{multiline:true})}
      </Section><Section title="Sachverständige Beurteilung">
        <Text style={s.hint}>Eigene fachliche Feststellungen. Keine automatische Ursachenbewertung oder Reparaturlösung.</Text>
        {tf('inspectionLimits','Besichtigungsumfang / Einschränkungen')}{tf('repairNotes','Reparaturweg / weitere Prüfungen')}{tf('assessment','Fachliche Zusammenfassung')}
      </Section>
    </>}
    {step===3&&<PhotoSection title="Gutachtenfotos" reportContext={report} initialDamageTarget={photoTarget} disabled={locked} onActivity={setMediaBusy} photos={report.photos} onChange={photos=>updateReport({photos})}/>}
    {step===4&&<>
      <Section title="Werte (manuelle Eingabe, optional)">
        <Text style={s.hint}>Keine automatische Kalkulation oder Fahrzeugbewertung. Beträge aus deiner geprüften Kalkulation übernehmen.</Text>
        {rf('repairCost','Reparaturkosten netto (€)',{keyboardType:'decimal-pad'})}
        {rf('replacementValue','Wiederbeschaffungswert (€)',{keyboardType:'decimal-pad'})}
        {!!report.replacementValueSource&&<Text style={s.hint}>Quelle: {report.replacementValueSource.provider} · {report.replacementValueSource.reference} · {offerTaxLabel(report.replacementValueSource)}</Text>}
        {rf('residualValue','Restwert (€)',{keyboardType:'decimal-pad'})}
        {!!report.residualValueSource&&<Text style={s.hint}>Quelle: {report.residualValueSource.provider} · {report.residualValueSource.reference} · {offerTaxLabel(report.residualValueSource)}</Text>}
        {rf('depreciation','Wertminderung (€)',{keyboardType:'decimal-pad'})}
      </Section><Section title="Nutzungsausfall">
        <LossOfUse key={report.id} report={report} vehicle={linkedVehicle} disabled={locked} onActivity={setMediaBusy} onChange={updateReport}/>
      </Section><Section title="Abrechnungsdaten">
        <Text style={s.hint}>Nutzungsausfall ist keine Honorarposition und wird nicht in die Bürokalkulation übernommen.</Text>
        <View style={s.statRow}><View style={s.grow}><Button title="Reparaturschaden" primary={report.billingMode==='repair'} disabled={locked} onPress={()=>updateReport({billingMode:'repair',billingBasis:''})}/></View><View style={s.grow}><Button title="Totalschaden" primary={report.billingMode==='total'} disabled={locked} onPress={()=>updateReport({billingMode:'total',billingBasis:''})}/></View></View>
        {rf('billingBasis','Geprüfte abweichende Honorargrundlage (€), optional',{keyboardType:'decimal-pad'})}
        <Text style={s.hint}>Fotokosten ergeben sich aus der tatsächlichen Anzahl der Fotos. Nur tatsächlich angefallene Mengen und vereinbarte Nebenkostensätze verwenden.</Text>
        {rf('billingSecondPhotoCount','Fotos im tatsächlich ausgegebenen zweiten Fotosatz',{keyboardType:'number-pad'})}
        {rf('billingTravelKm','Tatsächlich gefahrene Kilometer',{keyboardType:'decimal-pad'})}
        {rf('billingWritingPages','Schreibseiten (tatsächlich)',{keyboardType:'number-pad'})}
        {rf('billingCopyPages','Kopien (tatsächlich)',{keyboardType:'number-pad'})}
        <Text style={s.label}>Zusatzleistungen (nur tatsächlich erbracht)</Text>
        {rf('billingAxleAlignment','Achsvermessungen · Anzahl',{keyboardType:'number-pad'})}
        {rf('billingBodyMeasurement','Karosserievermessungen · Anzahl',{keyboardType:'number-pad'})}
        {rf('billingDiagnostics','Fehlerspeicherauslesungen · Anzahl',{keyboardType:'number-pad'})}
        <Text style={s.hint}>Bereits über einen Leistungssatz abgerechnete Kosten nicht zusätzlich als Fremdleistung erfassen.</Text>
        {rf('billingExternalCost','Weitere Fremdleistungen netto (€), falls angefallen',{keyboardType:'decimal-pad'})}
        <Button title="Honorar / Büro für diesen Vorgang" disabled={locked} onPress={()=>{setOfficeReportId(report.id);setOfficeFilter('');setOfficeOrder(false);setOfficePacket(false);saveReport(isReviewed(report)&&issues.length===0?'Zur Prüfung':'Entwurf','office');}}/>
      </Section><Section title="Prüfübersicht">
        <Fact label="Auftraggeber" value={report.claimant}/>{(report.opponentDriverName||report.opponentHolderName||report.opponentPlate)&&<><Fact label="Unfallgegner – Fahrer" value={report.opponentDriverName}/><Fact label="Unfallgegner – Halter" value={report.opponentHolderName}/><Fact label="Gegnerisches Kennzeichen" value={report.opponentPlate}/></>}<Fact label="Gutachtenart" value={report.type}/><Fact label="Fahrzeug" value={linkedVehicle?vehicleName(linkedVehicle):''}/>
        <Fact label="Besichtigung" value={report.inspectionDate}/><Fact label="Markierte Schadensbereiche" value={zoneLabels(report.damageZones).join(', ')}/><Fact label="Erfasste Befunde" value={damageNarrative(report)}/><Fact label="Ergänzende Schadensbeschreibung" value={report.damage}/><Fact label="Altschäden" value={report.oldDamage}/><Fact label="Vorschäden" value={report.priorDamage}/><Fact label="Gutachtenfotos" value={String(report.photos.length)}/><Fact label="Besichtigungsumfang" value={report.inspectionLimits}/><Fact label="Reparaturweg / weitere Prüfungen" value={report.repairNotes}/><Fact label="Fachliche Zusammenfassung" value={report.assessment}/>
        {issues.length ? <><Text style={s.sectionTitle}>Pflichtangaben noch offen ({issues.length})</Text>{issues.map(checkLink)}</> : <Text style={s.success}>✓ Grundangaben zur Prüfung vorhanden</Text>}
        {!!hints.length&&<><Text style={s.sectionTitle}>Weitere Hinweise zur fachlichen Prüfung</Text>{hints.map(checkLink)}</>}
        <Text style={s.hint}>„Zur Prüfung“ kennzeichnet einen lokalen Entwurf, kein rechtsgültiges oder fertig freigegebenes Gutachten.</Text>
        <Button title="PDF-Entwurf erstellen / teilen" disabled={locked} onPress={shareDraft}/><Button title="Dokumentenpaket & Versicherungsanschreiben" disabled={locked} onPress={()=>{setOfficeReportId(report.id);setOfficeFilter('');setOfficeOrder(false);setOfficePacket(true);saveReport(isReviewed(report)&&issues.length===0?'Zur Prüfung':'Entwurf','office');}}/><Button title="Zur Prüfung speichern" primary disabled={locked||issues.length>0} onPress={()=>saveReport('Zur Prüfung')}/>
      </Section>
    </>}
    <View style={s.statRow}>{step>0&&<View style={s.grow}><Button title="‹ Vorheriger" disabled={locked} onPress={()=>changeStep(step-1)}/></View>}{step<STEPS.length-1&&<View style={s.grow}><Button title="Weiter ›" primary disabled={locked} onPress={()=>changeStep(step+1)}/></View>}</View>
  </>;
  const navigate = target=>{if(locked||saveLock.current)return; if(target==='reports'){setFilter('Alle');setQuery('')} if(target==='office'){setOfficeReportId('');setOfficeFilter('');setOfficeOrder(false);setOfficePacket(false);}setScreen(target)};
  const isList = ['home','reports','vehicles','office'].includes(screen);
  return <SafeAreaView style={s.container}><StatusBar barStyle="light-content"/><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}><View style={s.rowBetween}><Text style={s.brand}>Automotive<Text style={s.brandAccent}>Xperts</Text></Text><Text style={s.headerTag}>MOBILE</Text></View>
    {!isList&&<TouchableOpacity accessibilityRole="button" disabled={locked} onPress={back} style={s.back}><Text style={s.link}>‹ Zurück</Text></TouchableOpacity>}</View>
    <ScrollView ref={scroll} key={screen} style={s.flex} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{body}</ScrollView>
    {ready&&screen==='reportForm'&&<View style={s.footerBar}><Button primary disabled={locked} title={busy?'Speichert …':'Gutachten speichern & schließen'} onPress={()=>saveReport(isReviewed(report)&&issues.length===0?'Zur Prüfung':'Entwurf')}/></View>}
    {ready&&isList&&<View style={s.tabBar}>{[['home','Übersicht','⌂'],['reports','Gutachten','▤'],['vehicles','Fahrzeuge','▱'],['office','Büro','€']].map(([key,title,icon])=><TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{selected:screen===key,disabled:locked}} disabled={locked} style={[s.tab,screen===key&&s.tabActive]} onPress={()=>navigate(key)}><Text style={[s.tabIcon,screen===key&&s.link]}>{icon}</Text><Text style={[s.tabText,screen===key&&s.link]}>{title}</Text></TouchableOpacity>)}</View>}
  </KeyboardAvoidingView></SafeAreaView>;
}
const s = StyleSheet.create({
  checkLink:{borderBottomWidth:1,borderColor:'#344451',paddingVertical:10,gap:4,minHeight:48},
  container:{flex:1,backgroundColor:'#101318'},flex:{flex:1},grow:{flex:1},header:{paddingHorizontal:20,paddingTop:14,paddingBottom:12,borderBottomWidth:1,borderColor:'#293440'},
  brand:{color:'#F4F7FA',fontSize:24,fontWeight:'800',letterSpacing:-.7},brandAccent:{color:'#8BE0CD'},headerTag:{fontSize:10,letterSpacing:1.5,color:'#A4B5C4',fontWeight:'700'},back:{paddingVertical:12,alignSelf:'flex-start'},content:{paddingHorizontal:20,paddingVertical:20,paddingBottom:32},center:{justifyContent:'center'},welcome:{color:'#F4F7FA',fontSize:28,fontWeight:'800',marginBottom:14},sectionTitle:{color:'#F4F7FA',fontSize:18,fontWeight:'700',marginBottom:12},description:{color:'#C7CDD6',fontSize:16,lineHeight:24,marginBottom:20},
  button:{padding:15,minHeight:50,borderRadius:12,alignItems:'center',marginBottom:10,justifyContent:'center'},primary:{backgroundColor:'#8BE0CD'},secondary:{borderWidth:1,borderColor:'#3F5361',backgroundColor:'#1C252E'},disabled:{opacity:0.45},primaryText:{color:'#102B29',fontSize:16,fontWeight:'800',textAlign:'center'},buttonText:{color:'#F4F7FA',fontSize:15,fontWeight:'600',textAlign:'center'},field:{marginBottom:16},label:{color:'#BFCBD6',fontSize:14,fontWeight:'600',marginBottom:7},input:{borderWidth:1,borderColor:'#3B4B5A',borderRadius:10,padding:12,color:'#FFFFFF',fontSize:16,backgroundColor:'#121A22',minHeight:50},multiline:{minHeight:105,textAlignVertical:'top'},
  panel:{backgroundColor:'#1A222C',padding:16,borderRadius:14,marginBottom:14,borderWidth:1,borderColor:'#293744'},card:{backgroundColor:'#1A222C',padding:16,borderRadius:14,marginBottom:12,borderWidth:1,borderColor:'#293744'},cardTitle:{color:'#F4F7FA',fontSize:17,fontWeight:'700'},cardLine:{color:'#D2DEE6',fontSize:15,marginTop:8},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19,marginVertical:6},rowBetween:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},statRow:{flexDirection:'row',gap:10,marginBottom:12},stat:{flex:1,padding:16,backgroundColor:'#1A222C',borderRadius:14,borderWidth:1,borderColor:'#293744'},statValue:{fontSize:32,color:'#8BE0CD',fontWeight:'800',marginBottom:4},link:{color:'#8BE0CD',fontWeight:'700',fontSize:14},pill:{color:'#CEDAE5',fontSize:12,backgroundColor:'#303E4C',paddingHorizontal:9,paddingVertical:5,borderRadius:20,overflow:'hidden'},pillReady:{color:'#A5F5DF',backgroundColor:'#244943'},track:{height:5,borderRadius:5,backgroundColor:'#34404D',overflow:'hidden',marginVertical:9},fill:{height:5,borderRadius:5,backgroundColor:'#8BE0CD'},wrap:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:14},chip:{borderWidth:1,borderColor:'#40515F',borderRadius:10,paddingHorizontal:12,paddingVertical:10},chipActive:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},chipText:{fontSize:13,fontWeight:'600',color:'#D6E1E9'},chipActiveText:{color:'#102B29'},steps:{flexDirection:'row',gap:4,paddingVertical:12},step:{flex:1,minWidth:0,backgroundColor:'#1B2530',paddingHorizontal:1,paddingVertical:9,borderRadius:9,alignItems:'center',borderWidth:1,borderColor:'#34404D'},stepActive:{borderColor:'#8BE0CD',backgroundColor:'#263D3E'},stepNumber:{color:'#D7E2EA',backgroundColor:'#354451',width:25,height:25,borderRadius:13,textAlign:'center',lineHeight:25,fontWeight:'800',overflow:'hidden'},stepDone:{color:'#102B29',backgroundColor:'#8BE0CD'},stepText:{fontSize:10,fontWeight:'600',color:'#BCCAD7',marginTop:5,textAlign:'center'},saveStatus:{color:'#8BE0CD',fontSize:12,marginTop:1},dictation:{color:'#AAB9C8',fontSize:11,lineHeight:16,marginTop:5},stepActiveText:{color:'#97EBD7'},fact:{paddingVertical:9,borderBottomWidth:1,borderColor:'#2C3946'},factValue:{color:'#F4F7FA',fontSize:15,lineHeight:21},issue:{color:'#FFD1A1',fontSize:14,lineHeight:22,marginBottom:4},success:{color:'#8BE0CD',fontWeight:'700',marginVertical:12},footerBar:{paddingHorizontal:20,paddingTop:10,borderTopWidth:1,borderColor:'#293744',backgroundColor:'#101318'},tabBar:{flexDirection:'row',borderTopWidth:1,borderColor:'#293744',backgroundColor:'#151D25',paddingVertical:8,paddingHorizontal:10},tab:{flex:1,alignItems:'center',justifyContent:'center',minHeight:53,padding:4,borderRadius:9},tabActive:{backgroundColor:'#20332F'},tabIcon:{fontSize:22,color:'#B8C5D2',fontWeight:'600'},tabText:{fontSize:12,color:'#B8C5D2',marginTop:4,fontWeight:'600'}
});

