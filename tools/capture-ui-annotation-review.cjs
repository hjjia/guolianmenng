#!/usr/bin/env node
/** Capture actual native rendering with isolated visual-review fixtures, including the reported 414×736 screen. */
const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('../tests/gameplay/helpers/managed-browser.cjs');
const {useLaunchConfiguration}=require('../tests/gameplay/helpers/launch-configuration.cjs');
const out='output/ui-annotation-fix-2026-12-01/review',key='guolianmeng.local.play.v1';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:414,height:736},deviceScaleFactor:2,hasTouch:true}),errors=[],captures=[];
 page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
 try{
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:18841/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,get:n=>cc.director.getScene()?.getComponentInChildren(n),safe:cc.sys.getSafeAreaRect};});
  await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);await page.evaluate(()=>f.get('LaunchScreen').begin());
  await page.waitForFunction(()=>f.get('MapPageController')?.ready&&!f.get('MapFeaturesController')?.busy);
  // Review fixtures have many clears; mark the optional invitation seen in this isolated context.
  await page.evaluate(()=>{const c=f.get('MapPageController');c.preferences.worldExperienceInviteSeen=true;c.preferences.worldExperienceInviteDay='9999-12-31';c.savePreferences();});
  for(const fixture of [{theme:'fruit',level:23,experience:0},{theme:'pet',level:8,experience:2700},{theme:'ocean',level:5,experience:9180}]){
   await page.evaluate(({fixture,key})=>{
    const c=f.get('MapPageController'),p=c.app.snapshot();p.levels={};p.character.experience=fixture.experience;p.wallet.coins=2580;p.activeRun=null;
    for(const theme of ['fruit','pet','ocean'].slice(0,['fruit','pet','ocean'].indexOf(fixture.theme)+1)){
     const last=theme===fixture.theme?fixture.level-1:30;
     for(let i=1;i<=last;i++)p.levels[theme+'.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:2};
    }
    f.cc.sys.localStorage.setItem(key,JSON.stringify(p));c.reloadProgress();f.get('MapFeaturesController').app=c.app;f.get('MapFeaturesController').refresh();
   },{fixture,key});
   const before=await page.evaluate(key=>f.cc.sys.localStorage.getItem(key),key);
   for(const config of [{width:414,height:736,capsule:false},{width:390,height:844,capsule:false},{width:360,height:640,capsule:true}]){
    await page.setViewportSize({width:config.width,height:config.height});
    await page.evaluate(({capsule,theme})=>{
     globalThis.wx=capsule?{getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight}),getMenuButtonBoundingClientRect:()=>({bottom:76,height:32})}:undefined;
     f.cc.sys.getSafeAreaRect=capsule?()=>{const s=f.cc.view.getVisibleSize(),bottom=34*s.height/innerHeight;return new f.cc.Rect(0,bottom,s.width,s.height-bottom);}:f.safe;
     f.get('MapPageController').show();f.get('AtlasMapView').focus('world.'+theme,0);
    },{capsule:config.capsule,theme:fixture.theme});
    await page.waitForTimeout(350);
    const file=`${fixture.theme}-${config.width}x${config.height}${config.capsule?'-wechat':''}@2x.png`;
    await page.screenshot({path:out+'/'+file});
    if(process.env.CAPTURE_PARK_ANIMATION==='1'&&config.width===414){
     const folder=out+'/animation-frames/'+fixture.theme;fs.mkdirSync(folder,{recursive:true});const started=Date.now();
     for(let frame=0;frame<12;frame++){
      await page.waitForTimeout(Math.max(0,started+frame*200-Date.now()));
      await page.screenshot({path:folder+'/frame-'+String(frame).padStart(3,'0')+'.png'});
     }
    }
    assert.equal(await page.evaluate(key=>f.cc.sys.localStorage.getItem(key),key),before,'Review capture must not change the fixture archive.');
    captures.push({file,...fixture,...config,deviceScaleFactor:2});
   }
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/captures.json',JSON.stringify({captures,errors,isolatedFixtures:true,playerDataUnchanged:true},null,2)+'\n');console.log(JSON.stringify({captures:captures.length,errors}));
 }finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
