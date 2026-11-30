const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const version=require('../../package.json').creator.version;
const candidates=[process.env.COCOS_TYPESCRIPT_PATH&&path.resolve(process.env.COCOS_TYPESCRIPT_PATH,'../..'),path.join(__dirname,'../../node_modules/typescript'),
 `/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript`].filter(Boolean);
const compiler=candidates.find(folder=>fs.existsSync(path.join(folder,'lib/typescript.js')));assert.ok(compiler,'Cocos TypeScript compiler is required');
const ts=require(compiler);
const source=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../assets/scripts/ui/gameplay/AssetBundleLoader.ts'),'utf8'),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}}).outputText;
function loader(graph,{failed='',delay=0}={}){
 const loaded=new Map(),calls=[],finished=[];let fail=failed;
 const cc={assetManager:{getBundle:name=>loaded.get(name),loadBundle(name,done){
  calls.push(name);if(name===fail){fail='';return setTimeout(()=>done(Error('expected failed dependency')),0);}
  const bundle={name,deps:graph[name]||[]};loaded.set(name,bundle);
  setTimeout(()=>{finished.push(name);done(null,bundle);},delay);
 }}};
 const exports={};new Function('require','exports',source)(()=>cc,exports);
 return{load:exports.loadAssetBundle,loaded,calls,finished};
}
test('a ready bundle includes transitive shared dependencies, including diamond dependencies',async()=>{
 const f=loader({home:['common','icons'],common:['shared'],icons:['shared']});
 const bundle=await f.load('home');assert.equal(bundle.name,'home');
 assert.deepEqual([...f.loaded.keys()].sort(),['common','home','icons','shared']);
 assert.equal(f.calls.filter(n=>n==='shared').length,1);assert.equal(f.finished.length,4);
});
test('a failed dependency rejects the entry and retries even with registered parent metadata',async()=>{
 const f=loader({page:['shared']},{failed:'shared'});
 await assert.rejects(f.load('page'),/failed dependency/);assert.ok(f.loaded.has('page'));
 assert.equal((await f.load('page')).name,'page');assert.deepEqual(f.calls,['page','shared','shared']);
});
test('concurrent entries wait for shared script imports rather than only registered metadata',async()=>{
 const f=loader({first:['shared'],second:['shared']},{delay:15});
 const [first,second]=await Promise.all([f.load('first'),f.load('second')]);
 assert.equal(first.name,'first');assert.equal(second.name,'second');assert.ok(f.finished.includes('shared'));
 assert.equal(f.calls.filter(n=>n==='shared').length,1);
});
test('a circular exported bundle graph reports a diagnostic instead of hanging',async()=>{
 const f=loader({a:['b'],b:['a']});await assert.rejects(f.load('a'),/Circular resource bundle dependency: a → b → a/);
});
