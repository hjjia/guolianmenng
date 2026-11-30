const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/victory-dialog/';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:720,height:1280},hasTouch:true}),errors=[],cases=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 page.on('console',m=>{if(m.type()==='error'&&/Missing .* in|\[GameplayScreen\]/.test(m.text()))errors.push(m.text());});
 const install=async()=>page.evaluate(async source=>{
  const cc=await System.import('cc');window.f={cc,b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
   wait:async fn=>{for(let n=0;n<2000;n++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Victory runtime wait timed out');},
   best:eval('('+source+')'),
   adjacent:(board,a,z)=>{const ca=board.cells.find(v=>v.id===a),cb=board.cells.find(v=>v.id===z);if(!ca?.active||!cb?.active)return false;const dr=Math.abs(ca.row-cb.row),dc=Math.abs(ca.col-cb.col);if(Math.max(dr,dc)!==1)return false;if(dr&&dc)return !!board.cells.find(v=>v.row===ca.row&&v.col===cb.col)?.active&&!!board.cells.find(v=>v.row===cb.row&&v.col===ca.col)?.active;return true;}};
 },bestConnection.toString());
 const wait=async kind=>page.waitForFunction(kind=>{const c=f.b();return c?.app&&!c.busy&&c.dialogs.kind===kind&&(!c.dialogs.panel||Math.abs(c.dialogs.panel.scale.x-1)<.002);},kind,{timeout:60000});
 const click=async alias=>{const p=await page.evaluate(alias=>{const c=f.b(),node=alias==='DismissDiscovery'?f.cc.director.getScene().getComponentInChildren('DiscoveryNoticeView')?.later?.node:c.dialogs.actionNode(alias);if(!node)throw Error('Missing bound action '+alias);const world=node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),canvas=document.querySelector('canvas').getBoundingClientRect(),size=f.cc.view.getVisibleSize();return {x:canvas.x+world.x/size.width*canvas.width,y:canvas.y+(size.height-world.y)/size.height*canvas.height};},alias);await page.touchscreen.tap(p.x,p.y);};
 const read=()=>page.evaluate(()=>{const c=f.b(),ui=c.dialogs.content,p=c.app.snapshot(),s=c.app.settlement();return {theme:c.theme.definition.id,kind:c.dialogs.kind,key:ui.key,skin:ui.frame.skin,level:c.level.id,result:s,labels:Object.fromEntries(ui.section.getComponentsInChildren(f.cc.Label).map(l=>[l.node.name,l.string])),actions:['ExperienceReward','NextLevel','ReplayLevel','ResultMap'].map(key=>({key,bound:!!ui.actionNode(key)?.activeInHierarchy})),coins:p.wallet.coins,experience:p.character.experience,raw:f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')};});
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();
  await page.evaluate(async()=>{
   const {cc,wait}=f;await wait(()=>cc.director.getScene()?.getComponentInChildren('MapPageController')?.ready);
   await cc.director.getScene().getComponentInChildren('MapPageController').enterGarden('chapter.fruit.intro');
   await wait(()=>cc.director.getScene()?.getComponentInChildren('GardenMapController')?.model&&!cc.director.getScene().getComponentInChildren('GardenMapController').busy);
   void cc.director.getScene().getComponentInChildren('GardenMapController').continueAdventure(true);
   await wait(()=>f.b()?.app&&f.b()?.board&&!f.b().busy);f.b().closeDialog();
   const p=f.b().app.snapshot();p.character.experience=30*76*75;cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));
  });
  for(const [skin,theme]of ['fruit','pet','ocean'].entries())for(let attempt=0;attempt<2;attempt++){
   const id=theme+'.intro.001';
   await page.evaluate(async id=>{await f.b().startLevel(id);await f.wait(()=>f.b()?.app&&!f.b().busy&&f.b().level.id===id);f.b().closeDialog();f.b().board.stopGuide();f.b().syncInput();},id);
   const before=await page.evaluate(()=>{const p=f.b().app.snapshot();return {coins:p.wallet.coins,experience:p.character.experience};});
   let moves=0,committed;
   // Legal controller submissions play the real clear, refill, harvest and result lifecycle.
   while(await page.evaluate(()=>f.b().app.snapshot().activeRun.board.status==='ready')){
    assert.ok(moves++<40,'autoplay did not finish '+id);
    committed=await page.evaluate(()=>{const c=f.b(),board=c.app.snapshot().activeRun.board,path=f.best(board,f.adjacent)||c.app.hint();if(!path)throw Error('No legal move');c.submit(path);const p=c.app.snapshot();return {coins:p.wallet.coins,experience:p.character.experience};});
    await page.waitForFunction(()=>!f.b().busy,null,{timeout:60000});
   }
   await wait('result');await page.waitForTimeout(800);
   let result=await read();
   assert.equal(result.result.outcome,'won',JSON.stringify({theme,attempt,result}));assert.equal(result.key,'Win');assert.equal(result.skin,skin+1);
   assert.equal(result.result.firstClear,attempt===0);assert.equal(result.labels.ScoreValue,String(result.result.score));assert.equal(result.labels.CoinValue,'+'+result.result.coins);assert.equal(result.labels.ExperienceValue,'+'+result.result.experience);
   // Daily quests can also pay during real play. The dialog must preserve the committed totals.
   assert.equal(result.coins,committed.coins);assert.equal(result.experience,committed.experience);
   assert.ok(result.coins>=before.coins+result.result.coins);assert.ok(result.experience>=before.experience+result.result.experience);assert.ok(result.actions.every(a=>a.bound),JSON.stringify(result.actions));
   await page.screenshot({path:out+theme+'-'+(attempt?'replay':'first')+'.jpg',type:'jpeg',quality:88});
   // Opening XP and returning must not grant the result a second time.
   const raw=result.raw;await click('ExperienceReward');await wait('profile');
   assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('TotalExperienceValue').getComponent(f.cc.Label).string),String(result.experience));
   await click('CloseProfile');await wait('result');assert.equal((await read()).raw,raw);
   await page.evaluate(()=>f.b().showResult());await wait('result');assert.equal((await read()).raw,raw);
   if(theme==='ocean'&&attempt===0){
    // This is the user's failure state: a saved win must reopen without reissuing rewards.
    await page.goto(process.env.COCOS_GAMEPLAY_URL||new URL('/',page.url()).href,{waitUntil:'networkidle'});await install();
    await page.evaluate(async()=>{await f.wait(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);await f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin();});
    await wait('result');const restored=await read();assert.equal(restored.raw,raw);assert.ok(restored.actions.every(a=>a.bound));
    await page.screenshot({path:out+'ocean-restored-win.jpg',type:'jpeg',quality:88});
   }
   cases.push({theme,attempt:attempt+1,moves,...result,raw:undefined,experienceBrowsingReadOnly:true});
   const action=theme==='ocean'&&attempt===1?'ResultMap':attempt?'ReplayLevel':'NextLevel';
   await click(action);
   if(action==='ResultMap'){
    await page.waitForFunction(()=>{const s=f.cc.director.getScene(),g=s?.getComponentInChildren('GardenMapController');return s?.name==='GardenMap'&&g?.model&&(!g.busy||s.getComponentInChildren('DiscoveryNoticeView')?.overlay?.active);});
    if(await page.evaluate(()=>!!f.cc.director.getScene().getComponentInChildren('DiscoveryNoticeView')?.overlay?.active))await click('DismissDiscovery');
    await page.waitForFunction(()=>!f.cc.director.getScene().getComponentInChildren('GardenMapController').busy);
   }
   else{await wait('intro');assert.equal(await page.evaluate(()=>f.b().level.id),theme+'.intro.'+(action==='NextLevel'?'002':'001'));}
   console.log(theme+' '+(attempt?'replay':'first clear')+' passed');
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',cases,savedOceanWinRestored:true,errors},null,2)+'\n');
  console.log(JSON.stringify({status:'passed',wins:cases.length,themes:3,firstClearAndReplay:true,experienceBrowsingReadOnly:true,savedOceanWinRestored:true,navigation:true,errors}));
 }catch(e){await page.screenshot({path:out+'failure.jpg',type:'jpeg',quality:88}).catch(()=>{});console.error(errors);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
