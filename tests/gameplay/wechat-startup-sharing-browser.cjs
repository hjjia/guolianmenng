/** Native boot defers resources: first-frame readiness must be independent of optional sharing. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {wechatWebHost}=require('./helpers/wechat-web-host.cjs');
const directory=process.env.COCOS_WECHAT_EXPORT||'build/local-wechatgame-official-protected/wechatgame';
const out=process.env.WECHAT_STARTUP_OUTPUT||'output/wechat-startup-fix-2026-11-26/protected-startup';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const host=await wechatWebHost(directory),session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const checks=[],errors=[];let page;
 try{
  for(const mode of ['delayed','offline','no-native-api']){
   const context=await session.browser.newContext({viewport:{width:393,height:852},hasTouch:true});page=await context.newPage();page.setDefaultTimeout(30000);
   let resourceRequests=0,released=false;const held=[],warnings=[];
   let failed;const runtimeFailure=new Promise((_,reject)=>{failed=reject;});runtimeFailure.catch(()=>{});
   page.on('pageerror',e=>{errors.push(e.message);failed(e);});
   page.on('console',m=>{const text=m.text();if(m.type()==='warning')warnings.push(text);
    if(m.type()==='error'&&/TypeError|ReferenceError|SyntaxError/.test(text)){errors.push(text);failed(Error(text));}});
   if(mode!=='no-native-api')await page.addInitScript(()=>{window.wx={onShareAppMessage:fn=>window.__startupShare=fn,showShareMenu(){}};});
   await page.route('**/assets/resources/config.json',async route=>{
    resourceRequests++;
    if(released)return route.continue();
    if(mode==='offline')return route.fulfill({status:503,body:'expected offline resource package'});
    held.push(route);
   });
   await page.goto(host.url,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>typeof System!=='undefined');
   await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,launch:()=>cc.director.getScene()?.getComponentInChildren('LaunchScreen'),map:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),features:()=>cc.director.getScene()?.getComponentInChildren('MapFeaturesController')};});
   await Promise.race([page.waitForFunction(()=>f.launch()?.ready),runtimeFailure]);
   await page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>resolve(true))));
   assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'Launch');
   assert.equal(await page.evaluate(()=>f.launch().startButton.node.activeInHierarchy),true);
   assert.equal(await page.evaluate(()=>!!f.cc.assetManager.getBundle('resources')),false);
   await page.screenshot({path:path.join(out,mode+'-first-frame.png')});
   const raw=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
   if(mode==='offline')await page.waitForFunction(()=>!!f.launch()?.ready&&!f.launch().busy);
   if(mode==='offline'){
    const started=Date.now();while(!warnings.some(w=>w.includes('[WechatSharing]'))&&Date.now()-started<15000)await page.waitForTimeout(100);
    assert.ok(warnings.some(w=>w.includes('[WechatSharing]')),'The optional resource failure must settle before testing retry.');
   }
   // Login and the map remain available while sharing is still waiting/offline.
   await page.evaluate(()=>f.launch().begin());
   await Promise.race([page.waitForFunction(()=>f.map()?.ready&&f.features()?.side&&!f.features().busy),runtimeFailure]);
   assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),raw);
   released=true;for(const route of held.splice(0))await route.continue();
   if(mode==='offline')await page.evaluate(()=>System.get('chunks:///_virtual/SceneEnvironment.ts').configureSceneEnvironment());
   if(mode!=='no-native-api'){
    await page.waitForFunction(()=>typeof __startupShare==='function');
    const image=await page.evaluate(async()=>{const payload=__startupShare(),r=await fetch(payload.imageUrl);return{url:payload.imageUrl,status:r.status,bytes:(await r.arrayBuffer()).byteLength};});
    assert.equal(image.status,200);assert.equal(image.bytes,fs.statSync('build-templates/wechatgame/share/friend.jpg').size);
   }
   assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),raw);
   checks.push({mode,firstFrameReadyWithoutResources:true,loginAndMapReady:true,resourceRequests,archiveUnchanged:true});await context.close();
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({status:'passed',export:path.resolve(directory),es5:process.env.WECHAT_HUB_ES5==='1',scope:'Actual exported game code/assets with the native boot preload filter in Cocos WebGL1, delayed/failed HTTP resource metadata and a recording share API; not a physical WeChat device.',checks,errors},null,2)+'\n');
  console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
 }catch(error){await page?.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({errors,message:error.message},null,2)+'\n');throw error;}
 finally{await session.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
