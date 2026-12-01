const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.LAUNCH_OUTPUT||'output/login-cloud-entrance-2026-11-26/browser/',saveKey='guolianmeng.local.play.v1';
const legacyNotice=JSON.parse(fs.readFileSync('tools/config/health-notice.json','utf8')).text;
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const session=await managedBrowser({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']}),browser=session.browser;
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'zh-CN'}),errors=[],failed=[],layouts=[];
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url());});
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false,showPolicyLinks:false});
 await page.addInitScript(()=>localStorage.setItem('guolianmeng.prototype.board.v1','{"preserved":true}'));
 const initialize=()=>page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),launch:()=>cc.director.getScene()?.getComponentInChildren('LaunchScreen')};});
 const ready=()=>page.waitForFunction(()=>f.launch()?.ready&&!f.launch().busy);
 const raw=()=>page.evaluate(key=>localStorage.getItem(key),saveKey);
 async function tap(name){const p=await page.evaluate(name=>{
  const s=f.scene(),find=n=>n.name===name?n:n.children.map(find).find(Boolean),n=find(s);if(!n)throw Error('Missing node '+name);
  const p=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),v=f.cc.view.getVisibleSize();
  return{x:r.left+p.x/v.width*r.width,y:r.top+(1-p.y/v.height)*r.height};
 },name);await page.touchscreen.tap(p.x,p.y);}
 async function geometry(){return page.evaluate(()=>{
  const c=f.launch(),cc=f.cc,v=cc.view.getVisibleSize();
  const rect=n=>{const r=n.getComponent(cc.UITransform).getBoundingBoxToWorld();return{x:r.x,y:r.y,width:r.width,height:r.height};};
  const content=['Title','AccountStatus','WechatLogin','PhoneLogin','Consent','DialogPolicyLinks'].map(name=>({name,...rect(c.accountPanel.getChildByName(name))}));
  const faces=[c.startButton,c.wechatButton,c.phoneButton].map(b=>{
   const face=b.node.getChildByName('Face')||b.node.getChildByPath('Visual/Idle/Face'),s=face.getComponent(cc.Sprite),t=face.getComponent(cc.UITransform),scale=face.scale;
   return{name:b.node.name,sliced:s.type===cc.Sprite.Type.SLICED,scaleX:scale.x,scaleY:scale.y,height:t.height,sourceHeight:s.spriteFrame.rect.height,width:t.width,capWidth:s.spriteFrame.insetLeft+s.spriteFrame.insetRight};
  });
  const source=c.accountPanel.getComponent(cc.Sprite).spriteFrame.originalSize;
  return{visible:{width:v.width,height:v.height},logo:rect(c.logo),fox:rect(c.viewport.content.node.getChildByName('FoxGuide')),start:rect(c.startButton.node),startFontSize:c.startCaption.fontSize,account:rect(c.accountButton.node),panel:rect(c.accountPanel),panelSourceRatio:source.width/source.height,content,faces,panelScale:c.accountPanel.worldScale.y,notice:rect(c.notice.node),footerText:c.notice.string,scene:f.scene().name};
 });}
 try{
  const url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/';
  const settings=await (await page.request.get(new URL('src/settings.json',url).href)).json();
  assert.equal(settings.launch.launchScene,'db://assets/scenes/Launch.scene','the built game must start directly in Launch');
  const metadata=await (await page.request.get(new URL('__preview.json',url).href)).json();
  assert.equal(metadata.scene,'Launch');assert.equal(metadata.controller,'LaunchScreen');
  await page.goto(url,{waitUntil:'networkidle'});await initialize();await ready();
  assert.equal(await raw(),null,'launch rendering must not create a play archive');
  assert.equal(await page.evaluate(()=>f.scene().name),'Launch');
  assert.deepEqual(await page.evaluate(()=>[f.launch().accountButton.node.active,f.launch().policyLinks.active]),[false,false]);
  const motion=[];
  for(let i=0;i<5;i++){
   await page.waitForTimeout(250);
   motion.push(await page.evaluate(()=>{const c=f.launch(),root=c.startButton.node,b=root.getComponent(f.cc.UITransform);return{
    logoY:c.logo.getChildByName('Visual').position.y,buttonScale:root.getChildByPath('Visual/Idle').scale.x,
    width:b.width,height:b.height,x:root.position.x,y:root.position.y,rootScale:root.scale.x,
    logoClip:!!c.logo.getComponent(f.cc.Animation)?.getState('LogoFloat'),buttonClip:!!root.getComponent(f.cc.Animation)?.getState('StartButtonBreathe')
   };}));
  }
  assert.ok(motion.every(m=>!m.logoClip&&m.buttonClip&&m.width===540&&m.height===135));
  assert.ok(motion.every(m=>m.logoY===0),'original logo must remain static');
  assert.ok(Math.max(...motion.map(m=>m.buttonScale))-Math.min(...motion.map(m=>m.buttonScale))>.002,'primary button must breathe');
  for(const field of ['width','height','x','y','rootScale'])assert.ok(motion.every(m=>m[field]===motion[0][field]),'animation must keep the touch target fixed');
  await page.screenshot({path:out+'login-brand.png'});
  await page.evaluate(()=>{f.launch().configuration.json.showAccountEntry=true;f.launch().configuration.json.showPolicyLinks=true;f.launch().refreshAccounts();});
  assert.equal(await page.evaluate(()=>!!f.cc.assetManager.bundles.find(b=>!!b.getSceneInfo('BoardPrototype'))),false,'the retired entry must not be bundled');
  for(const[width,height]of[[390,844],[720,1280],[430,932],[390,667],[768,1024]]){
   await page.setViewportSize({width,height});await page.waitForFunction(()=>Math.abs(f.cc.view.getVisibleSize().height-720*innerHeight/innerWidth)<2);
   await page.evaluate(()=>f.launch().layout());await page.waitForTimeout(200);
   const g=await geometry();layouts.push({viewport:{width,height},...g});
   assert.equal(g.startFontSize,60,'the primary adventure caption must remain prominent');
   assert.ok(g.start.height>=60,'the native touch target stays large enough on short screens');
   assert.ok(g.fox.y>g.start.y+g.start.height,'the fox must clear the primary button on short screens');
   assert.ok(g.notice.y>=19);assert.ok(g.panel.y>g.notice.y+g.notice.height);assert.ok(g.logo.y>g.panel.y+g.panel.height);
   assert.ok(g.account.y>g.start.y+g.start.height);assert.equal(g.footerText,legacyNotice,'health notice must exactly match the original login page, including spaces and line breaks');
   await page.screenshot({path:out+`${width}x${height}.jpg`,type:'jpeg',quality:90});
   await tap('OpenAccount');await page.waitForTimeout(200);const modal=await geometry();
   assert.equal(await page.evaluate(()=>f.launch().accountPanel.getComponent(f.cc.Sprite).type),await page.evaluate(()=>f.cc.Sprite.Type.SLICED),'the shared paper must use native nine-slice resizing');
   for(const face of modal.faces){
    assert.equal(face.sliced,true,face.name+' must preserve decorated caps');
    assert.ok(Math.abs(face.scaleX-face.scaleY)<1e-6,face.name+' caps must scale uniformly');
    assert.equal(face.height,face.sourceHeight,face.name+' must not compress the vertical artwork');
    assert.ok(face.width>face.capWidth,face.name+' must leave the corner caps uncompressed');
   }
   for(let i=1;i<modal.content.length;i++)assert.ok(modal.content[i-1].y>=modal.content[i].y+modal.content[i].height-1e-5,`${modal.content[i-1].name} must clear ${modal.content[i].name}`);
   assert.ok(modal.content.at(-1).y>=modal.panel.y+36*modal.panelScale,'policy links must stay inside the rim');
   assert.equal(await page.evaluate(()=>f.launch().accountButton.node.active),false,'hide duplicated entry controls behind the modal');
   await page.screenshot({path:out+`account-${width}x${height}.jpg`,type:'jpeg',quality:92});
   await tap('CloseAccount');assert.equal(await page.evaluate(()=>f.launch().accountButton.node.active),true);
  }
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>f.cc.view.getVisibleSize().height>1500);
  // Safe-area values from Cocos are already design-resolution coordinates.
  await page.evaluate(()=>{f.safe=f.cc.sys.getSafeAreaRect;const h=f.cc.view.getVisibleSize().height;f.cc.sys.getSafeAreaRect=()=>new f.cc.Rect(0,63,720,h-150);f.launch().layout();});
  let g=await geometry();assert.ok(g.notice.y>=63);assert.ok(g.logo.y+g.logo.height<=g.visible.height-87);
  await page.evaluate(()=>{f.cc.sys.getSafeAreaRect=f.safe;f.launch().layout();});
  // Simulate native editor changes: layout, state refresh and viewport changes must not overwrite them.
  const authored=await page.evaluate(()=>{
   const c=f.launch();f.authored={x:c.logo.position.x,font:c.startCaption.fontSize,noticeFont:c.notice.fontSize,color:c.notice.color.clone()};
   c.logo.setPosition(c.logo.position.x+17,c.logo.position.y);c.startCaption.fontSize=57;c.notice.fontSize=19;c.notice.color=new f.cc.Color(250,235,200);
   const snapshot=()=>({x:c.logo.position.x,font:c.startCaption.fontSize,noticeFont:c.notice.fontSize,color:c.notice.color.toHEX()});
   for(let i=0;i<4;i++){c.layout();c.refreshAccounts();}return snapshot();
  });
  await page.setViewportSize({width:430,height:932});await page.waitForTimeout(150);
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(()=>{const c=f.launch();return{x:c.logo.position.x,font:c.startCaption.fontSize,noticeFont:c.notice.fontSize,color:c.notice.color.toHEX()};}),authored,'native position, typography and color remain authoritative');
  await page.evaluate(()=>{const c=f.launch();c.logo.setPosition(f.authored.x,c.logo.position.y);c.startCaption.fontSize=f.authored.font;c.notice.fontSize=f.authored.noticeFont;c.notice.color=f.authored.color;c.layout();});
  await tap('OpenAccount');assert.equal(await page.evaluate(()=>f.launch().accountLayer.active),true);
  assert.deepEqual(await page.evaluate(()=>[f.launch().wechatButton.interactable,f.launch().phoneButton.interactable,f.launch().consent]),[false,false,false]);
  await tap('StartAdventure');assert.equal(await page.evaluate(()=>f.scene().name),'Launch','modal must intercept underlying start button');
  await tap('Consent');assert.equal(await page.evaluate(()=>f.launch().consent),true);assert.equal(await raw(),null);
  await page.screenshot({path:out+'account-panel.jpg',type:'jpeg',quality:92});
  // Future auth is exercised with a test-only injected adapter; production installs none.
  await page.evaluate(()=>{
   f.auth=System.get('chunks:///_virtual/LaunchAccount.ts');f.calls=0;
   f.auth.installLaunchAccountProvider({methods:['wechat','phone'],signIn:()=>{f.calls++;return new Promise((resolve,reject)=>{f.resolve=resolve;f.reject=reject;});}});
   f.launch().configuration.json.userAgreementUrl='https://example.com/terms';f.launch().configuration.json.privacyPolicyUrl='https://example.com/privacy';
   f.launch().consent=false;f.launch().refreshAccounts();
  });
  await tap('WechatLogin');assert.equal(await page.evaluate(()=>f.calls),0);assert.match(await page.evaluate(()=>f.launch().accountStatus.string),/请先阅读/);
  await tap('Consent');await tap('WechatLogin');await tap('WechatLogin');assert.equal(await page.evaluate(()=>f.calls),1);
  assert.equal(await page.evaluate(()=>f.launch().busy),true);await tap('CloseAccount');assert.equal(await page.evaluate(()=>f.launch().accountLayer.active),true);
  await page.evaluate(()=>f.reject(Error('test canceled')));await ready();assert.match(await page.evaluate(()=>f.launch().accountStatus.string),/登录未完成/);
  await tap('PhoneLogin');await page.evaluate(()=>f.resolve({id:'test-account',displayName:'测试旅人'}));await ready();
  assert.equal(await page.evaluate(()=>f.launch().accountLayer.active),false);assert.equal(await page.evaluate(()=>f.launch().accountCaption.string),'测试旅人');assert.equal(await raw(),null);
  // A navigation failure must leave a working retry button and the archive intact.
  await page.evaluate(()=>{
   f.navBundle=f.cc.assetManager.bundles.find(bundle=>!!bundle.getSceneInfo('AtlasMapV4'));
   f.load=f.navBundle.loadScene;
   f.navBundle.loadScene=(name,cb)=>cb(Error('test scene failure'));
  });
  await tap('StartAdventure');await ready();assert.match(await page.evaluate(()=>f.launch().status.string),/重试/);assert.equal(await raw(),null);
  await page.evaluate(()=>f.navBundle.loadScene=(name,cb)=>cb(null,null));await tap('StartAdventure');await ready();assert.match(await page.evaluate(()=>f.launch().status.string),/重试/);
  // Native Button zoom owns the press layer; the loop owns a separate inner node.
  await page.evaluate(()=>{f.navCalls=0;f.navBundle.loadScene=(name,cb)=>{f.navCalls++;f.finishNavigation=cb;};});
  const point=await page.evaluate(()=>{const n=f.launch().startButton.node,p=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+p.x/s.width*r.width,y:r.y+(1-p.y/s.height)*r.height};});
  const cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await page.waitForFunction(()=>f.launch().startButton.node.getChildByName('Visual').scale.x<.99);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForFunction(()=>f.launch().busy&&f.navCalls===1);
  const paused=await page.evaluate(()=>f.launch().startButton.getComponent(f.cc.Animation).getState('StartButtonBreathe').time);
  await page.waitForTimeout(350);assert.equal(await page.evaluate(()=>f.launch().startButton.getComponent(f.cc.Animation).getState('StartButtonBreathe').time),paused);
  await tap('StartAdventure');assert.equal(await page.evaluate(()=>f.navCalls),1);await page.evaluate(()=>f.finishNavigation(Error('test delayed failure')));await ready();
  await page.evaluate(()=>{f.navBundle.loadScene=f.load;f.auth.installLaunchAccountProvider(null);});
  await page.evaluate(()=>localStorage.setItem('guolianmeng.local.play.v1','{invalid save'));
  await tap('StartAdventure');await ready();
  assert.match(await page.evaluate(()=>f.launch().status.string),/存档/);
  assert.equal(await raw(),'{invalid save');
  await page.evaluate(()=>{
   localStorage.removeItem('guolianmeng.local.play.v1');
   localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({location:'game'}));
   f.sceneBundle=f.cc.assetManager.bundles.find(bundle=>!!bundle.getSceneInfo('AtlasMapV4'));
   f.preload=f.sceneBundle.preloadScene;f.timer=window.setTimeout;
   window.setTimeout=(fn,delay,...args)=>f.timer.call(window,fn,delay===20000?50:delay,...args);
   f.sceneBundle.preloadScene=(name,options,cb)=>{f.pendingScene=name;f.finishPreload=cb;};
  });
  await page.evaluate(()=>f.launch().begin());await ready();
  assert.equal(await page.evaluate(()=>f.pendingScene),'AtlasMapV4','a stale battle preference with no archive returns to the map');
  assert.match(await page.evaluate(()=>f.launch().status.string),/场景.*重试/);
  await page.evaluate(()=>{f.finishPreload(null);f.sceneBundle.preloadScene=f.preload;window.setTimeout=f.timer;});
  assert.equal(await page.evaluate(()=>f.scene().name),'Launch','a late preload must not leave the retry screen');
  assert.equal(await raw(),null);
  await tap('StartAdventure');await page.waitForFunction(()=>f.scene()?.name==='AtlasMapV4'&&f.scene().getComponentInChildren('MapPageController')?.ready);
  await page.screenshot({path:out+'world-brand.png'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('guolianmeng.prototype.board.v1')),'{"preserved":true}');
  const profile=await page.evaluate(()=>{
   const c=f.scene().getComponentInChildren('MapPageController');
   c.app.start('fruit.intro.001');const p=c.app.snapshot();
   const pref=JSON.parse(localStorage.getItem('guolianmeng.ui.preferences.v1')||'{}');
   localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({...pref,location:'game',introRunId:p.activeRun.context.runId,guideSeen:true,vibration:false}));return p;
  }),archive=await raw();
  await page.reload({waitUntil:'networkidle'});await initialize();await ready();assert.equal(await raw(),archive,'returning to launch must preserve the exact in-progress archive');
  await tap('StartAdventure');await page.waitForFunction(()=>f.scene()?.name==='AtlasMapV4'&&f.scene().getComponentInChildren('MapPageController')?.ready);
  assert.equal(await raw(),archive,'entering the map preserves the exact existing board archive');
  await page.evaluate(()=>f.scene().getComponentInChildren('MapPageController').continueAdventure());
  await page.waitForFunction(()=>f.scene()?.name==='Battle'&&!!f.scene().getComponentInChildren('GameplayScreen')?.controller?.board);
  assert.deepEqual(await page.evaluate(()=>f.scene().getComponentInChildren('GameplayScreen').controller.app.snapshot()),profile,'start resumes the same board and sequence');
  assert.equal(await page.evaluate(()=>f.scene().getComponentInChildren('GameplayScreen').controller.preferences.vibration),false,'an existing vibration setting survives startup and resume');
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',directLaunch:true,retiredEntryBundled:false,editorChangesRetained:true,layouts,motion,pressAndBusyPause:true,modalBlocksStart:true,authAdapterStates:true,navigationRetry:true,exactResume:true,errors,failed},null,2)+'\n');
  console.log(JSON.stringify({status:'passed',directLaunch:true,retiredEntryBundled:false,editorChangesRetained:true,viewports:layouts.length,modalBlocksStart:true,authAdapterStates:true,navigationRetry:true,exactResume:true,errors,failed}));
 }catch(e){await page.screenshot({path:out+'failure.jpg',type:'jpeg'}).catch(()=>{});console.error(errors);throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
