/** Play the real native garden with touch input and an injected wall clock, never debug production controls. */
const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs'),{wechatWebHost}=require('./helpers/wechat-web-host.cjs');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const out=process.env.CAMP_GARDEN_OUTPUT||'output/camp-farm-2026-11-27/browser';fs.mkdirSync(out,{recursive:true});
function fixture(){const m=new Map(),disk={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};let app=new LocalPlaySession(disk,LOCAL_CAMPAIGN),p=app.snapshot();p.wallet.coins=5000;p.character.experience=200000;for(let i=1;i<=10;i++)p.levels['fruit.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:2};p.campHome={version:1,revision:5,baselineClears:1,invited:true,houseLevel:3};disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(disk,LOCAL_CAMPAIGN);app.start('fruit.intro.011');return JSON.stringify(app.snapshot());}
(async()=>{
 const host=process.env.COCOS_WECHAT_EXPORT?await wechatWebHost(process.env.COCOS_WECHAT_EXPORT):null;
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:393,height:852},hasTouch:true});page.setDefaultTimeout(45000);
 const errors=[],checks=[],raw=fixture();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))console.error('browser:',m.text());});
 await page.addInitScript(()=>{const real=Date.now;let offset=0;window.advanceCampClock=ms=>{offset+=ms;};Date.now=()=>real()+offset;});
 const ready=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);await page.waitForTimeout(220);};
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await ready();};
 const status=()=>page.evaluate(()=>f.h().app.campGardenStatus());
 const archive=()=>page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.key)));
 const point=path=>page.evaluate(path=>{const [first,...rest]=path.split('/');let n=f.find(first);for(const part of rest)n=n.getChildByName(part);if(!n)throw Error(path);const t=n.getComponent(f.cc.UITransform),v=f.cc.view.getVisibleSize(),p=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),r=document.querySelector('canvas').getBoundingClientRect();return{x:r.left+p.x/v.width*r.width,y:r.top+(1-p.y/v.height)*r.height};},path);
 const tap=async path=>{const p=await point(path);await page.touchscreen.tap(p.x,p.y);await ready();};
 try{
  await page.goto(host?.url||process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:18768/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,key:'guolianmeng.local.play.v1',nodes:n=>[n,...n.children.flatMap(c=>f.nodes(c))]};f.get=name=>cc.director.getScene()?.getComponentInChildren(name);f.h=()=>f.get('CampController')||f.get('ShopController')||f.get('BackpackController');f.find=name=>f.nodes(cc.director.getScene()).find(n=>n.name===name&&n.activeInHierarchy);});
  await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);await page.evaluate(raw=>{f.cc.sys.localStorage.setItem(f.key,raw);f.get('LaunchScreen').begin();},raw);
  await page.waitForFunction(()=>f.get('MapFeaturesController')?.side&&!f.get('MapFeaturesController').busy);await page.evaluate(()=>f.get('MapFeaturesController').open('camp'));await ready();
  assert.equal(await page.evaluate(()=>f.find('Camp_tasks').getChildByName('Caption').getComponent(f.cc.Label).string),'每日任务');
  await tap('Camp_tasks');await page.waitForFunction(()=>f.h().modal&&f.h().activityPage==='quests');
  assert.equal(await page.evaluate(()=>f.h().bindings.find(f.h().modal,'ModalTitle').getComponent(f.cc.Label).string),'每日任务');
  await page.screenshot({path:out+'/daily-tasks.png'});await page.evaluate(()=>f.h().closeModal());await ready();
  await tap('Camp_services');await page.evaluate(()=>f.h().scroll.scrollToBottom(0));await page.waitForTimeout(180);
  await tap('OpenCollection');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'CampCollection');
  await act('back');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'CampServices');await act('back');
  assert.deepEqual(await archive(),JSON.parse(raw));
  checks.push('The middle labeled entrance opens daily tasks by touch, while collection remains reachable through camp daily services and returns without changing the save.');
  const hintAuthoring=await page.evaluate(()=>{
   const hint=f.get('CampHomeView').houseDragHint,label=hint.getComponent(f.cc.Label);
   const original={x:hint.position.x,y:hint.position.y,z:hint.position.z,font:label.fontSize};
   hint.setPosition(original.x+7,original.y+3,original.z);label.fontSize=original.font+1;return original;
  });
  for(const [invited,level]of [[false,0],[true,0],[true,1],[true,2],[true,3],[false,0]]){
   const result=await page.evaluate(({raw,invited,level})=>{
    const profile=JSON.parse(raw);profile.campHome.invited=invited;profile.campHome.houseLevel=level;
    f.cc.sys.localStorage.setItem(f.key,JSON.stringify(profile));f.h().app.refresh();for(let i=0;i<3;i++)f.h().render();
    const hint=f.get('CampHomeView').houseDragHint;
    return{visible:hint.active,x:hint.position.x,y:hint.position.y,font:hint.getComponent(f.cc.Label).fontSize};
   },{raw,invited,level});
   assert.equal(result.visible,invited&&level>0);assert.equal(result.x,hintAuthoring.x+7);assert.equal(result.y,hintAuthoring.y+3);assert.equal(result.font,hintAuthoring.font+1);
  }
  await page.waitForTimeout(180);await page.screenshot({path:out+'/no-house.png'});
  await page.evaluate(({raw,original})=>{
   const hint=f.get('CampHomeView').houseDragHint;hint.setPosition(original.x,original.y,original.z);hint.getComponent(f.cc.Label).fontSize=original.font;
   f.cc.sys.localStorage.setItem(f.key,raw);f.h().app.refresh();f.h().render();
  },{raw,original:hintAuthoring});await ready();
  checks.push('The drag hint is hidden before invitation and before the first dwelling, appears for all movable dwelling stages, and preserves authored pose and font across repeated renders.');
  assert.equal((await archive()).campGarden,undefined);assert.equal((await status()).plots.length,18);
  await page.screenshot({path:out+'/camp-before.png'});await tap('ClaimSeeds');assert.equal((await status()).seeds,3);await tap('ClaimSeeds');assert.equal((await status()).seeds,3);
  await tap('Plot_0/PlotAction');assert.equal((await status()).plots[0].stage,'dry');await tap('Plot_0/PlotAction');assert.equal((await status()).plots[0].stage,'sprout');
  await tap('Plot_1/PlotAction');await tap('Plot_1/PlotAction');assert.ok((await status()).plots[1].remainingMs>1_790_000);
  checks.push('Real touches claim the starter once and independently sow and water two native ground beds.');
  await page.evaluate(()=>advanceCampClock(300_100));await page.waitForTimeout(1150);assert.equal((await status()).plots[0].stage,'bloom');assert.notEqual((await status()).plots[1].stage,'bloom');
  await page.screenshot({path:out+'/first-flower.png'});await tap('Plot_0/PlotAction');assert.equal((await status()).flowers,1);assert.equal((await status()).seeds,2);
  const before=await archive();await tap('DeliverFlowers');assert.equal((await archive()).wallet.coins,before.wallet.coins+30);assert.equal((await status()).flowers,0);assert.deepEqual((await archive()).activeRun,JSON.parse(raw).activeRun);
  assert.equal((await status()).fertilizer,1);await tap('Plot_1/Fertilize');assert.equal((await status()).fertilizer,0);assert.ok((await status()).plots[1].remainingMs<910_000);
  const openCoins=(await archive()).wallet.coins;await tap('Plot_4/PlotAction');assert.equal((await status()).opened,4);assert.equal((await archive()).wallet.coins,openCoins-100);assert.equal((await status()).plots[4].stage,'empty');assert.equal((await status()).plots[3].stage,'locked');
  checks.push('A chosen fallow plot is reclaimed for its displayed coins and delivery fertilizer accelerates a watered crop once.');
  checks.push('Five-minute first bloom harvests a flower and returns a seed; delivery awards coins exactly once while preserving the battle.');
  // An unsaved author pose is retained across data rendering; only deliberate dragging creates placement data.
  const original=await page.evaluate(()=>{const n=f.find('CampDwelling');f.authorHouse={pos:n.position.clone(),scale:n.scale.clone()};n.setPosition(n.position.x+6,n.position.y+4);n.setScale(.95,.95,1);f.h().render();return{x:n.position.x,y:n.position.y,scale:n.scale.x};});
  assert.equal(original.scale,.95);assert.equal((await archive()).campHome.housePlacement,undefined);
  const cdp=await page.context().newCDPSession(page),house=await point('WoodHome');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[house]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:house.x+72,y:house.y+18}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await ready();
  assert.ok((await archive()).campHome.housePlacement,'touch drag must save house placement');const placed=(await archive()).campHome.housePlacement;
  assert.equal((await archive()).campInventory,undefined);assert.equal((await archive()).campHome.foxPlacement,undefined);
  checks.push('House-only touch dragging saves normalized placement without restoring decoration inventory or fox dragging.');
  await act('page','services');await act('back');assert.deepEqual((await archive()).campHome.housePlacement,placed);
  assert.notEqual((await status()).plots[1].stage,'bloom');await page.evaluate(()=>advanceCampClock(900_100));await page.waitForTimeout(1150);assert.equal((await status()).plots[1].stage,'bloom');await tap('Plot_1/PlotAction');
  checks.push('Leaving and returning keeps the house position and crop clock; the later crop matures after thirty minutes without wilting.');
  await page.evaluate(()=>f.find('FieldViewport').getComponent(f.cc.ScrollView).scrollToBottom(0));await page.waitForTimeout(200);
  const lowerCoins=(await archive()).wallet.coins;await tap('Plot_17/PlotAction');assert.equal((await archive()).wallet.coins,lowerCoins-150);assert.equal((await status()).opened,5);
  await tap('Plot_17/PlotAction');await tap('Plot_17/PlotAction');assert.equal((await status()).plots[17].stage,'sprout');
  await page.screenshot({path:out+'/lower-field.png'});
  await page.evaluate(()=>f.find('FieldViewport').getComponent(f.cc.ScrollView).scrollToTop(0));await page.waitForTimeout(200);
  await tap('Plot_0/PlotAction');await tap('Plot_0/PlotAction');await tap('Plot_1/PlotAction');await tap('Plot_1/PlotAction');
  checks.push('The eighteenth plot can be reached by the native field scroll, reclaimed, planted and watered independently.');
  // Edit the cached native prefab and re-enter: no render may replace its font or planted art pose.
  await page.evaluate(()=>{const h=f.h(),l=f.get('CampGardenView').stock;l.fontSize=31;f.editedFont=l.fontSize;const n=f.find('Plot_0').getChildByName('Bloom');n.setPosition(3,5,0);f.editedPlant=n.position.clone();h.render();h.render();});
  for(const size of [{width:360,height:640},{width:393,height:852},{width:430,height:932}]){await page.setViewportSize(size);await ready();assert.equal(await page.evaluate(()=>f.get('CampGardenView').stock.fontSize),31);assert.deepEqual(await page.evaluate(()=>{const p=f.find('Plot_0').getChildByName('Bloom').position;return{x:p.x,y:p.y};}),{x:3,y:5});const bounds=await page.evaluate(()=>{const names=['ClaimSeeds','DeliverFlowers','Plot_0','Plot_5','HomeFooter'];return names.map(name=>{const r=f.find(name).getComponent(f.cc.UITransform).getBoundingBoxToWorld(),v=f.cc.view.getVisibleSize();return{name,inside:r.xMin>=-1&&r.yMin>=-1&&r.xMax<=v.width+1&&r.yMax<=v.height+1};});});assert.ok(bounds.every(x=>x.inside),JSON.stringify(bounds));await page.screenshot({path:out+'/camp-'+size.width+'x'+size.height+'.png'});}
  checks.push('Three phone sizes keep plots, seed and delivery controls on screen, preserving edited typography and art positions.');
  const stock=await status();await act('nav','backpack');const rows=await page.evaluate(()=>f.h().presentation.inventoryRows());assert.equal(rows.find(x=>x.id==='garden.seeds')?.quantity||0,stock.seeds);assert.equal(rows.find(x=>x.id==='garden.flowers')?.quantity||0,stock.flowers);await act('bag-select','garden.flowers');await page.waitForFunction(()=>f.h().modal&&f.find('DetailPrimary'));await tap('DetailPrimary');assert.equal(await page.evaluate(()=>f.h().state.page),'camp');
  checks.push('Seeds and flowers appear in the backpack with their actual saved quantities.');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors,export:process.env.COCOS_WECHAT_EXPORT,es5:process.env.WECHAT_HUB_ES5==='1',scope:host?'Actual protected WeChat code and assets hosted in Cocos WebGL1; no physical WeChat device.':'Cocos Web export, native prefabs, touch and injected clock.'},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
 }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,state:f.h()?.state,loading:f.h()?.loadingPageArt,modal:!!f.h()?.modal,deferred:!!f.h()?.deferredDialog,modalVersion:f.h()?.modalVersion,resourceVersion:f.h()?.resourceVersion,toast:f.h()?.toastNode?.getComponentsInChildren(f.cc.Label).map(l=>l.string),status:f.h()?.app.campGardenStatus()})).catch(()=>({})));throw error;}finally{await session.close();if(host)await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
