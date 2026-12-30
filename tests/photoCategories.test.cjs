const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PHOTO_CATEGORIES,categoryLabel,photoMetadata,categorizePhoto,countCategory}=require('../src/photoCategories');

test('all eleven requested views exist, with distinct categories',()=>{
  const expected=['Frontansicht Mitte','Frontansicht links','Frontansicht rechts','Heckansicht Mitte','Heckansicht links','Heckansicht rechts','Fahrgestellnummer (FIN)','Kilometerstand','Schadensbereiche','Altschaden','Vorschaden'];
  assert.deepEqual(PHOTO_CATEGORIES.filter(c=>c.id!=='other').map(c=>c.label),expected);
  assert.equal(new Set(PHOTO_CATEGORIES.map(c=>c.id)).size,PHOTO_CATEGORIES.length);
});
test('photo save metadata retains category for both newly stored and existing attachments',()=>{
  assert.deepEqual(photoMetadata({id:'a',category:'front-left',uri:'file://temporary.jpg'},'ax-photos/new.jpg'),{id:'a',path:'ax-photos/new.jpg',category:'front-left'});
  assert.deepEqual(photoMetadata({id:'b',category:'old-damage',path:'ax-photos/old.jpg'},'ax-photos/old.jpg'),{id:'b',path:'ax-photos/old.jpg',category:'old-damage'});
});
test('legacy attachments survive without inventing a category',()=>{
  const legacy={id:'a',path:'ax-photos/old.jpg'};
  assert.deepEqual(photoMetadata(legacy,legacy.path),legacy);
  assert.equal(categoryLabel(legacy.category),'Nicht zugeordnet');
  assert.equal(categoryLabel('unknown'),'Nicht zugeordnet');
  assert.deepEqual(photoMetadata({...legacy,category:'future-label'},legacy.path),{...legacy,category:'future-label'});
});
test('relabel keeps photo id and path and leaves other photos unchanged',()=>{
  const photos=[{id:'a',path:'ax-photos/old.jpg'},{id:'b',category:'damage',uri:'file://new.jpg'}];
  assert.deepEqual(categorizePhoto(photos,'a','prior-damage'),[{...photos[0],category:'prior-damage'},photos[1]]);
  assert.equal(photos[0].category,undefined);
  assert.throws(()=>categorizePhoto(photos,'a','made-up'));
});
test('multiple photos per view and separate old/prior damage labels',()=>{
  const photos=[{category:'damage'},{category:'damage'},{category:'old-damage'},{category:'prior-damage'},{}];
  assert.equal(countCategory(photos,'damage'),2);
  assert.equal(countCategory(photos,'old-damage'),1);
  assert.equal(countCategory(photos,'prior-damage'),1);
  assert.equal(countCategory(photos,'mileage'),0);
});
