/** Cold-launch genuine Cocos scenes with retired runs; enter only the original intro route. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {retiredFixture}=require('./helpers/retired-garden-fixtures.cjs');
const out='temp/gameplay-checks/intro-world-migration',key='guolianmeng.local.play.v1',backupKey=key+'.before-intro-routes-v2';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[],failed=[],cases=[];
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url());});
 const install=async()=>{
  await page.goto(process.env.GARDEN_ROUTE_PREVIEW_URL||'http://127.0.0.1:8789/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.System);
  await page.evaluate(async()=>{const cc=await System.import('cc'),get=n=>cc.director.getScene()?.getComponentInChildren(n);
   window.q={cc,get,launch:()=>get('LaunchScreen'),map:()=>get('MapPageController'),garden:()=>get('GardenMapController'),battle:()=>get('GameplayScreen')?.controller,hub:()=>get('ShopController')};});
  await page.waitForFunction(()=>q.launch()?.ready);
 };
 try{
  await install();
  for(const [theme,count]of [['fruit',20],['pet',6],['ocean',40]])for(const tier of ['advanced','master']){
   const {saved}=retiredFixture(theme,tier,count),gardenId=`chapter.${theme}.${tier}`,id=`${theme}.intro.${String(count+1).padStart(3,'0')}`;
   saved.worldRoutes={version:1,aliases:{[id]:`${theme}.${tier}.001`}};
   const raw=JSON.stringify(saved);
   await page.evaluate(({raw,theme,tier,gardenId,key,backupKey,runId})=>{
    const s=q.cc.sys.localStorage;s.setItem(key,raw);s.removeItem(backupKey);
    s.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({location:'game',mapWorldId:'world.'+theme,mapDistrictId:gardenId,guideSeen:true,battleGuideSeen:true,introRunId:runId,sound:false}));
    s.setItem('guolianmeng.garden.map.view.v1',JSON.stringify({[gardenId]:{currentNumber:4,offset:2300,layoutVersion:10}}));
    s.setItem('guolianmeng.shop.return.v1',JSON.stringify({scene:tier==='advanced'?'ParkMapNew':'GardenMap',theme:theme==='pet'?'forest':theme,
     gardenId:tier==='advanced'?gardenId:`chapter.${theme}.intro`,offset:8000,offsetX:0,mapVersion:13}));
   },{raw,theme,tier,gardenId,key,backupKey,runId:saved.activeRun.context.runId});
   await install();await page.evaluate(()=>q.launch().begin());await page.waitForFunction(()=>q.map()?.ready);
   assert.equal(await page.evaluate(key=>q.cc.sys.localStorage.getItem(key),key),raw);
   await page.evaluate(gardenId=>q.map().enterGarden(gardenId),gardenId);await page.waitForFunction(()=>q.garden()?.model&&!q.garden().busy);
   const map=await page.evaluate(()=>({garden:q.garden().gardenId,number:q.garden().model.currentNumber,continueId:q.garden().model.continueId}));
   assert.deepEqual(map,{garden:`chapter.${theme}.intro`,number:count+1,continueId:id});
   // An artwork failure must not persist cleanup, remove the old bytes or spend a life.
   if(!cases.length){
    await page.evaluate(()=>{q.nav=System.get('chunks:///_virtual/SceneNavigation.ts');q.loadCommon=q.nav.adventureAssets.loadCommon;
     q.nav.adventureAssets.loadCommon=()=>Promise.reject(Error('synthetic resource failure'));});
    await page.evaluate(()=>q.garden().continueAdventure());assert.equal(await page.evaluate(key=>q.cc.sys.localStorage.getItem(key),key),raw);
    assert.equal(await page.evaluate(key=>q.cc.sys.localStorage.getItem(key),backupKey),null);
    await page.evaluate(()=>{q.nav.adventureAssets.loadCommon=q.loadCommon;});
   }
   await page.evaluate(()=>System.get('chunks:///_virtual/SceneNavigation.ts').loadAdventureScene('Shop'));
   await page.waitForFunction(()=>q.hub()?.ready&&!q.hub().busy);await page.evaluate(()=>q.hub().back());
   await page.waitForFunction(()=>q.garden()?.model&&!q.garden().busy);assert.equal(await page.evaluate(()=>q.garden().gardenId),`chapter.${theme}.intro`);
   assert.notEqual(await page.evaluate(()=>q.garden().mapView.getComponent(q.cc.ScrollView).getScrollOffset().y),8000,'old alias-route scroll caches must not move the current level off screen');
   await page.evaluate(()=>q.garden().continueAdventure());await page.waitForFunction(()=>q.battle()?.board&&!q.battle().busy);
   const after=await page.evaluate(()=>q.battle().app.snapshot());
   assert.equal(after.activeRun.context.levelId,id);assert.equal(after.activeRun.board.turn,0);assert.deepEqual(after.worldRoutes,{version:2});
   assert.equal(after.activeRun.context.growthRun.routeNumber,count+1);
   for(const field of ['wallet','character','inventory','materials','levels'])assert.deepEqual(after[field],saved[field],field);
   assert.equal(await page.evaluate(key=>q.cc.sys.localStorage.getItem(key),backupKey),raw);
   const board=after.activeRun.board;await page.evaluate(()=>q.battle().returnToMap());await page.waitForFunction(()=>q.garden()?.model&&!q.garden().busy);
   await page.evaluate(()=>q.garden().continueAdventure());await page.waitForFunction(()=>q.battle()?.board&&!q.battle().busy);
   assert.deepEqual(await page.evaluate(()=>q.battle().app.snapshot().activeRun.board),board);
   await page.screenshot({path:`${out}/${theme}-${tier}.png`});
   cases.push({retired:saved.activeRun.context.levelId,continueId:id,number:count+1,coldLaunch:true,legacyShopReturn:true,backedUp:true,exactNewResume:true});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',cases,errors,failed},null,2)+'\n');console.log(JSON.stringify({status:'passed',cases,errors,failed}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error({errors,failed});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
