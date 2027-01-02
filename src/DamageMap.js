import React from 'react';
import {View,Text,TouchableOpacity,StyleSheet} from 'react-native';
import Svg,{Path,Rect,Text as SvgText,G,Line} from 'react-native-svg';
import {ZONES,zoneLabels,toggleZone} from './damageZones';

export default function DamageMap({value=[],onChange,photoCounts={},onOpenPhotos,photosDisabled=false,disabled=false}) {
  const select=id=>{if(!disabled)onChange(toggleZone(value,id));};
  return <View style={s.wrap}>
    <Text style={s.hint}>Beschädigte Teile am Fahrzeug antippen. Mehrere Bereiche auswählbar. Links und rechts gelten in Fahrtrichtung.</Text>
    <View style={s.canvas}>
      <Svg width="100%" height={390} viewBox="0 0 320 500" accessibilityLabel="Fahrzeug-Draufsicht, Front oben; einzelne Zonen auswählbar">
        <SvgText x={160} y={18} fill="#BBCAD6" fontSize={13} fontWeight="700" textAnchor="middle">FRONT ↑</SvgText>
        <SvgText x={160} y={491} fill="#BBCAD6" fontSize={13} fontWeight="700" textAnchor="middle">HECK</SvgText>
        <SvgText x={16} y={254} fill="#A9BBC8" fontSize={12} textAnchor="middle" rotation={-90} originX={16} originY={254}>LINKS</SvgText>
        <SvgText x={304} y={254} fill="#A9BBC8" fontSize={12} textAnchor="middle" rotation={90} originX={304} originY={254}>RECHTS</SvgText>
        {[{x:48,y:98},{x:254,y:98},{x:48,y:362},{x:254,y:362}].map((p,i)=><Rect key={i} x={p.x} y={p.y} width={18} height={59} rx={6} fill="#0B1017" stroke="#708291" strokeWidth={2}/>)}
        <Path d="M86 43 Q160 17 234 43 L249 80 L259 141 L259 328 L248 425 L234 455 Q160 481 86 455 L72 425 L61 328 L61 141 L71 80 Z" fill="#23313E" stroke="#B6C7D3" strokeWidth={2.2}/>
        <Rect x={47} y={179} width={19} height={17} rx={5} fill="#475D6B" stroke="#B6C7D3"/>
        <Rect x={254} y={179} width={19} height={17} rx={5} fill="#475D6B" stroke="#B6C7D3"/>
        {ZONES.map(z=>{const selected=value.includes(z.id); const glass=z.id.includes('window')||z.id==='windshield';return <G key={z.id} onPress={disabled?undefined:()=>select(z.id)} accessibilityRole="button" accessibilityLabel={z.label} accessibilityState={{selected,disabled}}>
          <Path d={z.d} fill={selected?'#ECA65D':glass?'#38576A':'#4B6170'} stroke={selected?'#FFDEAD':'#A6B7C4'} strokeWidth={selected?2.8:1.3}/>
          <SvgText x={z.x} y={z.y+4} pointerEvents="none" textAnchor="middle" fill={selected?'#20150B':'#F2F7FC'} fontSize={z.short.length>8?10:11} fontWeight="700">{z.short}</SvgText>
        </G>})}
      </Svg>
    </View>
    <Text style={s.selected}>{zoneLabels(value).length?zoneLabels(value).length+' Schadensbereiche ausgewählt':'Noch kein Bereich ausgewählt'}</Text>
    {!!onOpenPhotos&&ZONES.filter(z=>value.includes(z.id)).map(z=><TouchableOpacity key={'photos-'+z.id} accessibilityRole="button" disabled={disabled||photosDisabled} style={[s.photoRow,(disabled||photosDisabled)&&{opacity:.5}]} onPress={()=>onOpenPhotos(z.id)}>
      <Text style={s.photoLabel}>{z.label}</Text><Text style={s.photoAction}>{(photoCounts[z.id]||0)+' Foto(s) · Fotos ›'}</Text>
    </TouchableOpacity>)}
    <View style={s.chips}>{ZONES.map(z=>{const selected=value.includes(z.id);return <TouchableOpacity key={z.id} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{checked:selected,disabled}} onPress={()=>select(z.id)} style={[s.chip,selected&&s.active]}><Text style={[s.chipText,selected&&s.activeText]}>{selected?'✓ ':''}{z.label}</Text></TouchableOpacity>})}</View>
  </View>;
}
const s=StyleSheet.create({photoRow:{borderWidth:1,borderColor:'#435767',borderRadius:8,padding:10,minHeight:44,gap:4},photoLabel:{color:'#F4F7FA',fontSize:14,fontWeight:'600'},photoAction:{color:'#8BE0CD',fontSize:13},wrap:{gap:10,marginBottom:12},hint:{color:'#AAB9C8',fontSize:13,lineHeight:19},canvas:{backgroundColor:'#101820',borderRadius:12,borderWidth:1,borderColor:'#324555',paddingVertical:12},selected:{color:'#F4F7FA',fontSize:15,fontWeight:'700'},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{borderWidth:1,borderColor:'#435767',borderRadius:8,padding:9,minHeight:38,justifyContent:'center'},active:{backgroundColor:'#ECA65D',borderColor:'#FFDEAD'},chipText:{color:'#C8D6E0',fontSize:12},activeText:{color:'#20150B',fontWeight:'700'}});
