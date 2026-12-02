/** Captures the running fox animation and verifies the real win-to-camp shortcut. */
const fs=require('fs'),assert=require('node:assert/strict'),{execFileSync}=require('child_process');
const {managedBrowser}=require('../tests/gameplay/helpers/managed-browser.cjs');
const {bestConnection}=require('../tests/gameplay/helpers/garden-autoplay.cjs');
const out='output/camp-fox-interactions-2026-11-26';fs.mkdirSync(out+'/frames',{recursive:true});
(async()=>{
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:393,height:852},hasTouch:true});page.setDefaultTimeout(60000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto('http://127.0.0.1:8767/',{waitUntil:'networkidle'});
  await page.evaluate(async source=>{
   window.f={cc:await System.import('cc'),best:eval('('+source+')')};f.nav=System.get('chunks:///_virtual/SceneNavigation.ts');
   f.h=()=>f.cc.director.getScene()?.getComponentInChildren('CampController');f.b=()=>f.cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller;
   f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);
   f.rect=n=>{const t=n.getComponent(f.cc.UITransform),a=t.convertToWorldSpaceAR(new f.cc.Vec3(-t.width*t.anchorX,-t.height*t.anchorY)),b=t.convertToWorldSpaceAR(new f.cc.Vec3(t.width*(1-t.anchorX),t.height*(1-t.anchorY))),v=f.cc.view.getVisibleSize();return{x:a.x/v.width*innerWidth,y:(1-b.y/v.height)*innerHeight,width:(b.x-a.x)/v.width*innerWidth,height:(b.y-a.y)/v.height*innerHeight};};
   f.adjacent=(board,a,z)=>{const ca=board.cells.find(v=>v.id===a),cb=board.cells.find(v=>v.id===z);if(!ca?.active||!cb?.active)return false;const dr=Math.abs(ca.row-cb.row),dc=Math.abs(ca.col-cb.col);if(Math.max(dr,dc)!==1)return false;if(dr&&dc)return !!board.cells.find(v=>v.row===ca.row&&v.col===cb.col)?.active&&!!board.cells.find(v=>v.row===cb.row&&v.col===ca.col)?.active;return true;};
  },bestConnection.toString());
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(()=>f.nav.loadAdventureScene('Camp'));
  await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);
  await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot();p.activeRun=null;p.wallet.coins=810;p.levels={'fruit.intro.001':{clears:1,bestScore:1000,bestStars:1}};p.campHome={version:1,revision:2,baselineClears:1,invited:true,houseLevel:0};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.state.page='camp';h.state.parents=[];h.render();});
  await page.waitForTimeout(500);await page.screenshot({path:out+'/fox-first-wish.png'});
  await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot();p.levels['fruit.intro.002']={clears:1,bestScore:1000,bestStars:1};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.app.buildCampHome(h.app.campHomeStatus().revision);h.render();});
  await page.waitForTimeout(300);
  const started=Date.now(),frames=45;for(let i=0;i<frames;i++){await page.screenshot({path:out+'/frames/fox-'+String(i).padStart(3,'0')+'.png',clip:{x:65,y:274,width:266,height:246}});await page.waitForTimeout(85);}
  const seconds=(Date.now()-started)/1000;execFileSync('/opt/homebrew/bin/ffmpeg',['-loglevel','error','-y','-framerate',(frames/seconds).toFixed(3),'-i',out+'/frames/fox-%03d.png','-filter_complex','split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a','-loop','0',out+'/fox-idle.gif']);
  await page.evaluate(async()=>{
   const h=f.h(),p=h.app.snapshot();delete p.levels['fruit.intro.002'];p.campHome={version:1,revision:2,baselineClears:1,invited:true,houseLevel:0};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.app.start('fruit.intro.002');await f.nav.prepareBattle('fruit.intro.002');await f.nav.loadAdventureScene('Battle');
  });
  await page.waitForFunction(()=>f.b()?.app&&f.b()?.board&&!f.b().busy);await page.evaluate(()=>{f.b().closeDialog();f.b().board.stopGuide();f.b().syncInput();});
  let moves=0;while(await page.evaluate(()=>f.b().app.snapshot().activeRun.board.status==='ready')){
   assert.ok(moves++<50);await page.evaluate(()=>{const c=f.b(),board=c.app.snapshot().activeRun.board;c.submit(f.best(board,f.adjacent)||c.app.hint());});await page.waitForFunction(()=>!f.b().busy);
  }
  await page.waitForFunction(()=>f.b().dialogs.kind==='result'&&Math.abs(f.b().dialogs.panel.scale.x-1)<.002);await page.waitForTimeout(800);
  const reminder=await page.evaluate(()=>{const c=f.b(),n=c.dialogs.content.find('JourneyGoal'),l=n.getComponent(f.cc.Label),t=n.getComponent(f.cc.UITransform);return{text:l.string,font:l.fontSize,actualFont:l.actualFontSize,width:t.width,height:t.height,action:!!c.dialogs.actionNode('CampGardenUnlock')};});
  assert.equal(reminder.text,'晨露雏菊花种已解锁 · 去营地 ›');assert.ok(reminder.font>=30&&reminder.actualFont>=28&&reminder.height>=44&&reminder.action,JSON.stringify(reminder));
  await page.screenshot({path:out+'/victory-readable-camp.png'});
  const point=await page.evaluate(()=>{const c=f.b(),n=c.dialogs.actionNode('CampGardenUnlock'),t=n.getComponent(f.cc.UITransform),world=t.convertToWorldSpaceAR(new f.cc.Vec3()),v=f.cc.view.getVisibleSize();return{x:world.x/v.width*innerWidth,y:(1-world.y/v.height)*innerHeight};});
  await page.touchscreen.tap(point.x,point.y);await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);
  assert.equal(await page.evaluate(()=>f.h().app.campGardenStatus().milestones.find(row=>row.id==='daisy').unlocked),true);await page.screenshot({path:out+'/victory-returned-camp.png'});
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/victory-camp-report.json',JSON.stringify({status:'passed',moves,reminder,realWinAndCampShortcut:true,animationFrames:frames,animationSeconds:seconds,errors},null,2)+'\n');console.log(JSON.stringify({status:'passed',moves,reminder,errors}));
 }catch(error){await page.screenshot({path:out+'/victory-failure.png'}).catch(()=>{});throw error;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
