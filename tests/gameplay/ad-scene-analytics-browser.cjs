/** Real native controls with a recording WeChat SDK adapter; isolated browser archive. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {gesture}=require('./browser-helpers.cjs');
const config=require('../../assets/bundles/gameplay-ui/configs/advertising.json').wechat;
const protectedCode=process.env.COCOS_WECHAT_CODE?fs.readFileSync(process.env.COCOS_WECHAT_CODE,'utf8'):null;
const out=process.env.AD_SCENE_OUTPUT_DIR||(protectedCode?'temp/gameplay-checks/ad-demand/protected':'output/ad-scene-analytics');
(async()=>{
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']}),page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),checks=[],errors=[];
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.stack||e.message));
 if(protectedCode)await page.route('**/assets/main/index.js',route=>route.fulfill({contentType:'application/javascript',body:'(function () {\n'+protectedCode+'\n}).call(globalThis);\n'}));
 const passed=label=>{checks.push(label);console.log(label);};
 const adCounts=()=>page.evaluate(()=>({creates:f.sdk.creates.length,loads:f.sdk.loads,shows:f.sdk.shows.length}));
 const ready=()=>page.waitForFunction(()=>{const c=f.owner();return c&&(c.ready||c.board||c.model)&&!c.busy&&!c.loadingPageArt;});
 const tap=async name=>{const point=await page.evaluate(name=>{const n=f.find(name);if(!n)throw Error('Missing visible control '+name);const r=n.getComponent(f.cc.UITransform).getBoundingBoxToWorld(),v=f.cc.view.getVisibleSize();return{x:(r.x+r.width/2)/v.width*innerWidth,y:(1-(r.y+r.height/2)/v.height)*innerHeight};},name);await page.touchscreen.tap(point.x,point.y);};
 async function scene(name){await page.evaluate(async name=>{if(name==='GardenMap')f.nav.selectGardenMap('chapter.fruit.intro');await f.nav.loadAdventureScene(name);},name);await ready();}
 async function setLives(lives){await page.evaluate(lives=>{const c=f.owner(),p=c.app.snapshot(),now=Date.now();p.stamina={version:1,lives,recoveryAt:now,lastAt:now};if(p.adRewards){p.adRewards.staminaClaims=0;p.adRewards.staminaDay=c.app.featureStatus().day;}f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));c.app.refresh();},lives);}
 async function closeDialog(){await page.evaluate(()=>{const c=f.owner();if(f.hub())c.act('back');else c.closeDialog();});}
 async function openStamina(){await page.evaluate(()=>{const c=f.owner();if(f.hub())c.act('stamina');else return c.showStaminaOptions();});await page.waitForFunction(()=>!f.owner().busy&&!!f.find(f.hub()?'StaminaAd':'StaminaWatchAd'));await page.waitForTimeout(160);}
 async function watchCase(entry,open,button='StaminaWatchAd'){
  await setLives(3);await page.evaluate(()=>{f.sdk.events=[];});const before=await page.evaluate(()=>({shows:f.sdk.shows.length,lives:f.owner().app.staminaStatus().lives}));
  await open();await page.waitForFunction(()=>f.sdk.events.some(e=>e.eventType===1));
  assert.deepEqual(await page.evaluate(()=>f.sdk.events),[{branchId:config.rewardedBranches.stamina,branchDim:entry,eventType:1}]);
  await page.evaluate(()=>{const c=f.owner();if(f.hub())c.stamina();else c.refreshView();});await page.waitForTimeout(1100);
  assert.equal(await page.evaluate(()=>f.sdk.events.filter(e=>e.eventType===1).length),1,'rerenders must not multiply offer exposure');
  await tap(button);await page.waitForFunction(n=>f.sdk.shows.length===n,before.shows+1);
  assert.deepEqual(await page.evaluate(()=>f.sdk.events.filter(e=>e.eventType===2)),[{branchId:config.rewardedBranches.stamina,branchDim:entry,eventType:2}]);
  assert.deepEqual(await page.evaluate(()=>f.sdk.shows.at(-1)),{branchId:config.rewardedBranches.stamina,branchDim:entry});
  await page.evaluate(()=>f.sdk.complete(true));await page.waitForFunction(n=>!f.owner().busy&&f.owner().app.staminaStatus().lives===n,before.lives+1);await closeDialog();
  passed('入口'+entry+'：真实按钮曝光去重、点击、SDK展示关联与体力发放正确');
 }
 try{
  fs.mkdirSync(out,{recursive:true});await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,nav:System.get('chunks:///_virtual/SceneNavigation.ts'),scene:()=>cc.director.getScene()};f.hub=()=>f.scene()?.getComponentInChildren('ShopController')||f.scene()?.getComponentInChildren('CampController')||f.scene()?.getComponentInChildren('BackpackController');f.battle=()=>f.scene()?.getComponentInChildren('GameplayScreen')?.controller;f.owner=()=>f.hub()||f.battle()||f.scene()?.getComponentInChildren('GardenMapController')||f.scene()?.getComponentInChildren('MapPageController');f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.owner()?.dialogs?.actionNode(name)||f.nodes(f.scene()).find(n=>n.name===name&&n.activeInHierarchy);});
  await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(()=>{
   const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts'),{FRUIT_PRESSURE}=System.get('chunks:///_virtual/FruitStagePlanner.ts'),{CURRENT_FRUIT_RECIPE}=System.get('chunks:///_virtual/FruitCampaign.ts'),{initialFruitVariety}=System.get('chunks:///_virtual/FruitVariety.ts');
   const app=new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN),p=app.snapshot();p.character.experience=200000;p.wallet.coins=7600;for(const theme of ['fruit','pet','ocean'])for(let n=1;n<=20;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:10000,bestStars:3};
   p.fruitCampaign={version:1,learned:127,recipes:{'fruit.intro.021':{version:CURRENT_FRUIT_RECIPE,ordinal:21,learned:127,variety:{state:initialFruitVariety()},plan:{family:'collect',difficulty:'normal',shape:0,pressure:FRUIT_PRESSURE.normal}}}};
   f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app.start('fruit.intro.021');const q=app.snapshot(),b=q.activeRun.board;for(const o of b.objectives)o.remaining=0;b.objectives[0].remaining=6;for(const c of b.cells)if(c.piece)c.piece={id:c.piece.id,kind:b.objectives[0].kind};b.turn=app.level('fruit.intro.021').board.steps-1;b.steps=1;f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(q));
   const prefs=JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1')||'{}');Object.assign(prefs,{location:'map',introRunId:q.activeRun.context.runId,guideSeen:true,battleGuideSeen:true,sound:false});f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify(prefs));
   const close=new Set(),error=new Set();f.sdk={events:[],shows:[],creates:[],loads:0,throwReport:false,complete(ended){for(const cb of Array.from(close))cb({isEnded:ended});}};
   const video={load(){f.sdk.loads++;return Promise.resolve();},show(scene){f.sdk.shows.push(scene&&{...scene});return Promise.resolve();},onClose:cb=>close.add(cb),offClose:cb=>close.delete(cb),onError:cb=>error.add(cb),offError:cb=>error.delete(cb)};
   window.wx={createRewardedVideoAd(options){f.sdk.creates.push(options);return video;},reportUserBehaviorBranchAnalytics(event){if(f.sdk.throwReport)throw Error('expected telemetry failure');f.sdk.events.push({...event});}};
  });
  for(const name of ['AtlasMap','GardenMap','Shop','Camp','Backpack'])await scene(name);
  await page.waitForTimeout(350);assert.deepEqual(await adCounts(),{creates:0,loads:0,shows:0});passed('启动后浏览地图、商店、营地和背包不创建、加载或展示广告');
  // A cold runtime must remain free of native video instances even after opening disabled offers.
  for(const reason of ['full','quota'])for(const name of ['AtlasMap','GardenMap','Shop','Camp','Backpack']){
   await scene(name);await setLives(reason==='full'?5:3);
   if(reason==='quota')await page.evaluate(()=>{const c=f.owner(),p=c.app.snapshot();p.adRewards={...(p.adRewards||{version:1,nextSequence:1}),staminaDay:c.app.featureStatus().day,staminaClaims:5};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));c.app.refresh();});
   await page.evaluate(()=>{f.sdk.events=[];});await openStamina();
   assert.equal(await page.evaluate(()=>f.find(f.hub()?'StaminaAd':'StaminaWatchAd').getComponent(f.cc.Button).interactable),false);
   assert.deepEqual(await adCounts(),{creates:0,loads:0,shows:0});assert.deepEqual(await page.evaluate(()=>f.sdk.events),[]);await closeDialog();
   passed(name+'：'+(reason==='full'?'满体力':'今日广告额度用完')+'打开补充面板不创建或加载广告');
  }
  await scene('Shop');await setLives(5);await page.evaluate(()=>{f.sdk.events=[];f.hub().act('shop-category','stamina');});await ready();
  await page.evaluate(()=>f.hub().act('shop-product','stamina.video'));await page.waitForFunction(()=>!f.hub().busy&&!!f.find('ConfirmPurchase'));
  assert.equal(await page.evaluate(()=>f.find('ConfirmPurchase').getComponent(f.cc.Button).interactable),false);assert.deepEqual(await adCounts(),{creates:0,loads:0,shows:0});assert.deepEqual(await page.evaluate(()=>f.sdk.events),[]);await closeDialog();passed('满体力打开商店视频商品也不创建或加载广告');
  await setLives(3);await page.evaluate(()=>f.hub().act('shop-product','stamina.video'));await page.waitForFunction(()=>!f.hub().busy&&!!f.find('ConfirmPurchase')&&f.find('ConfirmPurchase').getComponent(f.cc.Button).interactable);
  assert.deepEqual(await adCounts(),{creates:0,loads:0,shows:0});await closeDialog();passed('未满体力只打开商店视频商品仍不创建或加载广告');
  await scene('AtlasMap');await setLives(4);await openStamina();await page.waitForFunction(()=>f.find('StaminaWatchAd').getComponent(f.cc.Button).interactable);
  assert.deepEqual(await adCounts(),{creates:0,loads:0,shows:0});await setLives(5);await tap('StaminaWatchAd');await page.waitForFunction(()=>!f.find('StaminaWatchAd').getComponent(f.cc.Button).interactable);
  assert.deepEqual(await adCounts(),{creates:0,loads:0,shows:0});await closeDialog();passed('打开面板后体力变满，旧按钮点击也在加载前拦截');
  for(const [name,entry]of [['AtlasMap','1'],['GardenMap','2'],['Shop','4'],['Camp','5'],['Backpack','6']]){
   const beforeNavigation=await adCounts();await scene(name);await page.waitForTimeout(120);assert.deepEqual(await adCounts(),beforeNavigation,'returning to '+name+' must not preload another ad');
   await watchCase(entry,()=>page.evaluate(()=>{const c=f.owner();if(f.hub())c.act('stamina');else return c.showStaminaOptions();}),['Shop','Camp','Backpack'].includes(name)?'StaminaAd':'StaminaWatchAd');
  }
  await scene('Shop');await setLives(3);await page.evaluate(()=>{f.sdk.events=[];f.hub().act('shop-category','stamina');});await ready();await page.evaluate(()=>f.hub().act('shop-product','stamina.video'));await page.waitForFunction(()=>f.sdk.events.some(e=>e.eventType===1));await tap('ConfirmPurchase');await page.waitForFunction(()=>f.sdk.events.some(e=>e.eventType===2));assert.deepEqual(await page.evaluate(()=>f.sdk.shows.at(-1)),{branchId:config.rewardedBranches.stamina,branchDim:'4'});await page.evaluate(()=>f.sdk.complete(true));await page.waitForFunction(()=>!f.hub().busy);passed('商店视频恢复商品确认按钮使用相同体力分支和商店维度');
  await scene('Battle');await page.evaluate(()=>{f.sdk.events=[];});await gesture(page,await page.evaluate(()=>f.battle().app.hint().slice(0,3)));await page.waitForFunction(()=>f.battle()?.dialogs.kind==='continue'&&!f.battle().busy&&f.sdk.events.some(e=>e.eventType===1));
  assert.deepEqual(await page.evaluate(()=>f.sdk.events),[{branchId:config.rewardedBranches.continue,branchDim:'3',eventType:1}]);await page.setViewportSize({width:430,height:932});await page.waitForTimeout(250);await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>f.sdk.events.filter(e=>e.eventType===1).length),1);
  await tap('WatchAd');await page.waitForFunction(()=>f.sdk.events.some(e=>e.eventType===2));assert.deepEqual(await page.evaluate(()=>f.sdk.shows.at(-1)),{branchId:config.rewardedBranches.continue,branchDim:'3'});await page.evaluate(()=>f.sdk.complete(true));await page.waitForFunction(()=>f.battle()?.dialogs.kind==='stamina'&&!f.battle().busy);await tap('StaminaContinueGame');await page.waitForFunction(()=>f.battle()?.dialogs.kind==='none'&&!f.battle().busy);assert.equal(await page.evaluate(()=>f.battle().app.snapshot().activeRun.board.steps),3);passed('真实失败续玩弹框正确关联续玩分支，缩放不重复曝光，实际增加3步');
  await setLives(0);await page.evaluate(()=>{f.sdk.events=[];});await page.evaluate(()=>System.get('chunks:///_virtual/StaminaEmptyDialog.ts').showStaminaEmpty(f.battle()));await page.waitForFunction(()=>f.sdk.events.some(e=>e.eventType===1));assert.equal(await page.evaluate(()=>f.sdk.events[0].branchDim),'3');await tap('StaminaWatchAd');await page.waitForFunction(()=>f.sdk.events.some(e=>e.eventType===2));assert.deepEqual(await page.evaluate(()=>f.sdk.shows.at(-1)),{branchId:config.rewardedBranches.stamina,branchDim:'3'});await page.evaluate(()=>f.sdk.complete(true));await page.waitForFunction(()=>!f.battle().busy&&f.battle().app.staminaStatus().lives===1);await closeDialog();passed('对战体力不足弹框使用体力分支与对战入口，未混入续玩统计');
  await scene('Camp');await setLives(5);await page.evaluate(()=>{f.sdk.events=[];f.hub().act('stamina');});await page.waitForTimeout(400);assert.deepEqual(await page.evaluate(()=>f.sdk.events),[]);await closeDialog();passed('体力已满的禁用按钮不计入广告机会曝光');
  await setLives(3);await page.evaluate(()=>{f.sdk.throwReport=true;f.hub().act('stamina');});await page.waitForFunction(()=>!!f.find('StaminaAd')&&f.find('StaminaAd').getComponent(f.cc.Button).interactable);const before=await page.evaluate(()=>f.sdk.shows.length);await tap('StaminaAd');await page.waitForFunction(n=>f.sdk.shows.length===n,before+1);await page.evaluate(()=>f.sdk.complete(true));await page.waitForFunction(()=>!f.hub().busy&&f.hub().app.staminaStatus().lives===4);passed('微信埋点接口抛错时广告仍可观看并正常发奖');
  assert.equal(await page.evaluate(()=>f.sdk.creates.length),1);assert.equal(await page.evaluate(()=>f.sdk.creates[0].adUnitId),config.rewarded.stamina);passed('全部场景持续复用同一广告组件，埋点没有额外创建广告');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/browser-report.json',JSON.stringify({scope:'Real Cocos Web build with a recording WeChat SDK mock; no production traffic or backend receipt verified.',checks,errors},null,2)+'\n');console.log(JSON.stringify({passed:checks.length,errors}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.log(await page.evaluate(()=>({scene:f.scene()?.name,dialog:f.owner()?.dialogs?.kind,modal:f.hub()?.modal?.name,events:f.sdk?.events,shows:f.sdk?.shows})).catch(()=>null));throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
