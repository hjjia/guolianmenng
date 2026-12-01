/** Play the real native garden with touch input and an injected wall clock, never debug production controls. */
const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs'),{wechatWebHost}=require('./helpers/wechat-web-host.cjs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const out=process.env.CAMP_GARDEN_OUTPUT||'output/camp-garden-v3-2026-11-28/browser';fs.mkdirSync(out,{recursive:true});
function fixture(){const m=new Map(),disk={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};let app=new LocalPlaySession(disk,LOCAL_CAMPAIGN),p=app.snapshot();p.wallet.coins=5000;p.character.experience=200000;for(let i=1;i<=10;i++)p.levels['fruit.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:2};p.campHome={version:1,revision:5,baselineClears:1,invited:true,houseLevel:3};disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(disk,LOCAL_CAMPAIGN);app.start('fruit.intro.011');return JSON.stringify(app.snapshot());}
(async()=>{
 const host=process.env.COCOS_WECHAT_EXPORT?await wechatWebHost(process.env.COCOS_WECHAT_EXPORT):null;
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:393,height:852},hasTouch:true});page.setDefaultTimeout(45000);
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
 const errors=[],checks=[],raw=fixture();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))console.error('browser:',m.text());});
 await page.addInitScript(()=>{const real=Date.now;let offset=0;window.advanceCampClock=ms=>{offset+=ms;};Date.now=()=>real()+offset;});
 const ready=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);await page.waitForTimeout(220);};
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await ready();};
 const status=()=>page.evaluate(()=>f.h().app.campGardenStatus());
 const archive=()=>page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.key)));
 const point=path=>page.evaluate(path=>{const [first,...rest]=path.split('/');let n=f.find(first);for(const part of rest)n=n.getChildByName(part);if(!n)throw Error(path);const t=n.getComponent(f.cc.UITransform),v=f.cc.view.getVisibleSize(),p=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),r=document.querySelector('canvas').getBoundingClientRect();return{x:r.left+p.x/v.width*r.width,y:r.top+(1-p.y/v.height)*r.height};},path);
 const rawTap=async path=>{const p=await point(path);await page.touchscreen.tap(p.x,p.y);await ready();};
 const openPicker=async()=>{
  const plot=(await status()).plots.find(p=>p.stage==='empty');assert.ok(plot,'A real empty plot is needed to open seed selection.');
  const offset=await page.evaluate(index=>{const scroll=f.find('FieldViewport').getComponent(f.cc.ScrollView),previous=scroll.getScrollOffset().y,node=f.find('Plot_'+index);scroll.scrollToOffset(new f.cc.Vec2(0,Math.max(0,Math.min(scroll.getMaxScrollOffset().y,-node.position.y))),0);return previous;},plot.index);
  await page.waitForTimeout(150);await rawTap('Plot_'+plot.index+'/PlotAction');return offset;
 };
 const choose=async id=>{
  const offset=await openPicker();
  await page.evaluate(id=>{const scroll=f.find('CropViewport').getComponent(f.cc.ScrollView),crop=f.find('Crop_'+id),height=crop.getComponent(f.cc.UITransform).height,visible=scroll.node.getComponent(f.cc.UITransform).height;scroll.scrollToOffset(new f.cc.Vec2(0,Math.max(0,-crop.position.y-(visible-height)/2)),0);},id);
  await page.waitForTimeout(180);await rawTap('Crop_'+id);await rawTap('CancelSeeds');
  await page.evaluate(offset=>{const scroll=f.find('FieldViewport').getComponent(f.cc.ScrollView);scroll.scrollToOffset(new f.cc.Vec2(0,Math.min(offset,scroll.getMaxScrollOffset().y)),0);},offset);await page.waitForTimeout(120);
 };
 const tap=async path=>{
  if(path.startsWith('Crop_'))return choose(path.slice(5));
  await rawTap(path);
  if(path.endsWith('/PlotAction')&&await page.evaluate(()=>!!f.find('SeedPickerOverlay')))await rawTap('ConfirmSeeds');
 };
 const order=async id=>{await tap('GardenOrders');await page.waitForFunction(()=>f.get('CampGardenOrdersView')?.read);if(['daylight','frost','orchid','peony','lotus'].includes(id)){await page.evaluate(()=>f.find('ModalScroll').getComponent(f.cc.ScrollView).scrollToBottom(0));await page.waitForTimeout(180);}await tap('DeliverOrder_'+id);await page.evaluate(()=>f.h().closeModal());await ready();};
 try{
  await page.goto(host?.url||process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:18768/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,key:'guolianmeng.local.play.v1',nodes:n=>[n,...n.children.flatMap(c=>f.nodes(c))]};f.get=name=>cc.director.getScene()?.getComponentInChildren(name);f.h=()=>f.get('CampController')||f.get('ShopController')||f.get('BackpackController');f.find=name=>f.nodes(cc.director.getScene()).find(n=>n.name===name&&n.activeInHierarchy);});
  if(host)assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/env').DEBUG),false,'the WeChat host must use the shipped release environment');
  await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);await page.evaluate(raw=>{f.cc.sys.localStorage.setItem(f.key,raw);f.get('LaunchScreen').configuration.json.developmentAccount.enabled=false;f.get('LaunchScreen').begin();},raw);
  await page.waitForFunction(()=>f.get('MapFeaturesController')?.side&&!f.get('MapFeaturesController').busy);await page.evaluate(()=>f.get('MapFeaturesController').open('camp'));await ready();
  const returnPoint=await point('Return');await page.touchscreen.tap(returnPoint.x,returnPoint.y);await page.waitForFunction(()=>f.get('MapPageController')?.ready);
  await page.evaluate(()=>f.get('MapFeaturesController').open('camp'));await ready();assert.deepEqual(await archive(),JSON.parse(raw));
  await rawTap('Stamina');await page.waitForFunction(()=>!!f.find('StaminaCoin'));await rawTap('CloseModal');assert.deepEqual(await archive(),JSON.parse(raw));
  checks.push('The inherited shop header returns to the map and opens real stamina supply without changing player assets.');
  const wishBefore=await page.evaluate(()=>f.get('CampHomeView').title.string);await rawTap('CampFox');assert.notEqual(await page.evaluate(()=>f.get('CampHomeView').title.string),wishBefore);
  await page.screenshot({path:out+'/fox-wish-response.png'});
  assert.equal(await page.evaluate(()=>!!f.find('FoxSpeech')),false);await page.waitForFunction(text=>f.get('CampHomeView').title.string===text,wishBefore);assert.deepEqual(await archive(),JSON.parse(raw));
  checks.push('Fox replies appear in the wish card and restore its goal afterward; the standalone bubble stays absent.');
  assert.equal(await page.evaluate(()=>['CampWorkshop','Camp_tasks','Camp_services'].every(name=>!f.find(name).getChildByName('Caption').active)),true,'Side facilities keep their native buttons with captions hidden.');
  assert.equal(await page.evaluate(()=>!!f.find('GardenScrollHint')),false);
  assert.equal(await page.evaluate(()=>!!f.find('ChooseSeeds')),false,'Selection starts at an empty plot; the shop remains a separate purchase route.');
  assert.equal(await page.evaluate(()=>f.find('Camp_tasks').getChildByName('Caption').getComponent(f.cc.Label).string),'每日任务');
  await tap('Camp_tasks');await page.waitForFunction(()=>f.h().modal&&f.h().activityPage==='quests');
  assert.equal(await page.evaluate(()=>f.h().bindings.find(f.h().modal,'ModalTitle').getComponent(f.cc.Label).string),'每日任务');
  await page.screenshot({path:out+'/daily-tasks.png'});await page.evaluate(()=>f.h().closeModal());await ready();
  await tap('Camp_services');await page.evaluate(()=>f.h().scroll.scrollToBottom(0));await page.waitForTimeout(180);
  await tap('OpenCollection');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'CampCollection');
  await act('back');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'CampServices');await act('back');
  assert.deepEqual(await archive(),JSON.parse(raw));
  checks.push('The middle labeled entrance opens daily tasks by touch, while collection remains reachable through camp daily services and returns without changing the save.');
  const fixedHome=await page.evaluate(()=>{const n=f.find('CampDwelling');return{x:n.position.x,y:n.position.y};});
  for(const [invited,level]of [[false,0],[true,0],[true,1],[true,2],[true,3],[false,0]]){
   const result=await page.evaluate(({raw,invited,level})=>{
    const profile=JSON.parse(raw);profile.campHome.invited=invited;profile.campHome.houseLevel=level;
    f.cc.sys.localStorage.setItem(f.key,JSON.stringify(profile));f.h().app.refresh();for(let i=0;i<3;i++)f.h().render();
    const house=f.find('CampDwelling'),nodes=f.nodes(f.cc.director.getScene());
    return{hint:nodes.find(n=>n.name==='HouseDragHint').active,bubble:nodes.find(n=>n.name==='FoxSpeech').active,actor:f.get('CampHomeView').actor.active,x:house.position.x,y:house.position.y};
   },{raw,invited,level});
   assert.equal(result.hint,false);assert.equal(result.bubble,false);assert.equal(result.actor,invited);assert.equal(result.x,fixedHome.x);assert.equal(result.y,fixedHome.y);
   if(invited&&level===0){await page.waitForTimeout(180);await page.screenshot({path:out+'/starter-home.png'});}
  }
  await page.waitForTimeout(180);await page.screenshot({path:out+'/no-house.png'});
  await page.evaluate(({raw})=>{
   f.cc.sys.localStorage.setItem(f.key,raw);f.h().app.refresh();f.h().render();
  },{raw});await ready();
  checks.push('All house stages keep the authored fixed position; separate speech and drag hints stay hidden before and after invitation.');
  assert.equal((await archive()).campGarden,undefined);assert.equal((await status()).plots.length,18);
  await page.screenshot({path:out+'/camp-before.png'});assert.equal(await page.evaluate(()=>f.get('CampGardenView').seedClaimBadge.active),true);await tap('ClaimSeeds');assert.equal((await status()).seeds,3);await tap('ClaimSeeds');assert.equal((await status()).seeds,3);assert.equal(await page.evaluate(()=>f.get('CampGardenView').seedClaimBadge.active),false);
  const beforeSelection=await archive();await rawTap('Plot_0/PlotAction');
  assert.ok(await page.evaluate(()=>!!f.find('SeedPickerOverlay')));assert.deepEqual(await archive(),beforeSelection,'opening the picker must not consume a seed');
  await page.screenshot({path:out+'/seed-selection.png'});await rawTap('CancelSeeds');assert.deepEqual(await archive(),beforeSelection,'cancelling selection must not change the archive');
  await tap('Plot_0/PlotAction');assert.equal((await status()).plots[0].stage,'dry');await tap('Plot_0/PlotAction');assert.equal((await status()).plots[0].stage,'sprout');
  await tap('Plot_1/PlotAction');await tap('Plot_1/PlotAction');assert.ok((await status()).plots[1].remainingMs>7_190_000);
  checks.push('Real touches claim the starter once and independently sow and water two native ground beds.');
  await page.evaluate(()=>advanceCampClock(300_100));await page.waitForTimeout(1150);assert.equal((await status()).plots[0].stage,'bloom');assert.notEqual((await status()).plots[1].stage,'bloom');
  const badges=await page.evaluate(()=>{const first=f.find('Plot_0').getComponent('CampGardenPlotView'),growing=f.find('Plot_1').getComponent('CampGardenPlotView'),locked=f.find('Plot_4').getComponent('CampGardenPlotView'),garden=f.get('CampGardenView');return{harvest:first.harvestBadge.active,timer:growing.timerBadge.active,time:growing.timer.string,lockedCaption:locked.caption.node.active,price:locked.openPrice.string,opened:garden.openedStock.string};});
  assert.equal(badges.harvest,true);assert.equal(badges.timer,true);assert.match(badges.time,/分|时/);assert.equal(badges.lockedCaption,false);assert.equal(badges.price,String((await status()).openCost));assert.equal(badges.opened,'3/18');
  checks.push('Native harvest and clock badges reflect real crop stages; locked plots show the current numeric coin price, stock includes the opened-plot count, and the fox bubble follows invitation state.');
  await page.screenshot({path:out+'/first-flower.png'});await tap('Plot_0/PlotAction');assert.equal((await status()).flowers,1);assert.equal((await status()).seeds,2);
  assert.equal(await page.evaluate(()=>f.get('CampGardenView').orderDot.active),true,'A deliverable bouquet keeps a visible native notification after the label is shortened.');
  const before=await archive();await tap('GardenOrders');await page.waitForFunction(()=>f.get('CampGardenOrdersView')?.read);
  await page.screenshot({path:out+'/welcome-order.png'});await tap('DeliverOrder_welcome');assert.equal((await archive()).wallet.coins,before.wallet.coins+60);assert.equal((await status()).flowers,0);assert.deepEqual((await archive()).activeRun,JSON.parse(raw).activeRun);
  assert.equal((await status()).crops[1].seeds,3);assert.equal((await status()).crops[1].unlocked,true);assert.equal((await status()).crops[3].seeds,1);
  await page.evaluate(()=>f.h().closeModal());await ready();
  assert.equal((await status()).fertilizer,1);await tap('Plot_1/Fertilize');assert.equal((await status()).fertilizer,0);assert.ok((await status()).plots[1].remainingMs<4_501_000);
  await tap('Crop_daisy');await tap('Plot_0/PlotAction');await tap('Plot_0/PlotAction');assert.ok((await status()).plots[0].remainingMs>1_790_000);
  await tap('GardenShop');assert.equal(await page.evaluate(()=>f.h().state.shopCategory),'planting');
  const shopBefore=await archive();await tap('Buy_garden.seed.daisy');await tap('ConfirmPurchase');assert.equal((await archive()).wallet.coins,shopBefore.wallet.coins-60);assert.equal((await status()).crops[1].seeds,5);
  await page.screenshot({path:out+'/seed-shop.png'});await act('back');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'Camp');
  const openCoins=(await archive()).wallet.coins;await tap('Plot_4/PlotAction');assert.equal((await status()).opened,4);assert.equal((await archive()).wallet.coins,openCoins-100);assert.equal((await status()).plots[4].stage,'empty');assert.equal((await status()).plots[3].stage,'locked');
  checks.push('A chosen fallow plot is reclaimed for its displayed coins and delivery fertilizer accelerates a watered crop once.');
  checks.push('The first order unlocks daisies and gifts seeds exactly once; native crop cards sow the thirty-minute variety and the camp shop route buys a pack at the displayed price.');
  // Author configuration remains in charge; old saved placement records are preserved without controlling the scene.
  const original=await page.evaluate(()=>{const n=f.find('CampDwelling');f.authorHouse={pos:n.position.clone(),scale:n.scale.clone()};n.setPosition(n.position.x+6,n.position.y+4);n.setScale(.95,.95,1);f.h().render();return{x:n.position.x,y:n.position.y,scale:n.scale.x};});
  assert.equal(original.scale,.95);const withPlacement=await archive();withPlacement.campHome.housePlacement={u:.8,v:.2};
  await page.evaluate(profile=>{f.cc.sys.localStorage.setItem(f.key,JSON.stringify(profile));f.h().app.refresh();f.h().render();},withPlacement);await ready();
  const beforeDrag=await archive(),poseBeforeDrag=await page.evaluate(()=>{const n=f.find('CampDwelling');return{x:n.position.x,y:n.position.y};});
  const cdp=await page.context().newCDPSession(page),house=await point('WoodHome');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[house]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:house.x+72,y:house.y+18}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await ready();
  assert.deepEqual(await archive(),beforeDrag,'Dragging the fixed house must not alter the archive.');const placed=(await archive()).campHome.housePlacement;
  assert.deepEqual(await page.evaluate(()=>{const n=f.find('CampDwelling');return{x:n.position.x,y:n.position.y};}),poseBeforeDrag);
  assert.equal((await archive()).campInventory,undefined);assert.equal((await archive()).campHome.foxPlacement,undefined);
  checks.push('The fixed house ignores drag gestures and saved placement while preserving that old record and every player asset.');
  await act('page','services');await act('back');assert.deepEqual((await archive()).campHome.housePlacement,placed);
  assert.notEqual((await status()).plots[1].stage,'bloom');await page.evaluate(()=>advanceCampClock(4_500_100));await page.waitForTimeout(1150);assert.equal((await status()).plots[1].stage,'bloom');await tap('Plot_1/PlotAction');await tap('Plot_0/PlotAction');
  await tap('Crop_daisy');await tap('Plot_0/PlotAction');await tap('Plot_0/PlotAction');await page.evaluate(()=>advanceCampClock(1_800_100));await page.waitForTimeout(1100);await tap('Plot_0/PlotAction');
  await tap('Crop_moon');await tap('Plot_1/PlotAction');await tap('Plot_1/PlotAction');await page.evaluate(()=>advanceCampClock(7_200_100));await page.waitForTimeout(1100);await tap('Plot_1/PlotAction');
  await tap('GardenOrders');await page.waitForFunction(()=>f.get('CampGardenOrdersView')?.read);await tap('DeliverOrder_mixed');assert.equal((await status()).crops[2].unlocked,true);assert.equal((await status()).crops[2].seeds,2);await page.screenshot({path:out+'/unlocked-orders.png'});await page.evaluate(()=>f.h().closeModal());await ready();
  checks.push('Leaving and returning keeps house placement and timers; the mixed bouquet consumes two varieties and unlocks the six-hour bell flower.');
  await openPicker();const swipe=await point('CropViewport'),swipeSession=await page.context().newCDPSession(page);
  await swipeSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:swipe.x,y:swipe.y+100}]});
  for(let i=1;i<=8;i++)await swipeSession.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:swipe.x,y:swipe.y+100-i*24}]});
  await swipeSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await swipeSession.detach();await page.waitForTimeout(350);
  assert.ok(Math.abs(await page.evaluate(()=>f.find('CropViewport').getComponent(f.cc.ScrollView).getScrollOffset().y))>40);await rawTap('CancelSeeds');
  await choose('orchid');await tap('Plot_0/PlotAction');await tap('Plot_0/PlotAction');assert.ok((await status()).plots[0].remainingMs>43_190_000);
  await choose('bell');await tap('Plot_1/PlotAction');await tap('Plot_1/PlotAction');await page.evaluate(()=>advanceCampClock(43_200_100));await page.waitForTimeout(1100);await tap('Plot_0/PlotAction');await tap('Plot_1/PlotAction');
  await order('daylight');assert.equal((await status()).crops[4].seeds,2);
  await choose('orchid');await tap('Plot_0/PlotAction');await tap('Plot_0/PlotAction');await choose('peony');await tap('Plot_1/PlotAction');await tap('Plot_1/PlotAction');
  await page.evaluate(()=>advanceCampClock(72_000_100));await page.waitForTimeout(1100);await tap('Plot_0/PlotAction');await tap('Plot_1/PlotAction');
  await order('frost');assert.equal((await status()).crops[5].seeds,1);
  checks.push('A real vertical swipe reveals long flowers; twelve-hour orchids and six-hour bells complete the peony unlock, and the next harvest unlocks snow lotus through native scrolled order cards.');
  await page.evaluate(()=>f.find('FieldViewport').getComponent(f.cc.ScrollView).scrollToBottom(0));await page.waitForTimeout(200);
  const lowerCoins=(await archive()).wallet.coins;await tap('Plot_17/PlotAction');assert.equal((await archive()).wallet.coins,lowerCoins-150);assert.equal((await status()).opened,5);
  await choose('lotus');await tap('Plot_17/PlotAction');await tap('Plot_17/PlotAction');assert.equal((await status()).plots[17].stage,'sprout');assert.ok((await status()).plots[17].remainingMs>129_590_000);await tap('Plot_17/Fertilize');assert.ok((await status()).plots[17].remainingMs>122_390_000);
  await page.screenshot({path:out+'/lower-field.png'});
  await page.evaluate(()=>f.find('FieldViewport').getComponent(f.cc.ScrollView).scrollToTop(0));await page.waitForTimeout(200);
  await choose('orchid');await tap('Plot_0/PlotAction');await tap('Plot_0/PlotAction');await tap('Plot_0/Fertilize');await choose('peony');await tap('Plot_1/PlotAction');await tap('Plot_1/PlotAction');await tap('Plot_1/Fertilize');
  assert.ok((await status()).plots[1].remainingMs>64_790_000);await page.evaluate(()=>advanceCampClock(64_800_100));await page.waitForTimeout(1100);await act('page','services');await act('back');
  assert.equal((await status()).plots[0].stage,'bloom');assert.equal((await status()).plots[1].stage,'bloom');assert.notEqual((await status()).plots[17].stage,'bloom');
  await page.screenshot({path:out+'/next-day-harvest.png'});await page.evaluate(()=>advanceCampClock(57_600_100));await page.waitForTimeout(1100);assert.equal((await status()).plots[17].stage,'bloom');await choose('peony');
  checks.push('Fertilizer leaves twenty-hour peonies at eighteen hours and thirty-six-hour lotus at thirty-four; leaving overnight preserves timers and mature flowers never wilt.');
  checks.push('The eighteenth plot can be reached by the native field scroll, reclaimed, planted and watered independently.');
  // Edit the cached native prefab and re-enter: no render may replace its font or planted art pose.
  await page.evaluate(()=>{const h=f.h(),l=f.get('CampGardenView').stock;l.fontSize=31;f.editedFont=l.fontSize;const n=f.find('Plot_0').getChildByName('Bloom');n.setPosition(3,5,0);f.editedPlant=n.position.clone();h.render();h.render();});
  for(const size of [{width:360,height:640},{width:393,height:852},{width:430,height:932}]){await page.setViewportSize(size);await ready();assert.equal(await page.evaluate(()=>f.get('CampGardenView').stock.fontSize),31);assert.deepEqual(await page.evaluate(()=>{const p=f.find('Plot_0').getChildByName('Bloom').position;return{x:p.x,y:p.y};}),{x:3,y:5});const bounds=await page.evaluate(()=>{const names=['ClaimSeeds','GardenOrders','GardenShop','Plot_0','HomeFooter'];return names.map(name=>{const t=f.find(name).getComponent(f.cc.UITransform),v=f.cc.view.getVisibleSize(),corners=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>t.convertToWorldSpaceAR(new f.cc.Vec3((x-t.anchorX)*t.width,(y-t.anchorY)*t.height)));return{name,inside:corners.every(p=>p.x>=-1&&p.y>=-1&&p.x<=v.width+1&&p.y<=v.height+1)};});});assert.ok(bounds.every(x=>x.inside),JSON.stringify(bounds));await page.screenshot({path:out+'/camp-'+size.width+'x'+size.height+'.png'});}
  checks.push('Three phone sizes keep plots, seed and delivery controls on screen, preserving edited typography and art positions.');
  await tap('Plot_0/PlotAction');const stock=await status();await act('nav','backpack');const rows=await page.evaluate(()=>f.h().presentation.inventoryRows());assert.equal(rows.find(x=>x.id==='garden.seeds')?.quantity||0,stock.crops[0].seeds);assert.equal(rows.find(x=>x.id==='garden.flowers')?.quantity||0,stock.crops[0].flowers);assert.equal(rows.find(x=>x.id==='garden.seeds.daisy')?.quantity||0,stock.crops[1].seeds);assert.equal(rows.find(x=>x.id==='garden.flowers.orchid')?.quantity||0,stock.crops[3].flowers);await act('bag-select','garden.flowers.orchid');await page.waitForFunction(()=>f.h().modal&&f.find('DetailPrimary'));await tap('DetailPrimary');assert.equal(await page.evaluate(()=>f.h().state.page),'camp');
  checks.push('Seeds and flowers appear in the backpack with their actual saved quantities.');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors,export:process.env.COCOS_WECHAT_EXPORT,es5:process.env.WECHAT_HUB_ES5==='1',scope:host?'Actual protected WeChat code and assets hosted in Cocos WebGL1; no physical WeChat device.':'Cocos Web export, native prefabs, touch and injected clock.'},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
 }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,state:f.h()?.state,loading:f.h()?.loadingPageArt,modal:!!f.h()?.modal,deferred:!!f.h()?.deferredDialog,modalVersion:f.h()?.modalVersion,resourceVersion:f.h()?.resourceVersion,toast:f.h()?.toastNode?.getComponentsInChildren(f.cc.Label).map(l=>l.string),status:f.h()?.app.campGardenStatus()})).catch(()=>({})));throw error;}finally{await session.close();if(host)await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
