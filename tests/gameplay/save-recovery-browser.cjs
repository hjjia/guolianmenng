const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {gesture}=require('./browser-helpers.cjs');
const protectedCode=process.env.COCOS_WECHAT_CODE?fs.readFileSync(process.env.COCOS_WECHAT_CODE,'utf8'):null;
const out=process.env.SAVE_RECOVERY_OUTPUT_DIR||'temp/gameplay-checks/save-recovery/browser';fs.mkdirSync(out,{recursive:true});
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
const fixture=new LocalPlaySession(storage,LOCAL_CAMPAIGN),seeded=fixture.snapshot();
for(let i=1;i<=200;i++)seeded.levels['fruit.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};
seeded.fruitCampaign={version:1,learned:127,recipes:{}};seeded.wallet.coins=10000;storage.setItem('guolianmeng.local.play.v1',JSON.stringify(seeded));
fixture.start('fruit.intro.201');assert.equal(fixture.submit(fixture.hint().slice(0,3)).accepted,true);const frozen=fixture.snapshot();
(async()=>{
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']}),checks=[],errors=[];
 let lastPage;
 try{
  for(const size of [{width:390,height:844},{width:360,height:640}]){
   const context=await session.browser.newContext({viewport:size,hasTouch:true}),page=await context.newPage();lastPage=page;page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='warning'&&(/初始化未完成|\[MapPageController\]|\[GardenMapController\]/.test(m.text())))console.log(m.text());if(m.type()==='error')console.log('console error:',m.text());});page.setDefaultTimeout(45000);
   if(protectedCode)await page.route('**/assets/main/index.js',route=>route.fulfill({contentType:'application/javascript',body:'(function(){\n'+protectedCode+'\n}).call(globalThis);'}));
   const install=async()=>{
    await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8789/',{waitUntil:'networkidle'});
    await page.evaluate(async()=>{window.cc=await System.import('cc');window.f={launch:()=>cc.director.getScene()?.getComponentInChildren('LaunchScreen'),battle:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,map:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),features:()=>cc.director.getScene()?.getComponentInChildren('MapFeaturesController'),shop:()=>cc.director.getScene()?.getComponentInChildren('ShopController'),garden:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),clip:null,clipFail:false};window.wx={setClipboardData(o){if(f.clipFail)o.fail();else{f.clip=o.data;o.success();}}};});
    await page.waitForFunction(()=>f.launch()?.ready);
   };
   const tap=async part=>{
    const point=await page.evaluate(part=>{const n=part==='start'?f.launch().startButton.node:f.launch().status.node,b=n.getComponent(cc.UITransform).getBoundingBoxToWorld(),v=cc.view.getVisibleSize(),r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+(b.x+b.width/2)/v.width*r.width,y:r.y+(1-(b.y+b.height/2)/v.height)*r.height};},part);
    await page.touchscreen.tap(point.x,point.y);
   };
   await install();
   for(const kind of ['json','balance']){
    const raw=await page.evaluate(({kind,frozen})=>{
     const {LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts'),catalog=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
     let raw;
     if(kind==='json')raw='{broken archive';
     else{const app=new LocalPlaySession({getItem:()=>null,setItem(){}},catalog.LOCAL_CAMPAIGN),p=app.snapshot();p.wallet.coins=-1;raw=JSON.stringify(p);}
     cc.sys.localStorage.setItem('guolianmeng.local.play.v1',raw);f.clip=null;f.clipFail=false;return raw;
    },{kind,frozen});
    await tap('start');await page.waitForFunction(()=>f.launch()&&!f.launch().busy&&f.launch().startCaption.string==='重新启程');
    const code={json:'S02',balance:'S03'}[kind];
    assert.match(await page.evaluate(()=>f.launch().status.string),new RegExp(code));
    await page.screenshot({path:out+'/'+kind+'-error-'+size.width+'.png'});
    assert.equal(await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),raw);
    await tap('diagnostic');await page.waitForFunction(()=>!!f.clip);const diagnostic=JSON.parse(await page.evaluate(()=>f.clip));
    assert.equal(diagnostic.code,code);assert.equal(diagnostic.characters,raw.length);assert.ok(!('wallet' in diagnostic));
    assert.equal(await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),raw);
    await page.evaluate(()=>{f.clipFail=true;});await tap('diagnostic');await page.waitForFunction(()=>f.launch().status.string.includes('复制失败'));
    assert.equal(await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),raw);
    await page.screenshot({path:out+'/'+kind+'-'+size.width+'.png'});
    checks.push(size.width+': '+kind+' failure classified, diagnostic copied, clipboard failure safe, archive unchanged');
   }
   // A corrupt attempt no longer blocks launch or shop transactions.
   const brokenRaw=await page.evaluate(frozen=>{
    const catalog=System.get('chunks:///_virtual/LocalLevelCatalog.ts');f.resolve=catalog.LOCAL_CAMPAIGN.resolve;
    catalog.LOCAL_CAMPAIGN.legacy=()=>undefined;catalog.LOCAL_CAMPAIGN.resolve=(id,p)=>{const level=f.resolve(id,p);return level&&id===frozen.activeRun.context.levelId?{...level,board:{...level.board,steps:level.board.steps+7}}:level;};
    const broken=structuredClone(frozen);delete broken.initialBoard;const raw=JSON.stringify(broken);
    cc.sys.localStorage.setItem('guolianmeng.local.play.v1',raw);
    cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({location:'game',introRunId:frozen.activeRun.context.runId,battleGuideSeen:true,guideSeen:true,sound:false,worldExperienceInviteSeen:true,worldExperienceInviteDay:new Date(Date.now()+8*3600000).toISOString().slice(0,10)}));return raw;
   },frozen);
   await tap('start');await page.waitForFunction(()=>f.map()?.ready&&!!f.features()?.side);
   assert.equal(await page.evaluate(()=>cc.director.getScene().name),'AtlasMapV4');
   assert.equal(await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),brokenRaw);
   await page.screenshot({path:out+'/broken-map-'+size.width+'.png'});
   checks.push(size.width+': invalid battle cannot block launch; saved game preference opens map without rewriting archive');
   await page.evaluate(()=>f.features().open('shop'));await page.waitForFunction(()=>f.shop()?.ready);
   const purchased=await page.evaluate(()=>{const app=f.shop().app;const bought=app.purchaseOffer('hint.single');return{bought,p:JSON.parse(cc.sys.localStorage.getItem('guolianmeng.local.play.v1'))};});
   assert.equal(purchased.bought,true);assert.deepEqual(purchased.p.activeRun,frozen.activeRun);
   assert.equal(purchased.p.wallet.coins,frozen.wallet.coins-90);assert.equal(purchased.p.inventory.hint,frozen.inventory.hint+1);
   await page.screenshot({path:out+'/broken-shop-'+size.width+'.png'});
   await page.evaluate(()=>f.shop().back());await page.waitForFunction(()=>f.map()?.ready);
   checks.push(size.width+': shop opens and purchases remain atomic while incompatible battle stays parked');
   // Fail resource preparation before any restoration; the archived attempt must be untouched.
   const beforeFailure=await page.evaluate(()=>{f.nav=System.get('chunks:///_virtual/SceneNavigation.ts');f.loadCommon=f.nav.adventureAssets.loadCommon;
    f.failedLoads=0;f.nav.adventureAssets.loadCommon=()=>{f.failedLoads++;return Promise.reject(Error('synthetic asset failure'));};return cc.sys.localStorage.getItem('guolianmeng.local.play.v1');});
   await page.evaluate(()=>{f.map().closeDialog();return f.map().continueAdventure();});
   assert.equal(await page.evaluate(()=>f.failedLoads),1);
   assert.equal(await page.evaluate(()=>cc.director.getScene().name),'AtlasMapV4');
   assert.equal(await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),beforeFailure);
   await page.evaluate(()=>{f.nav.adventureAssets.loadCommon=f.loadCommon;});
   checks.push(size.width+': battle resource failure leaves original save intact and supports retry');
   await page.evaluate(()=>{f.map().closeDialog();return f.map().enterGarden('chapter.fruit.intro');});await page.waitForFunction(()=>f.garden()?.model&&!f.garden().busy);
   assert.equal(await page.evaluate(()=>f.garden().model.continueId),frozen.activeRun.context.levelId);
   await page.evaluate(()=>f.garden().continueAdventure());await page.waitForFunction(()=>!!f.battle()?.board&&!f.battle().busy);
   const restarted=await page.evaluate(()=>f.battle().app.snapshot());assert.equal(restarted.activeRun.board.turn,0);
   assert.notEqual(restarted.activeRun.context.runId,frozen.activeRun.context.runId);
   for(const key of ['wallet','inventory','levels','character'])assert.deepEqual(restarted[key],purchased.p[key]);
   assert.equal(restarted.stamina.lives,purchased.p.stamina.lives);
   await page.screenshot({path:out+'/restarted-'+size.width+'.png'});
   checks.push(size.width+': explicit entry restarts only incompatible battle, preserving purchased items, balances, cleared levels and life');
   // Healthy frozen data still resumes exactly after a cold launch and a generated-budget change.
   await page.evaluate(frozen=>{cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(frozen));},frozen);
   await install();
   await page.evaluate(frozen=>{const catalog=System.get('chunks:///_virtual/LocalLevelCatalog.ts');f.resolve=catalog.LOCAL_CAMPAIGN.resolve;
    catalog.LOCAL_CAMPAIGN.resolve=(id,p)=>{const level=f.resolve(id,p);return level&&id===frozen.activeRun.context.levelId?{...level,board:{...level.board,steps:level.board.steps+7}}:level;};},frozen);
   await tap('start');await page.waitForFunction(()=>f.map()?.ready);await page.evaluate(()=>f.map().continueAdventure());
   await page.waitForFunction(()=>!!f.battle()?.board&&!f.battle().busy);
   assert.deepEqual(await page.evaluate(()=>f.battle().app.snapshot().activeRun.board),frozen.activeRun.board);
   assert.deepEqual(await page.evaluate(()=>f.battle().app.snapshot().wallet),frozen.wallet);
   await gesture(page,await page.evaluate(()=>f.battle().app.hint().slice(0,3)));await page.waitForFunction(revision=>!f.battle().busy&&f.battle().app.snapshot().activeRun.boardRevision>revision,frozen.activeRun.boardRevision);
   const played=await page.evaluate(()=>f.battle().app.snapshot());assert.equal(played.activeRun.board.turn,frozen.activeRun.board.turn+1);
   assert.deepEqual(played.initialBoard,frozen.initialBoard);await page.screenshot({path:out+'/restored-'+size.width+'.png'});
   checks.push(size.width+': frozen board resumes after generated-budget mismatch and accepts a real move');
   await context.close();
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({version:require('../../package.json').version,businessSha256:protectedCode?require('node:crypto').createHash('sha256').update(protectedCode).digest('hex'):undefined,scope:protectedCode?'Officially protected business JS in Cocos Web host, synthetic archives and recording clipboard mock; affected Android data not inspected.':'Cocos Web host, synthetic archives and recording clipboard mock; affected Android data not inspected.',checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,errors}));
 }catch(error){console.log('page errors:',errors);if(lastPage&&!lastPage.isClosed()){await lastPage.screenshot({path:out+'/failure.png'}).catch(()=>{});console.log(await lastPage.evaluate(()=>({scene:cc.director.getScene()?.name,launch:f.launch()?.status.string,battle:{busy:f.battle()?.busy,dialog:f.battle()?.dialogs.kind,board:!!f.battle()?.board},diagnostic:typeof f==='undefined'?null:f.clip})).catch(()=>null));}throw error;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
