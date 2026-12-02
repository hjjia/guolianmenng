/** Real Cocos controls and real local API; never substitute a client success for a committed transaction. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const api=process.env.LOCAL_API_URL||'http://127.0.0.1:8088',url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8779/';
const output=process.env.CAMP_CLOUD_OUTPUT||'output/camp-garden-v3-2026-11-28/cloud-browser/';
function fixture(){
 const values=new Map(),disk={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 let app=new LocalPlaySession(disk,LOCAL_CAMPAIGN),p=app.snapshot(),now=Date.now();
 p.wallet.coins=1000;p.levels['fruit.intro.001']={clears:1,bestScore:1000,bestStars:2};
 p.campHome={version:1,revision:1,baselineClears:0,invited:true,houseLevel:0};
 p.campGarden={version:1,revision:8,baselineClears:1,claimedClears:1,seeds:2,flowers:2,plantedCount:3,harvestedCount:2,ordersCompleted:0,lastActionAt:now,plots:[{sequence:3,plantedAt:now-900000,wateredAt:now-900000,readyAt:now+900000},...Array(17).fill(null)],opened:[0,1,2],fertilizer:0,fertilizedCount:0};
 disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(disk,LOCAL_CAMPAIGN);app.start('fruit.intro.002');return app.snapshot();
}
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:393,height:852},hasTouch:true}),errors=[],calls=[];page.setDefaultTimeout(45000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(!r.url().startsWith(api))return;const body=r.postDataJSON();
  const inspect=v=>{if(v&&typeof v==='object')for(const[k,value]of Object.entries(v)){assert.ok(!['board','cells','activeRun','initialBoard','suspendedRuns'].includes(k),'board uploaded: '+k);inspect(value);}};
  inspect(body);calls.push({method:r.method(),path:new URL(r.url()).pathname,command:body?.command?.name});
 });
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:true,environment:'development',baseUrl:api,gameCode:'guolianmeng',identity:'developer'},showAccountEntry:false});
 async function init(profile){
  if(profile)await page.addInitScript(raw=>{if(location.hash==='#legacy')localStorage.setItem('guolianmeng.local.play.v1',raw);},JSON.stringify(profile));
  await page.goto(url+(profile?'#legacy':''),{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,r:System.get('chunks:///_virtual/GameAccountRuntime.ts'),nodes:n=>[n,...n.children.flatMap(c=>f.nodes(c))]};f.scene=()=>cc.director.getScene();f.get=name=>f.scene()?.getComponentInChildren(name);f.h=()=>f.get('CampController')||f.get('ShopController');f.find=name=>f.nodes(f.scene()).find(n=>n.name===name&&n.activeInHierarchy);});
  await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);
  await page.evaluate(()=>f.r.authenticateGameAccount());
 }
 async function ready(){await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);await page.waitForTimeout(160);}
 async function tap(name){const p=await page.evaluate(name=>{const [root,child]=name.split('/');const n=child?f.find(root)?.getChildByName(child):f.find(root);if(!n)throw Error('missing '+name);const t=n.getComponent(f.cc.UITransform),v=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),s=f.cc.view.getVisibleSize(),r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+v.x/s.width*r.width,y:r.y+(1-v.y/s.height)*r.height};},name);await page.touchscreen.tap(p.x,p.y);await page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));}
 async function enterCamp(){await tap('StartAdventure');await page.waitForFunction(()=>f.get('MapFeaturesController')?.isPageReady()&&!f.get('MapFeaturesController').busy);await page.evaluate(()=>f.get('MapFeaturesController').open('camp'));await ready();}
 const saved=()=>page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')));
 try{
  const legacy=fixture();await init(legacy);await enterCamp();let before=await saved();
  assert.equal(before.campGarden.version,1,'use a fresh isolated development database for this test');assert.deepEqual(before.activeRun,legacy.activeRun);
  await tap('CampPrimary');await page.waitForFunction(()=>!!f.find('WishPrimary'));await tap('WishPrimary');await ready();
  let after=await saved();assert.equal(after.wallet.coins,1060);assert.equal(after.campGarden.stocks.daisy.seeds,3);assert.equal(after.campGarden.stocks.orchid.seeds,1);assert.equal(after.campGarden.version,3);assert.equal(after.campGarden.plots[0].readyAt,legacy.campGarden.plots[0].readyAt);assert.deepEqual(after.activeRun,legacy.activeRun);
  await tap('Plot_1/PlotAction');await ready();await tap('GardenShop');await page.waitForFunction(()=>f.get('CampGardenView').pickerTitle.string==='花种铺');
  await tap('Crop_daisy');await page.waitForFunction(()=>!!f.find('ConfirmPurchase'));await tap('ConfirmPurchase');await ready();after=await saved();assert.equal(after.wallet.coins,1000);assert.equal(after.campGarden.stocks.daisy.seeds,6);
  await tap('GardenShop');await tap('Crop_orchid');await page.waitForFunction(()=>!!f.find('ConfirmPurchase'));await tap('ConfirmPurchase');await ready();after=await saved();assert.equal(after.wallet.coins,640);assert.equal(after.campGarden.stocks.orchid.seeds,4);
  await tap('GardenShop');
  // The server commits a fertilizer purchase; the response alone disappears.
  let dropped=false;await page.route(api+'/**/state/commands',async route=>{if(!dropped){dropped=true;await route.fetch();await route.abort();}else await route.continue();});
  before=await saved();await tap('BuyFlowerFertilizer');await page.waitForFunction(()=>!!f.find('ConfirmPurchase'));await tap('ConfirmPurchase');await ready();assert.ok(dropped);const localPurchase=await saved();assert.equal(localPurchase.wallet.coins,before.wallet.coins-90);assert.equal(localPurchase.campGarden.fertilizer,before.campGarden.fertilizer+3);
  await page.unroute(api+'/**/state/commands');await init();await enterCamp();after=await saved();assert.equal(after.wallet.coins,before.wallet.coins-90);assert.equal(after.campGarden.fertilizer,before.campGarden.fertilizer+3);assert.deepEqual(after.activeRun,legacy.activeRun);
  await page.screenshot({path:output+'confirmed-after-retry.png'});
  const confirmed=after;await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});await init();await enterCamp();after=await saved();
  assert.deepEqual(after.campGarden,confirmed.campGarden);assert.deepEqual(after.wallet,confirmed.wallet);assert.equal(after.activeRun,null);
  // Bypass the normal UI guard and ask the real server, including an injected client clock.
  const outcomes=await page.evaluate(async()=>{
   const client=f.r.gameAccount().client;let current=await client.request('GET','/state');const results=[];
   for(const extra of [{},{now:current.profile.campGarden.plots[0].readyAt+1}]){
    const next=await client.request('POST','/state/commands',{operation_id:'garden_clock_'+crypto.randomUUID(),expected_version:current.version,write_generation:current.write_generation,rules_version:current.rules_version,command:{name:'campGardenCommand',args:[{type:'harvest',plot:0,revision:current.profile.campGarden.revision,...extra}]}});
    results.push({result:next.result,unchanged:JSON.stringify(next.profile)===JSON.stringify(current.profile)});current=next;
   }return results;
  });assert.deepEqual(outcomes,[{result:false,unchanged:true},{result:false,unchanged:true}]);
  assert.deepEqual((await saved()).campGarden,after.campGarden);
  assert.ok(calls.filter(c=>c.command==='campGardenCommand').length>=5);assert.deepEqual(errors,[]);
  fs.writeFileSync(output+'report.json',JSON.stringify({status:'passed',realLocalAPI:true,checks:['legacy migration preserves crop clock and local unfinished board','native order unlock and shop purchase commit through shared server rules','lost purchase response recovers exactly once on re-entry','clearing browser cache restores all garden stocks and timers from server','early harvest rejected by server clock','no board state sent to API'],calls,errors},null,2)+'\n');
  console.log('Real API garden orders, purchases, lost-response recovery and cloud restore passed.');
 }catch(error){await page.screenshot({path:output+'failure.png'}).catch(()=>{});console.error(errors);throw error;}finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
