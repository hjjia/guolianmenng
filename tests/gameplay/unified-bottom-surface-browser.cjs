/** Pixel-level full-bleed paper, safe controls and unchanged archives across all four tabs. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const{managedBrowser}=require('./helpers/managed-browser.cjs');
const{useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const out=process.env.BOTTOM_SURFACE_OUTPUT||'output/original-ui-slices-2026-12-01/bottom-surface';
const key='guolianmeng.local.play.v1';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],cases=[];page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
 const mapReady=()=>page.waitForFunction(()=>f.get('MapPageController')?.ready&&!f.get('MapFeaturesController')?.busy);
 const pageReady=()=>page.waitForFunction(()=>{const c=f.get('CampController')||f.get('ShopController')||f.get('BackpackController');return c?.ready&&!c.busy&&!c.loadingPageArt;});
 const raw=()=>page.evaluate(key=>f.cc.sys.localStorage.getItem(key),key);
 const toWorld=async()=>{if(!await page.evaluate(()=>!!f.get('MapPageController')))await page.evaluate(()=>{const c=f.get('CampController')||f.get('ShopController')||f.get('BackpackController');c.act('nav','world');});await mapReady();};
 try{
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:18841/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,get:n=>cc.director.getScene()?.getComponentInChildren(n),walk:n=>[n,...n.children.flatMap(f.walk)],safe:cc.sys.getSafeAreaRect};f.find=name=>f.walk(cc.director.getScene()).find(n=>n.name===name&&n.activeInHierarchy);});
  await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);await page.evaluate(()=>f.get('LaunchScreen').begin());await mapReady();
  await page.evaluate(key=>{const c=f.get('MapPageController'),p=c.app.snapshot();p.character.experience=200000;for(let i=1;i<=4;i++)p.levels['fruit.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:2};p.campHome={version:1,revision:3,baselineClears:1,invited:true,houseLevel:2};f.cc.sys.localStorage.setItem(key,JSON.stringify(p));c.reloadProgress();f.get('MapFeaturesController').app=c.app;f.get('MapFeaturesController').refresh();},key);
 const before=await raw();let sceneryHeight;
  for(const config of [{width:390,height:844,capsule:false},{width:360,height:640,capsule:true}]){
   await toWorld();await page.setViewportSize({width:config.width,height:config.height});
   await page.evaluate(capsule=>{globalThis.wx=capsule?{getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight}),getMenuButtonBoundingClientRect:()=>({bottom:76,height:32})}:undefined;f.cc.sys.getSafeAreaRect=capsule?()=>{const s=f.cc.view.getVisibleSize(),bottom=34*s.height/innerHeight;return new f.cc.Rect(0,bottom,s.width,s.height-bottom);}:f.safe;},config.capsule);
   for(const tab of ['world','camp','shop','backpack']){
    await toWorld();if(tab!=='world'){await page.evaluate(tab=>f.get('MapFeaturesController').open(tab),tab);await pageReady();}
    await page.evaluate(()=>{const c=f.get('CampController')||f.get('ShopController')||f.get('BackpackController');if(c){c.editorView.fit();c.editorView.flush();}else f.get('MapPageController').show();});await page.waitForTimeout(350);
    const layout=await page.evaluate(()=>{
     const paper=f.find('CloudRibbon'),slot=paper.getComponent('GrowthImageSlot'),art=slot.artwork.node,b=art.getComponent(f.cc.UITransform).getBoundingBoxToWorld(),s=f.cc.view.getVisibleSize(),safe=f.cc.sys.getSafeAreaRect();
     const controls=['supply','camp','backpack','world'].map(key=>{const n=f.find('Nav_'+key),box=n.getComponent(f.cc.UITransform).getBoundingBoxToWorld();return{key,bottom:box.yMin,left:box.xMin,right:box.xMax};});
     const artwork=[];
     if(f.get('MapPageController')){
      const background=f.find('AtlasBackdrop');
      const world=f.get('AtlasMapView');
      const images=[background,...world.entries.map(entry=>entry.getChildByPath('IconRoot/UnlockedState/Icon'))];
      for(const node of images){const sprite=node.getComponent(f.cc.Sprite),box=node.getComponent(f.cc.UITransform),size=sprite.spriteFrame.originalSize;artwork.push({name:node.name,width:box.width,height:box.height,sourceWidth:size.width,sourceHeight:size.height,scaleX:node.worldScale.x,scaleY:node.worldScale.y});}
     }
     else{
      for(const name of ['GardenBackdrop','CampLivingBackdrop']){
       const node=f.find(name),image=node?.getComponent('GrowthImageSlot')?.artwork;
       if(!image)continue;const box=image.node.getComponent(f.cc.UITransform),size=image.spriteFrame.originalSize;
       artwork.push({name,width:box.width,height:box.height,sourceWidth:size.width,sourceHeight:size.height,scaleX:image.node.worldScale.x,scaleY:image.node.worldScale.y});
      }
     }
     return{paper:{left:b.xMin,right:b.xMax,bottom:b.yMin},width:s.width,safeBottom:safe.y,controls,artwork};
    });
    assert.ok(Math.abs(layout.paper.left)<=.5&&Math.abs(layout.paper.right-layout.width)<=.5&&Math.abs(layout.paper.bottom)<=.5,JSON.stringify({tab,config,layout}));
    assert.ok(layout.controls.every(n=>n.bottom>=layout.safeBottom-.5&&n.left>=-.5&&n.right<=layout.width+.5),JSON.stringify({tab,config,layout}));
    for(const art of layout.artwork){
     assert.ok(Math.abs(art.width/art.height-art.sourceWidth/art.sourceHeight)<.001,JSON.stringify({config,art,message:'Scenery and complete landmarks must preserve source aspect ratio.'}));
     assert.ok(Math.abs(art.scaleX-art.scaleY)<.001,JSON.stringify({config,art,message:'Small screens must never squash illustration transforms.'}));
    }
    if(tab==='world'){if(sceneryHeight===undefined)sceneryHeight=layout.artwork[0].height;else assert.equal(layout.artwork[0].height,sceneryHeight,'Viewport and safe area changes must scroll/crop the original scene, without shortening it.');}
    const screenshot=await page.screenshot({path:`${out}/${tab}-${config.width}x${config.height}${config.capsule?'-wechat':''}.png`});
    const{data,info}=await sharp(screenshot).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const pixels=[0,info.width-1].map(x=>[...data.subarray(((info.height-1)*info.width+x)*4,((info.height-1)*info.width+x)*4+4)]);
    assert.ok(pixels.every(([r,g,b,a])=>r>220&&g>180&&b>120&&a===255),JSON.stringify({tab,config,pixels}));
    assert.equal(await raw(),before,'Viewing tabs and changing safe areas must not change the archive.');cases.push({tab,...config,layout,bottomCornerPixels:pixels});
   }
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',cases,playerSaveUnchanged:true,errors,realWechatDeviceVerified:false},null,2)+'\n');console.log(JSON.stringify({status:'passed',cases:cases.length,errors}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
