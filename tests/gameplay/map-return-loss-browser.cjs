const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/map-return-loss/';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],cases=[];
 page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.stack||e.message));
 const install=()=>page.evaluate(async()=>{
  const cc=await System.import('cc');window.f={cc,s:()=>cc.director.getScene(),m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),a:()=>cc.director.getScene()?.getComponentInChildren('AtlasMapView'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,features:()=>cc.director.getScene()?.getComponentInChildren('MapFeaturesController')};
 });
 const atlas=()=>page.waitForFunction(()=>f.m()?.ready&&f.a()?.ready);
 const garden=()=>page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
 const battle=kind=>page.waitForFunction(kind=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind===kind,kind);
 const raw=()=>page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
 const tap=async alias=>{
  await page.waitForFunction(()=>!f.b()?.dialogs.panel||Math.abs(f.b().dialogs.panel.scale.x-1)<.002);
  const p=await page.evaluate(alias=>{const n=f.b().dialogs.actionNode(alias),w=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+w.x/s.width*r.width,y:r.y+(1-w.y/s.height)*r.height};},alias);
  await page.touchscreen.tap(p.x,p.y);
 };
 const atlasFocus=async id=>{
  const p=await page.evaluate(id=>{const a=f.a(),before=a.scroll.getScrollOffset().y;a.focus(id,0);return{before,expected:a.scroll.getScrollOffset().y,title:a.title.string};},id);
  assert.ok(Math.abs(p.before-p.expected)<2,JSON.stringify({id,...p}));return p;
 };
 const gardenFocus=async number=>{
  const p=await page.evaluate(number=>{const c=f.g(),scroll=c.mapView.getComponent(f.cc.ScrollView),before=scroll.getScrollOffset().y,visible=!!c.mapView.levelAnchor(number)?.activeInHierarchy;c.mapView.focus(number);const n=c.mapView.levelAnchor(number),height=f.cc.view.getVisibleSize().height;return{before,expected:scroll.getScrollOffset().y,visible,y:n.worldPosition.y,height};},number);
  assert.ok(Math.abs(p.before-p.expected)<2&&p.visible,JSON.stringify({number,...p}));assert.ok(p.y>216&&p.y<p.height-176);return p;
 };
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();await atlas();
  await page.evaluate(()=>{
   const p=f.m().app.snapshot();p.activeRun=null;p.wallet.coins=333;p.character.experience=30*76*75;
   const gardenIds=['fruit','pet','ocean'].map(t=>'chapter.'+t+'.intro');
   p.discoveries={known:['world.fruit','world.pet','world.ocean',...gardenIds],pending:[]};
   for(const t of ['fruit','pet','ocean'])for(let n=1;n<50;n++)p.levels[t+'.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};
   f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));
   f.cc.sys.localStorage.setItem('guolianmeng.atlas.visit.v1',JSON.stringify({version:3,x:0,y:0}));
   f.cc.sys.localStorage.setItem('guolianmeng.garden.map.view.v1',JSON.stringify(Object.fromEntries(gardenIds.map(id=>[id,{currentNumber:50,offset:0,layoutVersion:10}]))));
  });
  await page.reload({waitUntil:'networkidle'});await install();await atlas();await atlasFocus('chapter.ocean.intro');
  for(const theme of ['fruit','pet','ocean']){
   const id='chapter.'+theme+'.intro';
   await page.evaluate(id=>f.m().enterGarden(id),id);await garden();const initial=await gardenFocus(50);
   // Browse far away, return, and ensure the source realm replaces the remembered world-map pan.
   await page.evaluate(()=>{f.g().mapView.focus(2);return f.g().returnToMap();});await atlas();await atlasFocus(id);
   await page.evaluate(id=>f.m().enterGarden(id),id);await garden();await gardenFocus(50);
   // Shop returns obey the same progress focus, while preserving the unfinished archive.
   const archive=await raw();await page.evaluate(()=>{f.g().mapView.focus(2);return f.features().open('shop');});
   await page.waitForFunction(()=>f.s()?.getComponentInChildren('ShopController')?.ready);
   await page.evaluate(()=>System.get('chunks:///_virtual/SceneNavigation.ts').returnFromShop());await garden();await gardenFocus(50);assert.equal(await raw(),archive);
   await page.evaluate(()=>f.g().continueAdventure());await battle('none');
   const before=await page.evaluate(()=>f.b().app.snapshot());let moves=0;
   while(await page.evaluate(()=>f.b().app.snapshot().activeRun.board.status==='ready')){
    assert.ok(moves++<25);await page.evaluate(()=>f.b().submit(f.b().app.hint()));await page.waitForFunction(()=>!f.b().busy);
   }
   await battle('result');
   const loss=await page.evaluate(()=>{const c=f.b(),p=c.app.snapshot();return{run:p.activeRun,result:c.app.settlement(),wallet:p.wallet,experience:p.character.experience,levels:p.levels,inventory:p.inventory,key:c.dialogs.content.key,skin:c.dialogs.content.frame.skin,goals:['RedGoal','PurpleGoal','ThirdGoal'].map(s=>c.dialogs.content.find(s+'Value').getComponent(f.cc.Label).string),actions:['RetryLevel','LossSettings','LossMap'].map(a=>!!c.dialogs.actionNode(a)?.activeInHierarchy)};});
   assert.equal(loss.result.outcome,'lost');assert.equal(loss.run.board.steps,0);assert.ok(loss.run.board.objectives.some(g=>g.remaining>0));
   assert.equal(loss.key,'Loss');assert.equal(loss.skin,['fruit','pet','ocean'].indexOf(theme)+1);assert.ok(loss.actions.every(Boolean));
   assert.deepEqual(loss.goals,loss.run.board.objectives.map(g=>String(g.remaining)));
   assert.deepEqual([loss.result.coins,loss.result.experience,loss.result.stars],[0,0,0]);assert.deepEqual(loss.levels,before.levels);assert.deepEqual(loss.inventory,before.inventory);assert.ok(loss.wallet.coins>=before.wallet.coins&&loss.experience>=before.character.experience);
   const saved=await raw();await page.screenshot({path:out+theme+'-loss.png'});
   await tap('LossSettings');await battle('pause');await tap('ResumeGame');await battle('result');assert.equal(await raw(),saved);
   // A saved defeat must reopen through Launch with no extra rewards or accidental restart.
   await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});await install();
   await page.waitForFunction(()=>f.s()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.s().getComponentInChildren('LaunchScreen').begin());await battle('result');assert.equal(await raw(),saved);
   if(theme==='ocean'){
    await tap('LossMap');await garden();await gardenFocus(50);
    await page.evaluate(()=>f.g().continueAdventure());await battle('none');
   }else{
    await tap('RetryLevel');await battle('intro');
    assert.deepEqual(await page.evaluate(()=>['RedGoal','PurpleGoal','ThirdGoal'].map(s=>f.b().dialogs.content.find(s+'Value').getComponent(f.cc.Label).string)),loss.run.board.objectives.map(g=>String(g.required)));
    await page.screenshot({path:out+theme+'-intro.png'});await tap('StartLevel');await battle('none');
   }
   const retry=await page.evaluate(()=>f.b().app.snapshot().activeRun);assert.notEqual(retry.context.runId,loss.run.context.runId);assert.notEqual(retry.context.seed,loss.run.context.seed);assert.equal(retry.board.turn,0);assert.equal(retry.board.status,'ready');
   const unfinished=await raw();await page.evaluate(()=>f.b().returnToMap());await garden();await gardenFocus(50);assert.equal(await raw(),unfinished);
   await page.setViewportSize({width:768,height:1024});await page.waitForTimeout(250);await gardenFocus(50);await page.screenshot({path:out+theme+'-focused-tablet.png'});
   await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);
   await page.evaluate(()=>f.g().returnToMap());await atlas();await atlasFocus(id);
   // End this isolated fixture before checking the next theme.
   await page.evaluate(()=>{const p=f.m().app.snapshot();p.activeRun=null;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));f.m().reloadProgress();});
   cases.push({theme,moves,initial,lossRestored:true,retry:true,mapAndShopFocus:true});console.log(theme+' loss, retry and automatic map focus passed');
  }
  // The world map also ignores a manual pan after a shop visit.
  await page.evaluate(()=>{f.a().focus('chapter.fruit.intro',0);return f.features().open('shop');});await page.waitForFunction(()=>f.s()?.getComponentInChildren('ShopController')?.ready);
  await page.evaluate(()=>System.get('chunks:///_virtual/SceneNavigation.ts').returnFromShop());await atlas();await atlasFocus('chapter.ocean.intro');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',cases,errors},null,2)+'\n');console.log(JSON.stringify({status:'passed',themes:3,actualDefeats:true,lossReloadAndRetry:true,automaticFocus:true,errors}));
 }catch(e){await page.screenshot({path:out+'failure.png'}).catch(()=>{});console.error(errors);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
