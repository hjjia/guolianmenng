const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const config=require('../../assets/bundles/gameplay-ui/configs/advertising.json').wechat;
const api=process.env.LOCAL_API_URL;if(!api)throw Error('Use gameapi/scripts/test-cloud-game.mjs ads-browser');
(async()=>{
 fs.mkdirSync('output/ad-analytics-browser',{recursive:true});
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true});page.setDefaultTimeout(25000);
 const errors=[],warnings=[],sent=[],acks=[];let drop=true;
 page.on("console",m=>{if(m.type()==="warning"||m.type()==="error")warnings.push(m.text())});
 page.on('pageerror',error=>errors.push(error.message));
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:true,environment:'development',baseUrl:api,gameCode:'guolianmeng',identity:'cloudtest'},showAccountEntry:false});
 // A disposable legacy profile enables the real stamina offer without playing eight tutorial levels.
 let raw=null;const disk={getItem:()=>raw,setItem:(_k,value)=>raw=value};
 const initial=new LocalPlaySession(disk,LOCAL_CAMPAIGN).snapshot();
 for(const level of LOCAL_CAMPAIGN.opening.slice(0,8))initial.levels[level.id]={clears:1,bestScore:500,bestStars:3};
 initial.stamina={version:1,lives:4,recoveryAt:Date.now(),lastAt:Date.now()};
 raw=JSON.stringify(initial);new LocalPlaySession(disk,LOCAL_CAMPAIGN).snapshot();
 await page.addInitScript(({key,value})=>{if(!localStorage.getItem('ad-fixture-seeded')){localStorage.setItem(key,value);localStorage.setItem('ad-fixture-seeded','1');}},{key:LOCAL_PLAY_SAVE_KEY,value:raw});
 await page.route(api+'/**',async route=>{
  if(!route.request().url().endsWith('/analytics/ads'))return route.continue();
  const batch=route.request().postDataJSON();sent.push(batch);
  if(drop){drop=false;const response=await route.fetch();assert.equal(response.status(),200);return route.abort();}
  return route.continue();
 });
 page.on('response',response=>{if(response.url().endsWith('/analytics/ads')&&response.status()===200)acks.push(response.url())});
 async function init(){
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8779/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{
   const cc=await System.import('cc');window.adTest={cc,runtime:System.get('chunks:///_virtual/GameAccountRuntime.ts'),scene:()=>cc.director.getScene()};
  });
  await page.waitForFunction(()=>adTest.scene()?.getComponentInChildren('LaunchScreen')?.ready&&adTest.runtime.gameAccount()?.client.hasCredentials());
 }
 async function tap(name){
  const point=await page.evaluate(name=>{
   const f=adTest,walk=n=>n.name===name&&n.activeInHierarchy?n:n.children.map(walk).find(Boolean),node=walk(f.scene())||f.scene().getComponentInChildren('MapPageController')?.dialogs?.actionNode(name);if(!node)throw Error('missing button '+name);
   const p=node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),rect=document.querySelector('canvas').getBoundingClientRect(),size=f.cc.view.getVisibleSize();
   return{x:rect.x+p.x/size.width*rect.width,y:rect.y+(1-p.y/size.height)*rect.height};
  },name);await page.touchscreen.tap(point.x,point.y);
 }
 try{
  await init();await tap('StartAdventure');await page.waitForFunction(()=>adTest.scene()?.getComponentInChildren('MapPageController')?.ready);
  await page.waitForFunction(()=>adTest.runtime.gameSyncStatus().state==='ready');await page.waitForTimeout(750);await page.waitForFunction(()=>adTest.scene().getComponentInChildren('MapPageController').ready);
  const opened=await page.evaluate(async config=>{
   const Provider=System.get('chunks:///_virtual/WechatRewardedAds.ts').WechatRewardedAds,platform=System.get('chunks:///_virtual/PlatformAds.ts');
   let close;const video={load:()=>Promise.resolve(),show:()=>{adTest.shown=(adTest.shown||0)+1;return Promise.resolve()},onClose:f=>close=f,offClose:f=>{if(close===f)close=undefined},onError(){},offError(){}};
   adTest.close=result=>close?.(result);
   platform.installRewardedAdProvider(new Provider({createRewardedVideoAd:()=>video},config.rewarded,8000,config.rewardedBranches));
   const map=adTest.scene().getComponentInChildren('MapPageController');if(map.busy)throw Error('map is still loading');if(map.dialogs?.root.active)map.closeDialog();const before={busy:map.busy,version:map.modalVersion};await map.showStaminaOptions();return{before,kind:map.dialogs?.kind,busy:map.busy,version:map.modalVersion,alive:map.alive};
  },config);console.log("广告测试：体力入口状态",JSON.stringify(opened));
  await page.waitForFunction(()=>{const walk=n=>n.name==='StaminaWatchAd'&&n.activeInHierarchy?n:n.children.map(walk).find(Boolean);return !!(walk(adTest.scene())||adTest.scene().getComponentInChildren('MapPageController')?.dialogs?.actionNode('StaminaWatchAd')?.activeInHierarchy)});
  await tap('StaminaWatchAd');await page.waitForFunction(()=>adTest.shown===1);
  await page.evaluate(()=>adTest.close({isEnded:true}));
  await page.waitForFunction(()=>adTest.scene().getComponentInChildren('MapPageController').app.staminaStatus().lives===5);
  const before=await page.evaluate(()=>adTest.scene().getComponentInChildren('MapPageController').app.snapshot().adRewards.staminaClaims);
  assert.equal(before,1);
  await page.waitForFunction(()=>Object.entries(localStorage).some(([k,v])=>k.startsWith('gameapi.ads.v1:')&&JSON.parse(v).events.some(e=>e.kind==='complete')));
  const sentDeadline=Date.now()+30000;while(drop&&Date.now()<sentDeadline)await new Promise(r=>setTimeout(r,100));assert.equal(drop,false,'analysis was not submitted');
  await init(); // Receipt was lost: the persisted analysis IDs must survive a full game restart.
  const until=Date.now()+30000;while(!acks.length&&Date.now()<until)await new Promise(r=>setTimeout(r,100));assert.ok(acks.length);
  await page.waitForFunction(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('gameapi.ads.v1:')).every(([,v])=>JSON.parse(v).events.length===0));
  await page.waitForFunction(()=>adTest.runtime.gameSyncStatus().state==='ready'&&!adTest.runtime.gameSyncStatus().pending);
  const confirmed=await page.evaluate(()=>adTest.runtime.gameAccount().client.request('GET','/state'));
  assert.equal(confirmed.profile.adRewards.staminaClaims,1);assert.equal(confirmed.profile.stamina.lives,5);
  const first=sent[0].events;for(const event of first)assert.ok(sent.slice(1).some(b=>b.events.some(e=>JSON.stringify(e)===JSON.stringify(event))),'lost event not retried exactly');
  const events=[...new Map(sent.flatMap(b=>b.events).map(e=>[e.id,e])).values()];
  for(const kind of ['exposure','click','show','complete'])assert.equal(events.filter(e=>e.kind===kind).length,1,kind);
  assert.ok(events.every(e=>e.placement==='stamina'&&e.entry==='atlas_map'&&e.provider==='wechat'));
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'output/ad-analytics-browser/restarted.png'});
  fs.writeFileSync('output/ad-analytics-browser/report.json',JSON.stringify({status:'passed',realCocosUI:true,realGoAPI:true,simulatedWechatSDK:true,oneReward:true,lostResponseAndRestart:true,events,errors},null,2)+'\n');
  console.log('真实 Cocos 体力广告入口、模拟微信观看、奖励发放及断响应重启补报通过。');
 }catch(error){
  console.error(JSON.stringify({errors,warnings:warnings.slice(-8),sent,diagnostic:await page.evaluate(()=>{
   const map=adTest.scene().getComponentInChildren('MapPageController');const nodes=[];const walk=n=>{if(n.activeInHierarchy&&(n.name.includes('Stamina')||n.name==='Enter'))nodes.push({name:n.name,interactive:n.getComponent(adTest.cc.Button)?.interactable});n.children.forEach(walk)};walk(adTest.scene());
   return{stamina:map?.app.staminaStatus(),scene:adTest.scene().name,alive:map?.alive,active:map?.node.activeInHierarchy,modalVersion:map?.modalVersion,kind:map?.dialogs?.kind,busy:map?.busy,levels:map?.app.snapshot().levels,nodes};
  }).catch(()=>null)},null,2));await page.screenshot({path:'output/ad-analytics-browser/failure.png'}).catch(()=>{});throw error;
 }finally{await session.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
