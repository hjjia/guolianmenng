/** Production scenes, XP gates, material links and the combined irrigation lesson. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.GARDEN_ROUTE_PREVIEW_URL||'http://127.0.0.1:8789/';
const out='temp/gameplay-checks/world-route-campaign';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[],checks=[],warnings=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(45000);
 page.on('console',message=>{if(['warning','error'].includes(message.type()))warnings.push(message.text());});
 const ready=name=>page.waitForFunction(name=>q.scene()?.name===name&&(q.map()?.ready||q.hub()?.ready||q.battle()?.board&&!q.battle().busy),name);
 const click=async name=>{
  await page.waitForTimeout(200);
  const point=await page.evaluate(name=>{const n=q.nodes(q.hub().modal).find(n=>n.name===name&&n.activeInHierarchy&&n.getComponent(q.cc.Button));
   if(!n)throw Error('Missing '+name);const box=n.getComponent(q.cc.UITransform),at=box.convertToWorldSpaceAR(new q.cc.Vec3((.5-box.anchorX)*box.width,(.5-box.anchorY)*box.height)),r=document.querySelector('canvas').getBoundingClientRect(),s=q.cc.view.getVisibleSize();
   return {x:r.left+at.x/s.width*r.width,y:r.top+(1-at.y/s.height)*r.height};},name);
  assert.ok(point.x>0&&point.x<390&&point.y>0&&point.y<844);await page.touchscreen.tap(point.x,point.y);
 };
 try{
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.System);
  await page.evaluate(async()=>{const cc=await System.import('cc'),scene=()=>cc.director.getScene(),get=name=>scene()?.getComponentInChildren(name);
   window.q={cc,scene,get,map:()=>get('MapPageController'),hub:()=>get('ShopController'),battle:()=>get('GameplayScreen')?.controller,
    nav:System.get('chunks:///_virtual/SceneNavigation.ts'),sessions:System.get('chunks:///_virtual/LocalPlaySession.ts'),catalog:System.get('chunks:///_virtual/LocalLevelCatalog.ts'),
    nodes:n=>n?[n,...n.children.flatMap(q.nodes)]:[]};
  });
  await page.waitForFunction(()=>q.get('LaunchScreen')?.ready);await page.evaluate(()=>q.get('LaunchScreen').begin());await ready('AtlasMapV4');
  await page.evaluate(()=>{q.nav=System.get('chunks:///_virtual/SceneNavigation.ts');q.sessions=System.get('chunks:///_virtual/LocalPlaySession.ts');q.catalog=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
   const s=q.cc.sys.localStorage,key='guolianmeng.ui.preferences.v1';s.setItem(key,JSON.stringify({...JSON.parse(s.getItem(key)||'{}'),battleGuideSeen:true,guideSeen:true}));});
  const lockedStates=()=>page.evaluate(()=>{const a=q.get('AtlasMapView');return {clouds:a.clouds.length,entries:a.entries.map(entry=>{
   const icon=entry.getChildByName('IconRoot'),locked=icon.getChildByName('LockedState');
   return {visible:entry.activeInHierarchy,open:icon.getChildByName('UnlockedState').active,locked:!!locked?.activeInHierarchy,
    badge:!!locked?.getChildByName('LockBadge')?.activeInHierarchy,gray:!!locked?.getChildByName('Icon')?.getComponent(q.cc.Sprite)?.grayscale};})};});
  const initial=await lockedStates();assert.equal(initial.clouds,0);assert.ok(initial.entries.every(e=>e.visible));
  assert.deepEqual(initial.entries.map(e=>e.open),[true,false,false]);assert.deepEqual(initial.entries.map(e=>e.locked),[false,true,true]);
  assert.ok(initial.entries.slice(1).every(e=>e.badge&&e.gray));
  const tapMap=async world=>{
   const point=await page.evaluate(world=>{const node=world?q.get('AtlasMapView').entry(world).getComponentInChildren(q.cc.Button).node:q.map().dialogs.content.actionNode('CloseLockedGarden');
    const box=node.getComponent(q.cc.UITransform),at=box.convertToWorldSpaceAR(new q.cc.Vec3((.5-box.anchorX)*box.width,(.5-box.anchorY)*box.height)),r=document.querySelector('canvas').getBoundingClientRect(),s=q.cc.view.getVisibleSize();
    return {x:r.left+at.x/s.width*r.width,y:r.top+(1-at.y/s.height)*r.height};},world);
   assert.ok(point.x>0&&point.x<390&&point.y>45&&point.y<790);await page.touchscreen.tap(point.x,point.y);
  };
  for(const [world,level,title]of [['world.pet',26,'绒绒森境'],['world.ocean',56,'珊瑚幻海']]){
   const before=await page.evaluate(()=>q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
   await page.evaluate(world=>q.get('AtlasMapView').focus(world,0),world);await page.waitForTimeout(200);
   assert.equal(await page.evaluate(()=>q.get('AtlasMapView').title.string),title);await page.screenshot({path:out+'/locked-'+world+'.png'});
   await tapMap(world);await page.waitForFunction(()=>q.map()?.dialogs?.kind==='locked'&&!q.map().busy);
   const text=await page.evaluate(()=>q.nodes(q.map().dialogs.root).map(n=>n.getComponent(q.cc.Label)?.string).filter(Boolean).join('\n'));
   assert.ok(text.includes('探险等级达到 '+level+' 级后开放'));assert.ok(text.includes('Lv.1 / '+level));
   assert.equal(await page.evaluate(()=>q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),before);
   await page.screenshot({path:out+'/unlock-dialog-'+world+'.png'});await tapMap(null);await page.waitForFunction(()=>q.map()?.dialogs?.kind==='none');
  }
  checks.push('locked worlds show gray icons with locks instead of clouds; touch opens the level requirement without changing progress');
  const gates=await page.evaluate(()=>{const c=q.map(),a=q.get('AtlasMapView'),p=c.app.snapshot();
   const results=[],icons=[];for(const lv of [25,26,55,56]){p.character.experience=30*lv*(lv-1);q.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));c.reloadProgress();results.push([c.app.canEnter('pet.intro.001'),c.app.canEnter('ocean.intro.001')]);
    icons.push(a.entries.slice(1).map(entry=>{const icon=entry.getChildByName('IconRoot');return [icon.getChildByName('UnlockedState').active,icon.getChildByName('LockedState').active];}));}
   return {worlds:a.worldIds,entries:a.entries.length,results,icons,flags:System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST};});
  assert.deepEqual(gates.worlds,['world.fruit','world.pet','world.ocean']);assert.equal(gates.entries,3);
  assert.deepEqual(gates.results,[[false,false],[true,false],[true,false],[true,true]]);assert.equal(gates.flags.unlockAll,false);assert.equal(gates.flags.atlas,false);
  assert.deepEqual(gates.icons,[[[false,true],[false,true]],[[true,false],[false,true]],[[true,false],[false,true]],[[true,false],[true,false]]]);
  checks.push('production atlas uses three world entrances and exact XP gates without preview parameters');
  await page.evaluate(()=>{
   const app=q.map().app,p=app.snapshot();p.character.experience=30*56*55;
   for(const [theme,count]of [['fruit',45],['pet',20],['ocean',60]])for(let n=1;n<=count;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:3000,bestStars:2};
   q.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));
  });
  for(const [material,id,number,drop]of [['gardenFruitDew','fruit.intro.046',46,'goldenLeaf'],['moonEssence','pet.intro.021',21,'treeResin'],['coralEssence','ocean.intro.061',61,'pearlSand']]){
   await page.evaluate(async()=>{await q.nav.loadAdventureScene('Shop');});await ready('Shop');
   await page.evaluate(material=>q.hub().source(material),material);await page.waitForFunction(()=>q.hub()?.modal?.name==='SourceDialog');
   const text=await page.evaluate(()=>q.nodes(q.hub().modal).map(n=>n.getComponent(q.cc.Label)?.string).filter(Boolean).join('\n'));
   assert.ok(text.includes('当前第'+number+'关'));await click('GoMaterialGarden');await ready('Battle');
   const state=await page.evaluate(()=>({id:q.battle().level.id,number:q.battle().level.order,drop:q.battle().app.snapshot().activeRun.context.growthRun.material}));
   assert.deepEqual(state,{id,number,drop});
   // Reopen a different material of this same world and resume the exact ongoing board.
   await page.evaluate(()=>q.battle().app.submit(q.battle().app.hint()));const saved=await page.evaluate(()=>q.battle().app.snapshot().activeRun);
   await page.evaluate(()=>q.nav.loadAdventureScene('Shop'));await ready('Shop');await page.evaluate(material=>q.hub().source(material),material);
   await page.waitForFunction(()=>q.hub()?.modal?.name==='SourceDialog');await click('GoMaterialGarden');await ready('Battle');
   assert.deepEqual(await page.evaluate(()=>q.battle().app.snapshot().activeRun),saved);
   await page.screenshot({path:out+'/'+id+'.png'});
  }
  checks.push('material links start each world frontier and resume its exact battle regardless of requested material');
  await page.evaluate(()=>{
   const s=q.cc.sys.localStorage,app=new q.sessions.LocalPlaySession(s,q.catalog.LOCAL_CAMPAIGN);app.resetProgress();const p=app.snapshot();
   for(let n=1;n<=170;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};
   p.fruitCampaign={version:1,learned:127,recipes:{}};s.setItem('guolianmeng.local.play.v1',JSON.stringify(p));
  });
  await page.evaluate(()=>q.nav.loadAdventureScene('Shop'));await ready('Shop');await page.evaluate(()=>q.hub().source('goldenLeaf'));
  await page.waitForFunction(()=>q.hub()?.modal?.name==='SourceDialog');await click('GoMaterialGarden');await ready('Battle');
  assert.equal(await page.evaluate(()=>q.battle().level.fruit.recipe.lesson),'irrigation');
  const candidate=await page.evaluate(()=>q.battle().level.fruit.recipe.irrigation);
  const reference=JSON.parse(fs.readFileSync('docs/game-renewal/inventory/fruit-irrigation-v1.json')).candidates.find(r=>r.candidate.id===candidate).reference.actions;
  await page.waitForFunction(()=>q.battle().dialogs.kind==='intro');await page.screenshot({path:out+'/irrigation-171-intro.png'});
  await page.evaluate(()=>{const c=q.battle();c.preferences.introRunId=c.app.snapshot().activeRun.context.runId;c.savePreferences();c.closeDialog();});
  await page.evaluate(action=>q.battle().submit(action),reference[0]);await page.waitForFunction(()=>!q.battle().busy);
  await page.screenshot({path:out+'/irrigation-171-playing.png'});
  const result=await page.evaluate(async actions=>{const c=q.battle();for(const action of actions)if(!c.app.submit(action).accepted)throw Error('Rejected certified move');
   await c.board.render(c.app.snapshot().activeRun.board,c.theme);c.refreshView();c.showResult();return {status:c.app.snapshot().activeRun.board.status,learned:c.app.snapshot().fruitCampaign.learned,goals:c.app.snapshot().activeRun.board.objectives};},reference.slice(1));
  assert.equal(result.status,'won');assert.equal(result.learned,255);assert.ok(result.goals.every(g=>g.remaining===0));
  await page.screenshot({path:out+'/irrigation-171-won.png'});checks.push('irrigation lesson shows harvest and water goals and completes in the real battle scene');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks,errors}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(errors,warnings.slice(-10));console.error(await page.evaluate(()=>({scene:q.scene()?.name,busy:q.hub()?.busy,text:q.nodes(q.hub()?.modal).map(n=>n.getComponent(q.cc.Label)?.string).filter(Boolean)})).catch(()=>null));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
