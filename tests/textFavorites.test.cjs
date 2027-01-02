const test=require('node:test');
const assert=require('node:assert/strict');
const f=require('../src/textFavorites');
test('favorites use separate, recognized field storage keys and reject bad storage',()=>{
 assert.notEqual(f.favoriteKey('assessment'),f.favoriteKey('coverLetter'));
 assert.throws(()=>f.favoriteKey('unknown'));assert.deepEqual(f.loadFavorites('assessment',null),[]);
 assert.throws(()=>f.loadFavorites('assessment','{}'));
 assert.throws(()=>f.loadFavorites('assessment',JSON.stringify([{id:'x',title:'T',text:'a'},{id:'x',title:'T2',text:'b'}])));
});
test('own snippets can be created, updated and removed without changing other case text',()=>{
 const a=f.saveFavorite('assessment',[],{title:'  Fiktiv  ',text:'Test A\r\nTest B'},'id1');
 assert.deepEqual(a,[{id:'id1',title:'Fiktiv',text:'Test A\nTest B'}]);
 assert.deepEqual(f.loadFavorites('assessment',JSON.stringify(a)),a);
 const b=f.saveFavorite('assessment',a,{title:'Neu',text:'Neuer Inhalt'},'id1');
 assert.equal(a[0].text,'Test A\nTest B');assert.equal(b[0].text,'Neuer Inhalt');
 assert.throws(()=>f.saveFavorite('assessment',a,{title:'fiktiv',text:'Doppelt'},'id2'));
 assert.throws(()=>f.saveFavorite('assessment',[],{title:'',text:'x'},'id1'));
 assert.throws(()=>f.saveFavorite('assessment',[],{title:'T',text:'x'.repeat(2501)},'id1'));
 assert.deepEqual(f.removeFavorite('assessment',b,'id1'),[]);
});
test('explicit custom insert preserves existing free text and avoids repeated multiline copies',()=>{
 const item={id:'a',title:'Test',text:'Zeile 1\nZeile 2'};
 const result=f.appendFavorite('coverLetter','Eigener Test ',item);
 assert.equal(result,'Eigener Test\nZeile 1\nZeile 2');
 assert.equal(f.appendFavorite('coverLetter',result,item),result);
 assert.equal(f.containsFavorite('Einleitung\r\nZeile 1\r\nZeile 2\r\nEnde',item.text),true);
 assert.equal(f.containsFavorite('Andere Zeile 1\nZeile 2',item.text),false);
});
