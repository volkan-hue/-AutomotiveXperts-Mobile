import React,{useState} from 'react';
import {Modal,Platform,Pressable,SafeAreaView,StyleSheet,Text,TextInput,View} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {parseGermanDate,formatGermanDate} from './reportDates';
export default function CalendarField({label,value,onChangeText,disabled}) {
  const [visible,setVisible]=useState(false),[selected,setSelected]=useState(new Date());
  const open=()=>{setSelected(parseGermanDate(value)||new Date());setVisible(true);};
  const confirm=()=>{onChangeText(formatGermanDate(selected));setVisible(false);};
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <View style={s.row}>
      <TextInput value={String(value??'')} editable={!disabled} accessibilityLabel={label} onChangeText={onChangeText} placeholder="TT.MM.JJJJ" placeholderTextColor="#818B9B" style={s.input}/>
      <Pressable disabled={disabled} accessibilityRole="button" onPress={open} style={s.calendar}><Text style={s.calendarText}>Kalender</Text></Pressable>
    </View>
    {!!value&&!parseGermanDate(value)&&<Text style={s.warn}>Bitte gültiges Datum eingeben.</Text>}
    {visible&&Platform.OS==='android'&&<DateTimePicker value={selected} mode="date" onChange={(event,date)=>{setVisible(false);if(event.type==='set'&&date)onChangeText(formatGermanDate(date));}}/>}
    {Platform.OS==='ios'&&<Modal visible={visible} transparent animationType="fade" onRequestClose={()=>setVisible(false)}>
      <View style={s.backdrop}><SafeAreaView style={s.dialog}>
        <Text style={s.heading}>{label}</Text>
        <DateTimePicker value={selected} mode="date" display="inline" locale="de-DE" themeVariant="dark" accentColor="#8BE0CD" onChange={(event,date)=>{if(date)setSelected(date);}}/>
        <Pressable style={s.done} onPress={confirm}><Text style={s.doneText}>Datum übernehmen</Text></Pressable>
        <Pressable style={s.cancel} onPress={()=>setVisible(false)}><Text style={s.calendarText}>Abbrechen</Text></Pressable>
      </SafeAreaView></View>
    </Modal>}
  </View>;
}
const s=StyleSheet.create({field:{marginBottom:16},label:{color:'#BFCBD6',fontSize:14,fontWeight:'600',marginBottom:7},row:{flexDirection:'row',gap:8},input:{flex:1,borderWidth:1,borderColor:'#3B4B5A',borderRadius:10,padding:12,color:'#fff',fontSize:16,backgroundColor:'#121A22',minHeight:50},calendar:{justifyContent:'center',paddingHorizontal:9,borderRadius:10,borderWidth:1,borderColor:'#47606D'},calendarText:{color:'#8BE0CD',fontWeight:'700'},warn:{color:'#FFD1A1',fontSize:12,marginTop:4},backdrop:{flex:1,backgroundColor:'#000a',justifyContent:'center',padding:12},dialog:{backgroundColor:'#1A222C',borderRadius:18,padding:12},heading:{color:'#F4F7FA',fontWeight:'700',fontSize:18,margin:12},done:{backgroundColor:'#8BE0CD',borderRadius:10,padding:14,margin:10,alignItems:'center'},doneText:{color:'#102B29',fontWeight:'800'},cancel:{padding:14,alignItems:'center'}});
