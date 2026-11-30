const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/journey-profile/';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],themes=[];page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.stack||e.message));
 const install=()=>page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,s:()=>cc.director.getScene(),m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller};f.owner=()=>f.b()||f.g()||f.m();});
 const atlas=()=>page.waitForFunction(()=>f.m()?.ready);
 const garden=()=>page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
 const dialog=kind=>page.waitForFunction(kind=>{const c=f.owner();return c?.dialogs?.kind===kind&&!c.busy&&(!c.dialogs.panel||Math.abs(c.dialogs.panel.scale.x-1)<.002);},kind);
 const raw=()=>page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
 const tap=async alias=>{
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const point=await page.evaluate(alias=>{const c=f.owner(),node=alias==='ProfileEntry'?c.header.profileButton.node:c.dialogs.actionNode(alias);if(!node)throw Error('Missing '+alias);const p=node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+p.x/s.width*r.width,y:r.y+(1-p.y/s.height)*r.height};},alias);
  await page.touchscreen.tap(point.x,point.y);
 };
 const open=async()=>{await tap('ProfileEntry');await dialog('profile');};
 const check=async archive=>{
  const state=await page.evaluate(()=>{
   const c=f.owner(),ui=c.dialogs.content,names=[];const walk=n=>{names.push(n.name);n.children.forEach(walk);};walk(ui.section);
   const label=n=>ui.find(n).getComponent(f.cc.Label).string,box=n=>{const b=n.getComponent(f.cc.UITransform);return{width:b.width,height:b.height,x:n.worldPosition.x,y:n.worldPosition.y};};
   return{avatar:c.preferences.avatar,names,crest:ui.find('ExplorerCrest').activeInHierarchy,level:label('ExplorerLevel'),xp:label('TotalExperienceValue'),next:label('NextExperienceValue'),cleared:label('ClearedValue'),stars:label('StarsValue'),gardens:label('GardensValue'),progress:label('ExperienceCaption'),crestBox:box(ui.find('ExplorerCrest')),screen:f.cc.view.getVisibleSize()};
  });
  assert(state.crest);assert(!state.names.some(n=>n.startsWith('Avatar')));assert.match(state.level,/6/);assert.equal(state.xp,'1230');assert.equal(state.next,'30');assert.equal(state.cleared,'31');assert.equal(state.stars,'93');assert.equal(state.gardens,'3');assert.equal(state.progress,'330 / 360');assert.equal(state.avatar,'girl');assert(state.crestBox.x>0&&state.crestBox.x<state.screen.width&&state.crestBox.y>0&&state.crestBox.y<state.screen.height);assert.equal(await raw(),archive);return state;
 };
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();await atlas();
  await page.evaluate(()=>{const c=f.m();c.app.start('fruit.intro.001');const p=c.app.snapshot();p.wallet.coins=590;p.character.experience=1230;p.levels={};for(const [theme,count]of [['fruit',19],['pet',12]])for(let n=1;n<=count;n++)p.levels[theme+'.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};delete p.discoveries;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));c.preferences.avatar='girl';c.savePreferences();});
  await page.reload({waitUntil:'networkidle'});await install();await atlas();const archive=await raw();await open();await check(archive);
  for(const size of [{width:390,height:844},{width:390,height:667},{width:768,height:1024}]){await page.setViewportSize(size);await page.waitForTimeout(300);await check(archive);await page.screenshot({path:out+`profile-${size.width}x${size.height}.png`});}
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await tap('ClearLocalData');await dialog('reset');await tap('CancelReset');await dialog('profile');await check(archive);await tap('DialogClose');await atlas();
  for(const theme of ['fruit','pet','ocean']){
   await page.evaluate(t=>f.m().enterGarden('chapter.'+t+'.intro'),theme);await garden();const before=await raw();await open();await check(before);await page.screenshot({path:out+theme+'-profile.png'});await tap('CloseProfile');await garden();assert.equal(await raw(),before);
   if(theme==='fruit'){
    await page.evaluate(()=>f.g().continueAdventure());await dialog('none');const active=await raw();await page.evaluate(()=>f.b().openPause());await dialog('pause');await tap('JourneyProfile');await dialog('profile');await check(active);await page.screenshot({path:out+'battle-profile.png'});await tap('CloseProfile');await dialog('pause');await tap('ResumeGame');await dialog('none');assert.equal(await raw(),active);await page.evaluate(()=>f.b().returnToMap());await garden();
   }
   await page.evaluate(()=>f.g().returnToMap());await atlas();themes.push(theme);
  }
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});await install();await page.waitForFunction(()=>f.s()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.s().getComponentInChildren('LaunchScreen').begin());await atlas();const active=await raw();await open();await check(active);await tap('CloseProfile');await atlas();assert.equal(await raw(),active);
  assert.deepEqual(errors,[]);const report={status:'passed',themes,layouts:3,originalCrestRestored:true,avatarCardsRemoved:true,progressPreserved:true,resetCancellation:true,battleReturn:true,productionLaunch:true,errors};fs.writeFileSync(out+'report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 }catch(error){await page.screenshot({path:out+'failure.png'}).catch(()=>{});console.error(errors);throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
