/** Native world and continuous route controls; every context owns an isolated player archive. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const key='guolianmeng.local.play.v1',out=process.env.UNIFIED_MAPS_OUTPUT||'output/unified-ui-2026-11-30/maps-web';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
 const atlas=()=>page.waitForFunction(()=>f.get('MapPageController')?.ready&&!f.get('MapFeaturesController')?.busy);
 const garden=()=>page.waitForFunction(()=>f.get('GardenMapController')?.model&&!f.get('GardenMapController').busy);
 const raw=()=>page.evaluate(key=>f.cc.sys.localStorage.getItem(key),key);
 const tap=async name=>{const point=await page.evaluate(name=>{const n=f.find(name);if(!n)throw Error('Missing '+name);const b=n.getComponent(f.cc.UITransform),p=b.convertToWorldSpaceAR(new f.cc.Vec3((.5-b.anchorX)*b.width,(.5-b.anchorY)*b.height)),s=f.cc.view.getVisibleSize(),r=document.querySelector('canvas').getBoundingClientRect();return{x:r.left+p.x/s.width*r.width,y:r.top+(1-p.y/s.height)*r.height};},name);assert.ok(point.x>=0&&point.y>=0&&point.x<=page.viewportSize().width&&point.y<=page.viewportSize().height,name+' tappable');await page.touchscreen.tap(point.x,point.y);await page.waitForTimeout(250);};
 try{
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:18841/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,safe:cc.sys.getSafeAreaRect,nodes:n=>[n,...n.children.flatMap(c=>f.nodes(c))]};f.get=n=>cc.director.getScene()?.getComponentInChildren(n);f.find=n=>f.nodes(cc.director.getScene()).find(x=>x.name===n&&x.activeInHierarchy);});
  await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);await page.evaluate(()=>f.get('LaunchScreen').begin());await atlas();await page.waitForTimeout(500);
  const poses=await page.evaluate(()=>f.get('AtlasMapView').entries.map(n=>({x:n.parent.position.x,y:n.parent.position.y})));
  assert.deepEqual(await page.evaluate(()=>f.get('AtlasMapView').entries.map(n=>n.active)),[true,true,true]);
  assert.ok(await page.evaluate(()=>f.get('AtlasMapView').entries.every(n=>{const l=n.getChildByPath('NameGroup/GardenName').getComponent(f.cc.Label);return l.node.activeInHierarchy&&l.string.length>0;})),'World names must render over their native plaques.');
  assert.equal(await page.evaluate(()=>f.get('MapHeaderView').levelLabel.string),'Lv.1');
  const locked=await page.evaluate(()=>f.get('AtlasMapView').entries.slice(1).map(entry=>{const state=entry.getChildByPath('IconRoot/LockedState'),icon=state.getChildByName('Icon').getComponent(f.cc.Sprite),mist=state.getChildByName('Mist'),badge=entry.getChildByPath('NameGroup/LockedStatus');return{opaque:icon.color.a,locked:state.active,mist:mist.activeInHierarchy,badge:badge.activeInHierarchy,text:badge.getChildByName('Caption').getComponent(f.cc.Label).string};}));
  assert.ok(locked.every(row=>row.opaque===255&&row.locked&&row.mist&&row.badge&&row.text==='待解锁'),JSON.stringify(locked));
  const reviewLayout=await page.evaluate(()=>{
   const box=n=>n.getComponent(f.cc.UITransform).getBoundingBoxToWorld();
   const badges=f.get('AtlasMapView').entries.slice(1).map(entry=>{
    const title=box(entry.getChildByPath('NameGroup/GardenName')),status=box(entry.getChildByPath('NameGroup/LockedStatus'));
    const house=box(entry.getChildByPath('IconRoot/LockedState/Icon')),mist=box(entry.getChildByPath('IconRoot/LockedState/Mist'));
    return{captionClear:status.yMax<=title.yMin,wideMist:mist.width>house.width&&mist.height>house.height};
   });
   const faces=['Daily_signin','Daily_quests','Daily_activities','Settings'].map(name=>{
    const n=f.find(name).getChildByName('Face'),slot=n.getComponent('GrowthImageSlot'),art=slot.artwork.node,b=art.getComponent(f.cc.UITransform);
    return{name,round:Math.abs(b.width-b.height)<.01&&Math.abs(art.worldScale.x-art.worldScale.y)<.01};
   });
   const canvas=f.find('Canvas'),underCanvas=n=>{while(n.parent!==canvas)n=n.parent;return n;};
   const veil=underCanvas(f.find('BottomVeil')),dock=underCanvas(f.get('MapContinueView').node),navigation=underCanvas(f.find('GlobalNavigation'));
   return{badges,faces,blurBehindControls:veil.getSiblingIndex()<dock.getSiblingIndex()&&veil.getSiblingIndex()<navigation.getSiblingIndex()};
  });
  assert.ok(reviewLayout.badges.every(b=>b.captionClear&&b.wideMist),JSON.stringify(reviewLayout));
  assert.ok(reviewLayout.faces.every(b=>b.round),JSON.stringify(reviewLayout));
  assert.ok(reviewLayout.blurBehindControls,JSON.stringify(reviewLayout));
  checks.push('Experience heading uses the current level; locked houses stay opaque beneath a separate mist layer and native lock caption.');
  checks.push('Round button faces keep circular geometry, broad fog covers each locked region, lock captions clear their titles and bottom blur draws behind fixed controls.');
  const currentAura=()=>page.evaluate(()=>{
   const marker=f.get('MapProgressMarkerView'),effect=marker.effect,animation=effect?.getComponent(f.cc.Animation),clip=animation?.defaultClip,state=clip&&animation.getState(clip.name);
   return{active:!!effect?.activeInHierarchy,attached:effect?.parent===marker.target?.getChildByName('IconRoot'),playing:!!state?.isPlaying,time:state?.time,
    count:f.nodes(f.cc.director.getScene()).filter(n=>n.name==='AtlasCurrentMarker'&&n.activeInHierarchy).length};
  });
  const auraStart=await currentAura();await page.waitForTimeout(250);const auraNext=await currentAura();
  assert.ok(auraNext.active&&auraNext.attached&&auraNext.playing&&auraNext.count===1,JSON.stringify(auraNext));
  assert.notEqual(auraStart.time,auraNext.time,'The original park radiance must animate.');
  checks.push('The original looping park effect follows the current destination, with one active native instance.');
  await page.screenshot({path:out+'/world-new-player.png'});
  const authored=await page.evaluate(()=>{
   const marker=f.get('MapProgressMarkerView'),art=marker.portrait?.getChildByPath('Float/Artwork')?.getComponent(f.cc.Sprite),header=f.get('MapHeaderView');
   if(!art?.node.activeInHierarchy)throw Error('Native fox marker is missing');
   if(art.spriteFrame===header.portrait.spriteFrame)throw Error('Map marker must not replace the profile portrait');
   const title=header.levelLabel,label=f.find('Destination').getComponent(f.cc.Label),before={title:title.fontSize,destination:label.fontSize,x:title.node.position.x};
   title.fontSize+=2;label.fontSize+=1;title.node.setPosition(before.x+3,title.node.position.y);
   for(let i=0;i<3;i++){f.get('MapPageController').reloadProgress();f.get('MapFeaturesController').refresh();}
   const retained={title:title.fontSize,destination:label.fontSize,x:title.node.position.x};
   title.fontSize=before.title;label.fontSize=before.destination;title.node.setPosition(before.x,title.node.position.y);
   return{before,retained};
  });
  assert.deepEqual(authored.retained,{title:authored.before.title+2,destination:authored.before.destination+1,x:authored.before.x+3});
  checks.push('Native fox marker keeps the profile avatar separate; header/card author edits survive repeated progress refresh.');
  await page.evaluate(key=>{const c=f.get('MapPageController'),p=c.app.snapshot();p.character.experience=200000;p.wallet.coins=500000;for(const theme of ['fruit','pet','ocean'])for(let n=1;n<=30;n++)p.levels[theme+'.intro.'+String(n).padStart(3,'0')]={clears:1,bestStars:2,bestScore:1000};p.activeRun=null;f.cc.sys.localStorage.setItem(key,JSON.stringify(p));c.reloadProgress();f.get('MapFeaturesController').app=c.app;f.get('MapFeaturesController').refresh();},key);
  assert.deepEqual(await page.evaluate(()=>f.get('AtlasMapView').entries.map(n=>({x:n.parent.position.x,y:n.parent.position.y}))),poses);
  const unlocked=await page.evaluate(()=>{const c=f.get('MapPageController'),expected=System.get('chunks:///_virtual/WorldCatalog.ts').journeyExperience(c.app.snapshot().character.experience).level;return{heading:f.get('MapHeaderView').levelLabel.string,expected:'Lv.'+expected,status:f.get('AtlasMapView').entries.slice(1).map(entry=>({locked:entry.getChildByPath('IconRoot/LockedState').active,badge:entry.getChildByPath('NameGroup/LockedStatus').active}))};});
  assert.equal(unlocked.heading,unlocked.expected);assert.ok(unlocked.status.every(row=>!row.locked&&!row.badge));
  const auraMoved=await currentAura();assert.ok(auraMoved.active&&auraMoved.attached&&auraMoved.count===1,JSON.stringify(auraMoved));
  checks.push('World unlock rendering keeps the three authored landmarks in the same positions.');
  for(const capsule of [false,true])for(const size of [{width:360,height:640},{width:390,height:844},{width:430,height:932}]){
   const before=await raw();await page.setViewportSize(size);await page.evaluate(capsule=>{globalThis.wx=capsule?{getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight}),getMenuButtonBoundingClientRect:()=>({bottom:76,height:32})}:undefined;f.cc.sys.getSafeAreaRect=capsule?()=>{const s=f.cc.view.getVisibleSize(),b=34*s.height/innerHeight;return new f.cc.Rect(0,b,s.width,s.height-b);}:f.safe;f.get('MapPageController').show();},capsule);await page.waitForTimeout(250);
   for(const id of ['world.fruit','world.pet','world.ocean']){await page.evaluate(id=>f.get('AtlasMapView').focus(id,0),id);await page.waitForTimeout(100);const bounds=await page.evaluate(id=>{const a=f.get('AtlasMapView'),index=a.worldIds.indexOf(id),n=a.entries[index].getChildByPath('IconRoot/UnlockedState/Icon'),b=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>b.convertToWorldSpaceAR(new f.cc.Vec3((x-b.anchorX)*b.width,(y-b.anchorY)*b.height))),s=f.cc.view.getVisibleSize();const edge=(node,top)=>{const b=node.getComponent(f.cc.UITransform);return b.convertToWorldSpaceAR(new f.cc.Vec3(0,((top?1:0)-b.anchorY)*b.height)).y;};return{min:p[0],max:p[1],height:s.height,hudBottom:edge(f.get('MapDailyEntriesView').node,false),dockTop:edge(f.get('MapContinueView').node,true),nameBottom:edge(a.entries[index].getChildByPath('NameGroup/Nameplate'),false)};},id);assert.ok(bounds.min.y>=bounds.dockTop-1&&bounds.max.y<=bounds.hudBottom+1&&bounds.nameBottom>=bounds.dockTop-1,JSON.stringify({id,bounds,size,capsule}));}
   const boxes=await page.evaluate(()=>{const names=['Profile','TitlePlaque','StaminaEntry','WalletFace','Daily_signin','Daily_quests','Daily_activities','Settings','Continue','GlobalNavigation'],s=f.cc.view.getVisibleSize();return names.map(name=>{const b=f.find(name).getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>b.convertToWorldSpaceAR(new f.cc.Vec3((x-b.anchorX)*b.width,(y-b.anchorY)*b.height)));return{name,valid:p[0].x>=-1&&p[0].y>=-1&&p[1].x<=s.width+1&&p[1].y<=s.height+1};});});assert.ok(boxes.every(b=>b.valid),JSON.stringify(boxes));
   const leaves=await page.evaluate(()=>['supply','camp','backpack','world'].map(key=>{const entry=f.find('Nav_'+key),glow=entry.getChildByName('SelectedGlow'),slot=glow.getComponent('GrowthImageSlot'),art=slot?.artwork?.node||glow,b=art.getComponent(f.cc.UITransform).getBoundingBoxToWorld(),cell=entry.getComponent(f.cc.UITransform).getBoundingBoxToWorld();return{key,contained:b.xMin>=cell.xMin-1&&b.xMax<=cell.xMax+1&&b.yMin>=cell.yMin-1&&b.yMax<=cell.yMax+1};}));assert.ok(leaves.every(row=>row.contained),JSON.stringify(leaves));
   assert.equal(await raw(),before);await page.screenshot({path:out+'/world-'+size.width+'x'+size.height+(capsule?'-wechat':'')+'.png'});
  }
  checks.push('All three destinations and every fixed control remain visible at three viewport sizes, including capsule and gesture insets.');
  await page.evaluate(()=>{globalThis.wx=undefined;f.cc.sys.getSafeAreaRect=f.safe;});await page.setViewportSize({width:390,height:844});
  for(const theme of ['fruit','pet','ocean']){
   const before=await raw();await page.evaluate(theme=>f.get('MapPageController').enterGarden('world.'+theme),theme);await garden();await page.waitForTimeout(300);
   const model=await page.evaluate(()=>{const m=f.get('GardenMapController').model;return{current:m.currentNumber,end:m.maxPreview,id:m.continueId};});assert.equal(model.end,model.current+20);
   await page.screenshot({path:out+'/'+theme+'-current.png'});
   await page.evaluate(()=>{const c=f.get('GardenMapController');c.mapView.focus(1,0);});await tap('LocateCurrent');
   const afterLocate=await page.evaluate(()=>({current:f.get('GardenMapController').model.currentNumber,id:f.get('GardenMapController').model.continueId}));assert.deepEqual(afterLocate,{current:model.current,id:model.id});assert.equal(await raw(),before);
   await page.evaluate(()=>{const c=f.get('GardenMapController');c.mapView.focus(c.model.maxPreview,0);});await page.waitForTimeout(250);await page.screenshot({path:out+'/'+theme+'-fog-boundary.png'});assert.equal(await raw(),before);
   if(theme==='fruit'){
    for(const number of [1234,12345,123456]){await page.evaluate(number=>{const c=f.get('GardenMapController');c.mapView.render({...c.model,currentNumber:number,maxPreview:number+20,records:{},levels:[]},{stage:number});},number);await page.waitForTimeout(150);const labels=await page.evaluate(()=>f.get('GardenMapThemeView').segments.flatMap(s=>s.node.getComponentsInChildren('GardenLevelPointView')).filter(p=>p.node.activeInHierarchy).map(p=>({number:p.currentNumberLabel.string,font:p.currentNumberLabel.fontSize})));assert.ok(labels.some(l=>l.number===String(number)&&l.font>=30),String(number)+' must render as complete native text');await page.screenshot({path:out+'/level-'+number+'.png'});}
    const retained=await page.evaluate(()=>{const c=f.get('GardenMapController'),view=c.mapView,p=view.segments[1].node.getComponentInChildren('GardenLevelPointView'),label=p.numberLabel;label.fontSize=39;label.color=new f.cc.Color(88,48,20);label.node.setPosition(label.node.position.x+3,label.node.position.y);const pose=label.node.position.clone();view.focus(123000,0);view.focus(123456,0);return{font:label.fontSize,ink:label.color.toHEX(),x:label.node.position.x,expectedX:pose.x};});assert.equal(retained.font,39);assert.equal(retained.ink,'583014');assert.equal(retained.x,retained.expectedX);await page.evaluate(()=>{const c=f.get('GardenMapController');c.mapView.render(c.model,{stage:c.model.currentNumber});});assert.equal(await raw(),before);
   }
   await tap('BackToWorld');await atlas();
  }
  checks.push('Three themes retain current+20 preview boundaries, history browsing, native locate and return without changing player progress.');
  checks.push('Four-, five- and six-digit labels and authored typography survive native route-pool reuse without changing the archive.');
  for(const name of ['Daily_signin','Daily_quests','Daily_activities']){await tap(name);await page.waitForFunction(()=>{const c=f.get('CampController');return c?.ready&&!c.busy;});if(name==='Daily_quests'){await page.waitForFunction(()=>f.get('CampController').activityPage==='quests'&&!!f.get('CampController').modal);await tap('CloseModal');}else assert.equal(await page.evaluate(()=>f.get('CampController').state.page),'services');await page.evaluate(()=>f.get('CampController').act('nav','world'));await atlas();}
  checks.push('All three map-only daily entries reach the existing camp services or shared task state.');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors,realWechatDeviceVerified:false},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(errors);throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
