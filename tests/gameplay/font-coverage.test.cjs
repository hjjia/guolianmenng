const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {glyphLookup,missingGlyphs}=require('../../tools/lib/font-glyph-coverage.cjs');
test('the game font contains every shop name and the UI arithmetic/navigation symbols',()=>{
 const lookup=glyphLookup(fs.readFileSync('assets/bundles/gameplay-ui/fonts/title.ttf'));
 const catalog=JSON.parse(fs.readFileSync('assets/bundles/growth-ui/shop-catalog.json'));
 for(const row of [...catalog.categories,...catalog.products])for(const field of ['title','name','description','summary'])if(row[field])assert.deepEqual(missingGlyphs(lookup,row[field]),[],row.id+' '+field);
 assert.deepEqual(missingGlyphs(lookup,'听雨医仙 绯月灵姬 曦曜天女 夜澜巫女 ‹ › · → ∞ − ＋ × （）'),[]);
 assert.deepEqual(missingGlyphs(lookup,'← ↻ ⇄ ✓ ✦'),[]);
 assert.deepEqual(missingGlyphs(lookup,'𠮷'),['𠮷']);
});
