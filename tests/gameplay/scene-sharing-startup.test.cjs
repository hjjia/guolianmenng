/** Execute the real scene entry without a local share-art bundle. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const version=require('../../package.json').creator.version;
const candidates=[process.env.COCOS_TYPESCRIPT_PATH&&path.resolve(process.env.COCOS_TYPESCRIPT_PATH,'../..'),path.join(__dirname,'../../node_modules/typescript'),
 `/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript`].filter(Boolean);
const compiler=candidates.find(p=>fs.existsSync(path.join(p,'lib/typescript.js')));assert.ok(compiler,'Cocos TypeScript compiler is required');
const ts=require(compiler),source=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../assets/scripts/ui/gameplay/controllers/SceneEnvironment.ts'),'utf8'),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}}).outputText;
const {configureWechatSharing}=require('../../temp/gameplay-tests/gameplay/platform/WechatSharing.js');
function environment(native=true){
 const requests=[],warnings=[],menus=[],render=[],host=native?{wx:{onShareAppMessage(fn){host.share=fn;},showShareMenu(options){menus.push(options);}}}:{};
 const cc={assetManager:{getBundle:()=>null},profiler:{hideStats(){}},ResolutionPolicy:{FIXED_WIDTH:1},sys:{isBrowser:false,localStorage:{}},view:{setDesignResolutionSize(){render.push('layout');}}};
 const modules={'cc':cc,'cc/env':{DEBUG:false},'WorldCatalog':{GARDEN_PLAYTEST:{}},'WechatSharing':{configureWechatSharing:()=>configureWechatSharing(host)},
  'AdventureMusic':{AdventureMusic:{configure(){render.push('audio');}}},'AdventurePreferences':{loadPreferences:()=>({sound:false})},
  'AssetBundleLoader':{loadAssetBundle(name){return new Promise((resolve,reject)=>requests.push({name,resolve,reject}));}}};
 const exports={};new Function('require','exports','globalThis','console',source)(name=>modules[name]||modules[name.split('/').pop()]||{},exports,host,{warn:(...args)=>warnings.push(args)});
 return{configure:exports.configureSceneEnvironment,requests,warnings,menus,render,host};
}
test('scene entry immediately registers a native share card without downloading a bundle',()=>{
 const f=environment();for(let i=0;i<3;i++)f.configure();
 assert.equal(f.render.filter(x=>x==='layout').length,3);assert.equal(f.requests.length,0);assert.equal(f.menus.length,1);
 const payload=f.host.share();assert.equal(new URL(payload.imageUrl).host,'mmocgame.qpic.cn');assert.ok(payload.imageUrlId);
 assert.deepEqual(f.warnings,[]);
});
test('a non-WeChat scene needs no sharing bundle or native sharing API',()=>{
 const f=environment(false);assert.doesNotThrow(()=>f.configure());assert.equal(f.requests.length,0);assert.deepEqual(f.render,['audio','layout']);
});
