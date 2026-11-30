/** Run against the real Cocos web build. Browser fixtures never touch a user's archive. */
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.GROWTH_HUB_OUTPUT||'temp/growth-implementation/browser';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const session=await managedBrowser({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});const browser=session.browser;
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 const install=()=>page.evaluate(async()=>{
  const cc=await System.import('cc');window.f={cc,nav:System.get('chunks:///_virtual/SceneNavigation.ts'),h:()=>cc.director.getScene()?.getComponentInChildren('ShopController')||cc.director.getScene()?.getComponentInChildren('BackpackController')||cc.director.getScene()?.getComponentInChildren('CampController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController')};
  f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.named=(root,name)=>{const list=f.nodes(root).filter(n=>n.name===name&&n.activeInHierarchy);return list.find(n=>n.getComponent(cc.Button))||list[0];};
 });
 const ready=async(scene)=>{await page.waitForFunction(name=>f.cc.director.getScene()?.name===name&&(f.h()?.ready&&f.h().root||f.g()?.model&&!f.g().busy||f.m()?.ready),scene,{timeout:45000});await page.waitForTimeout(250);};
 const scene=async(name)=>{console.log('scene',name);await page.evaluate(name=>new Promise((resolve,reject)=>{f.cc.director.once(f.cc.Director.EVENT_AFTER_SCENE_LAUNCH,()=>resolve());f.nav.loadAdventureScene(name).catch(reject);}),name);await ready(name);};
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await page.waitForTimeout(150);await page.waitForFunction(()=>!f.h()?.loadingPageArt);};
 const click=async(name)=>{
  const locate=()=>page.evaluate(name=>{
   const root=f.h()?.root||f.cc.director.getScene(),n=f.named(root,name);if(!n)throw Error('Missing active control '+name);
   let a=n.parent;while(a){const s=a.getComponent(f.cc.ScrollView);if(s){const t=a.getComponent(f.cc.UITransform),box=n.getComponent(f.cc.UITransform),p=box.convertToWorldSpaceAR(new f.cc.Vec3((.5-box.anchorX)*box.width,(.5-box.anchorY)*box.height)),mid=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height));const offset=s.getScrollOffset().y+mid.y-p.y;s.stopAutoScroll();s.scrollToOffset(new f.cc.Vec2(0,Math.max(0,Math.min(s.getMaxScrollOffset().y,offset))),0);break;}a=a.parent;}
  },name);
  await locate();await page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));await page.waitForTimeout(120);
  const point=await page.evaluate(name=>{const root=f.h()?.root||f.cc.director.getScene(),n=f.named(root,name),t=n.getComponent(f.cc.UITransform),v=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.left+v.x/s.width*r.width,y:r.top+(1-v.y/s.height)*r.height};},name);
  console.log('tap',name,point);assert.ok(point.x>=0&&point.x<=390&&point.y>=0&&point.y<=844,`${name} outside viewport: ${JSON.stringify(point)}`);await page.touchscreen.tap(point.x,point.y);await page.waitForTimeout(220);
 };
 const snap=()=>page.evaluate(()=>f.h().app.snapshot());
 const screenshot=async(name)=>{await page.waitForTimeout(100);await page.screenshot({path:out+'/'+name+'.png'});};
 const reloadHub=async()=>{await page.evaluate(()=>{const c=f.h();c.app=new (System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession)(f.cc.sys.localStorage,System.get('chunks:///_virtual/LocalLevelCatalog.ts').activeCampaign());c.render();});};
 try{
  console.log('opening preview');await page.goto(process.env.GAMEPLAY_PREVIEW_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});console.log('installing fixture helpers');await install();await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);await scene('Shop');await screenshot('01-shop-new');
  assert.equal((await snap()).wallet.coins,0);
  const authoredEdits=await page.evaluate(()=>{const c=f.h(),title=c.bindings.find(c.root,'PageTitle'),label=title.getComponent(f.cc.Label),position=title.position.clone(),font=label.fontSize;title.setPosition(position.x+7,position.y-5);label.fontSize=39;c.render();const kept=title.position.x===position.x+7&&title.position.y===position.y-5&&label.fontSize===39;title.setPosition(position);label.fontSize=font;const caption=c.bindings.find(c.root,'Header').getChildByName('Return').getChildByName('Caption'),widget=caption.getComponent(f.cc.Widget),oldPosition=caption.position.clone();widget.enabled=false;caption.setPosition(oldPosition.x+9,oldPosition.y);c.render();const widgetKept=caption.position.x===oldPosition.x+9;caption.setPosition(oldPosition);widget.enabled=true;c.render();return kept&&widgetKept;});assert.ok(authoredEdits);checks.push('authored title position and font survive business rerenders');
  const templateEdits=await page.evaluate(()=>{const c=f.h(),list=c.bindings.find(c.root,'Products').getComponent('GrowthList'),template=list.itemTemplate,node=template.data,icon=node.getChildByName('Icon').getComponent(f.cc.UITransform),label=node.getChildByName('Name').getComponent(f.cc.Label),width=icon.width,font=label.fontSize;icon.width=51;label.fontSize=25;template.compileCreateFunction();c.render();const item=list.node.children[0],kept=item.getChildByName('Icon').getComponent(f.cc.UITransform).width===51&&item.getChildByName('Name').getComponent(f.cc.Label).fontSize===25;icon.width=width;label.fontSize=font;template.compileCreateFunction();c.render();return kept;});assert.ok(templateEdits);checks.push('item prefab edits drive newly instantiated rows without code geometry');
  await page.evaluate(()=>{const c=f.h(),p=c.app.snapshot();p.wallet.coins=20000;p.character.experience=200000;p.activeRun=null;p.features.tickets=2;p.materials ||= {fruitDew:0};for(const theme of ['fruit','pet','ocean'])for(let n=1;n<=30;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:1000,bestStars:1};for(const id of ['gardenFruitDew','flowerHoney','goldenLeaf','pinecone','treeResin','moonEssence','pearlSand','coralEssence','starTideCrystal'])p.materials[id]=100;Object.assign(p.materials,{fruitDew:90,forestEmblem:80,tidalCrystal:80,harvestBadge:0,forestSeal:1,tideBadge:0});f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));});await reloadHub();
  await act('nav','collection');await ready('Camp');await act('world','world.fruit');await click('ChooseAvatar_portrait.healer');await click('SetCollectionTarget');assert.equal((await snap()).growth.target,'portrait.healer');
  await click('ChooseAvatar_portrait.healer');await click('RedeemAvatar');assert.equal(await page.evaluate(()=>f.h().state.page),'workshop');
  const label=name=>page.evaluate(name=>f.named(f.h().root,name).getComponent(f.cc.Label).string,name);
  await click('Recipe_1');await click('Ingredient_gardenFruitDew');assert.match(await label('SourceGarden'),/晨露果园/);await click('CloseModal');await click('Recipe_3');
  await page.evaluate(()=>{f.h().state.collectionTab='frames';});await click('OpenTarget');
  await page.waitForFunction(()=>f.h().state.collectionTab==='avatars'&&f.named(f.h().root,'AvatarPrice'));
  assert.equal(await label('AvatarPrice'),'丰收徽章 0/4');await click('CloseModal');await click('Return');
  assert.equal(await page.evaluate(()=>f.h().state.page),'workshop');checks.push('selected single ingredient opens its source, and the target shortcut opens the matching portrait and returns to the workshop');
  const workshopPose=()=>page.evaluate(()=>{
   const root=f.h().base,output=f.named(root,'CraftOutput'),magic=f.named(root,'WorkshopMagic');
   const artwork=output.getChildByName('Artwork');
   return {output:[artwork.worldPosition.x,artwork.worldPosition.y,artwork.scale.x,artwork.scale.y],
    angle:magic.getChildByName('Rays').angle,playing:magic.getComponent(f.cc.Animation).getState('WorkshopOutputFocus').isPlaying};
  });
  const firstPose=await workshopPose();await page.waitForTimeout(500);const nextPose=await workshopPose();
  assert.ok(firstPose.playing&&nextPose.playing);assert.notEqual(firstPose.angle,nextPose.angle);assert.deepEqual(firstPose.output,nextPose.output);
  checks.push('the workshop medal holds its position and size while the authored light rotates');
  for(let i=0;i<3;i++)await click('CraftPlus');assert.equal(await label('CraftFee'),'1200');await screenshot('02-workshop');
  await click('Craft');assert.equal(await label('CraftCoins'),'加工费 1200金币');await screenshot('03-craft-confirm');await click('ConfirmCraft');let p=await snap();assert.equal(p.wallet.coins,18800);assert.equal(p.materials.harvestBadge,4);for(const id of ['gardenFruitDew','flowerHoney','goldenLeaf'])assert.equal(p.materials[id],92);assert.equal(p.materials.fruitDew,90);
  await click('ReturnTarget');await click('RedeemAvatar');await click('EquipRedeemed');p=await snap();assert.equal(p.materials.harvestBadge,0);assert.ok(p.workshop.ownedAvatars.includes('portrait.healer'));assert.equal(await page.evaluate(()=>f.h().preferences.avatar),'portrait.healer');assert.equal(p.growth.target,undefined);checks.push('real target → craft material+coins → redeem → equip, no duplicate fee');await screenshot('04-collection');
  await act('collection-tab','frames');await click('Cosmetic_frame.laurel');await click('CosmeticAction');await click('CosmeticAction');assert.equal((await snap()).wallet.coins,17000);assert.equal(await page.evaluate(()=>f.h().preferences.avatarFrame),'frame.laurel');
  await act('collection-tab','backgrounds');await page.waitForTimeout(600);await click('Cosmetic_background.garden');await click('CosmeticAction');await click('CosmeticAction');assert.equal((await snap()).wallet.coins,14600);assert.equal(await page.evaluate(()=>f.h().preferences.profileBackground),'background.garden');checks.push('coin collectibles purchase once and equip independently');
  await click('Nav_supply');await ready('Shop');await click('Buy_hint.single');const before=await snap();
  await page.evaluate(()=>{window.originalStorageWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='guolianmeng.local.play.v1')throw Error('QA storage quota');return originalStorageWrite.call(this,k,v);};});await click('ConfirmPurchase');assert.deepEqual(await snap(),before);await page.evaluate(()=>{Storage.prototype.setItem=originalStorageWrite;});
  await click('Buy_hint.single');await click('ConfirmPurchase');p=await snap();assert.equal(p.wallet.coins,before.wallet.coins-90);assert.equal(p.inventory.hint,before.inventory.hint+1);checks.push('save failure rolls back purchase; retry charges once');
  await click('BackpackShortcut');await ready('Backpack');await screenshot('05-backpack');await act('bag-tab','materials');await act('bag-world','world.pet');
  await act('bag-select','material.forestSeal');await click('DetailPrimary');await ready('Camp');assert.deepEqual(await page.evaluate(()=>{const s=f.h().state;return [s.page,s.world,s.collectionTab];}),['collection','world.pet','avatars']);await click('Return');await ready('Backpack');
  await act('bag-select','material.pinecone');await click('DetailPrimary');await ready('Camp');assert.equal(await page.evaluate(()=>f.h().state.world),'world.pet');await click('Return');await ready('Backpack');assert.equal(await page.evaluate(()=>f.h().state.selected),'material.pinecone');assert.equal(await page.evaluate(()=>f.h().state.world),'world.pet');await click('Return');await ready('Shop');await click('Return');await ready('AtlasMap');checks.push('backpack badges and raw materials lead to matching collection or workshop, with exact return to the backpack, shop and map');
  await page.evaluate(()=>{void f.cc.director.getScene().getComponentInChildren('MapFeaturesController').open('camp');});await ready('Camp');await screenshot('06-camp');const signBefore=await snap();await click('SignIn');const signed=await snap();assert.equal(signed.features.signIn.claimed,signBefore.features.signIn.claimed+1);assert.equal(await page.evaluate(()=>f.h().state.page),'camp');await click('SignIn');assert.deepEqual(await snap(),signed);checks.push('camp sign-in stays on page and cannot double claim');
  await click('OpenWheel');await screenshot('07-wheel');await click('Spin');await page.waitForFunction(()=>!f.h().busy);
  const spun=await snap();assert.equal(spun.features.spin.sequence,signed.features.spin.sequence+1);assert.ok(spun.features.spin.result);
  assert.equal(await page.evaluate(()=>f.h().state.page),'camp');assert.ok(await page.evaluate(()=>!!f.h().modal));
  const landed=await page.evaluate(i=>{const root=f.h().modal,pivot=f.named(root,'WheelPivot').worldPosition,slot=f.named(root,'PrizeSlot_'+i).worldPosition;return Math.abs(pivot.x-slot.x)<1&&slot.y>pivot.y;},spun.features.spin.result.index);
  assert.ok(landed,'the saved prize must be underneath the stationary pointer');await scene('Camp');assert.equal((await snap()).features.spin.sequence,spun.features.spin.sequence);
  checks.push('the wheel stops at its real prize and a scene reload does not repay it');
  await ready('Camp');await click('OpenMilestones');await click('World_world.fruit');await screenshot('08-milestones');await click('ClaimMilestone_30');assert.ok((await snap()).growth.cosmetics.includes('background.fruit'));await act('back');
  await click('OpenCommissions');await page.evaluate(()=>{const p=f.h().app.snapshot();p.growth.commissions[0].wins=2;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));});await reloadHub();
  const commission=(await snap()).growth.commissions[0],commissionWorld='world.'+commission.garden.split('.')[1],balance=(await snap()).materials[commission.material];
  const otherWorld=['world.fruit','world.pet','world.ocean'].find(world=>world!==commissionWorld);
  await click('World_'+otherWorld);assert.equal(await page.evaluate(id=>!!f.named(f.h().root,'Commission_'+id),commission.id),false);
  await click('World_'+commissionWorld);await screenshot('09-commissions');await click('Commission_'+commission.id);assert.equal((await snap()).materials[commission.material],balance+3);await click('Commission_'+commission.id);assert.equal((await snap()).materials[commission.material],balance+3);checks.push('commission tabs filter by world and claims credit the exact regional material once');await act('back');
  await page.evaluate(()=>{const p=f.h().app.snapshot(),now=Date.now();p.stamina={version:1,lives:2,recoveryAt:now,lastAt:now};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));});await reloadHub();await click('Stamina');await screenshot('10-stamina');const lifeBefore=await snap();await click('StaminaCoin');assert.equal((await snap()).wallet.coins,lifeBefore.wallet.coins);await click('ConfirmCoinLife');p=await snap();assert.equal(p.wallet.coins,lifeBefore.wallet.coins-900);assert.equal(p.stamina.lives,3);assert.equal(p.growth.coinStamina.claims,1);await click('CloseModal');checks.push('coin life requires confirmation, charges current price, preserves ads');
  await click('Return');await ready('AtlasMap');
  const equippedPhoto=await page.evaluate(()=>System.get('chunks:///_virtual/GrowthCatalog.ts').COLLECTION_AVATARS.find(a=>a.id===f.m().preferences.avatar).art);
  await page.waitForFunction(art=>f.named(f.cc.director.getScene(),'CollectionAvatarFrame')?.getChildByPath('Opening/Photo').getComponent(f.cc.Sprite).spriteFrame?.name===art,equippedPhoto);
  const frame=await page.evaluate(()=>{
   const overlay=f.named(f.cc.director.getScene(),'CollectionAvatarFrame'),portrait=overlay.parent,mask=overlay.getChildByName('Opening');
   const box=n=>{const t=n.getComponent(f.cc.UITransform);const center=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height));return {width:t.width*n.worldScale.x,centerX:center.x};};
   const outer=box(overlay),inner=box(mask),base=box(portrait);
   return {widthRatio:outer.width/base.width,openingRatio:inner.width/base.width,centerError:Math.abs(outer.centerX-base.centerX),
    clip:mask.getComponent(f.cc.Mask).enabled,baseVisible:portrait.getComponent(f.cc.Sprite).enabled};
  });
  assert.ok(frame.widthRatio>1.15&&frame.widthRatio<1.3,JSON.stringify(frame));assert.ok(frame.openingRatio>.88&&frame.openingRatio<=1,JSON.stringify(frame));
  assert.ok(frame.centerError<1&&frame.clip&&!frame.baseVisible,JSON.stringify(frame));await screenshot('16-equipped-avatar-frame');
  await page.evaluate(()=>{const c=f.m();c.atlas.scroll.scrollToOffset(new f.cc.Vec2(0,1000),0);});await page.waitForTimeout(100);const mapY=await page.evaluate(()=>f.m().atlas.scroll.getScrollOffset().y);await page.evaluate(()=>{void f.cc.director.getScene().getComponentInChildren('MapFeaturesController').open('camp');});await ready('Camp');await click('Return');await ready('AtlasMap');assert.ok(Math.abs(await page.evaluate(()=>f.m().atlas.scroll.getScrollOffset().y)-mapY)<2);checks.push('map return restores prior viewport, equipped avatar frame visible');
  // Exercise the original map entry before any other dialog has initialized its host.
  const mapWallet=await page.evaluate(()=>f.m().app.snapshot().wallet.coins);await page.evaluate(()=>{void f.cc.director.getScene().getComponentInChildren('MapFeaturesController').open('stamina');});
  await page.waitForFunction(()=>f.m()?.dialogs?.kind==='stamina'&&!f.m().busy);await page.waitForTimeout(350);await screenshot('11-map-stamina');await click('StaminaCoinRecovery');assert.equal(await page.evaluate(()=>f.m().app.snapshot().wallet.coins),mapWallet);await click('StaminaCoinRecovery');assert.equal(await page.evaluate(()=>f.m().app.snapshot().wallet.coins),mapWallet-1200);assert.equal(await page.evaluate(()=>f.m().app.staminaStatus().lives),4);await page.evaluate(()=>f.m().closeDialog());checks.push('fresh map stamina entry initializes native dialog and confirms second price');
  await page.evaluate(()=>{void f.m().loadInfo('profile');});await page.waitForFunction(()=>f.m()?.dialogs?.kind==='profile'&&!f.m().busy);await page.waitForTimeout(350);await screenshot('12-profile-background');assert.equal(await page.evaluate(()=>f.m().dialogs.current.find('DestinationScenery').getComponent(f.cc.Sprite).spriteFrame.name),'IC-08');await page.evaluate(()=>f.m().closeDialog());checks.push('equipped profile scenery uses purchased artwork');
  await page.evaluate(()=>{void f.cc.director.getScene().getComponentInChildren('MapFeaturesController').open('backpack');});await ready('Backpack');await page.evaluate(()=>f.h().app.start('fruit.intro.001'));const active=(await snap()).activeRun;
  await act('bag-tab','materials');await act('bag-world','world.ocean');await act('bag-select','material.coralEssence');await click('DetailSecondary');await click('GoMaterialGarden');await ready('GardenMap');assert.equal(await page.evaluate(()=>f.g().gardenId),'chapter.ocean.advanced');assert.deepEqual(await page.evaluate(()=>f.g().app.snapshot().activeRun),active);checks.push('material source opens its exact garden without replacing active run');
  const gardenWallet=await page.evaluate(()=>f.g().app.snapshot().wallet.coins);await page.evaluate(()=>{void f.cc.director.getScene().getComponentInChildren('MapFeaturesController').open('stamina');});await page.waitForFunction(()=>f.g()?.dialogs?.kind==='stamina'&&!f.g().busy);await page.waitForTimeout(300);await screenshot('13-garden-stamina');await click('StaminaCoinRecovery');await click('StaminaCoinRecovery');assert.equal(await page.evaluate(()=>f.g().app.snapshot().wallet.coins),gardenWallet-1800);assert.equal(await page.evaluate(()=>f.g().app.staminaStatus().lives),5);assert.equal(await page.evaluate(()=>f.g().app.growthStatus().coinStamina.remaining),0);await page.evaluate(()=>f.g().closeDialog());checks.push('garden map native stamina uses third price, fills at cap and exhausts coin quota');
  await page.evaluate(()=>f.g().mapView.restoreOffset(500));await page.waitForTimeout(150);const gardenY=await page.evaluate(()=>f.g().mapView.getComponent(f.cc.ScrollView).getScrollOffset().y);await page.evaluate(()=>{void f.cc.director.getScene().getComponentInChildren('MapFeaturesController').open('camp');});await ready('Camp');await page.setViewportSize({width:390,height:667});await page.waitForTimeout(350);await screenshot('14-camp-short');await click('Stamina');await screenshot('15-stamina-short');await click('CloseModal');await page.setViewportSize({width:390,height:844});await page.waitForTimeout(350);await click('Return');await ready('GardenMap');assert.ok(Math.abs(await page.evaluate(()=>f.g().mapView.getComponent(f.cc.ScrollView).getScrollOffset().y)-gardenY)<2);assert.deepEqual(await page.evaluate(()=>f.g().app.snapshot().activeRun),active);checks.push('short-screen dialogs fit; garden return preserves viewport and unfinished board');
  await page.evaluate(()=>{
   const map={scene:'AtlasMap',theme:'fruit',gardenId:'chapter.fruit.intro',offset:0};
   f.nav.saveHubReturn('Shop',{...map,returnHub:'Camp',shopPage:'workshop'});
   f.nav.saveHubReturn('Camp',{...map,campPage:'milestones'});
   const prefs=System.get('chunks:///_virtual/AdventurePreferences.ts'),storage=f.cc.sys.localStorage;
   prefs.savePreferences(storage,{...prefs.loadPreferences(storage),location:'map'});
  });
  await page.reload({waitUntil:'networkidle'});await install();
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(()=>f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin());await ready('AtlasMap');
  const shopEdge=await page.evaluate(()=>{
   const side=f.cc.director.getScene().getComponentInChildren('MapFeaturesController').side;
   const [shop,camp,bag]=[side.shopButton,side.campButton,side.backpackButton].map(button=>button.node.getComponent(f.cc.UITransform));
   const p=shop.convertToWorldSpaceAR(new f.cc.Vec3(shop.width/2-2,0)),v=f.cc.view.getVisibleSize();
   return {x:p.x/v.width*innerWidth,y:(1-p.y/v.height)*innerHeight,
    gaps:[camp.getBoundingBoxToWorld().xMin-shop.getBoundingBoxToWorld().xMax,bag.getBoundingBoxToWorld().xMin-camp.getBoundingBoxToWorld().xMax]};
  });
  assert.ok(shopEdge.gaps.every(gap=>gap>0));await page.touchscreen.tap(shopEdge.x,shopEdge.y);await ready('Shop');
  assert.equal(await page.evaluate(()=>f.h().state.page),'supply');await click('Return');await ready('AtlasMap');
  checks.push('on restart, the map shop hit area leads to the storefront even with old camp return data');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(e);console.error('STATE',await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,state:f.h()?.state,modal:!!f.h()?.modal,errors:[]})).catch(()=>null));throw e;}
 finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
