/** Real Cocos verification of left collection tabs, safe artwork and in-camp activity dialogs. */
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.CAMP_REFINEMENT_OUTPUT||'output/camp-v6';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const session=await managedBrowser({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});const browser=session.browser;
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2}),errors=[],checks=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));const settle=async()=>{await page.waitForTimeout(180);await page.waitForFunction(()=>!f.h()?.loadingPageArt);};
 const ready=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy);await settle();};
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await settle();};
 const snap=()=>page.evaluate(()=>f.h().app.snapshot());const top=async()=>{await page.evaluate(()=>f.h().scroll.scrollToTop(0));await settle();};
 const shot=async name=>{await page.waitForFunction(()=>!f.h().toastNode,null,{timeout:5000});await settle();await page.screenshot({path:out+'/'+name+'.png'});};
 const tap=async name=>{await page.evaluate(name=>{const n=f.find(name);if(!n)throw Error('Missing '+name);let a=n.parent;while(a){const s=a.getComponent(f.cc.ScrollView);if(s){const t=n.getComponent(f.cc.UITransform),p=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),b=a.getComponent(f.cc.UITransform),mid=b.convertToWorldSpaceAR(new f.cc.Vec3((.5-b.anchorX)*b.width,(.5-b.anchorY)*b.height));s.scrollToOffset(new f.cc.Vec2(0,Math.max(0,Math.min(s.getMaxScrollOffset().y,s.getScrollOffset().y+mid.y-p.y))),0);break;}a=a.parent;}},name);await settle();const point=await page.evaluate(name=>{const n=f.find(name),t=n.getComponent(f.cc.UITransform),v=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),size=f.cc.view.getVisibleSize();return{x:v.x/size.width*innerWidth,y:(1-v.y/size.height)*innerHeight};},name);assert.ok(point.x>0&&point.x<page.viewportSize().width&&point.y>0&&point.y<page.viewportSize().height,name+' outside screen');await page.touchscreen.tap(point.x,point.y);await settle();};
 const home=async()=>{if(await page.evaluate(()=>!!f.h().modal))await act('back');if(await page.evaluate(()=>f.h().state.page)!=='camp')await act('nav','camp');await ready();};
 const audit=async()=>{const data=await page.evaluate(()=>f.nodes(f.h().root).filter(n=>n.activeInHierarchy).flatMap(n=>{const slot=n.getComponent('GrowthImageSlot'),a=slot?.artwork;if(!a?.spriteFrame)return[];const t=a.node.getComponent(f.cc.UITransform),s=a.spriteFrame.originalSize;return[{name:n.name,uniform:Math.abs(a.node.scale.x-a.node.scale.y)<.0001,sliced:slot.sliced||slot.vertical,tiled:slot.tiled,type:a.type,ratio:Math.abs(t.width/t.height-s.width/s.height)}];}));for(const d of data){assert.ok(d.uniform,d.name+' non-uniform scale');if(d.sliced)assert.equal(d.type,1,d.name+' must use actual nine-slice rendering');else if(!d.tiled)assert.ok(d.ratio<.001,d.name+' distorted artwork');}};
 const safeButton=async name=>{const data=await page.evaluate(name=>{const n=f.find(name),slot=n.getChildByName('Face').getComponent('GrowthImageSlot'),a=slot.artwork,t=n.getComponent(f.cc.UITransform),caption=n.getChildByName('Caption'),label=caption.getComponent(f.cc.Label),widget=caption.getComponent(f.cc.Widget);return{type:a.type,inset:a.spriteFrame.insetRight/a.spriteFrame.originalSize.width,font:label.fontSize,height:t.height,left:widget.left,right:widget.right};},name);assert.equal(data.type,1);assert.ok(data.inset>=.3,'leaf ornament must be inside the protected end cap');assert.ok(data.font/data.height<.6);assert.ok(data.left>=data.height*.4&&data.right>=data.height*.8);};
 try{
  await page.goto(process.env.GAMEPLAY_PREVIEW_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,nav:System.get('chunks:///_virtual/SceneNavigation.ts'),h:()=>cc.director.getScene()?.getComponentInChildren('CampController')};f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);});await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>System.get('chunks:///_virtual/SceneNavigation.ts').loadAdventureScene('Camp'));await ready();
  await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot();p.wallet.coins=7600;p.character.experience=200000;p.activeRun=null;p.features.tickets=2;for(const theme of ['fruit','pet','ocean'])for(let i=1;i<=30;i++)p.levels[`${theme}.intro.${String(i).padStart(3,'0')}`]={clears:1,bestScore:1000,bestStars:1};p.materials={fruitDew:90,gardenFruitDew:14,flowerHoney:6,goldenLeaf:8,pinecone:8,treeResin:7,moonEssence:3,pearlSand:12,coralEssence:4,starTideCrystal:3,harvestBadge:1,forestSeal:1,tideBadge:1};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app=new(System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession)(f.cc.sys.localStorage,System.get('chunks:///_virtual/LocalLevelCatalog.ts').activeCampaign());h.state.page='camp';h.state.parents=[];h.render();});await settle();await top();await shot('camp');
  assert.equal(await page.evaluate(()=>f.find('OpenWorkshop').getChildByName('FacilityArt').getComponent('GrowthImageSlot').artwork.spriteFrame.name),'AT-WORKSHOP-V6');assert.equal(await page.evaluate(()=>!!f.find('WorkshopProps')),false);checks.push('入口为完整专绘药瓶、紫晶与草叶手作台，旧图标拼贴已移除');
  const tiles=await page.evaluate(()=>f.find('CampServices').children.map(n=>[n.name,n.position.x,n.position.y]));
  const rows=[...new Set(tiles.map(tile=>tile[2]))].sort((a,b)=>b-a).map(y=>tiles.filter(tile=>tile[2]===y).map(tile=>tile[0]));
  assert.deepEqual(rows,[['OpenWheel','OpenQuests','OpenCommissions','OpenGifts'],['OpenMilestones','OrchardActivities']]);
  await page.evaluate(()=>f.h().scroll.scrollToBottom(0));await shot('camp-activities');
  checks.push('营地活动图标恢复为首行四个，旅途纪念和果园挑战位于第二行');
  await tap('OpenCollection');await top();await shot('collection');
  const rail=await page.evaluate(()=>['avatars','frames','backgrounds'].map(k=>{const n=f.find('CollectionTab_'+k),t=n.getComponent(f.cc.UITransform),r=t.getBoundingBoxToWorld();return{x:r.x,y:r.y,w:r.width,style:n.getComponent('GrowthSelectionStyle').normalFace.name};}));assert.ok(rail.every(r=>r.style==='SHOP-TAB'));assert.ok(rail.every(r=>Math.abs(r.x-rail[0].x)<1));assert.ok(rail[0].y>rail[1].y&&rail[1].y>rail[2].y);checks.push('收藏分类为左侧竖栏，与背包使用同一套分类底图');
  await safeButton('OwnedCollection');await tap('CollectionTab_frames');assert.equal(await page.evaluate(()=>f.h().state.collectionTab),'frames');await tap('CollectionTab_avatars');await tap('ChooseAvatar_portrait.pastry');await safeButton('SetCollectionTarget');await shot('avatar-detail');
  const portrait=await page.evaluate(()=>{const h=f.h(),n=f.find('AvatarLarge').getComponent('GrowthImageSlot').artwork.node.getComponent(f.cc.UITransform).getBoundingBoxToWorld(),s=h.modal.getComponentInChildren(f.cc.ScrollView).node.getComponent(f.cc.UITransform).getBoundingBoxToWorld();return{image:n,viewport:s};});assert.ok(portrait.image.y+portrait.image.height<=portrait.viewport.y+portrait.viewport.height+1,'portrait must be complete at initial scroll');checks.push('装扮与收藏目标按钮端部、留白、字号通过检查；头像详情默认完整显示');await tap('CloseModal');
  await home();for(const key of ['wheel','quests','commissions']){const button={wheel:'OpenWheel',quests:'OpenQuests',commissions:'OpenCommissions'}[key];await tap(button);await page.waitForFunction(()=>!!f.h().modal);assert.equal(await page.evaluate(()=>f.h().state.page),'camp');const y=await page.evaluate(()=>f.h().scroll.getScrollOffset().y);await audit();await shot(key);await tap('CloseModal');assert.equal(await page.evaluate(()=>f.h().state.page),'camp');assert.equal(await page.evaluate(()=>!!f.h().modal),false);assert.ok(Math.abs(await page.evaluate(()=>f.h().scroll.getScrollOffset().y)-y)<1);checks.push(key+'使用公共弹框，关闭后保留营地与滚动位置');}
  await tap('OpenWheel');await safeButton('Spin');const wheel=await page.evaluate(()=>{const stand=f.find('WheelStand').getComponent('GrowthImageSlot'),t=stand.artwork.node.getComponent(f.cc.UITransform),s=stand.artwork.spriteFrame.originalSize,icons=f.nodes(f.h().modal).filter(n=>/^PrizeIcon_\d$/.test(n.name)).map(n=>n.getComponent(f.cc.UITransform).width),chance=f.find('ChanceFace').getComponent('GrowthImageSlot');return{standRatio:Math.abs(t.width/t.height-s.width/s.height),maxIcon:Math.max(...icons),count:icons.length,chanceType:chance.artwork.type};});assert.ok(wheel.standRatio<.001);assert.equal(wheel.count,8);assert.ok(wheel.maxIcon<=25*720/390);assert.equal(wheel.chanceType,1);checks.push('花轮底座等比，奖品图标缩小并与数字成组，机会条与抽奖按钮九宫格正确');
  const spinBefore=await snap();
  const pose=()=>page.evaluate(()=>{const h=f.h(),pivot=f.find('WheelPivot'),origin=f.find('WheelOrigin'),result=h.app.featureStatus().spin.result;
   const slot=result&&f.find('PrizeSlot_'+result.index).worldPosition;
   return {modal:h.modal.uuid,angle:origin.angle+pivot.angle,local:pivot.angle,busy:h.busy,
    landed:slot&&Math.abs(slot.x-pivot.worldPosition.x)<1&&slot.y>pivot.worldPosition.y,
    fixed:['WheelRim','WheelHubMask','WheelPointer','WheelStand'].map(n=>{const part=f.find(n);return [part.uuid,part.worldRotation.z,part.position.x,part.position.y];})};});
  const initialWheel=await pose();await page.evaluate(()=>{f.h().app.random=()=>.99999;f.h().act('spin');f.h().act('spin');});
  await page.waitForFunction(()=>Math.abs(f.find('WheelPivot').angle)>5);const moving=await pose();assert.equal(moving.modal,initialWheel.modal);assert.deepEqual(moving.fixed,initialWheel.fixed);
  await page.waitForFunction(()=>!f.h().busy);const first=await snap(),parked=await pose();
  assert.ok(parked.landed);assert.equal(first.features.spin.result.index,7);assert.equal(first.features.spin.sequence,spinBefore.features.spin.sequence+1);
  assert.equal(first.inventory.hammer,spinBefore.inventory.hammer+2);
  const startOfSecond=await page.evaluate(()=>{const h=f.h(),origin=f.find('WheelOrigin'),pivot=f.find('WheelPivot');h.app.random=()=>.45;h.act('spin');return origin.angle+pivot.angle;});
  assert.ok(Math.abs(startOfSecond-parked.angle)<1,'the ticket spin begins from the previous resting position');
  await page.waitForFunction(()=>!f.h().busy);const second=await snap(),landed=await pose();assert.ok(landed.landed);
  assert.equal(landed.modal,initialWheel.modal);assert.deepEqual(landed.fixed,initialWheel.fixed);assert.equal(second.features.spin.result.index,1);
  assert.equal(second.features.spin.sequence,spinBefore.features.spin.sequence+2);assert.equal(second.features.tickets,spinBefore.features.tickets-1);
  assert.equal(second.wallet.coins,first.wallet.coins+40);await act('spin');assert.deepEqual(await snap(),second);
  await shot('wheel-result');await tap('CloseModal');checks.push('内盘从上次停点连续转动，两次准确停奖，外框、花心、底座和指针保持固定');
  await tap('OpenCommissions');await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot();p.growth.commissions=h.app.growthStatus(h.state.world).commissions.map(c=>({...c}));p.growth.commissionDay=h.app.featureStatus().day;p.growth.commissions[0].wins=2;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app=new(System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession)(f.cc.sys.localStorage,System.get('chunks:///_virtual/LocalLevelCatalog.ts').activeCampaign());h.render();});await settle();const commission=(await snap()).growth.commissions[0],oldBalance=(await snap()).materials[commission.material];await tap('World_world.'+commission.garden.split('.')[1]);await tap('Commission_'+commission.id);assert.equal((await snap()).materials[commission.material],oldBalance+3);assert.ok(await page.evaluate(()=>!!f.h().modal));await tap('CloseModal');checks.push('采集委托弹框使用原事务领取精确材料，领取后不跳出弹框');
  await tap('OpenGifts');await top();await audit();await shot('gifts');
  const unopened=await page.evaluate(()=>({visible:f.nodes(f.h().base).filter(n=>n.activeInHierarchy&&n.name.startsWith('ClaimGift_')).map(n=>n.name.slice('ClaimGift_'.length)).sort(),expected:f.h().app.featureStatus().gifts.filter(g=>g.ready).map(g=>g.id).sort(),rewards:!!f.find('Rewards')}));
  assert.deepEqual(unopened.visible,unopened.expected);assert.ok(unopened.visible.includes('welcome'));assert.equal(unopened.rewards,false);
  const giftBefore=await snap();await tap('ClaimGift_welcome');assert.equal((await snap()).wallet.coins,giftBefore.wallet.coins+100);assert.ok((await snap()).features.gifts.includes('welcome'));assert.equal(await page.evaluate(()=>f.find('PurchaseItems').getComponent(f.cc.Label).string),'金币×100');await shot('gift-revealed');await tap('ConfirmPurchase');
  assert.equal(await page.evaluate(()=>!!f.find('ClaimGift_welcome')),false);const afterGift=await snap();await act('gift','welcome');assert.deepEqual(await snap(),afterGift);checks.push('只显示已解锁礼盒；打开后揭晓奖励，旧礼盒不能重复领取');
  await home();await tap('OpenMilestones');await tap('World_world.fruit');await top();await audit();await shot('milestones');
  const preview=()=>page.evaluate(()=>f.find('MilestonePostcard').getComponent('GrowthImageSlot').artwork.spriteFrame.name);
  const atlas=[];
  for(const theme of ['fruit','pet','ocean']){
   await tap('World_world.'+theme);assert.equal(await preview(),'POST-'+theme);
   atlas.push(...await page.evaluate(()=>[10,20,30].map(step=>f.find('MilestoneReward_'+step).getComponent('GrowthImageSlot').artwork.spriteFrame.name)));
   await shot('stamps-'+theme);
  }
  assert.deepEqual(atlas,Array.from({length:9},(_,i)=>'STAMP-'+String(i+1).padStart(2,'0')));
  await tap('World_world.fruit');
  const beforeStamps=await snap();
  for(const step of [10,20,30]){await tap('ClaimMilestone_'+step);await act('milestone',String(step));}
  const afterStamps=await snap();assert.deepEqual(afterStamps.inventory,beforeStamps.inventory);assert.deepEqual(afterStamps.materials,beforeStamps.materials);
  assert.deepEqual(afterStamps.growth.milestones.slice(-3),['world.fruit:10','world.fruit:20','world.fruit:30']);
  assert.equal(afterStamps.growth.cosmetics.filter(c=>c==='background.fruit').length,1);
  const archiveStatus=await page.evaluate(()=>f.find('Milestone_20').getChildByPath('CollectedStamp/Caption').getComponent(f.cc.Label).string);
  assert.equal(archiveStatus,'已珍藏');
  checks.push('三档永久纪念章各盖一次，保留原永久风景');
  await home();await tap('OpenCollection');await tap('CollectionTab_backgrounds');await tap('World_world.ocean');
  await tap('Cosmetic_background.ocean');await tap('CosmeticAction');assert.equal(await preview(),'POST-ocean');
  checks.push('收藏中缺少海洋纪念风景时，获取入口直达海洋纪念');
  for(const size of [{width:360,height:640},{width:390,height:667},{width:390,height:844},{width:430,height:932}]){
   await page.setViewportSize(size);await settle();for(const key of ['wheel','quests','commissions']){await home();await tap({wheel:'OpenWheel',quests:'OpenQuests',commissions:'OpenCommissions'}[key]);await audit();const fit=await page.evaluate(()=>{const h=f.h(),shell=h.modal.getComponent('GrowthDialogShell'),r=shell.panel.getComponent(f.cc.UITransform).getBoundingBoxToWorld(),v=f.cc.view.getVisibleSize();return {inside:r.x>=-1&&r.y>=-1&&r.x+r.width<=v.width+1&&r.y+r.height<=v.height+1,page:h.state.page};});assert.ok(fit.inside);assert.equal(fit.page,'camp');await shot(key+'-'+size.width+'x'+size.height);await tap('CloseModal');}checks.push(size.width+'×'+size.height+'：三种弹框完整可见、可关闭，图片与按钮保持正确比例');
  }
  await home();await tap('OrchardActivities');
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('MapFeaturesController')?.panel?.node.activeInHierarchy);
  checks.push('果园挑战入口仍可打开原丰收和每日挑战面板');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({scope:'Real Cocos Web build, isolated browser archive',checks,errors},null,2)+'\n');console.log(JSON.stringify({passed:checks.length,errors},null,2));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(await page.evaluate(()=>({state:f.h()?.state,modal:f.h()?.modal?.name,activity:f.h()?.activityPage})).catch(()=>null));throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
