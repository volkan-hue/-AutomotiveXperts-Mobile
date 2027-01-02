// Non-destructive recipe: positions are normalized on the rotated original.
// The untouched local photo remains the source for every edit and export.
const MAX_MARKS=20;
const round=n=>Math.round(n*1e6)/1e6;
const unit=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1;
const blankCrop=()=>({x:0,y:0,w:1,h:1});
const blankPhotoEdit=()=>({rotation:0,crop:blankCrop(),marks:[]});
function point(p){return p&&unit(p.x)&&unit(p.y)?{x:round(p.x),y:round(p.y)}:null;}
function cropValid(c){return c&&[c.x,c.y,c.w,c.h].every(unit)&&c.w>=.1&&c.h>=.1&&c.x+c.w<=1.000001&&c.y+c.h<=1.000001;}
function inCrop(p,c){return p.x>=c.x-1e-6&&p.x<=c.x+c.w+1e-6&&p.y>=c.y-1e-6&&p.y<=c.y+c.h+1e-6;}
function normalizePhotoEdit(raw){
 const crop=cropValid(raw?.crop)?Object.fromEntries(['x','y','w','h'].map(k=>[k,round(raw.crop[k])])):blankCrop();
 const rotation=[0,90,180,270].includes(raw?.rotation)?raw.rotation:0;
 const marks=(Array.isArray(raw?.marks)?raw.marks:[]).slice(0,MAX_MARKS).flatMap(m=>{
  const a=point(m?.a),b=point(m?.b);
  return ['arrow','box'].includes(m?.kind)&&a&&b&&inCrop(a,crop)&&inCrop(b,crop)&&Math.hypot(a.x-b.x,a.y-b.y)>=.02?[{kind:m.kind,a,b}]:[];
 });
 return {rotation,crop,marks};
}
const hasPhotoEdit=raw=>{
 const e=normalizePhotoEdit(raw),c=e.crop;
 return !!(e.rotation||e.marks.length||c.x||c.y||c.w!==1||c.h!==1);
};
function rotatePhotoEdit(raw){
 const e=normalizePhotoEdit(raw),c=e.crop,rotate=p=>({x:round(1-p.y),y:p.x});
 return normalizePhotoEdit({rotation:(e.rotation+90)%360,crop:{x:round(1-c.y-c.h),y:c.x,w:c.h,h:c.w},marks:e.marks.map(m=>({...m,a:rotate(m.a),b:rotate(m.b)}))});
}
function cropPhotoEdit(raw,a,b){
 a=point(a);b=point(b);if(!a||!b)throw Error('Bitte zwei gültige Punkte wählen.');
 const crop={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:round(Math.abs(a.x-b.x)),h:round(Math.abs(a.y-b.y))};
 if(!cropValid(crop))throw Error('Ausschnitt zu klein. Bitte einen größeren Bereich wählen.');
 return normalizePhotoEdit({...normalizePhotoEdit(raw),crop});
}
function addPhotoMark(raw,kind,a,b){
 const e=normalizePhotoEdit(raw);a=point(a);b=point(b);
 if(e.marks.length>=MAX_MARKS)throw Error('Höchstens '+MAX_MARKS+' Markierungen pro Bild.');
 if(!['arrow','box'].includes(kind)||!a||!b||!inCrop(a,e.crop)||!inCrop(b,e.crop)||Math.hypot(a.x-b.x,a.y-b.y)<.02)throw Error('Bitte zwei unterschiedliche Punkte innerhalb des Bildausschnitts wählen.');
 if(kind==='box'&&(Math.abs(a.x-b.x)<.015||Math.abs(a.y-b.y)<.015))throw Error('Bitte zwei gegenüberliegende Ecken wählen.');
 return {...e,marks:[...e.marks,{kind,a,b}]};
}
function projectMarks(raw){
 const e=normalizePhotoEdit(raw),c=e.crop;
 const project=p=>({x:Math.max(0,Math.min(1,(p.x-c.x)/c.w)),y:Math.max(0,Math.min(1,(p.y-c.y)/c.h))});
 return e.marks.map(m=>({...m,a:project(m.a),b:project(m.b)}));
}
function pixelCrop(raw,width,height){
 const c=normalizePhotoEdit(raw).crop;
 if(!(Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0))throw Error('Bildgröße fehlt.');
 const originX=Math.min(width-1,Math.floor(c.x*width)),originY=Math.min(height-1,Math.floor(c.y*height));
 const right=Math.min(width,Math.max(originX+1,Math.round((c.x+c.w)*width))),bottom=Math.min(height,Math.max(originY+1,Math.round((c.y+c.h)*height)));
 return {originX,originY,width:right-originX,height:bottom-originY};
}
function setPhotoEdit(photos,id,raw){
 if(photos.filter(p=>p.id===id).length!==1)throw Error('Foto nicht eindeutig vorhanden.');
 const edit=normalizePhotoEdit(raw);
 return photos.map(p=>{if(p.id!==id)return p;const {photoEdit,...rest}=p;return hasPhotoEdit(edit)?{...rest,photoEdit:edit}:rest;});
}
// Shared physical geometry for screen and PDF. Arrowheads retain shape on
// differently oriented photos; marks are deliberately identifying aids only.
function markGeometry(m,w,h){
 const ax=m.a.x*w,ay=m.a.y*h,bx=m.b.x*w,by=m.b.y*h;
 if(m.kind==='box')return {kind:'box',x:Math.min(ax,bx),y:Math.min(ay,by),width:Math.abs(bx-ax),height:Math.abs(by-ay)};
 const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy)||1;
 const size=Math.min(13,Math.max(3,Math.min(w,h)*.034),len*.45),ux=dx/len,uy=dy/len;
 return {kind:'arrow',x1:ax,y1:ay,x2:bx,y2:by,points:[bx,by,bx-size*ux+size*.55*uy,by-size*uy-size*.55*ux,bx-size*ux-size*.55*uy,by-size*uy+size*.55*ux].join(' ')};
}
module.exports={MAX_MARKS,blankPhotoEdit,normalizePhotoEdit,hasPhotoEdit,rotatePhotoEdit,cropPhotoEdit,addPhotoMark,projectMarks,pixelCrop,setPhotoEdit,markGeometry};
