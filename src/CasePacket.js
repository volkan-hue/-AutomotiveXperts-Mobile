import React,{useState} from 'react';
import {Alert,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import TextSnippets from './TextSnippets';
import {reviewDetails,vehicleName} from './reportWorkflow';
import {MAX_EXTRAS,prepareCoverLetter,coverLetterDraft,coverProblem,packetCandidates,preparePacket} from './casePacket';

function Button({title,onPress,disabled,primary=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:!!disabled}} disabled={disabled} onPress={onPress} style={[s.button,primary&&s.primary,disabled&&s.disabled]}><Text style={primary?s.primaryText:s.buttonText}>{title}</Text></TouchableOpacity>;
}
function Field({label,value,onChangeText,disabled,multi=false,placeholder}){
 return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} editable={!disabled} value={value||''} onChangeText={onChangeText} multiline={multi} placeholder={placeholder} placeholderTextColor="#AAB9C8" style={[s.input,multi&&s.multi]}/></View>;
}
export default function CasePacket({reports,vehicles,ledger,initialReportId,busy,onSaveLetter,onExport}){
 const initial=reports.find(r=>r.id===initialReportId);
 const [reportId,setReportId]=useState(initial?.id||''),[letter,setLetter]=useState(()=>coverLetterDraft(ledger,initial)),[selected,setSelected]=useState([]),[query,setQuery]=useState(''),[choose,setChoose]=useState(!initial);
 const report=reports.find(r=>r.id===reportId),vehicle=vehicles.find(v=>v.id===report?.vehicleId);
 const checks=report?reviewDetails(report,vehicle):[],blocking=checks.filter(c=>c.severity==='blocking'),hints=checks.filter(c=>c.severity==='hint');
 let entries=[],entryError='';
 try{entries=packetCandidates(report,vehicle,ledger);}catch(e){entryError=String(e.message||e);}
 const letterIssue=report?coverProblem(report,letter,ledger.profile):'Vorgang auswählen.';
 let plan=null,planIssue='';
 if(report&&!entryError)try{plan=preparePacket(report,vehicle,ledger,letter,selected);}catch(e){planIssue=String(e.message||e);}
 const filtered=reports.filter(r=>[r.title,r.claimant,r.claimNumber].some(v=>String(v||'').toLocaleLowerCase('de').includes(query.trim().toLocaleLowerCase('de')))).slice(0,20);
 function selectReport(r){
  if(r.id===reportId){setChoose(false);return;}
  const apply=()=>{setReportId(r.id);setLetter(coverLetterDraft(ledger,r));setSelected([]);setChoose(false);setQuery('');};
  if(reportId)Alert.alert('Anderes Dokumentenpaket vorbereiten?','Empfänger und Anschreiben werden für die neue Akte vorbereitet oder aus ihrem gespeicherten Entwurf übernommen. Die Belegauswahl wird zurückgesetzt.',[{text:'Abbrechen',style:'cancel'},{text:'Vorgang wechseln',onPress:apply}]);else apply();
 }
 function toggle(entry){
  if(busy||entry.problem)return;
  if(selected.includes(entry.key)){setSelected(old=>old.filter(k=>k!==entry.key));return;}
  if(selected.length>=MAX_EXTRAS){Alert.alert('Zu viele Belege','Es können höchstens '+MAX_EXTRAS+' zusätzliche Testbelege hinzugefügt werden.');return;}
  const include=()=>setSelected(old=>old.includes(entry.key)?old:[...old,entry.key]);
  if(entry.signed)Alert.alert('Testunterschrift beifügen?','Der ausgewählte Testauftrag enthält die fiktive Zeichnung und zugehörigen Auftraggeberdaten. Nur bewusst zum Testpaket hinzufügen.',[{text:'Abbrechen',style:'cancel'},{text:'Beifügen',onPress:include}]);else include();
 }
 function exportPacket(){
  if(!plan||busy)return;
  Alert.alert('Testpaket zusammenstellen?','Empfänger: '+letter.recipient+'\nAkte: '+report.title+'\n\n'+plan.manifest.join('\n')+'\n\nNur fiktive Unterlagen. Anschließend wird das iOS-Teilen-Menü geöffnet; es erfolgt kein automatischer Versand.',[{text:'Abbrechen',style:'cancel'},{text:'PDF erstellen',onPress:()=>onExport(report.id,letter,[...selected])}]);
 }
 const change=(key,value)=>setLetter(old=>({...old,[key]:value}));
 return <View>
  <View style={s.panel}>
   <Text style={s.heading}>Dokumentenpaket</Text>
   <Text style={s.hint}>Ein Test-PDF aus Anschreiben, Gutachten samt vorhandenen Fotos und ausdrücklich ausgewählten gespeicherten Testbelegen. Nur fiktive Daten.</Text>
   {report&&<><Text style={s.title}>{report.title}</Text><Text style={s.hint}>{report.claimant||'Auftraggeber fehlt'} · {vehicleName(vehicle)}</Text></>}
   <Button title={choose&&report?'Vorgangsauswahl schließen':'Vorgang auswählen / wechseln'} disabled={busy} onPress={()=>setChoose(v=>!v)}/>
   {choose&&<><Field label="Vorgang suchen" value={query} disabled={busy} onChangeText={setQuery} placeholder="Aktennummer, Name, Schadennummer"/>
    {filtered.map(r=><Button key={r.id} title={[r.title,r.claimant].filter(Boolean).join(' · ')} disabled={busy} onPress={()=>selectReport(r)}/>)}
    {!filtered.length&&<Text style={s.hint}>Keine passenden gespeicherten Vorgänge.</Text>}
   </>}
  </View>
  {report&&<>
   <View style={s.panel}>
    <Text style={s.heading}>1. Anschreiben Versicherung</Text>
    <Field label="Versicherung / Empfänger" value={letter.recipient} onChangeText={v=>change('recipient',v)} disabled={busy}/>
    <Field label="Empfängeranschrift (aus Original ergänzen)" value={letter.address} multi onChangeText={v=>change('address',v)} disabled={busy}/>
    <Field label="Datum (TT.MM.JJJJ)" value={letter.date} onChangeText={v=>change('date',v)} disabled={busy}/>
    <Field label="Betreff" value={letter.subject} onChangeText={v=>change('subject',v)} disabled={busy}/>
    <Field label="Anschreiben" value={letter.text} multi onChangeText={v=>change('text',v)} disabled={busy}/>
    <TextSnippets field="coverLetter" value={letter.text} onChange={v=>change('text',v)} disabled={busy}/>
    <Text style={s.hint}>Akte, gespeicherte Schadennummer, Auftraggeber und Fahrzeug werden zusätzlich im Anschreiben aufgeführt. Die Postanschrift wird nicht geraten. Kein Versand.</Text>
    {(ledger.packetLetters||[]).some(x=>x.reportId===report.id)&&<Text style={s.hint}>Gespeicherter Anschreiben-Entwurf vorhanden. Empfänger und Text bei zwischenzeitlichen Änderungen erneut prüfen.</Text>}
    <Button title="Anschreiben als lokalen Entwurf speichern" disabled={busy} onPress={()=>onSaveLetter(report.id,letter)}/>
    <Button title="Anschreiben aus Akte neu vorbereiten" disabled={busy} onPress={()=>Alert.alert('Anschreiben neu vorbereiten?','Die sichtbaren Angaben werden aus der Akte neu vorgeschlagen; eigene Änderungen werden verworfen. Ein gespeicherter Entwurf bleibt bis zum erneuten Speichern erhalten.',[{text:'Abbrechen',style:'cancel'},{text:'Neu vorbereiten',onPress:()=>setLetter(prepareCoverLetter(report))}])}/>

    {!!letterIssue&&<Text style={s.issue}>{letterIssue}</Text>}
   </View>
   <View style={s.panel}>
    <Text style={s.heading}>2. Gutachten prüfen</Text>
    <Text style={s.title}>Gutachtenentwurf und Fotodokumentation</Text>
    <Text style={s.hint}>{report.photos?.length||0} Gutachtenfotos · {vehicle?.photos?.length||0} Fahrzeugfotos. Vorhandene Bildbearbeitungen und Beschriftungen werden übernommen.</Text>
    {blocking.length?blocking.map(c=><Text key={c.code} style={s.issue}>• {c.message}</Text>):<Text style={s.success}>Grundangaben zur Prüfung vorhanden</Text>}
    {!!hints.length&&<><Text style={s.label}>Fachliche Hinweise vor Export prüfen</Text>{hints.map(c=><Text key={c.code} style={s.hint}>• {c.message}</Text>)}</>}
   </View>
   <View style={s.panel}>
    <Text style={s.heading}>3. Zusätzliche Testbelege</Text>
    <Text style={s.hint}>Nur dieser Akte zugeordnete gespeicherte Belege. Nichts ist vorausgewählt; Empfänger und Dokumentstand prüfen. Keine ungesicherten Rechnungsentwürfe oder automatisch importierten externen Nachweise.</Text>
    {entryError?<Text style={s.issue}>{entryError}</Text>:entries.length?entries.map(e=><TouchableOpacity key={e.key} accessibilityRole="checkbox" accessibilityState={{checked:selected.includes(e.key),disabled:busy||!!e.problem}} disabled={busy||!!e.problem} onPress={()=>toggle(e)} style={[s.choice,selected.includes(e.key)&&s.checked,e.problem&&s.disabled]}>
      <Text style={s.title}>{selected.includes(e.key)?'☑':'☐'} {e.label}</Text><Text style={s.hint}>{e.recipient||'Empfänger fehlt'} · {e.date||'Datum fehlt'}</Text>{!!e.problem&&<Text style={s.issue}>{e.problem}</Text>}
    </TouchableOpacity>):<Text style={s.hint}>Keine passenden gespeicherten Zusatzbelege.</Text>}
    {selected.some(key=>!entries.some(e=>e.key===key&&!e.problem))&&<Button title="Nicht mehr verfügbare Auswahl entfernen" disabled={busy} onPress={()=>setSelected(old=>old.filter(key=>entries.some(e=>e.key===key&&!e.problem)))}/>}
   </View>
   <View style={s.panel}>
    <Text style={s.heading}>4. Inhalt vor dem Teilen</Text>
    <Text style={s.hint}>Anschreiben · Gutachten einschließlich Fotos{selected.length?' · '+selected.length+' zusätzliche Testbelege':''}</Text>
    {plan?.manifest.map((name,i)=><Text key={i} style={s.title}>• {name}</Text>)}
    {!!planIssue&&<Text style={s.issue}>{planIssue}</Text>}
    <Button primary title={busy?'PDF wird erstellt …':'Geprüftes Test-Dokumentenpaket als PDF'} disabled={busy||!plan} onPress={exportPacket}/>
    <Text style={s.hint}>Zusammenstellung wird lokal erzeugt. Es wird nichts als versandt markiert und nichts automatisch an Dritte übertragen.</Text>
   </View>
  </>}
 </View>;
}
const s=StyleSheet.create({panel:{backgroundColor:'#1A222C',padding:16,borderRadius:14,marginBottom:14,borderWidth:1,borderColor:'#293744'},heading:{color:'#F4F7FA',fontSize:18,fontWeight:'700',marginBottom:12},title:{color:'#E6EDF3',fontSize:15,fontWeight:'600',lineHeight:21,marginVertical:5},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19,marginVertical:5},issue:{color:'#FFD1A1',fontSize:13,lineHeight:19,marginVertical:5},success:{color:'#8BE0CD',fontWeight:'700',marginVertical:8},field:{marginBottom:14},label:{color:'#BFCBD6',fontSize:14,fontWeight:'600',marginBottom:7},input:{backgroundColor:'#121A22',color:'#F4F7FA',borderWidth:1,borderColor:'#40515F',borderRadius:10,minHeight:48,padding:12,fontSize:15},multi:{minHeight:110,textAlignVertical:'top'},button:{borderWidth:1,borderColor:'#40515F',backgroundColor:'#1C252E',padding:13,minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:12,marginBottom:10},primary:{backgroundColor:'#8BE0CD',borderColor:'#8BE0CD'},disabled:{opacity:.5},buttonText:{color:'#F4F7FA',fontWeight:'700',textAlign:'center'},primaryText:{color:'#102B29',fontWeight:'800',textAlign:'center'},choice:{borderWidth:1,borderColor:'#40515F',padding:12,borderRadius:10,marginBottom:10},checked:{borderColor:'#8BE0CD',backgroundColor:'#20332F'}});
