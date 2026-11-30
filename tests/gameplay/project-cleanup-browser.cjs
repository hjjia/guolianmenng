const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/project-cleanup/';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],failed=[],cases=[];
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url());});
 const ready=kind=>page.waitForFunction(kind=>{if(kind==='atlas')return f.m()?.ready;if(kind==='garden')return f.g()?.model&&!f.g().busy;if(kind==='battle')return f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='none';return f.scene()?.name==='Shop'&&f.shop()?.ready&&!f.shop().busy;},kind);
 const raw=()=>page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
 async function tap(getter){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const p=await page.evaluate(src=>{const n=eval('('+src+')')(),cc=f.cc,p=n.getComponent(cc.UITransform).convertToWorldSpaceAR(new cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),v=cc.view.getVisibleSize();return{x:r.x+p.x/v.width*r.width,y:r.y+(1-p.y/v.height)*r.height};},getter.toString());await page.touchscreen.tap(p.x,p.y);}
 try{
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,shop:()=>cc.director.getScene()?.getComponentInChildren('ShopController'),features:()=>cc.director.getScene()?.getComponentInChildren('MapFeaturesController')};});
  await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
  await tap(()=>f.scene().getComponentInChildren('LaunchScreen').startButton.node);await ready('atlas');
  // This resource/scene fixture visits level 50 in every theme independently of progression.
  await page.evaluate(()=>{System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll=true;
   const p=f.m().app.snapshot();for(let n=1;n<=12;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestStars:2,bestScore:3000};
   p.fruitCampaign={version:1,learned:127,recipes:{}};p.tutorial={firstConnectionComplete:true};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));f.m().reloadProgress();});
  for(const theme of ['fruit','pet','ocean']){
   await page.evaluate(theme=>f.m().enterGarden('chapter.'+theme+'.master'),theme);await ready('garden');
   await page.evaluate(()=>f.g().mapView.focus(50));await page.waitForTimeout(150);
   await tap(()=>f.g().mapView.levelAnchor(50).getComponentInChildren('GardenLevelPointView').button.node);
   await page.waitForFunction(()=>!!f.b()?.board||f.g()?.dialogs?.kind==='restart');
   if(await page.evaluate(()=>!!f.g()?.dialogs?.root.active)){
    await page.waitForFunction(()=>Math.abs(f.g().dialogs.panel.scale.x-1)<.002);
    await tap(()=>f.g().dialogs.actionNode('ConfirmLevelChange'));
   }
   await ready('battle');
   assert.equal(await page.evaluate(()=>f.b().level.id),theme+'.master.050');
   await page.evaluate(()=>f.b().submit(f.b().app.hint()));await ready('battle');const archive=await raw();
   await page.screenshot({path:out+theme+'-battle.jpg',type:'jpeg',quality:85});
   await page.evaluate(()=>f.b().returnToMap());await ready('garden');assert.equal(await raw(),archive);
   await page.evaluate(()=>f.features().open('shop'));await ready('shop');assert.equal(await raw(),archive);
   await tap(()=>f.shop().view.part('Back'));await ready('garden');assert.equal(await raw(),archive);
   await page.evaluate(()=>f.g().continueAdventure());await ready('battle');assert.equal(await raw(),archive,'shop round trip must preserve the exact unfinished run');
   await page.evaluate(()=>f.b().returnToMap());await ready('garden');await page.evaluate(()=>f.g().returnToMap());await ready('atlas');
   cases.push(theme+': level 50, connection, shop return and exact resume');
  }
  const archive=await raw();
  await page.evaluate(()=>{f.nav=System.get('chunks:///_virtual/SceneNavigation.ts');});
  for(const [old,expected]of [['WorldMapNew','AtlasMap'],['ParkMapNew','GardenMap']]){
   await page.evaluate(old=>{f.cc.sys.localStorage.setItem('guolianmeng.shop.return.v1',JSON.stringify({scene:old,theme:'forest',gardenId:'chapter.pet.master',offset:2000,offsetX:0}));return f.nav.loadAdventureScene('Shop');},old);await ready('shop');
   await tap(()=>f.shop().view.part('Back'));await ready(expected==='AtlasMap'?'atlas':'garden');assert.equal(await page.evaluate(()=>f.scene().name),expected);assert.equal(await raw(),archive);
   if(expected==='GardenMap'){await page.evaluate(()=>f.g().returnToMap());await ready('atlas');}
  }
  const audio=await page.evaluate(()=>f.scene().getComponentsInChildren(f.cc.AudioSource).some(s=>s.clip?.name==='bgm'));
  assert.equal(audio,true,'the existing background music must remain available');
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  const report={status:'passed',cases,legacyShopReturnMigration:true,bgm:true,exactArchivePreservation:true,errors,failed};fs.writeFileSync(out+'report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 }catch(e){await page.screenshot({path:out+'failure.jpg',type:'jpeg'}).catch(()=>{});console.error({errors,failed});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
