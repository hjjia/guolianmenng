/** Real ice hits, archive restore and native prefab/material authoring in the battle scene. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/ice-cover-authoring';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[],failed=[],checks=[];
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url());});
 await page.addInitScript(()=>{
  if(localStorage.getItem('ice-check-seeded'))return;
  localStorage.setItem('ice-check-seeded','1');localStorage.setItem('guolianmeng.local.play.v1','production sentinel');
  localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({battleGuideSeen:true,guideSeen:true,sound:false,seenBattleLessons:['fruit.ice','fruit.double-ice']}));
 });
 const install=async()=>{
  await page.goto((process.env.GARDEN_ROUTE_PREVIEW_URL||'http://127.0.0.1:8789/')+'?atlasTest=all',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.System);await page.evaluate(async()=>{
   const cc=await System.import('cc'),get=n=>cc.director.getScene()?.getComponentInChildren(n);
   window.q={cc,get,map:()=>get('MapPageController'),battle:()=>get('GameplayScreen')?.controller,nav:System.get('chunks:///_virtual/SceneNavigation.ts')};
  });await page.waitForFunction(()=>q.map()?.ready);await page.evaluate(()=>q.nav=System.get('chunks:///_virtual/SceneNavigation.ts'));
 };
 const ready=()=>page.waitForFunction(()=>q.battle()?.board&&!q.battle().busy&&q.battle().dialogs.kind==='none');
 const state=()=>page.evaluate(()=>{const c=q.battle(),board=c.app.snapshot().activeRun.board,n=c.board.obstacleNodes.get(q.cell),v=n?.getComponent('IceCoverView');
  return {hp:board.cells.find(c=>c.id===q.cell).cover?.hp||0,single:v?.singleLayer.active||false,double:v?.doubleLayer.active||false,
   graphics:n?.getComponentsInChildren(q.cc.Graphics).length||0,cover:!!n,board,run:c.app.snapshot().activeRun.context.runId};});
 const hit=async()=>{
  const point=await page.evaluate(()=>{const c=q.battle(),cell=c.app.snapshot().activeRun.board.cells.find(c=>c.id===q.cell);q.revision=c.app.snapshot().activeRun.boardRevision;c.armHammer();
   if(!c.armedHammer)throw Error('Hammer did not arm');
   const p=c.board.root.getComponent(q.cc.UITransform).convertToWorldSpaceAR(c.board.position(cell)),r=document.querySelector('canvas').getBoundingClientRect(),v=q.cc.view.getVisibleSize();
   return{x:r.x+p.x/v.width*r.width,y:r.y+(1-p.y/v.height)*r.height};});
  await page.touchscreen.tap(point.x,point.y);
  await page.waitForFunction(()=>!q.battle().busy&&!q.battle().armedHammer&&q.battle().app.snapshot().activeRun.boardRevision!==q.revision);
 };
 try{
  await install();await page.evaluate(async()=>{const app=q.map().app,id='fruit.intro.161';
   await Promise.all([q.nav.preloadAdventureScene('Battle'),q.nav.prepareBattle(id,app.previewLevel(id))]);app.start(id);await q.nav.loadAdventureScene('Battle');});
  await ready();const cell=await page.evaluate(()=>q.cell=q.battle().app.snapshot().activeRun.board.cells.find(c=>c.cover?.hp===2).id);
  const double=await state();assert.equal(double.hp,2);assert.equal(double.double,true);assert.equal(double.single,false);assert.equal(double.graphics,0);
  await page.screenshot({path:out+'/double.png'});await hit();const single=await state();assert.equal(single.hp,1);assert.equal(single.single,true);assert.equal(single.double,false);
  await page.screenshot({path:out+'/single-after-hit.png'});checks.push('a real hammer hit switches the authored double slab to the single slab without Graphics overlays');
  await install();await page.evaluate(()=>q.map().continueAdventure());await ready();await page.evaluate(cell=>q.cell=cell,cell);
  const restored=await state();assert.deepEqual(restored.board,single.board);assert.equal(restored.run,single.run);assert.equal(restored.single,true);
  checks.push('reloading and resuming restores the same board, run and single-layer presentation');
  const authored=await page.evaluate(async()=>{
   const c=q.battle(),template=c.art.iceCover,v=template.data.getComponent('IceCoverView'),n=v.singleLayer,b=n.getComponent(q.cc.UITransform),s=n.getComponent(q.cc.Sprite),m=s.customMaterial;
   q.before={size:b.contentSize.clone(),position:n.position.clone(),color:s.color.clone(),surface:m.getProperty('surfaceParams').clone()};
   b.setContentSize(136,118);n.setPosition(4,-2);s.color=new q.cc.Color(200,220,255);const p=m.getProperty('surfaceParams').clone();p.x=.17;m.setProperty('surfaceParams',p);template.compileCreateFunction();
   await c.board.render(c.app.snapshot().activeRun.board,c.theme);const live=c.board.obstacleNodes.get(q.cell).getComponent('IceCoverView');live.render(2);live.render(1);
   q.nativeState=()=>{const live=q.battle().board.obstacleNodes.get(q.cell).getComponent('IceCoverView'),n=live.singleLayer,s=n.getComponent(q.cc.Sprite),b=n.getComponent(q.cc.UITransform);
    return{size:[b.width,b.height],position:[n.position.x,n.position.y],color:[s.color.r,s.color.g,s.color.b],surface:s.customMaterial.getProperty('surfaceParams').x,single:live.singleLayer.active};};
   return q.nativeState();
  });
  assert.deepEqual(authored.size,[136,118]);assert.deepEqual(authored.position,[4,-2]);assert.deepEqual(authored.color,[200,220,255]);assert.ok(Math.abs(authored.surface-.17)<.001);assert.equal(authored.single,true);
  for(const [width,height]of [[360,640],[430,932],[390,844]]){await page.setViewportSize({width,height});await page.waitForTimeout(200);assert.deepEqual(await page.evaluate(()=>q.nativeState()),authored);}
  assert.deepEqual((await state()).board,single.board);
  await page.evaluate(async()=>{const c=q.battle(),template=c.art.iceCover,n=template.data.getComponent('IceCoverView').singleLayer,b=n.getComponent(q.cc.UITransform),s=n.getComponent(q.cc.Sprite);
   b.setContentSize(q.before.size);n.setPosition(q.before.position);s.color=q.before.color;s.customMaterial.setProperty('surfaceParams',q.before.surface);template.compileCreateFunction();await c.board.render(c.app.snapshot().activeRun.board,c.theme);});
  checks.push('authored size, placement, tint and face opacity survive rendering, state changes and three viewport sizes without changing gameplay');
  await page.evaluate(()=>q.battle().showBridgeInfo());await page.waitForFunction(()=>q.battle().dialogs.kind==='bridge');
  await page.waitForFunction(()=>q.battle().dialogs.panel?.getComponentsInChildren('IceCoverView').length===2);
  const examples=await page.evaluate(()=>q.battle().dialogs.panel.getComponentsInChildren('IceCoverView').map(v=>({single:v.singleLayer.active,double:v.doubleLayer.active,graphics:v.node.getComponentsInChildren(q.cc.Graphics).length})));
  assert.deepEqual(examples,[{single:false,double:true,graphics:0},{single:true,double:false,graphics:0}]);
  await page.waitForTimeout(350);await page.screenshot({path:out+'/help.png'});await page.evaluate(()=>q.battle().closeDialog());await ready();
  await page.evaluate(()=>q.battle().showIntro());await page.waitForFunction(()=>q.battle().dialogs.kind==='intro');
  await page.waitForFunction(()=>q.battle().dialogs.panel?.getComponentsInChildren('IceCoverView').length>0);
  assert.ok(await page.evaluate(()=>q.battle().dialogs.panel.getComponentsInChildren('IceCoverView').every(v=>v.node.getComponentsInChildren(q.cc.Graphics).length===0)));
  await page.evaluate(()=>q.battle().closeDialog());await ready();checks.push('ice help and the level miniature both reuse the native ice prefab');
  await hit();const thawed=await state();assert.equal(thawed.hp,0);assert.equal(thawed.cover,false);await page.screenshot({path:out+'/thawed.png'});
  assert.equal(await page.evaluate(()=>q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),'production sentinel');checks.push('the second real hit removes the ice and leaves the production archive untouched');
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors,failed},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks,errors,failed}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error({errors,failed});console.error(await page.evaluate(()=>({scene:q.cc.director.getScene()?.name,busy:q.battle()?.busy,dialog:q.battle()?.dialogs.kind,cell:q.cell,revision:q.battle()?.app.snapshot().activeRun.boardRevision})).catch(()=>null));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
