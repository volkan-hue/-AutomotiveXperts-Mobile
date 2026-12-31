import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {PhotoSection} from './MediaFeatures';
import {REPORT_TYPES,STEPS,FIELDS,MONEY_KEYS,feeTotals,numericIssues,stepChecks,reviewIssues} from './reportWorkflow';

const formatMoney = cents => (cents/100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
function Choice({label,active,disabled,onPress}) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{selected:active,disabled}} disabled={disabled} onPress={onPress} style={[s.choice,active&&s.choiceActive,disabled&&s.dim]}><Text style={[s.choiceText,active&&s.choiceTextActive]}>{label}</Text></TouchableOpacity>;
}
function Notice({children}) {return <Text style={s.notice}>{children}</Text>;}
function Value({label,value,large}) {return <View style={s.valueRow}><Text style={s.valueLabel}>{label}</Text><Text style={[s.valueText,large&&s.total]}>{value}</Text></View>;}

export default function ReportWorkspace({report,vehicles,step,onStep,onChange,onReview,onVehicle,Field,Button,locked,onActivity,vehicleName}) {
  const vehicle=vehicles.find(v=>v.id===report.vehicleId);
  const checks=stepChecks(report,vehicle);
  const done=Object.values(checks).filter(Boolean).length;
  const issues=reviewIssues(report,vehicle);
  const section=STEPS.find(x=>x.id===step);
  const position=STEPS.findIndex(x=>x.id===step);
  const totals=feeTotals(report);
  const change=(key,val)=>onChange({[key]:val});
  const fields=(key)=>FIELDS[key].map(([name,label,multiline])=><Field key={name} label={label} value={report[name]} disabled={locked} multiline={multiline} keyboardType={MONEY_KEYS.includes(name)||name==='vatRate'?'decimal-pad':name==='repairDays'?'number-pad':name==='clientPhone'?'phone-pad':name==='clientEmail'?'email-address':undefined} autoCapitalize={name==='clientEmail'?'none':'sentences'} onChangeText={value=>change(name,value)}/>);
  const stepButton=(id)=>onStep(id);
  return <>
    <View style={s.heading}>
      <Text style={s.kicker}>{report.type || 'Gutachtenart wählen'}</Text>
      <Text accessibilityRole="header" style={s.headingTitle}>{report.title.trim() || 'Neues Gutachten'}</Text>
      <View style={s.row}><Text style={s.muted}>{report.status}</Text><Text style={s.muted}>{done} / 6 Bereiche erfasst</Text></View>
      <View style={s.track}><View style={[s.fill,{width:(done/6*100)+'%'}]}/></View>
    </View>
    {step==='overview' ? <>
      <Text style={s.sectionTitle}>Arbeitsbereiche</Text>
      {STEPS.map((item,index)=><TouchableOpacity accessibilityRole="button" accessibilityLabel={item.title+', '+(item.id==='review'?(issues.length?'Prüfung offen':'Prüfung möglich'):checks[item.id]?'erfasst':'offen')} disabled={locked} onPress={()=>stepButton(item.id)} key={item.id} style={s.stepCard}>
        <View style={[s.stepNumber,checks[item.id]&&s.stepDone]}><Text style={[s.stepNumberText,checks[item.id]&&s.stepDoneText]}>{checks[item.id]?'✓':String(index+1)}</Text></View>
        <View style={s.stepText}><Text style={s.stepTitle}>{item.title}</Text><Text style={s.muted}>{item.hint}</Text></View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>)}
      <Notice>Die Bereichsanzeige hilft bei der Erfassung. Sie ersetzt nicht die fachliche Prüfung des Gutachtens.</Notice>
    </> : <>
      <TouchableOpacity accessibilityRole="button" onPress={()=>onStep('overview')} disabled={locked} style={s.overviewLink}><Text style={s.link}>‹ Alle Arbeitsbereiche</Text></TouchableOpacity>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} keyboardShouldPersistTaps="handled">
        {STEPS.map((item,index)=><Choice key={item.id} label={String(index+1)+'. '+item.title} active={step===item.id} disabled={locked} onPress={()=>stepButton(item.id)}/>)}
      </ScrollView>
      <Text accessibilityRole="header" style={s.sectionTitle}>{section?.title}</Text>
      {step==='case' && <>
        <Text style={s.label}>Gutachtenart</Text>
        <View style={s.choices}>{REPORT_TYPES.map(type=><Choice key={type} label={type} active={report.type===type} disabled={locked} onPress={()=>change('type',type)}/>)}</View>
        {fields('case')}
        <Notice>Datum im Format TT.MM.JJJJ eingeben.</Notice>
      </>}
      {step==='contacts' && fields('contacts')}
      {step==='vehicle' && <>
        <View style={s.panel}>
          <Text style={s.label}>Zugeordnetes Fahrzeug</Text>
          <Text style={s.title}>{vehicle ? vehicleName(vehicle) : 'Noch kein Fahrzeug'}</Text>
          {vehicle&&<><Text style={s.muted}>FIN: {vehicle.vin||'–'} · KM: {vehicle.mileage||'–'}</Text><Button title="Fahrzeugdaten bearbeiten" disabled={locked} onPress={()=>onVehicle(vehicle)}/></>}
          <Button primary title="Fahrzeug erfassen / Fahrzeugschein scannen" disabled={locked} onPress={()=>onVehicle(null)}/>
          {!!vehicles.length && <><Text style={s.label}>Vorhandenes Fahrzeug zuordnen</Text>{vehicles.map(v=><Choice key={v.id} label={vehicleName(v)} active={v.id===report.vehicleId} disabled={locked} onPress={()=>change('vehicleId',v.id)}/>)}</>}
          {!!report.vehicleId&&<Button title="Zuordnung entfernen" disabled={locked} onPress={()=>change('vehicleId','')}/>}
        </View>
        {fields('vehicle')}
      </>}
      {step==='evidence' && <>{fields('evidence')}<PhotoSection title="Fotodokumentation" photos={report.photos} disabled={locked} onActivity={onActivity} onChange={photos=>change('photos',photos)}/></>}
      {step==='values' && <>
        <Notice>Werte aus deiner Kalkulation eingeben. Keine automatische DAT-, AUDATEX- oder Fahrzeugwertabfrage. Dezimalzahlen ohne Tausendertrennzeichen (z. B. 1250,50).</Notice>
        {fields('values')}
      </>}
      {step==='fee' && <>
        <Notice>Manuelle Honorarkalkulation. Umsatzsteuersatz selbst prüfen und ggf. anpassen. Leere Kostenpositionen zählen nur für die Vorschau als 0.</Notice>
        {fields('fee')}
        <View style={s.panel}><Text style={s.title}>Honorarvorschau</Text>
          {totals?<><Value label="Netto" value={formatMoney(totals.net)}/><Value label="Umsatzsteuer" value={formatMoney(totals.vat)}/><Value label="Brutto" value={formatMoney(totals.gross)} large/></>:<Notice>Mindestens eine gültige Kostenposition und einen Steuersatz eingeben.</Notice>}
        </View>
      </>}
      {step==='review' && <>
        <View style={s.panel}>
          <Text style={s.title}>Vorgang im Überblick</Text>
          <Value label="Aktenzeichen" value={report.title||'–'}/>
          <Value label="Gutachtenart" value={report.type||'–'}/>
          <Value label="Auftraggeber" value={report.client||'–'}/>
          <Value label="Fahrzeug" value={vehicle?vehicleName(vehicle):'–'}/>
          <Value label="Fotodokumentation" value={report.photos.length+' Fotos'}/>
          <Value label="Honorar brutto" value={totals?formatMoney(totals.gross):'–'}/>
        </View>
        <View style={s.panel}>
          <Text style={s.title}>{issues.length?'Noch zu ergänzen':'Basisdaten erfasst'}</Text>
          {issues.map((issue,index)=><Text key={index} style={s.warning}>• {issue}</Text>)}
          {!issues.length&&<Text style={s.ok}>✓ Keine offenen Pflichtbereiche dieser Erfassungsprüfung.</Text>}
          <Notice>Dies ist keine fachliche Freigabe und kein fertiges PDF-Gutachten. Fotos, Honorar, Angaben und Kalkulation weiterhin prüfen.</Notice>
          <Button primary title="Als zur Prüfung speichern" disabled={locked||issues.length>0} onPress={onReview}/>
        </View>
      </>}
      {numericIssues(report).length>0 && ['values','fee','review'].includes(step)&&<Text style={s.warning}>Zahlenformat prüfen: {numericIssues(report).join(', ')}</Text>}
      <View style={s.stepNav}>{position>0&&<View style={s.navButton}><Button title="‹ Vorheriger Bereich" disabled={locked} onPress={()=>onStep(STEPS[position-1].id)}/></View>}{position<STEPS.length-1&&<View style={s.navButton}><Button primary title="Weiter ›" disabled={locked} onPress={()=>onStep(STEPS[position+1].id)}/></View>}</View>
    </>}
  </>;
}

