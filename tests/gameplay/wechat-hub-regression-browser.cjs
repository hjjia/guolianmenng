/** Cold/reloaded archives and complete hub navigation against the actual exported release bundle. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {wechatWebHost}=require('./helpers/wechat-web-host.cjs');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const directory=path.resolve(process.env.COCOS_WECHAT_EXPORT||'build/local-wechatgame-unprotected-release/wechatgame');
const out=process.env.WECHAT_HUB_OUTPUT||'output/wechat-camp-release-2026-11-26/unprotected-hubs';fs.mkdirSync(out,{recursive:true});
function profile(legacy){
 const values=new Map(),store={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 let app=new LocalPlaySession(store,LOCAL_CAMPAIGN),p=app.snapshot();p.wallet.coins=50000;p.character.experience=200000;
 for(let i=1;i<=30;i++)p.levels['fruit.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:2};
 p.fruitCampaign={version:1,learned:127,recipes:{}};
 p.campHome={version:1,revision:3,baselineClears:1,invited:true,houseLevel:2,placement:{u:.4,v:.5}};
 store.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(store,LOCAL_CAMPAIGN);
 app.start('fruit.intro.031');app.purchaseOffer('hint.single');p=app.snapshot();
 if(legacy){delete p.campHome;p.character.experience=0;}
 return JSON.stringify(p);
}
(async()=>{
 const host=await wechatWebHost(directory),session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const errors=[],checks=[],visits=[],failures=[];let page;
 const ready=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt&&f.h().base?.activeInHierarchy);await page.waitForTimeout(100);};
 const mapReady=()=>page.waitForFunction(()=>f.map()?.ready&&f.features()?.side&&!f.features().busy);
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await ready();};
 const unchanged=async()=>assert.ok(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)===f.raw),'Browsing must preserve the exact archive bytes.');
 const open=async name=>{await page.evaluate(name=>f.features().open(name),name);await ready();visits.push(name);};
 const backMap=async()=>{await page.evaluate(()=>f.h().act('back'));await mapReady();};
 const capture=async name=>page.screenshot({path:path.join(out,name+'.png')});
 const boot=async raw=>{
  await page.goto(host.url,{waitUntil:'networkidle'});
  await page.evaluate(async()=>{
   const cc=await System.import('cc'),get=name=>cc.director.getScene()?.getComponentInChildren(name);
   window.f={cc,key:'guolianmeng.local.play.v1',get,launch:()=>get('LaunchScreen'),map:()=>get('MapPageController'),features:()=>get('MapFeaturesController'),
    h:()=>get('CampController')||get('ShopController')||get('BackpackController'),calls:[],injected:[]};
  });
  await page.waitForFunction(()=>f.launch()?.ready);
  await page.waitForFunction(()=>typeof __hubShare==='function');
  const share=await page.evaluate(async()=>{const imageUrl=__hubShare(),expected=f.cc.assetManager.getBundle('resources').base+'share/friend.jpg',response=await fetch(imageUrl);return{imageUrl,expected,status:response.status,bytes:(await response.arrayBuffer()).byteLength};});
  assert.equal(share.imageUrl,share.expected);assert.equal(share.status,200);assert.equal(share.bytes,fs.statSync('build-templates/wechatgame/share/friend.jpg').size);
  if(raw!==undefined)await page.evaluate(raw=>raw===null?f.cc.sys.localStorage.removeItem(f.key):f.cc.sys.localStorage.setItem(f.key,raw),raw);
 };
 const begin=async()=>{await page.evaluate(()=>f.launch().begin());await mapReady();await page.evaluate(()=>{f.raw=f.cc.sys.localStorage.getItem(f.key);f.nav=System.get('chunks:///_virtual/SceneNavigation.ts');});};
 try{
  for(const kind of ['current','legacy','fresh']){
   const context=await session.browser.newContext({viewport:{width:393,height:852},hasTouch:true});page=await context.newPage();page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.stack||e.message));
   await page.addInitScript(()=>{window.wx={onShareAppMessage:callback=>window.__hubShare=()=>callback().imageUrl,showShareMenu(){}};});
   page.on('console',message=>{const text=message.text();if(message.type()==='warning'&&/\[(MapPageController|GardenMapController|GrowthHub)\]/.test(text)&&!text.includes('expected')
    ||message.type()==='error'&&/TypeError|ReferenceError|SyntaxError/.test(text))errors.push(text);});
   const raw=kind==='fresh'?null:profile(kind==='legacy');await boot(raw);
   if(kind==='current'){
    await page.evaluate(()=>{const proto=Object.getPrototypeOf(f.cc.sys.localStorage);f.read=proto.getItem;proto.getItem=function(k){if(k===f.key)throw Error('expected device storage read failure');return f.read.call(this,k);};});
    await page.evaluate(()=>f.launch().begin());assert.match(await page.evaluate(()=>f.launch().status.string),/S01/);
    await page.evaluate(()=>{Object.getPrototypeOf(f.cc.sys.localStorage).getItem=f.read;});
    assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),raw);
    checks.push('A device storage read failure is reported as S01, retains original bytes, and can retry.');
   }
   await begin();await unchanged();
   if(kind==='current'){
    await page.evaluate(()=>{
     const original=f.cc.assetManager.loadBundle;f.cc.assetManager.loadBundle=function(name,...args){if(name===f.failBundle){f.failBundle='';f.injected.push('bundle:'+name);return setTimeout(()=>args.at(-1)(Error('expected subpackage failure')),20);}return original.call(this,name,...args);};
     const proto=Object.getPrototypeOf(f.cc.assetManager.getBundle('main')),load=proto.load;
     proto.load=function(name,...args){const id=this.name+':'+name;f.calls.push(id);if(id===f.failAsset){f.failAsset='';f.injected.push('asset:'+id);return setTimeout(()=>args.at(-1)(Error('expected asset failure')),20);}return load.call(this,name,...args);};
     f.failBundle='growth-ui';
    });
    assert.equal(await page.evaluate(()=>!!f.cc.assetManager.getBundle('growth-ui')),false);
    assert.equal(await page.evaluate(async()=>{try{await f.nav.adventureAssets.skin('fruit');return false;}catch(e){return e.message.includes('expected');}}),true);
    assert.equal(await page.evaluate(()=>!!f.cc.assetManager.getBundle('gameplay-ui')),true);
    await unchanged();await page.evaluate(async()=>{await f.nav.adventureAssets.skin('fruit');});
    checks.push('A failed shared dependency rejects the parent load; retry completes with the already registered parent metadata.');
    await page.evaluate(()=>f.failAsset='map-hud-ui:art/coin/spriteFrame');
    await page.evaluate(()=>f.features().open('shop'));await mapReady();assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'AtlasMapV4');await unchanged();
    assert.equal(await page.evaluate(()=>f.injected.length),2);checks.push('A failed shared shop texture leaves the map/save intact; a new entry retries.');
   }else await page.evaluate(async()=>{await f.nav.adventureAssets.skin('fruit');});
   await open('shop');
   const categories=await page.evaluate(()=>f.h().root.getComponentInChildren('ShopCatalogView').data.categories.map(c=>c.id));
   for(const category of categories){await act('shop-category',category);assert.equal(await page.evaluate(()=>f.h().renderedState.shopCategory),category);await unchanged();visits.push(kind+':shop:'+category);}
   await capture(kind+'-shop');await backMap();
   await open('backpack');
   for(const tab of ['all','tools','materials','cosmetics','special']){await act('bag-tab',tab);assert.equal(await page.evaluate(()=>f.h().renderedState.bagTab),tab);await unchanged();visits.push(kind+':bag:'+tab);}
   await capture(kind+'-backpack');await backMap();await open('camp');await unchanged();
   assert.equal(await page.evaluate(()=>!!f.cc.assetManager.getBundle('camp-scenes')),false);
   if(kind==='current'){
    await page.evaluate(()=>{f.failBundle='camp-scenes';f.h().act('page','gifts');});await ready();
    assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'Camp');await unchanged();
    assert.equal(await page.evaluate(()=>f.injected.length),3);checks.push('A failed camp subpackage retains the home/save and retries without a cold restart.');
   }
   for(const [name,key]of [['CampGifts','gifts'],['CampWorkshop','workshop'],['CampCollection','collection'],['CampMilestones','milestones'],['CampServices','services']]){
    await act('page',key);assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),name);await unchanged();visits.push(kind+':'+name);
    if(key==='workshop'||key==='collection'||key==='milestones')for(const world of ['world.fruit','world.pet','world.ocean']){await act('world',world);await unchanged();}
    if(key==='collection')for(const tab of ['avatars','frames','backgrounds']){await act('collection-tab',tab);await unchanged();}
    await capture(kind+'-'+key);await act('back');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'Camp');
   }
   for(const key of ['quests','wheel','commissions']){await act('page',key);await page.waitForFunction(key=>f.h().activityPage===key&&!!f.h().modal,key);await unchanged();await page.evaluate(()=>f.h().closeModal());}
   if(kind==='current'){
    await page.evaluate(()=>{f.failAsset='growth-ui:prefabs/AvatarDialog';f.h().openAvatarCollection('world.fruit','portrait.healer');});await ready();
    await page.waitForFunction(()=>f.injected.length===4&&!f.h().loadingPageArt);assert.equal(await page.evaluate(()=>!!f.h().modal),false);await unchanged();
    await page.evaluate(()=>f.h().avatar('portrait.healer'));await page.waitForFunction(()=>!!f.h().modal);await unchanged();await page.evaluate(()=>f.h().closeModal());
    await act('back');await backMap();
    failures.push(...await page.evaluate(()=>f.injected));checks.push('A failed collection dialog template can reopen successfully and never changes the archive.');
    for(let round=0;round<3;round++)for(const name of ['shop','camp','backpack']){await open(name);await unchanged();await backMap();}
    checks.push('Three complete map/shop/camp/backpack round trips preserve the archive.');
   }else await backMap();
   const beforeReload=await page.evaluate(()=>f.raw);await boot();await begin();assert.equal(await page.evaluate(()=>f.raw),beforeReload);
   await open('camp');await unchanged();await backMap();await open('shop');await unchanged();await backMap();
   checks.push(kind+': cold launch, every shop/bag category, five detail scenes and lightweight dialogs, then a full reload retain valid progress.');
   await context.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(host.missing.filter(url=>url!=='/favicon.ico'),[]);
  const business=fs.readFileSync(path.join(directory,'assets/main/index.js'));
  const report={status:'passed',scope:'Actual WeChat release business JS, scene configs, packed assets and images in the Cocos Web engine; browser engine built-ins and CCON filename adaptation; synthetic archives, no WeChat device SDK.',
   export:directory,es5Transform:process.env.WECHAT_HUB_ES5==='1',officiallyProtected:business.includes('WXAG_OBF_PLUGIN_BY_'),businessSha256:crypto.createHash('sha256').update(business).digest('hex'),checks,visits,failures,errors,files:[...host.served.values()]};
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,visits:visits.length,exportedFiles:host.served.size,errors}));
 }catch(error){await capture('failure').catch(()=>{});console.error({errors,missing:host.missing,visits,failures});if(page&&!page.isClosed())console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,launch:f.launch()?.status.string,state:f.h()?.state})));throw error;}
 finally{await session.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
