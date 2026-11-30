const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {gesture,tap}=require('./browser-helpers.cjs');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/crate-obstacles/';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],warnings=[],cases=[];
 page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='error')warnings.push(m.text());});
 const install=()=>page.evaluate(async source=>{const cc=await System.import('cc');System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll=false;
  window.f={cc,m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
   best:eval('('+source+')'),adjacent:(b,a,z)=>{const x=b.cells.find(c=>c.id===a),y=b.cells.find(c=>c.id===z);return x?.active&&y?.active&&!x.obstacle&&!y.obstacle&&a!==z&&Math.max(Math.abs(x.row-y.row),Math.abs(x.col-y.col))===1;}};
 },bestConnection.toString());
 const atlas=()=>page.waitForFunction(()=>f.m()?.ready&&!f.m().busy);
 const garden=()=>page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
 const battle=kind=>page.waitForFunction(kind=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind===kind&&(!f.b().dialogs.panel||Math.abs(f.b().dialogs.panel.scale.x-1)<.002),kind);
 const raw=()=>page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
 const snap=()=>page.evaluate(()=>f.b().app.snapshot());
 const goals=()=>page.evaluate(()=>['RedGoal','PurpleGoal','ThirdGoal'].map(s=>{const c=f.b().dialogs.content,n=c.find(s);return{active:n.activeInHierarchy,value:c.find(s+'Value').getComponent(f.cc.Label).string,icon:c.find(s+'Icon').getComponent(f.cc.Sprite).spriteFrame.uuid};}));
 const enter=async()=>{await atlas();await page.evaluate(()=>f.m().enterGarden('chapter.fruit.intro'));await garden();};
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();await atlas();
  await page.evaluate(()=>{const p=f.m().app.snapshot();p.activeRun=null;p.nextRunSequence=1;p.wallet.coins=333;p.character.experience=120;
   for(let i=1;i<=6;i++)p.levels['fruit.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};
   p.discoveries={known:['world.fruit','chapter.fruit.intro','world.pet','chapter.pet.intro'],pending:[]};
   f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));});
  await page.reload({waitUntil:'networkidle'});await install();await enter();
  await page.evaluate(()=>f.g().mapView.focus(7));await page.waitForTimeout(150);
  const point=await page.evaluate(()=>{const n=f.g().mapView.levelAnchor(7).getComponentInChildren('GardenLevelPointView').button.node,w=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+w.x/s.width*r.width,y:r.y+(1-w.y/s.height)*r.height};});
  await page.touchscreen.tap(point.x,point.y);await battle('none');
  console.log('Normal map point entered crate sample');
  // Map points deliberately skip the intro; exercise the existing intro surface separately.
  await page.evaluate(()=>f.b().showIntro());await battle('intro');
  assert.equal((await snap()).activeRun.board.rulesVersion,'local-v3');assert.equal((await snap()).activeRun.board.steps,10);
  const intro=await goals();assert.deepEqual(intro.map(g=>g.value),['18','18','6']);assert.ok(intro.every(g=>g.active));
  assert.equal(intro[2].icon,await page.evaluate(()=>f.b().art.crate.uuid));
  for(const size of [{width:390,height:844},{width:360,height:640},{width:768,height:1024}]){
   await page.setViewportSize(size);await page.waitForTimeout(200);await page.screenshot({path:out+`intro-${size.width}.png`});
  }
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);await tap(page,'StartLevel');await battle('none');
  const visuals=await page.evaluate(()=>{const c=f.b(),b=c.app.snapshot().activeRun.board;return b.cells.filter(x=>x.obstacle).map(x=>({cell:x.id,hp:x.obstacle.hp,label:c.board.obstacleNodes.get(x.id).getChildByName('Durability'),icon:c.board.obstacleNodes.get(x.id).getChildByName('CrateVisual').getComponent(f.cc.Sprite).spriteFrame.uuid,expected:x.obstacle.hp===2?c.art.crateReinforced.uuid:c.art.crate.uuid,piece:c.board.nodes.has(x.id)}));});
  assert.equal(visuals.length,6);for(const v of visuals){assert.equal(v.label,null);assert.equal(v.icon,v.expected);assert.equal(v.piece,false);}
  await page.screenshot({path:out+'board.png'});
  console.log('Intro layouts, goal icons and all crate durability visuals passed');
  const opening=await raw();await gesture(page,['r2c4']);await battle('none');assert.equal(await raw(),opening);
  await tap(page,'CrateGuide');await battle('bridge');
  assert.ok((await page.evaluate(()=>f.b().dialogs.content.find('Purpose').getComponent(f.cc.Label).string)).includes('相邻'));
  await page.screenshot({path:out+'help.png'});await tap(page,'CloseBridgeHelp');await battle('none');assert.equal(await raw(),opening);
  let turns=0;
  while((await snap()).activeRun.board.status==='ready'){
   assert.ok(turns++<11);const path=await page.evaluate(()=>{const c=f.b(),b=c.app.snapshot().activeRun.board;return f.best(b,f.adjacent)||c.app.hint();});
   const before=await snap();await gesture(page,path);await page.waitForFunction(()=>!f.b().busy);
   const after=await snap();assert.equal(after.activeRun.board.turn,before.activeRun.board.turn+1);
   for(const cell of before.activeRun.board.cells.filter(c=>c.obstacle)){
    const now=after.activeRun.board.cells.find(c=>c.id===cell.id);assert.ok(cell.obstacle.hp-(now.obstacle?.hp||0)<=1);
   }
   if(turns===1){
    const saved=await raw();await page.evaluate(()=>f.b().returnToMap());await garden();await page.reload({waitUntil:'networkidle'});await install();await enter();
    await page.evaluate(()=>f.g().continueAdventure());await battle('none');assert.equal(await raw(),saved);assert.deepEqual(await snap(),after);
    cases.push({midRunReload:true});
    console.log('Exact mid-run map return and reload passed');
   }
  }
  await battle('result');const won=await snap();assert.equal(won.activeRun.board.status,'won');assert.equal(won.activeRun.board.crateObjective.remaining,0);
  assert.equal(won.inventory.hammer,3);assert.equal(won.inventory.shuffle,3);assert.equal(won.activeRun.boostersUsed.hammer,0);
  assert.ok(won.wallet.coins>333);await page.screenshot({path:out+'win.png'});
  const wonRaw=await raw();assert.deepEqual(await page.evaluate(()=>{const {LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts');const {LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');return new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN).snapshot();}),won);assert.equal(await raw(),wonRaw);
  cases.push({wonWithoutBoosters:true,turns});
  console.log('No-booster win and one-time reward passed');
  await tap(page,'ReplayLevel');await battle('intro');assert.deepEqual((await goals()).map(g=>g.value),['18','18','6']);await tap(page,'StartLevel');await battle('none');
  while((await snap()).activeRun.board.status==='ready'){
   await page.evaluate(()=>f.b().submit(f.b().app.hint()));await page.waitForFunction(()=>!f.b().busy);
  }
  await battle('result');const loss=await snap();assert.equal(loss.activeRun.board.status,'lost');assert.ok(loss.activeRun.board.crateObjective.remaining>0);
  const lossGoals=await goals();assert.deepEqual(lossGoals.map(g=>g.value),[...loss.activeRun.board.objectives.map(g=>String(g.remaining)),String(loss.activeRun.board.crateObjective.remaining)]);
  assert.equal(lossGoals[2].icon,await page.evaluate(()=>f.b().art.crate.uuid));assert.equal(loss.activeRun.settlement.coins,0);
  // Playing can independently earn daily quest coins; defeat itself grants zero settlement rewards.
  assert.ok(loss.wallet.coins>=won.wallet.coins);assert.deepEqual(loss.levels,won.levels);await page.screenshot({path:out+'loss.png'});
  const lostRaw=await raw();await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});await install();
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(()=>f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin());await battle('result');assert.equal(await raw(),lostRaw);
  assert.deepEqual((await goals()).map(g=>g.value),lossGoals.map(g=>g.value));
  await tap(page,'RetryLevel');await battle('intro');assert.deepEqual((await goals()).map(g=>g.value),['18','18','6']);
  cases.push({lossGoalVisible:true,lossReloadExact:true,retryRestoresCrates:true});
  await tap(page,'StartLevel');await battle('none');
  const hammerBefore=await snap();
  await tap(page,'HammerTool');await gesture(page,['r2c4']);await battle('none');
  const hammerAfter=await snap();assert.equal(hammerAfter.activeRun.board.steps,hammerBefore.activeRun.board.steps);
  assert.equal(hammerAfter.activeRun.board.cells.find(c=>c.id==='r2c4').obstacle.hp,1);
  assert.equal(hammerAfter.inventory.hammer,hammerBefore.inventory.hammer-1);
  assert.equal(await page.evaluate(()=>f.b().board.obstacleNodes.get('r2c4').getChildByName('CrateVisual').getComponent(f.cc.Sprite).spriteFrame.uuid === f.b().art.crate.uuid),true);
  const beforeQuota=await raw();
  await page.evaluate(()=>{const c=f.b();f.storage=c.app.repository.storage;c.app.repository.storage={getItem:k=>f.storage.getItem(k),setItem:()=>{throw Error('test quota');}};});
  await tap(page,'HammerTool');await gesture(page,['r2c4']);await battle('none');assert.equal(await raw(),beforeQuota);assert.deepEqual(await snap(),hammerAfter);
  assert.equal(await page.evaluate(()=>f.b().board.obstacleNodes.get('r2c4').getChildByName('CrateVisual').getComponent(f.cc.Sprite).spriteFrame.uuid === f.b().art.crate.uuid),true);
  await page.evaluate(()=>{f.b().app.repository.storage=f.storage;f.b().cancelHammer();});
  cases.push({directHammerGesture:true,quotaPreservesBoardAndStock:true});
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
  fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',visuals,cases,errors,warnings},null,2)+'\n');console.log(JSON.stringify({status:'passed',cases,errors}));
 }catch(e){await page.screenshot({path:out+'failure.png'}).catch(()=>{});console.error(errors,warnings.slice(-15));console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,busy:f.b()?.busy,kind:f.b()?.dialogs.kind,board:f.b()?.app.snapshot().activeRun.board})).catch(()=>null));throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
