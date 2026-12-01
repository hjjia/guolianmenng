const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('garden inventory art resolves to actual native sprite assets and shares the load cache',async()=>{
 const version=require('../../package.json').creator.version;
 const candidates=[process.env.COCOS_TYPESCRIPT_PATH&&path.resolve(process.env.COCOS_TYPESCRIPT_PATH,'../..'),path.resolve('node_modules/typescript'),`/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript`].filter(Boolean);
 const ts=require(candidates.find(p=>fs.existsSync(path.join(p,'lib/typescript.js'))));
 const source=ts.transpileModule(fs.readFileSync('assets/scripts/ui/gameplay/GrowthAssets.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}}).outputText;
 const calls=[],frame={addRef(){return this;}},exports={},catalog=JSON.parse(fs.readFileSync('assets/bundles/growth-ui/catalog.json')).assets;
 new Function('require','exports',source)(name=>name==='cc'?{Director:{EVENT_AFTER_DRAW:'draw'}}:name==='./AssetBundleLoader'?{loadAssetBundle:async bundle=>({load(asset,_type,done){calls.push({bundle,asset});done(null,frame);}})}:{COLLECTION_AVATARS:[],REGIONAL_MATERIALS:[]},exports);
 for(const id of ['GF-seeds','GF-bloom',...['moon','daisy','bell','orchid','peony','lotus'].map(crop=>'UN-seed-'+crop)]){const row=catalog.find(x=>x.id===id);assert.equal(await exports.growthSprite(id),frame);assert.deepEqual(calls.at(-1),{bundle:row.bundle,asset:row.path+'/spriteFrame'});assert.ok(fs.existsSync('assets/bundles/'+row.bundle+'/'+row.path+'.webp'));}
 const count=calls.length;await exports.growthSprite('GF-bloom');assert.equal(calls.length,count);
});
