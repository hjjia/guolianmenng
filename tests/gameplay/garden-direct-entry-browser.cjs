const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/garden-direct-entry/';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:720,height:1280},hasTouch:true}),errors=[],themes=[],warnings=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))warnings.push(m.text());});page.setDefaultTimeout(60000);
 const install=()=>page.evaluate(async source=>{const cc=await System.import('cc');System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll=false;window.f={cc,p:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
  wait:async fn=>{for(let n=0;n<1500;n++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Direct-entry wait timed out: '+cc.director.getScene()?.name);},best:eval('('+source+')'),
  adjacent:(board,a,z)=>{const ca=board.cells.find(c=>c.id===a),cz=board.cells.find(c=>c.id===z);if(!ca?.active||!cz?.active)return false;const dr=Math.abs(ca.row-cz.row),dc=Math.abs(ca.col-cz.col);if(Math.max(dr,dc)!==1)return false;return !dr||!dc||!!board.cells.find(c=>c.row===ca.row&&c.col===cz.col)?.active&&!!board.cells.find(c=>c.row===cz.row&&c.col===ca.col)?.active;}};},bestConnection.toString());
 const garden=()=>page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
 const battle=()=>page.waitForFunction(()=>f.b()?.app&&f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='none');
 const openGarden=async theme=>page.evaluate(async theme=>{await f.wait(()=>f.p()?.ready||f.g()?.model&&!f.g().busy);if(f.g()){await f.g().returnToMap();await f.wait(()=>f.p()?.ready);}await f.p().enterGarden('chapter.'+theme+'.intro');await f.wait(()=>f.g()?.model&&!f.g().busy);},theme);
 const state=()=>page.evaluate(()=>{const c=f.g(),point=n=>c.mapView.levelAnchor(n)?.getComponentInChildren('GardenLevelPointView');return {frontier:c.model.currentNumber,continueId:c.model.continueId,caption:c.footer.caption.string,hasSelection:'selectedId' in c.model||'selectNumber' in c,oldScale:point(6)?.pedestal.node.scale.x,hasRing:!!point(6)?.node.getChildByName('SelectionRing'),markerNumber:c.marker.target?.getComponent('GardenLevelPointView')?.numberLabel?.string,raw:f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'),visit:JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.garden.map.view.v1')||'{}')[c.gardenId]};});
 const click=async(type,value)=>{const p=await page.evaluate(({type,value})=>{let n;if(type==='point')n=f.g().mapView.levelAnchor(value).getComponentInChildren('GardenLevelPointView').button.node;else if(type==='footer')n=f.g().footer.button.node;else n=f.g().dialogs.actionNode(value);if(!n)throw Error('Missing click '+type+' '+value);const v=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return {x:r.x+v.x/s.width*r.width,y:r.y+(1-v.y/s.height)*r.height};},{type,value});await page.touchscreen.tap(p.x,p.y);};
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();
  await openGarden('fruit');
  await page.evaluate(()=>{const p=f.g().app.snapshot();p.activeRun=null;p.character.experience=30*76*75;const gardenIds=['fruit','pet','ocean'].flatMap(t=>['intro','advanced','master'].map(tier=>'chapter.'+t+'.'+tier));p.discoveries={known:[...gardenIds,'world.fruit','world.pet','world.ocean'],pending:[]};for(const t of ['fruit','pet','ocean'])for(let n=1;n<=6;n++)p.levels[t+'.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));f.cc.sys.localStorage.setItem('guolianmeng.garden.map.view.v1',JSON.stringify(Object.fromEntries(['fruit','pet','ocean'].map(t=>['chapter.'+t+'.intro',{selectedId:t+'.intro.002',currentNumber:7,offset:300}]))));f.g().reloadProgress();});
  for(const theme of ['fruit','pet','ocean']){
   if(theme!=='fruit')await openGarden(theme);
   await page.evaluate(()=>{f.g().reloadProgress();f.g().mapView.focus(6);});await page.waitForTimeout(100);
   const initial=await state();assert.equal(initial.frontier,7);assert.equal(initial.continueId,theme+'.intro.007');assert.equal(initial.caption,'开始第7关');assert.equal(initial.hasSelection,false);assert.equal(initial.hasRing,false);assert.equal(initial.oldScale,1);assert.equal(initial.markerNumber,'7');
   // The point itself starts its level. No persistent selection or second start button.
   await click('point',6);await battle();assert.equal(await page.evaluate(()=>f.b().level.id),theme+'.intro.006');
   await page.evaluate(()=>f.b().submit(f.b().app.hint()));await battle();
   const unfinished=await page.evaluate(()=>f.b().app.snapshot().activeRun);assert.equal(unfinished.board.turn,1);
   await page.evaluate(()=>f.b().returnToMap());await garden();await page.evaluate(()=>f.g().mapView.focus(6));await page.waitForTimeout(100);
   const resume=await state();assert.equal(resume.caption,'继续第6关');assert.equal(resume.markerNumber,'7');assert.equal(resume.oldScale,1);assert.equal(resume.hasRing,false);assert.equal(resume.hasSelection,false);assert.deepEqual(Object.keys(resume.visit).sort(),['currentNumber','layoutVersion','offset']);assert.equal(resume.visit.layoutVersion,10);
   // A cancelled replay cannot retarget the footer or replace the unfinished run.
   await click('point',5);await page.waitForFunction(()=>f.g()?.dialogs?.kind==='restart'&&!f.g().busy);
   assert.equal((await state()).raw,resume.raw);assert.equal((await state()).caption,'继续第6关');
   await click('dialog','CancelLevelChange');await page.waitForFunction(()=>f.g()?.dialogs?.kind==='none');
   const cancelled=await state();assert.equal(cancelled.raw,resume.raw);assert.equal(cancelled.continueId,resume.continueId);assert.equal(cancelled.oldScale,1);
   await click('footer');await battle();assert.deepEqual(await page.evaluate(()=>f.b().app.snapshot().activeRun),unfinished);
   await page.evaluate(()=>f.b().returnToMap());await garden();await page.evaluate(()=>f.g().mapView.focus(6));await page.waitForTimeout(100);
   await click('point',5);await page.waitForFunction(()=>f.g()?.dialogs?.kind==='restart'&&!f.g().busy);
   await page.evaluate(()=>f.g().enterNumber(4)); // Blocked by the active confirmation; cannot change its target.
   await click('dialog','ConfirmLevelChange');await battle();assert.equal(await page.evaluate(()=>f.b().level.id),theme+'.intro.005');
   assert.notEqual(await page.evaluate(()=>f.b().app.snapshot().activeRun.context.runId),unfinished.context.runId);
   // End the old replay with legal core transactions and display its real settlement.
   const outcome=await page.evaluate(async()=>{const c=f.b();for(let n=0;c.app.snapshot().activeRun.board.status==='ready'&&n<40;n++){const b=c.app.snapshot().activeRun.board,p=f.best(b,f.adjacent)||c.app.hint();if(!c.app.submit(p).accepted)throw Error('Invalid replay move');}const result=c.app.settlement();if(!result)throw Error('Replay did not settle');await c.board.render(c.app.snapshot().activeRun.board,c.theme);c.refreshView();c.showResult();return result.outcome;});
   await page.evaluate(()=>f.b().returnToMap());await garden();await page.evaluate(()=>f.g().mapView.focus(7));await page.waitForTimeout(100);
   const settled=await state();assert.equal(settled.frontier,7);assert.equal(settled.continueId,theme+'.intro.007');assert.equal(settled.caption,'开始第7关');assert.equal(settled.hasSelection,false);
   await page.screenshot({path:out+theme+'-frontier.jpg',type:'jpeg',quality:88});
   // Old view preferences remain harmless across a complete page reload.
   await page.evaluate(theme=>{const key='guolianmeng.garden.map.view.v1',v=JSON.parse(f.cc.sys.localStorage.getItem(key)||'{}');v['chapter.'+theme+'.intro']={selectedId:theme+'.intro.005',currentNumber:7,offset:300};f.cc.sys.localStorage.setItem(key,JSON.stringify(v));},theme);
   const raw=settled.raw;await page.reload({waitUntil:'networkidle'});await install();await openGarden(theme);
   const restored=await state();assert.equal(restored.continueId,theme+'.intro.007');assert.equal(restored.caption,'开始第7关');assert.equal(restored.raw,raw);
   await page.evaluate(()=>f.g().mapView.focus(8));await page.waitForTimeout(100);await click('point',8);await page.waitForFunction(()=>f.g()?.dialogs?.kind==='locked'&&!f.g().busy);assert.equal((await state()).raw,raw);await click('dialog','CloseLockedGarden');
   await click('footer');await battle();assert.equal(await page.evaluate(()=>f.b().level.id),theme+'.intro.007');
   await page.evaluate(()=>f.b().returnToMap());await garden();
   // No ongoing run leaks into the next theme's fresh fixture.
   await page.evaluate(()=>{const c=f.g(),p=c.app.snapshot();p.activeRun=null;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));c.reloadProgress();});
   themes.push({theme,initial:{...initial,raw:undefined},resume:{...resume,raw:undefined},cancelled:{...cancelled,raw:undefined},settled:{...settled,raw:undefined},outcome,legacyViewIgnored:true,exactResume:true,lockedReadOnly:true,directPointAndFooter:true});
   console.log(theme+' stateless point/continue flow passed');
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',themes,errors},null,2)+'\n');console.log(JSON.stringify({status:'passed',themes:3,noSelectionState:true,directEntry:true,cancelPreservesResume:true,legacyViewIgnored:true,settledReplayReturnsToFrontier:true,errors}));
 }catch(e){await page.screenshot({path:out+'failure.jpg',type:'jpeg',quality:88}).catch(()=>{});console.error(errors,warnings.slice(-20));console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,busy:f.g()?.busy,battleBusy:f.b()?.busy,battleBoard:!!f.b()?.board,notice:f.cc.director.getScene()?.getComponentInChildren('DiscoveryNoticeView')?.overlay?.active})).catch(()=>null));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