const s=StyleSheet.create({
  heading:{padding:17,borderRadius:18,backgroundColor:'#192B31',borderColor:'#34545B',borderWidth:1,marginBottom:20},
  kicker:{color:'#95DAD0',fontSize:12,fontWeight:'700',marginBottom:8},headingTitle:{color:'#fff',fontSize:24,fontWeight:'800',marginBottom:12},
  row:{flexDirection:'row',justifyContent:'space-between',gap:10,flexWrap:'wrap'},muted:{color:'#ADBAC7',fontSize:13,lineHeight:19},
  track:{backgroundColor:'#36535B',height:6,borderRadius:8,marginTop:10,overflow:'hidden'},fill:{backgroundColor:'#68C6B0',height:6,borderRadius:8},
  sectionTitle:{color:'#fff',fontSize:23,fontWeight:'700',marginBottom:16},title:{color:'#fff',fontSize:17,fontWeight:'700',marginBottom:9},
  stepCard:{backgroundColor:'#1A2028',borderWidth:1,borderColor:'#34404D',flexDirection:'row',alignItems:'center',gap:12,padding:14,borderRadius:13,minHeight:72,marginBottom:9},
  stepNumber:{backgroundColor:'#2C3945',width:34,height:34,borderRadius:11,alignItems:'center',justifyContent:'center'},stepNumberText:{fontSize:15,fontWeight:'800',color:'#D2DFE8'},stepDone:{backgroundColor:'#68C6B0'},stepDoneText:{color:'#0C3028'},stepText:{flex:1},stepTitle:{fontSize:16,fontWeight:'700',color:'#fff',marginBottom:2},arrow:{fontSize:24,color:'#B6CBD4'},
  overviewLink:{alignSelf:'flex-start',paddingVertical:12,marginBottom:6},link:{color:'#95DAD0',fontSize:15,fontWeight:'700'},rail:{gap:8,paddingBottom:16},choices:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:18},
  choice:{borderColor:'#475666',borderWidth:1,borderRadius:10,paddingHorizontal:12,paddingVertical:12,minHeight:44,justifyContent:'center'},choiceActive:{backgroundColor:'#68C6B0',borderColor:'#68C6B0'},choiceText:{color:'#E6EDF3',fontSize:13,fontWeight:'600'},choiceTextActive:{color:'#102B24'},dim:{opacity:.5},
  label:{color:'#BBCAD6',fontSize:14,fontWeight:'600',marginBottom:10},panel:{padding:16,borderRadius:14,backgroundColor:'#1A2028',gap:9,marginBottom:18,borderWidth:1,borderColor:'#34404D'},notice:{color:'#AEBCC9',fontSize:13,lineHeight:20,marginBottom:12},
  valueRow:{flexDirection:'row',justifyContent:'space-between',gap:10,borderBottomWidth:1,borderBottomColor:'#34404D',paddingBottom:10},valueLabel:{flex:1,color:'#B7C7D3',fontSize:14},valueText:{flex:1,textAlign:'right',fontSize:14,color:'#fff',fontWeight:'600'},total:{fontSize:20,color:'#95DAD0'},warning:{fontSize:14,lineHeight:21,color:'#FFC195',marginBottom:8},ok:{fontSize:14,lineHeight:21,color:'#95DAD0'},stepNav:{flexDirection:'row',gap:10,marginTop:8},navButton:{flex:1},
});
