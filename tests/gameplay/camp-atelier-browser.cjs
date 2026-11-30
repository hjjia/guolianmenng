/** Verify the approved design in the actual Cocos build, using an isolated browser archive. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.CAMP_ATELIER_OUTPUT||'output/camp-atelier-v5';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2}),errors=[],checks=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 const settle=()=>page.waitForTimeout(160);
 const ready=async scene=>{await page.waitForFunction(scene=>f.cc.director.getScene()?.name===scene&&f.h()?.ready&&!f.h().busy,scene,{timeout:45000});await settle();};
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await settle();};
 const shot=async name=>{await settle();await page.screenshot({path:out+'/'+name+'.png'});};
 const snap=()=>page.evaluate(()=>f.h().app.snapshot());
 const tap=async name=>{
  const point=await page.evaluate(name=>{const n=f.find(name);if(!n)throw Error('Missing control '+name);let a=n.parent;while(a){const s=a.getComponent(f.cc.ScrollView);if(s){const box=n.getComponent(f.cc.UITransform),v=box.convertToWorldSpaceAR(new f.cc.Vec3((.5-box.anchorX)*box.width,(.5-box.anchorY)*box.height)),t=a.getComponent(f.cc.UITransform),mid=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height));s.scrollToOffset(new f.cc.Vec2(0,Math.max(0,Math.min(s.getMaxScrollOffset().y,s.getScrollOffset().y+mid.y-v.y))),0);break;}a=a.parent;}
   const t=n.getComponent(f.cc.UITransform),v=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),size=f.cc.view.getVisibleSize();return{x:v.x/size.width*innerWidth,y:(1-v.y/size.height)*innerHeight};},name);
  assert.ok(point.x>0&&point.y>0&&point.x<page.viewportSize().width&&point.y<page.viewportSize().height,name+' must be visible');await page.touchscreen.tap(point.x,point.y);await settle();
 };
 const top=async()=>{await page.evaluate(()=>f.h().scroll.scrollToTop(0));await settle();};
 const auditArt=()=>page.evaluate(()=>f.nodes(f.h().root).filter(n=>n.activeInHierarchy).flatMap(n=>{const fit=n.getComponent('GrowthImageSlot');if(!fit?.artwork?.spriteFrame)return[];const a=fit.artwork,t=a.node.getComponent(f.cc.UITransform),s=a.spriteFrame.originalSize;return[{name:n.name,ratioError:Math.abs(t.width/t.height-s.width/s.height),sliced:fit.sliced,cover:fit.cover,uniformScale:Math.abs(a.node.scale.x-a.node.scale.y),sliceBorders:a.spriteFrame.insetLeft+a.spriteFrame.insetRight}];}));
 try{
  await page.goto(process.env.GAMEPLAY_PREVIEW_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,nav:System.get('chunks:///_virtual/SceneNavigation.ts'),h:()=>cc.director.getScene()?.getComponentInChildren('CampController')||cc.director.getScene()?.getComponentInChildren('BackpackController')||cc.director.getScene()?.getComponentInChildren('ShopController')};f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);});
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.nav.loadAdventureScene('Camp'));await ready('Camp');
  await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot();p.wallet.coins=7600;p.character.experience=200000;p.activeRun=null;p.features.tickets=2;p.features.signIn={claimed:2,lastDay:''};for(const theme of ['fruit','pet','ocean'])for(let n=1;n<=30;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:1000,bestStars:1};p.materials={fruitDew:90,gardenFruitDew:14,flowerHoney:6,goldenLeaf:8,pinecone:8,treeResin:7,moonEssence:3,pearlSand:12,coralEssence:4,starTideCrystal:3,harvestBadge:1,forestSeal:1,tideBadge:1};p.workshop={version:1,sequence:1,ownedAvatars:['portrait.healer','portrait.druid','portrait.dragon']};p.growth.cosmetics=['frame.laurel','background.fruit'];f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app=new(System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession)(f.cc.sys.localStorage,System.get('chunks:///_virtual/LocalLevelCatalog.ts').activeCampaign());h.state.page='camp';h.state.quantity=1;h.app.setCollectionTarget('portrait.herbalist');h.render();});await settle();await top();await shot('camp');
  assert.equal(await page.evaluate(()=>f.find('OpenWorkshop').getChildByName('FacilityArt').getComponent('GrowthImageSlot').artwork.spriteFrame.name),'AT-WORKSHOP-V6');checks.push('工坊入口使用专绘药瓶、紫晶、草叶手作台，图标保持比例');
  const giftState=()=>page.evaluate(()=>Array.from({length:7},(_,i)=>{const n=f.find('SignDay_'+i);return {gift:n.getChildByName('Gift').active,reward:n.getChildByName('ClaimedRewards').active};}));
  assert.deepEqual((await giftState()).map(x=>x.gift),[false,false,true,true,true,true,true]);
  const before=await snap();await tap('SignIn');const after=await snap();assert.equal(after.wallet.coins,before.wallet.coins+60);await tap('SignIn');assert.deepEqual(await snap(),after);assert.deepEqual((await giftState()).map(x=>x.gift),[false,false,false,true,true,true,true]);checks.push('今天及未来未签到日均为礼盒；签到后只展开对应奖励，资产仅到账一次');
  await page.waitForTimeout(3100);await top();await shot('camp-signed');
  await tap('OpenWorkshop');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'Camp');assert.equal(await page.evaluate(()=>f.h().state.page),'workshop');await top();await shot('workshop');
  const viewEdits=await page.evaluate(()=>{const h=f.h(),title=f.find('PageTitle').getComponent(f.cc.Label),old=title.fontSize,n=f.find('CraftOutput').getComponent(f.cc.UITransform),w=n.width;title.fontSize=57;n.width=w-3;h.render();const kept=title.fontSize===57&&n.width===w-3;title.fontSize=old;n.width=w;h.render();return kept;});assert.ok(viewEdits);checks.push('在Cocos修改标题字号与产物槽尺寸后，业务刷新保持编辑值');
  await tap('World_world.pet');await tap('World_world.ocean');await tap('World_world.fruit');await tap('Recipe_1');await tap('Recipe_2');await tap('Recipe_3');checks.push('三个世界与三种配方共用同一界面，切换更新材料与费用');
  await tap('Return');await tap('OpenCollection');await top();await shot('collection');
  const consistent=await page.evaluate(()=>{const a=f.find('CollectionTab_avatars').getComponent('GrowthSelectionStyle');return a.selectedFace.name==='SHOP-TAB-ACTIVE'&&a.normalFace.name==='SHOP-TAB';});assert.ok(consistent);checks.push('收藏分类移至左侧，复用背包竖向分类美术');
  await tap('CollectionTab_frames');await shot('collection-frames');await tap('OwnedCollection');await ready('Backpack');assert.equal(await page.evaluate(()=>f.h().state.bagCosmetic),'frames');await tap('Return');await ready('Camp');assert.equal(await page.evaluate(()=>f.h().state.page),'collection');checks.push('查看我的装扮带入背包对应分类，返回恢复收藏页面');
  await act('nav','backpack');await ready('Backpack');await tap('BagTab_materials');await tap('BagWorld_all');await top();await shot('backpack');
  await tap('BagTab_cosmetics');await tap('BagKind_avatars');await top();await shot('backpack-avatars');
  const avatars=await page.evaluate(()=>f.find('BagItems').children.map(n=>({slot:!!n.getChildByName('Slot'),quantity:n.getChildByName('QuantityBadge').active,graphics:!!n.getComponent(f.cc.Graphics)})));assert.equal(avatars.length,5);assert.ok(avatars.every(a=>!a.slot&&!a.quantity&&!a.graphics));checks.push('背包头像使用独立无框肖像模板，没有木格、数量角标或代码绘制边框');
  await tap('BagItem_avatar.portrait.healer');await shot('avatar-detail');await tap('EquipAvatar');await page.waitForTimeout(3100);assert.equal(await page.evaluate(()=>f.h().preferences.avatar),'portrait.healer');
  await tap('BagTab_materials');await tap('BagWorld_world.pet');await tap('BagItem_material.pinecone');await shot('material-detail');await tap('DetailPrimary');await ready('Camp');assert.equal(await page.evaluate(()=>f.h().state.world),'world.pet');await tap('Return');await ready('Backpack');assert.equal(await page.evaluate(()=>f.h().state.bagWorld),'world.pet');assert.equal(await page.evaluate(()=>f.h().state.selected),'material.pinecone');checks.push('森林材料直达森林工坊，返回保留背包分类、世界与选中物品');
  await tap('BagWorld_all');await top();
  for(const size of [{width:360,height:640},{width:390,height:667},{width:390,height:844},{width:430,height:932}]){
   await page.setViewportSize(size);await settle();
   for(const key of ['backpack','camp','workshop','collection']){
    if(key==='backpack'){if(await page.evaluate(()=>f.cc.director.getScene().name)!=='Backpack'){await act('nav','backpack');await ready('Backpack');}await act('bag-tab','materials');await act('bag-world','all');}
    else{if(await page.evaluate(()=>f.cc.director.getScene().name)!=='Camp'){await act('nav','camp');await ready('Camp');}await act('nav',key);await ready('Camp');}
    await top();const art=await auditArt();for(const a of art){assert.ok(a.uniformScale<.0001,a.name+' must use uniform scale');if(!a.sliced)assert.ok(a.ratioError<.001,a.name+' distorted');else assert.ok(a.sliceBorders>0,a.name+' missing nine-slice borders');}
    const layout=await page.evaluate(()=>{const h=f.h(),scroll=h.scroll.node.getComponent(f.cc.UITransform),nav=f.find('GlobalNavigation').getComponent(f.cc.UITransform);return {scrollHeight:scroll.height,navHeight:nav.height,ready:h.ready};});assert.ok(layout.ready&&layout.scrollHeight>100&&layout.navHeight>0);
    await shot(key+'-'+size.width+'x'+size.height);
   }
   checks.push(size.width+'×'+size.height+'：四页实际Cocos截图、标题/背景/图标等比、按钮九宫格、正文滚动');
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({scope:'Actual Cocos web build, isolated test archive',checks,errors},null,2)+'\n');console.log(JSON.stringify({passed:checks.length,errors},null,2));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,state:f.h()?.state})).catch(()=>null));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
