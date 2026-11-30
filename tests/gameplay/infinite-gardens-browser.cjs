const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
(async()=>{
 const out='temp/gameplay-checks/infinite-gardens/';fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:720,height:1280},hasTouch:true}),errors=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='warning'&&/\[(Garden|Gameplay|MapPage)/.test(m.text()))console.error(m.text());});
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});
  // Atlas flow covers one-shot discoveries; this suite dismisses them while checking continuation.
  await page.evaluate(async()=>{
   const cc=await System.import('cc');window.flow={cc,scene:()=>cc.director.getScene(),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),p:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
    wait:async fn=>{for(let n=0;n<1000;n++){const notice=cc.director.getScene()?.getComponentInChildren('DiscoveryNoticeView');if(notice?.overlay?.active)notice.later.node.emit(cc.Button.EventType.CLICK);if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Runtime wait timed out: '+cc.director.getScene()?.name)},
    load:name=>new Promise((r,j)=>cc.director.loadScene(name,e=>e?j(e):r())),emit:button=>button.node.emit(cc.Button.EventType.CLICK)};
  });
  await page.evaluate(async()=>{const {p,g,wait}=flow;await wait(()=>p()?.ready);await p().enterGarden('chapter.fruit.intro');await wait(()=>g()?.model&&!g().busy);});
  const opening=await page.evaluate(()=>{const c=flow.g(),v=c.mapView;return {current:c.model.currentNumber,max:c.model.maxPreview,selected:c.model.continueId,physical:v.segments.length,active:v.segments.flatMap(s=>s.anchors.filter(a=>a.activeInHierarchy)).length};});
  assert.deepEqual(opening,{current:1,max:11,selected:'fruit.intro.001',physical:4,active:11});
  await page.screenshot({path:out+'opening.jpg',type:'jpeg',quality:85});
  console.log('Opening map passed');
  const seventh=await page.evaluate(async()=>{
   const {cc,g,p,scene,wait}=flow,c=g(),profile=c.app.snapshot();
   for(let n=1;n<=6;n++)profile.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:2000,bestStars:2};
   cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(profile));c.reloadProgress();c.mapView.focus(7);
   const result={current:c.model.currentNumber,max:c.model.maxPreview,selected:c.model.continueId,canPlay:c.app.canEnter('fruit.intro.007'),flower:c.app.canEnter('fruit.advanced.001'),forest:c.app.canEnter('pet.intro.001')};
   void c.enterNumber(7);await wait(()=>scene()?.name==='Battle'&&flow.b()?.board&&!flow.b().busy);return result;
  });
  assert.deepEqual(seventh,{current:7,max:17,selected:'fruit.intro.007',canPlay:true,flower:false,forest:true});
  console.log('Seventh-level battle loaded');
  await page.evaluate(source=>{window.bestConnection=eval('('+source+')');},bestConnection.toString());
  const battle=await page.evaluate(async()=>{
   const {b}=flow,c=b(),id=c.app.snapshot().activeRun.context.runId;
   const adjacent=(board,a,z)=>{const ca=board.cells.find(v=>v.id===a),cb=board.cells.find(v=>v.id===z);if(!ca||!cb||!ca.active||!cb.active)return false;const dr=Math.abs(ca.row-cb.row),dc=Math.abs(ca.col-cb.col);if(Math.max(dr,dc)!==1)return false;if(dr&&dc){const sideA=board.cells.find(v=>v.row===ca.row&&v.col===cb.col),sideB=board.cells.find(v=>v.row===cb.row&&v.col===ca.col);if(!sideA?.active||!sideB?.active)return false;}return true;};
   while(c.app.snapshot().activeRun.board.status==='ready'){
    const path=window.bestConnection(c.app.snapshot().activeRun.board,adjacent)||c.app.hint();const result=c.app.submit(path);if(!result.accepted)throw Error('Invalid autoplay path');
   }
   await c.board.render(c.app.snapshot().activeRun.board,c.theme);c.closeDialog();c.refreshView();c.showResult();
   return {id,result:c.app.settlement(),level:c.level.id,number:c.level.order};
  });
  assert.equal(battle.result.outcome,'won');assert.equal(battle.level,'fruit.intro.007');assert.equal(battle.number,7);
  await page.screenshot({path:out+'seventh-win.jpg',type:'jpeg',quality:85});
  await page.evaluate(async()=>{const {b,cc,scene,wait}=flow;const button=b().dialogs.content.actionNode('NextLevel');if(!button)throw Error('Missing next button');button.emit(cc.Button.EventType.CLICK);await wait(()=>b()?.app&&!b().busy&&b().level.id==='fruit.intro.008');});
  const next=await page.evaluate(async()=>{const {b,g,scene,wait}=flow;const c=b();const result={level:c.level.id,garden:c.level.chapterId,run:c.app.snapshot().activeRun.context.runId};await c.returnToMap();await wait(()=>g()?.model&&!g().busy);return {...result,current:g().model.currentNumber,max:g().model.maxPreview};});
  assert.equal(next.level,'fruit.intro.008');assert.equal(next.garden,'chapter.fruit.intro');assert.notEqual(next.run,battle.id);assert.equal(next.current,8);assert.equal(next.max,18);
  console.log('Seventh-to-eighth continuation passed');
  const scrolling=await page.evaluate(async()=>{
   const {g,cc}=flow,c=g(),p=c.app.snapshot();p.activeRun=null;
   for(let n=1;n<=1001;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:2000,bestStars:2};
   cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));c.reloadProgress();c.mapView.focus(1002);
   const ids=c.mapView.segments.map(s=>s.node.uuid),samples=[];
   for(const number of [1002,900,100,11,1,700,1002]){c.mapView.focus(number);const a=c.mapView.levelAnchor(number);samples.push({number,label:a?.getComponentInChildren('GardenLevelPointView')?.numberLabel?.string,node:a?.uuid});}
   return {physical:c.mapView.segments.length,same:JSON.stringify(ids)===JSON.stringify(c.mapView.segments.map(s=>s.node.uuid)),samples,max:c.model.maxPreview,projection:c.model.levels.length};
  });
  assert.equal(scrolling.physical,4);assert.equal(scrolling.same,true);assert.equal(scrolling.projection,41);assert.equal(scrolling.max,1012);for(const s of scrolling.samples)assert.equal(s.label,String(s.number));
  await page.screenshot({path:out+'level-1002.jpg',type:'jpeg',quality:85});
  // Rebound historical anchors keep their live click target rather than the old slot number.
  await page.evaluate(async()=>{const {g,b,cc,wait}=flow,c=g();c.mapView.focus(900);c.mapView.levelAnchor(900).getComponentInChildren('GardenLevelPointView').button.node.emit(cc.Button.EventType.CLICK);await wait(()=>b()?.app&&!b().busy&&b().level.id==='fruit.intro.900');});
  assert.equal(await page.evaluate(()=>flow.b().level.id),'fruit.intro.900');
  await page.evaluate(async()=>{const {b,g,wait}=flow;await b().returnToMap();await wait(()=>g()?.model&&!g().busy);});
  console.log('Recycled historical level click passed');
  const themes=await page.evaluate(async()=>{
   const {g,p,cc,wait,load,scene}=flow,profile=g().app.snapshot();profile.activeRun=null;
   const ids=['fruit','pet','ocean'].flatMap(t=>['intro','advanced','master'].map(tier=>'chapter.'+t+'.'+tier));profile.character.experience=30*76*75;
   cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(profile));const results=[];
   for(const id of ids){await load('AtlasMap');await wait(()=>p()?.ready);await p().enterGarden(id);await wait(()=>g()?.model&&!g().busy);const c=g();c.mapView.focus(c.model.currentNumber);results.push({id,physical:c.mapView.segments.length,frame:c.mapView.segment.node.getChildByName('Background').getComponent(cc.Sprite).spriteFrame.uuid,current:c.model.currentNumber,max:c.model.maxPreview});}
   return results;
  });
  assert.equal(themes.length,9);assert.equal(new Set(themes.map(t=>t.frame)).size,9);themes.forEach(t=>{assert.equal(t.physical,4);assert.equal(t.max,t.current+10)});
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);
  await page.screenshot({path:out+'ocean-mobile.jpg',type:'jpeg',quality:85});
  assert.deepEqual(errors,[]);
  const report={status:'passed',opening,seventh,battle,next,scrolling,themes,errors};fs.writeFileSync(out+'browser.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:'passed',gardens:themes.length,physicalSegments:4,seventhToEighth:true,historyClick:900,errors}));
 }catch(e){await page.screenshot({path:out+'failure.jpg',type:'jpeg',quality:85});console.error(await page.evaluate(()=>({scene:flow.scene()?.name,garden:flow.g()?.model?{current:flow.g().model.currentNumber,selected:flow.g().model.continueId}:null,status:flow.g()?.statusLabel?.string,busy:flow.g()?.busy})).catch(()=>null));console.error(errors);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
