const fs=require('node:fs'),assert=require('node:assert/strict');
const{managedBrowser}=require('./helpers/managed-browser.cjs');
const{gesture}=require('./browser-helpers.cjs');
const{legacyVictory71,deadBoard71}=require('./helpers/progression-recovery-fixtures.cjs');
const out=process.env.PROGRESSION_RECOVERY_OUTPUT_DIR||'output/progression-save-repair/browser';fs.mkdirSync(out,{recursive:true});
const protectedCode=process.env.COCOS_WECHAT_CODE?fs.readFileSync(process.env.COCOS_WECHAT_CODE,'utf8'):null;
(async()=>{
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(45000);
 if(protectedCode)await page.route('**/assets/main/index.js',r=>r.fulfill({contentType:'application/javascript',body:'(function(){\n'+protectedCode+'\n}).call(globalThis);'}));
 const install=async()=>{
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8791/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc'),get=name=>cc.director.getScene()?.getComponentInChildren(name);
   window.f={cc,get,key:'guolianmeng.local.play.v1',launch:()=>get('LaunchScreen'),map:()=>get('MapPageController'),garden:()=>get('GardenMapController'),battle:()=>get('GameplayScreen')?.controller};});
  await page.waitForFunction(()=>f.launch()?.ready);
 };
 const tap=async name=>{
  const p=await page.evaluate(name=>{const n=f.battle().dialogs.actionNode(name);if(!n?.activeInHierarchy)throw Error('Missing '+name);
   const at=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();
   return{x:r.x+at.x/s.width*r.width,y:r.y+(1-at.y/s.height)*r.height};},name);
  await page.touchscreen.tap(p.x,p.y);
 };
 const ready=kind=>page.waitForFunction(kind=>!!f.battle()?.board&&!f.battle().busy&&f.battle().dialogs.kind===kind,kind);
 const enterFixture=async(profile,ad=false)=>{
  await page.evaluate(async({profile,ad})=>{
   f.cc.sys.localStorage.setItem(f.key,JSON.stringify(profile));
   f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({location:'game',guideSeen:true,battleGuideSeen:true,
    introRunId:profile.activeRun.context.runId,resultRunId:profile.activeRun.context.runId,sound:false}));
   if(ad){f.adCalls=0;f.videoComplete=false;f.failRedemption=true;
    System.get('chunks:///_virtual/PlatformAds.ts').installRewardedAdProvider({platform:'regression-test',available:()=>true,prepare:async()=>true,
     show:async()=>{f.adCalls++;f.videoComplete=true;return 'completed';}});}
   const{LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
   const app=LocalPlaySession.browse(f.cc.sys.localStorage,LOCAL_CAMPAIGN),nav=System.get('chunks:///_virtual/SceneNavigation.ts');
   System.get('chunks:///_virtual/GardenMapModel.ts').markGardenBattle(f.cc.sys.localStorage,app.snapshot());
   await nav.prepareBattle('fruit.intro.071',app.level('fruit.intro.071'));await nav.loadAdventureScene('Battle');
  },{profile,ad});
 };
 try{
  await install();const legacy=legacyVictory71();await enterFixture(legacy);await ready('result');
  assert.equal(await page.evaluate(()=>f.battle().app.settlement().outcome),'won');
  await page.screenshot({path:out+'/legacy-71-result.png'});await tap('NextLevel');
  await page.waitForFunction(()=>f.battle()?.app.snapshot().activeRun?.context.levelId==='fruit.intro.072'&&!f.battle().busy);
  const next=await page.evaluate(()=>f.battle().app.snapshot());assert.equal(next.activeRun.board.turn,0);
  for(const key of ['wallet','character','inventory','levels'])assert.deepEqual(next[key],legacy[key],key);
  assert.equal(next.fruitCampaign.variety.unlocked,legacy.fruitCampaign.variety.unlocked);
  assert.deepEqual(next.fruitCampaign.variety.palette,legacy.fruitCampaign.variety.palette);
  await page.screenshot({path:out+'/legacy-72-started.png'});
  await page.evaluate(()=>f.battle().returnToMap());await page.waitForFunction(()=>f.garden()?.model&&!f.garden().busy);
  assert.equal(await page.evaluate(()=>f.garden().model.currentNumber),72);
  await page.evaluate(()=>f.garden().continueAdventure());await ready('none');
  assert.equal(await page.evaluate(()=>f.battle().app.snapshot().activeRun.context.levelId),'fruit.intro.072');
  checks.push('legacy 71 actual victory -> Next button -> 72; map resumes 72; balances, paid progress and discovered pieces preserved');

  await install();const dead=deadBoard71();await enterFixture(dead,true);await ready('continue');
  assert.equal(await page.evaluate(()=>f.battle().app.hint()),null);
  await page.evaluate(()=>{const app=f.battle().app;f.original=app.repository.storage;
   app.repository.storage={getItem:k=>f.original.getItem(k),setItem:(k,v)=>{if(f.videoComplete&&f.failRedemption)throw Error('QA storage quota');f.original.setItem(k,v);}};});
  await tap('WatchAd');await ready('continue');
  await page.waitForFunction(()=>f.battle().dialogs.content.find('WatchAdText').getComponent(f.cc.Label).string==='领取步数继续');
  assert.equal(await page.evaluate(()=>f.adCalls),1);assert.equal(await page.evaluate(()=>f.battle().app.snapshot().activeRun.board.status),'lost');
  const pending=await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key));await tap('WatchAd');await ready('continue');
  assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),pending);assert.equal(await page.evaluate(()=>f.adCalls),1);
  await page.evaluate(()=>{f.failRedemption=false;});await tap('WatchAd');await ready('stamina');await tap('StaminaContinueGame');await ready('none');
  const continued=await page.evaluate(()=>f.battle().app.snapshot());assert.equal(continued.activeRun.board.steps,3);
  assert.equal(continued.activeRun.context.runId,dead.activeRun.context.runId);assert.equal(continued.adRewards.pending,undefined);
  assert.equal(await page.evaluate(()=>f.adCalls),1);assert.ok(await page.evaluate(()=>f.battle().app.hint()));
  assert.deepEqual(continued.wallet,dead.wallet);assert.deepEqual(continued.inventory,dead.inventory);assert.equal(continued.stamina.lives,4);
  await page.screenshot({path:out+'/ad-deadlock-recovered.png'});
  await gesture(page,await page.evaluate(()=>f.battle().app.hint()));
  await page.waitForFunction(revision=>!f.battle().busy&&f.battle().app.snapshot().activeRun.boardRevision>revision,continued.activeRun.boardRevision);
  const played=await page.evaluate(()=>f.battle().app.snapshot());assert.equal(played.activeRun.board.turn,continued.activeRun.board.turn+1);
  await page.evaluate(()=>f.battle().returnToMap());await page.waitForFunction(()=>f.garden()?.model&&!f.garden().busy);
  await page.evaluate(()=>f.garden().continueAdventure());await ready('none');
  assert.deepEqual(await page.evaluate(()=>f.battle().app.snapshot().activeRun.board),played.activeRun.board);
  checks.push('no-path failed board: one completed video, repeat failed-save claims, successful retry with three playable moves, real gesture and exact map resume');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',version:require('../../package.json').version,protectedCode:!!protectedCode,
   scope:'Cocos Web host with synthetic legacy archives and completed-ad provider mock; Android SDK and real user archive not inspected.',checks,errors},null,2)+'\n');
  console.log(JSON.stringify({status:'passed',checks,errors}));
 }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error({errors});throw error;}
 finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
