const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {gesture,tap}=require('./browser-helpers.cjs');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/fruit-growth/';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']}),cases=[];
 try{
 // A fixed winning attempt followed by a losing replay under the current refill recipe.
 for(const fixture of [{stage:8,sequence:1},{stage:9,sequence:5},{stage:10,sequence:4}]){
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true}),page=await context.newPage(),errors=[],warnings=[],browserNotices=[];
  page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='error'){
   const message=m.text();
   // Chromium may report this for synthetic touch events after viewport resizing. Keep it in the report.
   if(message.startsWith('Ignored attempt to cancel a touchstart event with cancelable=false'))browserNotices.push(message);
   else warnings.push(message);
  }});
  const install=()=>page.evaluate(async src=>{const cc=await System.import('cc');System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll=false;
   window.f={cc,m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
    best:eval('('+src+')'),adjacent:(board,a,z)=>{const x=board.cells.find(c=>c.id===a),y=board.cells.find(c=>c.id===z);return !!x?.active&&!!y?.active&&!x.obstacle&&!y.obstacle&&!x.fixture&&!y.fixture&&a!==z&&Math.max(Math.abs(x.row-y.row),Math.abs(x.col-y.col))===1;}};
  },growthConnection.toString());
  const atlas=()=>page.waitForFunction(()=>f.m()?.ready&&!f.m().busy),garden=()=>page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
  const battle=kind=>page.waitForFunction(kind=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind===kind&&(!f.b().dialogs.panel||Math.abs(f.b().dialogs.panel.scale.x-1)<.002),kind);
  const snap=()=>page.evaluate(()=>f.b().app.snapshot());
  const raw=()=>page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
  const goals=()=>page.evaluate(()=>['RedGoal','PurpleGoal','ThirdGoal'].map(name=>{const c=f.b().dialogs.content;return{active:c.find(name).activeInHierarchy,value:c.find(name+'Value').getComponent(f.cc.Label).string,icon:c.find(name+'Icon').getComponent(f.cc.Sprite).spriteFrame.uuid};}).filter(g=>g.active));
  const enter=async()=>{await atlas();await page.evaluate(()=>f.m().enterGarden('chapter.fruit.intro'));await garden();};
  const nextPath=()=>page.evaluate(()=>{const c=f.b();return f.best(c.app.snapshot().activeRun.board,f.adjacent)||c.app.hint();});
  const visuals=()=>page.evaluate(()=>{const c=f.b(),b=c.app.snapshot().activeRun.board;return b.mechanic.plants.map(p=>{const node=c.board.mechanicNodes.get(p.id),art=p.mature?c.art.plantMature:p.progress?c.art.plantGrowing:c.art.plantSeedling;return{id:p.id,progress:p.progress,required:p.required,label:node.getChildByPath('PlantProgress/Progress').getComponent(f.cc.Label).string,icon:node.getChildByName('PlantVisual').getComponent(f.cc.Sprite).spriteFrame.uuid,expected:art.uuid,piece:c.board.nodes.has(p.cell),open:p.opens.map(id=>b.cells.find(c=>c.id===id).active)};});});
  const assertVisuals=async()=>{for(const v of await visuals()){assert.equal(v.label,`${v.progress}/${v.required}`);assert.equal(v.icon,v.expected);assert.equal(v.piece,false);assert.ok(v.open.every(open=>open===(v.progress===v.required)));}
   assert.ok(await page.evaluate(()=>f.b().hud.root.getChildByPath('GoalCard/BridgeDevice/MechanicGuide').children.length<=4));};
  try{
   await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();await atlas();
   await page.evaluate(({stage,sequence})=>{const p=f.m().app.snapshot();p.activeRun=null;p.nextRunSequence=sequence;p.wallet.coins=333;p.character.experience=120;
    for(let n=1;n<stage;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};
    p.discoveries={known:['world.fruit','chapter.fruit.intro','world.pet','chapter.pet.intro'],pending:[]};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));
   },fixture);
   await page.reload({waitUntil:'networkidle'});await install();await enter();await page.evaluate(n=>f.g().mapView.focus(n),fixture.stage);await page.waitForTimeout(150);
   const point=await page.evaluate(n=>{const node=f.g().mapView.levelAnchor(n).getComponentInChildren('GardenLevelPointView').button.node,w=node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+w.x/s.width*r.width,y:r.y+(1-w.y/s.height)*r.height};},fixture.stage);
   await page.touchscreen.tap(point.x,point.y);await battle('none');await assertVisuals();const opening=await snap(),plantCount=opening.activeRun.board.mechanic.plants.length;
   assert.equal(opening.activeRun.board.rulesVersion,'local-v4');assert.equal(plantCount,fixture.stage===10?2:1);
   await page.evaluate(()=>f.b().showIntro());await battle('intro');
   const intro=await goals();assert.equal(intro.at(-1).value,String(plantCount));assert.equal(intro.at(-1).icon,await page.evaluate(()=>f.b().art.plantMature.uuid));
   for(const size of [{width:390,height:844},{width:360,height:640},{width:768,height:1024}]){
    await page.setViewportSize(size);await page.waitForTimeout(150);await page.screenshot({path:out+`stage-${fixture.stage}-intro-${size.width}.png`});
   }
   await page.setViewportSize({width:390,height:844});await page.waitForTimeout(150);await tap(page,'StartLevel');await battle('none');
   await page.screenshot({path:out+`stage-${fixture.stage}-board.png`});
   const plantCell=opening.activeRun.board.mechanic.plants[0].cell,untouched=await raw();await gesture(page,[plantCell]);assert.equal(await raw(),untouched);
   await tap(page,'HammerTool');await gesture(page,[plantCell]);assert.equal(await raw(),untouched);await page.evaluate(()=>f.b().cancelHammer());
   await tap(page,'MechanicGuide');await battle('bridge');assert.ok((await page.evaluate(()=>f.b().dialogs.content.find('Purpose').getComponent(f.cc.Label).string)).includes('指定'));
   await page.screenshot({path:out+`stage-${fixture.stage}-help.png`});await tap(page,'CloseBridgeHelp');await battle('none');assert.equal(await raw(),untouched);
   let turns=0,independent=false,restored=false;
   while((await snap()).activeRun.board.status==='ready'){
    assert.ok(turns++<20);const path=await nextPath(),before=await snap();
    if(turns===1){
     const saved=await raw();await page.evaluate(()=>{const c=f.b();f.storage=c.app.repository.storage;c.app.repository.storage={getItem:k=>f.storage.getItem(k),setItem:()=>{throw Error('test quota');}};});
     await page.evaluate(p=>f.b().submit(p),path);assert.deepEqual(await snap(),before);assert.equal(await raw(),saved);await assertVisuals();
     await page.evaluate(()=>{f.b().app.repository.storage=f.storage;});
    }
    await gesture(page,path);await page.waitForFunction(()=>!f.b().busy);const after=await snap();assert.equal(after.activeRun.board.turn,before.activeRun.board.turn+1);await assertVisuals();
    const plants=after.activeRun.board.mechanic.plants;
    if(plants.length===2&&plants.some(p=>p.mature)&&plants.some(p=>!p.mature)){independent=true;await page.screenshot({path:out+'independent-regions.png'});}
    if(turns===1&&after.activeRun.board.status==='ready'){
     const saved=await raw();await page.evaluate(()=>f.b().returnToMap());await garden();await page.reload({waitUntil:'networkidle'});await install();await enter();await page.evaluate(()=>f.g().continueAdventure());await battle('none');
     assert.equal(await raw(),saved);assert.deepEqual(await snap(),after);await assertVisuals();restored=true;
    }
   }
   await battle('result');const won=await snap();assert.equal(won.activeRun.board.status,'won');assert.ok(won.activeRun.board.mechanic.plants.every(p=>p.mature));
   assert.deepEqual(won.inventory,opening.inventory);assert.ok(won.wallet.coins>opening.wallet.coins);assert.ok(restored);
   if(fixture.stage===10)assert.ok(independent,'Two plants must mature independently during real play');
   await page.screenshot({path:out+`stage-${fixture.stage}-win.png`});console.log(`Stage ${fixture.stage}: real map entry, no-tool win, independent growth and exact restore passed (${turns} moves)`);
   if(fixture.stage===10){
    await tap(page,'ReplayLevel');await battle('intro');assert.equal((await goals()).at(-1).value,'2');await tap(page,'StartLevel');await battle('none');
    while((await snap()).activeRun.board.status==='ready'){await page.evaluate(p=>f.b().submit(p),await nextPath());await page.waitForFunction(()=>!f.b().busy);}
    await battle('result');const lost=await snap();assert.equal(lost.activeRun.board.status,'lost');assert.equal(lost.activeRun.settlement.coins,0);
    const remaining=lost.activeRun.board.mechanic.plants.filter(p=>!p.mature).length;assert.ok(remaining>0);assert.equal((await goals()).at(-1).value,String(remaining));
    await page.screenshot({path:out+'growth-loss.png'});const saved=await raw();
    await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});await install();await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
    await page.evaluate(()=>f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin());await battle('result');assert.equal(await raw(),saved);assert.equal((await goals()).at(-1).value,String(remaining));
    await tap(page,'RetryLevel');await battle('intro');assert.equal((await goals()).at(-1).value,'2');assert.ok((await snap()).activeRun.board.mechanic.plants.every(p=>p.progress===0));
   }
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);cases.push({...fixture,turns,restored,independent,quotaRollback:true,errors,warnings,browserNotices});
  }catch(e){await page.screenshot({path:out+`stage-${fixture.stage}-failure.png`}).catch(()=>{});console.error(errors,warnings);console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,busy:f.b()?.busy,kind:f.b()?.dialogs.kind,profile:f.b()?.app.snapshot()})).catch(()=>null));throw e;}
  finally{await context.close();}
 }
 fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',cases},null,2)+'\n');console.log(JSON.stringify({status:'passed',cases}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
