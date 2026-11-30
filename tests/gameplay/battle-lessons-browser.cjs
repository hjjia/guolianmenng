const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession}=require(root+'gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require(root+'gameplay/levels/LocalLevelCatalog.js');
const {GARDEN_PLAYTEST,ATLAS_PREVIEW_SAVE_KEY}=require(root+'gameplay/levels/WorldCatalog.js');
GARDEN_PLAYTEST.unlockAll=true;
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const old=new LocalPlaySession(storage,{...LOCAL_CAMPAIGN,saveKey:ATLAS_PREVIEW_SAVE_KEY});old.start('fruit.intro.021');
const oldBytes=storage.getItem(ATLAS_PREVIEW_SAVE_KEY),out='temp/gameplay-checks/battle-lessons';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[],failed=[],checks=[];
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url());});
 await page.addInitScript(({oldBytes,key})=>{
  if(localStorage.getItem('lesson-check-seeded'))return;
  localStorage.setItem('lesson-check-seeded','1');localStorage.setItem(key,oldBytes);
  localStorage.setItem('guolianmeng.local.play.v1','production sentinel');
  localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({battleGuideSeen:true,guideSeen:true,sound:false,seenBattleLessons:[]}));
 },{oldBytes,key:ATLAS_PREVIEW_SAVE_KEY});
 const install=async()=>{
  await page.goto((process.env.GARDEN_ROUTE_PREVIEW_URL||'http://127.0.0.1:8789/')+'?atlasTest=all',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.System);await page.evaluate(async()=>{
   const cc=await System.import('cc'),get=n=>cc.director.getScene()?.getComponentInChildren(n);
   window.q={cc,get,map:()=>get('MapPageController'),garden:()=>get('GardenMapController'),battle:()=>get('GameplayScreen')?.controller};
  });await page.waitForFunction(()=>q.map()?.ready);
 };
 const tap=async(owner,name)=>{
  await page.waitForFunction(owner=>{const d=owner==='garden'?q.garden()?.dialogs:q.battle()?.dialogs;return d?.panel&&Math.abs(d.panel.scale.x-1)<.002;},owner);
  const at=await page.evaluate(({owner,name})=>{const n=(owner==='garden'?q.garden():q.battle()).dialogs.actionNode(name),p=n.getComponent(q.cc.UITransform).convertToWorldSpaceAR(new q.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),v=q.cc.view.getVisibleSize();return{x:r.x+p.x/v.width*r.width,y:r.y+(1-p.y/v.height)*r.height};},{owner,name});
  await page.touchscreen.tap(at.x,at.y);
 };
 const enter=async(theme,n,kind)=>{
  if(await page.evaluate(()=>!!q.battle())){await page.evaluate(()=>q.battle().returnToMap());await page.waitForFunction(()=>q.garden()?.model&&!q.garden().busy);}
  if(await page.evaluate(theme=>q.garden()&&q.garden().gardenId!==`chapter.${theme}.intro`,theme)){
   await page.evaluate(()=>q.garden().returnToMap());await page.waitForFunction(()=>q.map()?.ready);
  }
  if(await page.evaluate(()=>!!q.map())){await page.evaluate(theme=>q.map().enterGarden('world.'+theme),theme);await page.waitForFunction(()=>q.garden()?.model&&!q.garden().busy);}
  if(await page.evaluate(n=>n>q.garden().model.maxPreview,n))await page.evaluate(async({theme,n})=>{
   const c=q.garden(),id=`${theme}.intro.${String(n).padStart(3,'0')}`;
   await System.get('chunks:///_virtual/BattleEntry.ts').enterBattle(c.app,c.preferences,id,true,()=>true);
  },{theme,n});
  else await page.evaluate(n=>q.garden().enterNumber(n),n);
  await page.waitForFunction(()=>q.battle()?.board&&!q.battle().busy||q.garden()?.dialogs?.kind==='restart'&&!q.garden().busy);
  if(await page.evaluate(()=>q.garden()?.dialogs?.kind==='restart'))await tap('garden','ConfirmLevelChange');
  await page.waitForFunction(kind=>q.battle()?.board&&!q.battle().busy&&q.battle().dialogs.kind===kind,kind);
  return page.evaluate(()=>{const c=q.battle();return{id:c.level.id,ordinal:c.level.fruit?.recipe.ordinal,lesson:c.level.fruit?.recipe.lesson,
   subtitle:c.hud.subtitle.string,discovery:!!c.level.fruit?.recipe.variety?.discovery,bridge:!!c.app.snapshot().activeRun.board.bridgeRequired,
   companion:c.level.companion,colors:c.level.board.kinds.length,steps:c.level.board.steps,palette:c.level.piecePalette,
   runId:c.app.snapshot().activeRun.context.runId,seen:c.preferences.seenBattleLessons,learned:c.app.snapshot().fruitCampaign?.learned||0};});
 };
 try{
  await install();assert.equal(await page.evaluate(()=>q.map().app.snapshot().pendingBattle),undefined);
  const normal=await enter('fruit',20,'none');assert.equal(normal.ordinal,20);assert.ok(normal.subtitle.includes('普通'));assert.equal(normal.lesson,undefined);
  await page.screenshot({path:out+'/fruit-20-normal.png'});
  const crate=await enter('fruit',9,'intro');assert.equal(crate.lesson,'crate');await tap('battle','StartLevel');
  await page.waitForFunction(()=>q.battle().dialogs.kind==='none');assert.ok(await page.evaluate(()=>q.battle().preferences.seenBattleLessons.includes('fruit.crate')));
  assert.ok(await page.evaluate(()=>JSON.parse(q.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1')).seenBattleLessons.includes('fruit.crate')),'acknowledgement must be persisted');
  await page.evaluate(()=>q.battle().startLevel('fruit.intro.009'));
  await page.waitForFunction(()=>q.battle()?.board&&!q.battle().busy&&q.battle().dialogs.kind==='none');
  assert.notEqual(await page.evaluate(()=>q.battle().app.snapshot().activeRun.context.runId),crate.runId);
  assert.equal(await page.evaluate(()=>q.battle().app.snapshot().fruitCampaign.learned),0);
  checks.push('ordinary stages have no teaching popup; an acknowledged new rule does not repeat on a failed retry');
  const bridge=await enter('fruit',21,'intro');assert.equal(bridge.ordinal,21);assert.equal(bridge.lesson,'bridge');assert.equal(bridge.bridge,true);
  await page.screenshot({path:out+'/fruit-21-new-bridge.png'});await tap('battle','StartLevel');await page.waitForFunction(()=>q.battle().dialogs.kind==='none');
  const practice=await enter('fruit',22,'none');assert.equal(practice.ordinal,22);assert.ok(practice.subtitle.includes('普通'));
  const appearance=await enter('fruit',27,'none');assert.equal(appearance.discovery,true);assert.ok(appearance.subtitle.includes('普通'));
  await page.screenshot({path:out+'/fruit-27-appearance.png'});
  const mature=await enter('fruit',70,'none');assert.equal(mature.ordinal,70);assert.ok(mature.subtitle.includes('普通'));
  checks.push('stage 21 teaches the actual new bridge; practice, appearance and later stages stay ordinary');
  for(const theme of ['pet','ocean']){
   const state=await enter(theme,20,'none');assert.equal(state.id,`${theme}.intro.020`);assert.equal(state.companion.difficulty,'normal');assert.equal(state.colors,6);
   await page.screenshot({path:out+'/'+theme+'-20-normal.png'});
   const lessons=theme==='pet'?['bridge','mushroom','gates','log','treasure']:['reef','tide','shell','bubble','coral'];
   for(const [i,n]of [9,21,41,71,111].entries()){
    const first=await enter(theme,n,'intro');assert.equal(first.companion.recipe.lesson,lessons[i]);assert.equal(first.colors,5);assert.equal(first.companion.difficulty,'normal');assert.ok(first.steps<=24);
    const copy=await page.evaluate(()=>q.battle().dialogs.content.find('District').getComponent(q.cc.Label).string);
    assert.ok(copy.length>10);await page.screenshot({path:out+'/'+theme+'-'+n+'-'+lessons[i]+'.png'});await tap('battle','StartLevel');await page.waitForFunction(()=>q.battle().dialogs.kind==='none');
    const practice=await enter(theme,n+1,'none');assert.equal(practice.companion.recipe.practice,lessons[i]);assert.equal(practice.colors,5);assert.ok(practice.subtitle.includes('普通'));
   }
   let seven;
   for(let n=131;n<=140;n++){const spec=await page.evaluate(({theme,n})=>{const level=q.battle().app.previewLevel(`${theme}.intro.${String(n).padStart(3,'0')}`);return{n,colors:level.board.kinds.length,difficulty:level.companion.difficulty};},{theme,n});if(spec.colors===7){seven=spec;break;}}
   assert.ok(seven);const high=await enter(theme,seven.n,'none');assert.equal(high.colors,7);assert.ok(['hard','trial'].includes(high.companion.difficulty));assert.equal(new Set(Object.values(high.palette)).size,7);
   await page.screenshot({path:out+'/'+theme+'-'+seven.n+'-seven.png'});
  }
  checks.push('later forest and ocean stages do not restart their opening lessons');
  checks.push('both worlds introduce five mechanics at 9/21/41/71/111, keep practice quiet, show normal difficulty and render seven distinct appearances in mature challenges');
  assert.ok(await page.evaluate(()=>JSON.parse(q.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1')).seenBattleLessons.includes('fruit.crate')));
  await install();assert.ok(await page.evaluate(()=>q.map().preferences.seenBattleLessons.includes('fruit.crate')));await enter('fruit',9,'none');
  assert.ok(await page.evaluate(()=>q.battle().preferences.seenBattleLessons.includes('fruit.crate')));
  assert.equal(await page.evaluate(()=>q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),'production sentinel');
  checks.push('rule acknowledgements survive reload and the production archive remains unchanged');
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors,failed},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks,errors,failed}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error({errors,failed});console.error(await page.evaluate(()=>({scene:q.cc.director.getScene()?.name,dialog:q.battle()?.dialogs.kind,busy:q.battle()?.busy,level:q.battle()?.app.snapshot().activeRun?.context.levelId,gardenDialog:q.garden()?.dialogs?.kind,seen:q.battle()?.preferences.seenBattleLessons,stored:q.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1')})).catch(()=>null));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
