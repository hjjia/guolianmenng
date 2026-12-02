const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('all three garden albums resolve to native sprite assets and reuse their loaded frames',async()=>{
 const version=require('../../package.json').creator.version;
 const candidates=[process.env.COCOS_TYPESCRIPT_PATH&&path.resolve(process.env.COCOS_TYPESCRIPT_PATH,'../..'),path.resolve('node_modules/typescript'),`/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript`].filter(Boolean);
 const ts=require(candidates.find(p=>fs.existsSync(path.join(p,'lib/typescript.js'))));
 const source=ts.transpileModule(fs.readFileSync('assets/scripts/ui/gameplay/GrowthAssets.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}}).outputText;
 const calls=[],frame={addRef(){return this;}},exports={};
 new Function('require','exports',source)(name=>name==='cc'?{Director:{EVENT_AFTER_DRAW:'draw'}}:name==='./AssetBundleLoader'?{loadAssetBundle:async bundle=>({load(asset,_type,done){calls.push({bundle,asset});done(null,frame);}})}:{COLLECTION_AVATARS:[],REGIONAL_MATERIALS:[]},exports);
 const bundle = 'growth-portraits';
 for (const world of ['fruit', 'pet', 'ocean']) {
  const images = fs.readdirSync('assets/bundles/'+bundle+'/album/'+world).filter(name => name.endsWith('.webp'));
  assert.equal(images.length,32);
  for (const image of images) {
   const species = world+'/'+path.basename(image,'.webp'), id = 'species:'+species, before = calls.length;
   assert.equal(await exports.growthSprite(id),frame);
   assert.deepEqual(calls.at(-1),{bundle,asset:'album/'+species+'/spriteFrame'});
   assert.equal(await exports.growthSprite(id),frame);
   assert.equal(calls.length,before+1);
  }
 }
});
