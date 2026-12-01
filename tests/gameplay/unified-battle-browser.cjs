/** Render real isolated mechanic boards through native HUD states, tools and mobile insets. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const {tap}=require('./browser-helpers.cjs');
const out=process.env.UNIFIED_BATTLE_OUTPUT||'output/unified-ui-2026-11-30/battle-web';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});const errors=[],cases=[];
 const samples=[['orchardTest','plant'],['orchardTest','dual'],['orchardTest','bridge'],['orchardTest','ice'],['orchardTest','triple-bridge-growth'],['gardenTest','forest-rescue-1'],['gardenTest','forest-mushroom'],['gardenTest','forest-gates'],['gardenTest','forest-log'],['gardenTest','forest-treasure'],['gardenTest','ocean-tide'],['gardenTest','ocean-coral'],['gardenTest','ocean-bubble']];
 let page;
 try{
  const selected=process.env.UNIFIED_BATTLE_SAMPLES?process.env.UNIFIED_BATTLE_SAMPLES.split(','):null;
  const casesToRun=samples.filter(([,sample])=>!selected||selected.includes(sample));
  assert.ok(casesToRun.length>0,'At least one mechanic sample must be selected.');
  for(const[query,sample]of casesToRun){
   const context=await session.browser.newContext({viewport:{width:390,height:844},hasTouch:true});page=await context.newPage();page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push({sample,message:e.message}));
   await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
   await page.addInitScript(()=>localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({sound:false,battleGuideSeen:true,worldExperienceInviteSeen:true,worldExperienceVisits:['world.pet','world.ocean']})));
   await page.goto((process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:18841/')+'?'+query+'='+sample,{waitUntil:'networkidle'});
   await page.evaluate(async()=>{const cc=await System.import('cc');window.cc=cc;window.f={cc,get:n=>cc.director.getScene()?.getComponentInChildren(n),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller};});
   await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);await page.evaluate(()=>f.get('LaunchScreen').begin());
   await page.waitForFunction(()=>f.get('MapPageController')?.ready||!!f.b()?.board);if(await page.evaluate(()=>!!f.get('MapPageController')))await page.evaluate(()=>f.get('MapPageController').continueAdventure());
   await page.waitForFunction(()=>f.b()?.board&&!f.b().busy);await page.waitForTimeout(400);
   if(await page.evaluate(()=>f.b().dialogs.kind==='intro')){await page.screenshot({path:out+'/'+sample+'-intro.png'});await tap(page,'StartLevel');}
   await page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='none');await page.evaluate(()=>f.b().board.stopGuide());
   const result=await page.evaluate(()=>{const c=f.b(),b=c.app.snapshot().activeRun.board,goals=c.hud.root.getChildByPath('GoalCard/GoalItems').getComponent('BattleGoalListView');return{kind:b.mechanic?.kind||'collection',goals:goals.counts.filter((_,i)=>goals.slots[i].active).map(l=>l.string),nativeGoals:!!goals,nativeBridge:c.hud.root.getChildByPath('GoalCard/BridgeDevice').getComponent('BattleBridgeView').useAuthoredLayout,formal:f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')};});
   assert.equal(result.nativeGoals,true);assert.equal(result.nativeBridge,true);assert.equal(result.formal,null);assert.ok(result.goals.length>0&&result.goals.length<=6);cases.push({sample,...result});
   const before=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1'));
   for(const size of [{width:360,height:640},{width:390,height:844},{width:430,height:932}]){
    await page.setViewportSize(size);await page.waitForTimeout(200);const layout=await page.evaluate(()=>{const c=f.b(),size=f.cc.view.getVisibleSize(),root=c.hud.root,box=n=>{const t=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>t.convertToWorldSpaceAR(new f.cc.Vec3((x-t.anchorX)*t.width,(y-t.anchorY)*t.height)));return{min:p[0],max:p[1]};};return{height:size.height,header:box(root.getChildByName('BattleFrame')),tools:box(root.getChildByName('BoosterTray')),board:box(c.board.root)};});assert.ok(layout.header.min.y>=0&&layout.header.max.y<=layout.height+1,JSON.stringify(layout));assert.ok(layout.board.min.y>=layout.tools.max.y-1&&layout.board.max.y<=layout.header.min.y+1,JSON.stringify(layout));await page.screenshot({path:out+'/'+sample+'-'+size.width+'x'+size.height+'.png'});
   }
   // Every source field survives repeated data refresh; only live text and state bindings change.
   const authored=await page.evaluate(()=>{const c=f.b(),l=c.hud.root.getChildByPath('Header/LevelSign/ParkTitle').getComponent(f.cc.Label),root=c.hud.root.getChildByPath('GoalCard/BridgeDevice/MechanicGuide');l.fontSize=31;l.color=new f.cc.Color(99,55,22);l.node.setPosition(l.node.position.x+7,l.node.position.y+3);const pose=l.node.position.clone();for(let i=0;i<3;i++)c.refreshView();return{font:l.fontSize,color:l.color.toHEX(),pose:{x:l.node.position.x,y:l.node.position.y},expected:{x:pose.x,y:pose.y},mechanicNodes:root.children.length};});assert.equal(authored.font,31);assert.equal(authored.color,'633716');assert.deepEqual(authored.pose,authored.expected);assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1')),before);
   await tap(page,'HammerTool');assert.equal(await page.evaluate(()=>f.b().armedHammer),true);await tap(page,'HammerTool');assert.equal(await page.evaluate(()=>f.b().armedHammer),false);assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1')),before);
   if(sample==='plant'||sample==='ocean-bubble'){
    for(const size of [{width:360,height:640},{width:390,height:844},{width:430,height:932}]){await page.setViewportSize(size);await page.evaluate(()=>{globalThis.wx={getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight}),getMenuButtonBoundingClientRect:()=>({bottom:76,height:32})};f.cc.sys.getSafeAreaRect=()=>{const s=f.cc.view.getVisibleSize(),b=34*s.height/innerHeight;return new f.cc.Rect(0,b,s.width,s.height-b);};f.b().resize();});await page.waitForTimeout(180);await page.screenshot({path:out+'/'+sample+'-'+size.width+'x'+size.height+'-wechat.png'});const fits=await page.evaluate(()=>{const c=f.b(),s=f.cc.view.getVisibleSize(),box=n=>{const b=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>b.convertToWorldSpaceAR(new f.cc.Vec3((x-b.anchorX)*b.width,(y-b.anchorY)*b.height)));return{low:p[0].y,high:p[1].y};},header=box(c.hud.root.getChildByName('BattleFrame')),tools=box(c.hud.root.getChildByName('BoosterTray')),board=box(c.board.root);return header.high<=s.height-76*s.height/innerHeight+1&&tools.low>=34*s.height/innerHeight-1&&board.low>=tools.high-1&&board.high<=header.low+1;});assert.equal(fits,true,'Battle content must fit between capsule, header, tray and gesture area.');}
   }
   await tap(page,'PauseButton');await page.waitForFunction(()=>f.b().dialogs.kind==='pause'&&!f.b().busy);
   const modalBounds=await page.evaluate(()=>{
    const frame=f.b().dialogs.current.frame,s=f.cc.view.getVisibleSize(),safe=f.cc.sys.getSafeAreaRect();
    const boxes=[frame.titleArea,frame.closeRoot].filter(n=>n.activeInHierarchy).map(n=>{const t=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>t.convertToWorldSpaceAR(new f.cc.Vec3((x-t.anchorX)*t.width,(y-t.anchorY)*t.height)));return{bottom:p[0].y,top:p[1].y};});
    return{boxes,bottom:safe.y,top:s.height-(globalThis.wx?76*s.height/innerHeight:0)};
   });
   assert.ok(modalBounds.boxes.every(b=>b.bottom>=modalBounds.bottom-1&&b.top<=modalBounds.top+1),'The inherited raised title and close control must fit the available safe area: '+JSON.stringify(modalBounds));
   await page.screenshot({path:out+'/'+sample+'-pause.png'});await context.close();
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',cases,errors,realWechatDeviceVerified:false},null,2)+'\n');console.log(JSON.stringify({status:'passed',mechanicCases:cases.length,errors}));
 }catch(e){await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error({errors,cases});throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
