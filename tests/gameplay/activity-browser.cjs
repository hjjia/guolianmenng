const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const api=process.env.LOCAL_API_URL, url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8779/';
if(!api)throw Error('Use gameapi/scripts/test-cloud-game.mjs activity-browser for an isolated backend');
async function until(check){const end=Date.now()+45000;while(!check()){if(Date.now()>end)throw Error('Activity observation timed out');await new Promise(resolve=>setTimeout(resolve,100))}}
(async()=>{
 fs.mkdirSync('output/activity-browser',{recursive:true});
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 page.setDefaultTimeout(45000);
 const sent=[],acknowledged=[],errors=[];let loseResponse=false,accelerateMidnight=true;
 page.on('pageerror',error=>errors.push(error.message));
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:true,environment:'development',baseUrl:api,gameCode:'guolianmeng',identity:'cloudtest'},showAccountEntry:false});
 await page.route(api+'/**',async route=>{
  if(new URL(route.request().url()).pathname.includes('/state'))return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{code:'fixture_state_unavailable',message:'fixture state unavailable'}})});
  if(route.request().url().endsWith('/analytics/entries')){
   const body=route.request().postDataJSON();sent.push(body);
   for(const event of body.events){assert.deepEqual(Object.keys(event).sort(),['client_at','client_version','id','kind','os']);assert.ok(!('platform'in event));}
   if(loseResponse){loseResponse=false;const response=await route.fetch();assert.equal(response.status(),200);return route.abort();}
   if(accelerateMidnight){accelerateMidnight=false;const response=await route.fetch(),payload=await response.json();payload.data.next_day_at=payload.data.server_time+1500;return route.fulfill({response,json:payload});}
  }
  return route.continue();
 });
 page.on('response',response=>{if(response.url().endsWith('/analytics/entries')&&response.status()===200)acknowledged.push(response.url())});
 try{
  await page.goto(url,{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.activityTest={cc,runtime:System.get('chunks:///_virtual/GameAccountRuntime.ts'),scene:()=>cc.director.getScene()}});
  await page.waitForFunction(()=>activityTest.scene()?.getComponentInChildren('LaunchScreen')?.ready&&activityTest.runtime.gameAccount()?.client.hasCredentials());
  assert.equal(sent.length,0,'login or Launch must not become gameplay activity');
  const point=await page.evaluate(()=>{
   const f=activityTest,walk=node=>node.name==='StartAdventure'&&node.activeInHierarchy?node:node.children.map(walk).find(Boolean),node=walk(f.scene());
   const p=node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),rect=document.querySelector('canvas').getBoundingClientRect(),size=f.cc.view.getVisibleSize();
   return{x:rect.x+p.x/size.width*rect.width,y:rect.y+(1-p.y/size.height)*rect.height};
  });
  await page.touchscreen.tap(point.x,point.y);
  await page.waitForFunction(()=>activityTest.scene()?.getComponentInChildren('MapPageController')?.ready);
  await until(()=>acknowledged.length===1);
  await until(()=>acknowledged.length===2);
  assert.equal(sent[1].events[0].kind,'active','continuous foreground activity did not continue at server business midnight');
  await page.evaluate(()=>{const f=activityTest;f.runtime.reconcileGameAccount(f.scene().name);f.runtime.reconcileGameAccount(f.scene().name)});
  await page.evaluate(()=>{const f=activityTest;f.cc.game.emit(f.cc.Game.EVENT_HIDE);f.cc.game.emit(f.cc.Game.EVENT_SHOW)});
  await until(()=>acknowledged.length===3);
  loseResponse=true;
  await page.evaluate(()=>{const f=activityTest;f.cc.game.emit(f.cc.Game.EVENT_HIDE);f.cc.game.emit(f.cc.Game.EVENT_SHOW)});
  await until(()=>acknowledged.length===4);
  assert.equal(sent.length,5);assert.deepEqual(sent[3],sent[4],'lost response changed the event on retry');
  assert.equal(new Set(sent.flatMap(batch=>batch.events.map(event=>event.id))).size,4);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'output/activity-browser/entered-game.png'});
  fs.writeFileSync('output/activity-browser/report.json',JSON.stringify({status:'passed',loginNotActive:true,realSceneEntry:true,foregroundReturn:true,serverMidnightContinuation:true,lostResponseDeduplicated:true,sentEvents:sent,errors},null,2)+'\n');
  console.log('真实 Cocos 进入游戏、前后台恢复和活跃事件重试通过。');
 }finally{await session.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
