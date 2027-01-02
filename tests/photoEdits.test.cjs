const test=require('node:test');
const assert=require('node:assert/strict');
const {blankPhotoEdit,normalizePhotoEdit,hasPhotoEdit,rotatePhotoEdit,cropPhotoEdit,addPhotoMark,projectMarks,pixelCrop,setPhotoEdit,markGeometry,MAX_MARKS}=require('../src/photoEdits');
const {photoMetadata,categorizePhoto}=require('../src/photoCategories');
const {reportHtml}=require('../src/reportPdf');
const {draft}=require('../src/reportWorkflow');
const pt=(x,y)=>({x,y});
test('legacy images unchanged, non-destructive edit recipe stored with original image path and association',()=>{
 const original={id:'photo',path:'ax-photos/original.jpg',category:'damage',damageLink:{kind:'finding',id:'f'}};
 let edit=addPhotoMark(blankPhotoEdit(),'arrow',pt(.2,.2),pt(.7,.7));
 edit=rotatePhotoEdit(edit);
 const changed=setPhotoEdit([original],'photo',edit)[0];
 assert.equal(changed.path,original.path);assert.equal(changed.id,original.id);assert.deepEqual(changed.damageLink,original.damageLink);assert.equal(original.photoEdit,undefined);
 assert.deepEqual(photoMetadata(changed,original.path),changed);
 assert.deepEqual(photoMetadata(original,original.path),original);
 assert.deepEqual(setPhotoEdit([changed],'photo',blankPhotoEdit())[0],original);
 assert.deepEqual(categorizePhoto([changed],'photo','old-damage')[0].photoEdit,edit);
});
test('crop normalized to rotated image, filters outside marks, projection aligns to actual crop',()=>{
 let edit=addPhotoMark(blankPhotoEdit(),'arrow',pt(.25,.25),pt(.5,.5));
 edit=addPhotoMark(edit,'box',pt(.05,.05),pt(.15,.15));
 edit=cropPhotoEdit(edit,pt(.2,.2),pt(.8,.8));
 assert.equal(edit.marks.length,1);
 const [m]=projectMarks(edit);
 assert.ok(Math.abs(m.a.x-1/12)<1e-6);assert.ok(Math.abs(m.b.y-.5)<1e-6);
 assert.deepEqual(pixelCrop(edit,1000,800),{originX:200,originY:160,width:600,height:480});
});
test('90-degree rotation transforms crop and mark coordinates; four rotations return initial recipe',()=>{
 let edit=cropPhotoEdit(blankPhotoEdit(),pt(.1,.2),pt(.7,.9));
 edit=addPhotoMark(edit,'arrow',pt(.2,.3),pt(.5,.5));
 const rotated=rotatePhotoEdit(edit);
 assert.equal(rotated.rotation,90);assert.deepEqual(rotated.crop,{x:.1,y:.1,w:.7,h:.6});
 assert.deepEqual(rotated.marks[0].a,pt(.7,.2));
 assert.deepEqual(rotatePhotoEdit(rotatePhotoEdit(rotatePhotoEdit(rotated))),edit);
});
test('invalid crops, invalid coordinates and excessive markings are rejected or normalized',()=>{
 assert.throws(()=>cropPhotoEdit(blankPhotoEdit(),pt(.1,.1),pt(.11,.11)));
 assert.throws(()=>addPhotoMark(blankPhotoEdit(),'arrow',pt(-1,0),pt(.5,.5)));
 assert.throws(()=>addPhotoMark(blankPhotoEdit(),'box',pt(.1,.1),pt(.1,.9)));
 assert.equal(hasPhotoEdit({rotation:12,crop:{x:0,y:0,w:8,h:0},marks:[{kind:'bad',a:pt(.2,.2),b:pt(.3,.3)}]}),false);
 let edit=blankPhotoEdit();for(let i=0;i<MAX_MARKS;i++)edit=addPhotoMark(edit,'arrow',pt(.1,.1),pt(.3,.3));
 assert.throws(()=>addPhotoMark(edit,'arrow',pt(.1,.1),pt(.3,.3)),/Höchstens/);
 assert.equal(normalizePhotoEdit({...edit,marks:[...edit.marks,...edit.marks]}).marks.length,MAX_MARKS);
});
test('PDF emits positioned, bounded SVG marks over edited photo, identifies edit, preserves existing numbering and caption',()=>{
 let edit=addPhotoMark(blankPhotoEdit(),'arrow',pt(.2,.2),pt(.8,.8));
 edit=addPhotoMark(edit,'box',pt(.45,.4),pt(.6,.7));
 const html=reportHtml(draft({title:'Test'}),null,[{id:'p',source:'Gutachten',category:'damage',base64:'YWJjZA==',width:1000,height:500,marks:projectMarks(edit),edited:true}]);
 assert.match(html,/photo-layer" style="width:440pt;height:220pt"/);
 assert.match(html,/<line x1="88" y1="44" x2="352" y2="176"/);
 assert.match(html,/<polygon points="/);
 assert.match(html,/<rect x="198" y="88"/);
 assert.match(html,/Bild 1\. Gutachten – Schadensbereiche · Bearbeitete Aufnahme \(Original erhalten\)/);
 assert.match(html,/data:image\/jpeg;base64,YWJjZA==/);
 assert.equal(markGeometry(edit.marks[0],440,220).x2,352);
});
