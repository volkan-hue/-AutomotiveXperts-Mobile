// A generic, original vehicle silhouette; directions refer to driving direction.
const ZONES = [
  { id:'front-bumper', label:'Stoßfänger vorne', short:'Stoßfänger', d:'M86 46 Q160 23 234 46 L244 75 H76 Z', x:160,y:59 },
  { id:'hood', label:'Motorhaube', short:'Haube', d:'M108 80 H212 L207 152 H113 Z', x:160,y:115 },
  { id:'fender-fl', label:'Kotflügel vorne links', short:'VL', d:'M76 80 H103 L108 152 L76 170 L66 141 Z', x:86,y:118 },
  { id:'fender-fr', label:'Kotflügel vorne rechts', short:'VR', d:'M217 80 H244 L254 141 L244 170 L212 152 Z', x:234,y:118 },
  { id:'windshield', label:'Frontscheibe', short:'Scheibe', d:'M113 157 H207 L220 193 H100 Z', x:160,y:176 },
  { id:'door-fl', label:'Tür vorne links', short:'Tür VL', d:'M76 175 L96 199 L97 269 H65 L65 203 Z', x:79,y:232 },
  { id:'door-fr', label:'Tür vorne rechts', short:'Tür VR', d:'M244 175 L224 199 L223 269 H255 V203 Z', x:241,y:232 },
  { id:'roof', label:'Dach', short:'Dach', d:'M102 199 H218 V326 H102 Z', x:160,y:263 },
  { id:'door-rl', label:'Tür hinten links', short:'Tür HL', d:'M65 274 H97 L99 329 L76 351 L65 326 Z', x:80,y:307 },
  { id:'door-rr', label:'Tür hinten rechts', short:'Tür HR', d:'M255 274 H223 L221 329 L244 351 L255 326 Z', x:240,y:307 },
  { id:'rear-window', label:'Heckscheibe', short:'Scheibe', d:'M102 331 H218 L207 366 H113 Z', x:160,y:349 },
  { id:'quarter-rl', label:'Seitenteil hinten links', short:'HL', d:'M76 356 L108 374 L103 423 H76 L66 398 Z', x:85,y:393 },
  { id:'quarter-rr', label:'Seitenteil hinten rechts', short:'HR', d:'M244 356 L212 374 L217 423 H244 L254 398 Z', x:235,y:393 },
  { id:'trunk', label:'Heckklappe / Kofferraum', short:'Heckklappe', d:'M113 371 H207 L212 423 H108 Z', x:160,y:397 },
  { id:'rear-bumper', label:'Stoßfänger hinten', short:'Stoßfänger', d:'M76 428 H244 L234 451 Q160 474 86 451 Z', x:160,y:445 },
];
const zoneLabels = ids => ZONES.filter(z=>Array.isArray(ids)&&ids.includes(z.id)).map(z=>z.label);
function toggleZone(ids,id) {
  const current=Array.isArray(ids)?ids:[];
  if (!ZONES.some(z=>z.id===id)) return [...current];
  return current.includes(id)?current.filter(x=>x!==id):[...current,id];
}
module.exports={ZONES,zoneLabels,toggleZone};
