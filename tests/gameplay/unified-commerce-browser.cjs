/** Real native controls, isolated archives, all retained categories and mobile safe areas. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {wechatWebHost}=require('./helpers/wechat-web-host.cjs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {CAMP_GARDEN_CATALOG_VERSION}=require('../../temp/gameplay-tests/gameplay/application/CampGardenCatalog.js');
const out=process.env.UNIFIED_COMMERCE_OUTPUT||'output/unified-ui-2026-11-30/commerce-web';
function fixture(){
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 let now=Date.now()-14*86400_000,app=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now),profile=app.snapshot();
 profile.wallet.coins=500000;profile.character.experience=200000;profile.inventory.hint=999999;profile.activeRun=null;
 for(const theme of ['fruit','pet','ocean'])for(let i=1;i<=30;i++)profile.levels[theme+'.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:2};
 profile.campHome={version:1,revision:4,baselineClears:1,invited:true,houseLevel:3};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(profile));app=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now);
 const command=input=>assert.equal(app.campGardenCommand({...input,revision:app.campGardenStatus().revision}),true,JSON.stringify(input));
 command({type:'claimSeeds'});
 for(const id of ['welcome','mixed','daylight','frost']){
  const order=app.campGardenStatus().orders.find(o=>o.id===id);assert.ok(order?.unlocked,id);
  for(const required of order.required)while(app.campGardenStatus().crops.find(c=>c.id===required.cropId).flowers<required.need){
   const cropId=required.cropId,crop=app.campGardenStatus().crops.find(c=>c.id===cropId);
   if(!crop.seeds){const product=app.campGardenStatus().products.find(p=>p.id==='garden.seed.'+cropId);command({type:'buy',productId:product.id,catalogVersion:CAMP_GARDEN_CATALOG_VERSION,coins:product.coins});}
   command({type:'plant',plot:0,cropId});command({type:'water',plot:0});now+=app.campGardenStatus().plots[0].remainingMs+1;command({type:'harvest',plot:0});
  }
  command({type:'deliver',orderId:id});
 }
 for(const product of app.campGardenStatus().products)command({type:'buy',productId:product.id,catalogVersion:CAMP_GARDEN_CATALOG_VERSION,coins:product.coins});
 return JSON.stringify(app.snapshot());
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});const host=process.env.COCOS_WECHAT_EXPORT?await wechatWebHost(process.env.COCOS_WECHAT_EXPORT):null;
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true}),errors=[],checks=[];page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.message));page.on('console',message=>{if(['error','warning'].includes(message.type()))console.error(message.text());});
 await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
 const ready=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);await page.waitForTimeout(200);};
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await ready();};
 const raw=()=>page.evaluate(key=>f.cc.sys.localStorage.getItem(key),LOCAL_PLAY_SAVE_KEY);
 const tap=async name=>{
  await page.evaluate(name=>{const node=f.find(name);if(!node)throw Error('Missing '+name);let parent=node.parent;while(parent){const scroll=parent.getComponent(f.cc.ScrollView);if(scroll){const viewport=parent.getComponent(f.cc.UITransform),box=node.getComponent(f.cc.UITransform),world=box.convertToWorldSpaceAR(new f.cc.Vec3((.5-box.anchorX)*box.width,(.5-box.anchorY)*box.height)),local=viewport.convertToNodeSpaceAR(world),offset=scroll.getScrollOffset(),max=scroll.getMaxScrollOffset();scroll.stopAutoScroll();scroll.scrollToOffset(new f.cc.Vec2(scroll.horizontal?Math.max(0,Math.min(max.x,-offset.x+local.x-viewport.width/2)):0,scroll.vertical?Math.max(0,Math.min(max.y,offset.y-local.y-viewport.height/2)):0),0);break;}parent=parent.parent;}},name);
  await page.waitForTimeout(150);
  const point=await page.evaluate(name=>{const node=f.find(name),box=node.getComponent(f.cc.UITransform),world=box.convertToWorldSpaceAR(new f.cc.Vec3((.5-box.anchorX)*box.width,(.5-box.anchorY)*box.height)),size=f.cc.view.getVisibleSize(),rect=document.querySelector('canvas').getBoundingClientRect();return{x:rect.left+world.x/size.width*rect.width,y:rect.top+(1-world.y/size.height)*rect.height};},name);
  assert.ok(point.x>=0&&point.x<=page.viewportSize().width&&point.y>=0&&point.y<=page.viewportSize().height,name+' must be tappable');
  await page.touchscreen.tap(point.x,point.y);await ready();
 };
 try{
  await page.goto(host?.url||process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:18841/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,safeArea:cc.sys.getSafeAreaRect,nodes:n=>[n,...n.children.flatMap(c=>f.nodes(c))]};f.get=name=>cc.director.getScene()?.getComponentInChildren(name);f.h=()=>f.get('ShopController')||f.get('BackpackController')||f.get('CampController');f.find=name=>f.nodes(cc.director.getScene()).find(n=>n.name===name&&n.activeInHierarchy);});
  await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);const saved=fixture();
  await page.evaluate(({saved,key})=>{f.cc.sys.localStorage.setItem(key,saved);f.get('LaunchScreen').begin();},{saved,key:LOCAL_PLAY_SAVE_KEY});
  await page.waitForFunction(()=>f.get('MapFeaturesController')?.side&&!f.get('MapFeaturesController').busy);await page.evaluate(()=>f.get('MapFeaturesController').open('shop'));await ready();
  for(const category of ['tools','planting','stamina','avatars','frames','backgrounds']){await tap('Category_'+category);assert.equal(await page.evaluate(()=>f.h().state.shopCategory),category);assert.equal(await raw(),saved);await page.screenshot({path:out+'/shop-'+category+'.png'});}
  checks.push('All six native shop tabs are reachable; browsing every category leaves the complete archive unchanged.');
  const authored=await page.evaluate(()=>{
   const header=f.get('SharedPageHeaderView'),title=header.title,before={size:title.fontSize,x:title.node.position.x,y:title.node.position.y};
   title.fontSize+=2;title.node.setPosition(before.x+3,before.y);return before;
  });
  await act('shop-category','tools');await act('shop-category','planting');
  assert.deepEqual(await page.evaluate(()=>{const l=f.get('SharedPageHeaderView').title;return{size:l.fontSize,x:l.node.position.x,y:l.node.position.y};}),{size:authored.size+2,x:authored.x+3,y:authored.y});
  await page.evaluate(before=>{const l=f.get('SharedPageHeaderView').title;l.fontSize=before.size;l.node.setPosition(before.x,before.y);},authored);
  checks.push('The inherited common header retains authored typography and position across category refreshes.');
  for(const capsule of [false,true])for(const size of [{width:360,height:640},{width:414,height:736},{width:390,height:844}]){
   await page.setViewportSize(size);await page.evaluate(capsule=>{globalThis.wx=capsule?{getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight}),getMenuButtonBoundingClientRect:()=>({bottom:76,height:32})}:undefined;f.cc.sys.getSafeAreaRect=capsule?()=>{const size=f.cc.view.getVisibleSize(),bottom=34*size.height/innerHeight;return new f.cc.Rect(0,bottom,size.width,size.height-bottom);}:f.safeArea;f.h().editorView.fit();f.h().editorView.flush();},capsule);
   for(const category of ['tools','planting','stamina']){
    await tap('Category_'+category);await page.evaluate(()=>f.find('ProductScroll').getComponent(f.cc.ScrollView).scrollToTop(0));await page.waitForTimeout(150);
    const layout=await page.evaluate(()=>{
     const box=n=>{const t=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>t.convertToWorldSpaceAR(new f.cc.Vec3((x-t.anchorX)*t.width,(y-t.anchorY)*t.height)));return{left:p[0].x,bottom:p[0].y,right:p[1].x,top:p[1].y};};
     const products=f.find('Products').children.filter(n=>n.activeInHierarchy).map(box),viewport=box(f.find('ProductScroll')),header=f.get('SharedPageHeaderView');
     const controls=[header.returnButton.node,header.title.node,header.staminaButton.node,header.coins.node,f.find('CategoryScroll'),f.find('GlobalNavigation')].map(box);
     const illustrations=['GardenBackdrop','ShopHero','FooterLeaves','FooterFlowers'].map(name=>{const image=f.find(name).getComponent('GrowthImageSlot').artwork,t=image.node.getComponent(f.cc.UITransform),source=image.spriteFrame.originalSize;return{ratio:t.width/t.height,source:source.width/source.height,x:image.node.worldScale.x,y:image.node.worldScale.y};});
     return{products,viewport,controls,illustrations,cabinet:box(f.find('CatalogPaper')),size:f.cc.view.getVisibleSize()};
    });
    assert.ok(layout.controls.every(b=>b.left>=-1&&b.right<=layout.size.width+1&&b.bottom>=-1&&b.top<=layout.size.height+1),JSON.stringify({size,capsule,category,layout}));
    assert.ok(layout.products.slice(0,2).every(b=>b.top<=layout.viewport.top+1&&b.bottom>=layout.viewport.bottom-1),'The first product row must be complete: '+JSON.stringify({size,capsule,category,layout}));
    assert.ok(layout.products.every(b=>b.left>=layout.viewport.left-1&&b.right<=layout.viewport.right+1),'Products must fit both columns.');
    assert.ok(layout.viewport.left-layout.cabinet.left>=45&&layout.cabinet.right-layout.viewport.right>=45&&layout.viewport.bottom-layout.cabinet.bottom>=60,'The complete viewport must remain inside the cabinet posts and above its bottom rail.');
    assert.ok(layout.illustrations.every(i=>Math.abs(i.ratio-i.source)<.001&&Math.abs(i.x-i.y)<.001),'Scene and complete counter art must retain their intrinsic proportions.');
    if(!capsule&&size.width===414&&category==='planting')assert.ok(layout.products.slice(0,6).every(b=>b.bottom>=layout.viewport.bottom-1),'The standard short screen should show three complete seed rows.');
    assert.equal(await raw(),saved);await page.screenshot({path:out+'/shop-'+category+'-'+size.width+'x'+size.height+(capsule?'-wechat':'')+'.png'});
    await page.evaluate(()=>{const s=f.find('ProductScroll').getComponent(f.cc.ScrollView);if(s.getMaxScrollOffset().y>0)s.scrollToBottom(0);else s.scrollToTop(0);});await page.waitForTimeout(150);
    const end=await page.evaluate(()=>{
     const box=n=>{const t=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>t.convertToWorldSpaceAR(new f.cc.Vec3((x-t.anchorX)*t.width,(y-t.anchorY)*t.height)));return{bottom:p[0].y,top:p[1].y};};
     const products=f.find('Products').children.filter(n=>n.activeInHierarchy),scroll=f.find('ProductScroll').getComponent(f.cc.ScrollView);
     return{viewport:box(scroll.node),last:box(products[products.length-1]),offset:scroll.getScrollOffset().y,maximum:Math.max(0,scroll.getMaxScrollOffset().y)};
    });
    assert.ok(end.last.bottom>=end.viewport.bottom-1&&end.last.top<=end.viewport.top+1,'The last product must scroll fully into the viewport: '+JSON.stringify({size,capsule,category,end}));
    assert.ok(Math.abs(end.offset-end.maximum)<1,'The bottom endpoint must match the current content and viewport heights: '+JSON.stringify({size,capsule,category,end}));
    if(category==='tools'&&size.width===414&&!capsule)await page.screenshot({path:out+'/shop-tools-bottom.png'});
   }
  }
  checks.push('Tools, seeds and stamina retain complete first rows, two columns, proportionate scenery and safe controls at three sizes with capsule insets; the standard short screen fits three seed rows.');
  await page.evaluate(()=>{globalThis.wx=undefined;f.cc.sys.getSafeAreaRect=f.safeArea;});await page.setViewportSize({width:390,height:844});
  await act('shop-category','tools');
  const linkedHeight=await page.evaluate(()=>{
   const cabinet=f.find('CatalogPaper').getComponent(f.cc.Widget),viewport=f.find('ProductScroll').getComponent(f.cc.UITransform),before=viewport.height,bottom=cabinet.bottom;
   cabinet.bottom=bottom-20;f.h().editorView.flush();const expanded=viewport.height;cabinet.bottom=bottom;f.h().editorView.flush();return{before,expanded,restored:viewport.height};
  });
  assert.ok(Math.abs(linkedHeight.expanded-linkedHeight.before-20)<.1,JSON.stringify(linkedHeight));assert.ok(Math.abs(linkedHeight.restored-linkedHeight.before)<.1);
  await act('shop-category','stamina');await page.evaluate(()=>f.h().state.scrolls['shop:tools:all']=100000);await act('shop-category','tools');
  const restored=await page.evaluate(()=>{const s=f.find('ProductScroll').getComponent(f.cc.ScrollView);return{offset:s.getScrollOffset().y,maximum:s.getMaxScrollOffset().y,saved:f.h().state.scrolls['shop:tools:all']};});
  assert.ok(restored.maximum>0&&Math.abs(restored.offset-restored.maximum)<1&&Math.abs(restored.saved-restored.maximum)<1,JSON.stringify(restored));assert.equal(await raw(),saved);
  checks.push('The viewport follows native cabinet-height edits; every last row is reachable and obsolete saved offsets clamp to the current scroll range without changing player data.');
  await tap('Category_tools');const toolsBefore=JSON.parse(await raw());
  await tap('Product_hint.single');await page.waitForFunction(()=>!!f.find('PurchaseMore'));assert.equal(await raw(),JSON.stringify(toolsBefore));
  const underlyingOffset=await page.evaluate(()=>f.find('ProductScroll').getComponent(f.cc.ScrollView).getScrollOffset().y);
  await tap('PurchaseMore');await tap('PurchaseMore');
  assert.equal(await page.evaluate(()=>f.find('PurchaseCount').getComponent(f.cc.Label).string),'3');
  assert.equal(await page.evaluate(()=>f.find('QuotedTotal').getComponent(f.cc.Label).string),'270金币');
  const centered=async()=>{
   await page.waitForTimeout(120);
   const result=await page.evaluate(()=>{
    const rect=n=>{const t=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>t.convertToWorldSpaceAR(new f.cc.Vec3((x-t.anchorX)*t.width,(y-t.anchorY)*t.height)));return{x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2,left:p[0].x,right:p[1].x};};
    const frame=f.h().modal.getComponent('GrowthDialogShell').frame,title=frame.titleLabel;
    return{summary:rect(f.find('TotalSummary')),body:rect(f.find('PurchasePricing')),value:rect(f.find('TotalValue')),pill:rect(f.find('TotalPricePill')),title:rect(title.node),plaque:rect(frame.titleArea),horizontal:title.horizontalAlign,vertical:title.verticalAlign,font:f.find('PurchaseItems').getComponent(f.cc.Label).fontSize};
   });
   assert.ok(Math.abs(result.summary.x-result.body.x)<1&&Math.abs(result.value.x-result.pill.x)<1,JSON.stringify(result));
   assert.ok(result.value.left>=result.pill.left-1&&result.value.right<=result.pill.right+1,JSON.stringify(result));
   assert.ok(Math.abs(result.title.x-result.plaque.x)<1&&Math.abs(result.title.y-result.plaque.y)<1,JSON.stringify(result));
   assert.equal(result.horizontal,1);assert.equal(result.vertical,1);assert.equal(result.font,40);
  };
  await centered();
  const authoredQuantity=await page.evaluate(()=>{const l=f.find('PurchaseCount').getComponent(f.cc.Label),before={font:l.fontSize,x:l.node.position.x,y:l.node.position.y};l.fontSize+=2;l.node.setPosition(before.x+3,before.y);return before;});
  await tap('PurchaseLess');await tap('PurchaseMore');
  assert.deepEqual(await page.evaluate(()=>{const l=f.find('PurchaseCount').getComponent(f.cc.Label);return{font:l.fontSize,x:l.node.position.x,y:l.node.position.y};}),{font:authoredQuantity.font+2,x:authoredQuantity.x+3,y:authoredQuantity.y});
  await page.evaluate(b=>{const l=f.find('PurchaseCount').getComponent(f.cc.Label);l.fontSize=b.font;l.node.setPosition(b.x,b.y);},authoredQuantity);
  await page.screenshot({path:out+'/purchase-tools-multiple.png'});
  await page.evaluate(()=>{for(let i=0;i<96;i++)f.find('PurchaseMore').emit(f.cc.Button.EventType.CLICK);});await centered();
  assert.equal(await page.evaluate(()=>f.find('PurchaseCount').getComponent(f.cc.Label).string),'99');assert.equal(await raw(),JSON.stringify(toolsBefore));
  await page.evaluate(()=>{for(let i=0;i<96;i++)f.find('PurchaseLess').emit(f.cc.Button.EventType.CLICK);});await centered();
  checks.push('The native title is centered and the coin-and-amount group stays centered for three and 99 items; changing quantities never spends assets.');
  await page.setViewportSize({width:360,height:640});await page.evaluate(()=>{globalThis.wx={getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight}),getMenuButtonBoundingClientRect:()=>({bottom:76,height:32})};f.cc.sys.getSafeAreaRect=()=>{const s=f.cc.view.getVisibleSize(),b=34*s.height/innerHeight;return new f.cc.Rect(0,b,s.width,s.height-b);};f.h().editorView.fit();f.h().editorView.flush();f.h().modal.getComponent('GrowthDialogShell').refresh();});await page.waitForTimeout(200);
  assert.ok(await page.evaluate(()=>{const size=f.cc.view.getVisibleSize();return ['PurchaseLess','PurchaseMore','ConfirmPurchase','CancelPurchase','PurchaseItems','QuotedTotal'].every(name=>{const n=f.find(name),t=n.getComponent(f.cc.UITransform),p=[[0,0],[1,1]].map(([x,y])=>t.convertToWorldSpaceAR(new f.cc.Vec3((x-t.anchorX)*t.width,(y-t.anchorY)*t.height)));return p[0].x>=0&&p[0].y>=0&&p[1].x<=size.width&&p[1].y<=size.height;});}),'The short safe-area purchase dialog must keep its quantity and confirmation controls on screen.');
  assert.equal(await page.evaluate(()=>f.find('PurchaseCount').getComponent(f.cc.Label).string),'3');await page.screenshot({path:out+'/purchase-360x640-wechat.png'});
  await page.evaluate(()=>{globalThis.wx=undefined;f.cc.sys.getSafeAreaRect=f.safeArea;});await page.setViewportSize({width:390,height:844});await tap('CancelPurchase');assert.equal(await raw(),JSON.stringify(toolsBefore));
  assert.ok(Math.abs((await page.evaluate(()=>f.find('ProductScroll').getComponent(f.cc.ScrollView).getScrollOffset().y))-underlyingOffset)<.1,'Closing confirmation returns to the same product-list position.');
  await tap('Product_hint.single');assert.equal(await page.evaluate(()=>f.find('PurchaseCount').getComponent(f.cc.Label).string),'1');await tap('PurchaseMore');await tap('PurchaseMore');await tap('ConfirmPurchase');
  const toolsAfter=JSON.parse(await raw());assert.equal(toolsAfter.wallet.coins,toolsBefore.wallet.coins-270);assert.equal(toolsAfter.inventory.hint,toolsBefore.inventory.hint+3);assert.equal(toolsAfter.features.purchaseSequence,toolsBefore.features.purchaseSequence+1);
  checks.push('Tapping the complete tool card opens the authored confirmation; quantity changes preserve native author edits, cancellation spends nothing, and confirming three tools creates one 270-coin purchase.');
  await act('shop-category','planting');
  const before=JSON.parse(await raw());await tap('Buy_garden.seed.daisy');await page.waitForFunction(()=>!!f.find('ConfirmPurchase'));assert.equal(await raw(),JSON.stringify(before));
  await tap('CancelPurchase');assert.equal(await raw(),JSON.stringify(before));assert.equal(await page.evaluate(()=>!!f.h().modal),false);
  await tap('Buy_garden.seed.daisy');await page.waitForFunction(()=>!!f.find('CloseModal'));await tap('CloseModal');assert.equal(await raw(),JSON.stringify(before));
  await tap('Buy_garden.seed.daisy');await page.waitForFunction(()=>!!f.find('ConfirmPurchase'));
  await page.screenshot({path:out+'/purchase-confirmation.png'});await tap('ConfirmPurchase');const after=JSON.parse(await raw());assert.equal(after.wallet.coins,before.wallet.coins-60);assert.equal(after.campGarden.stocks.daisy.seeds,before.campGarden.stocks.daisy.seeds+3);
  checks.push('Native purchase confirmation spends the existing 60-coin price and grants one three-seed pack exactly once.');
  const bulkSeedBefore=JSON.parse(await raw());await page.waitForTimeout(2200);await tap('Buy_garden.seed.daisy');await tap('PurchaseMore');await tap('PurchaseMore');assert.equal(await page.evaluate(()=>f.find('QuotedTotal').getComponent(f.cc.Label).string),'180金币');
  await page.screenshot({path:out+'/purchase-seeds-multiple.png'});await tap('ConfirmPurchase');const bulkSeedAfter=JSON.parse(await raw());assert.equal(bulkSeedAfter.wallet.coins,bulkSeedBefore.wallet.coins-180);assert.equal(bulkSeedAfter.campGarden.stocks.daisy.seeds,bulkSeedBefore.campGarden.stocks.daisy.seeds+9);assert.equal(bulkSeedAfter.campGarden.revision,bulkSeedBefore.campGarden.revision+1);
  checks.push('Three seed packs show nine seeds and the original per-pack unit price, debit 180 coins and advance one garden revision.');
  await act('nav','backpack');assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'Backpack');const beforeBrowse=await raw();
  for(const category of ['all','tools','materials','cosmetics','special']){await tap('BagTab_'+category);assert.equal(await page.evaluate(()=>f.h().state.bagTab),category);assert.equal(await raw(),beforeBrowse);await page.screenshot({path:out+'/backpack-'+category+'.png'});}
  checks.push('All original inventory filters, collection categories and large quantities remain available without spending assets.');
  for(const capsule of [false,true])for(const size of [{width:360,height:640},{width:390,height:844},{width:430,height:932}]){
   await page.setViewportSize(size);await page.evaluate(capsule=>{globalThis.wx=capsule?{getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight}),getMenuButtonBoundingClientRect:()=>({bottom:76,height:32})}:undefined;f.cc.sys.getSafeAreaRect=capsule?()=>{const size=f.cc.view.getVisibleSize(),bottom=34*size.height/innerHeight;return new f.cc.Rect(0,bottom,size.width,size.height-bottom);}:f.safeArea;f.h().editorView.fit();f.h().editorView.flush();},capsule);
   await act('bag-tab','all');await page.screenshot({path:out+'/backpack-'+size.width+'x'+size.height+(capsule?'-wechat':'')+'.png'});
   const layout=await page.evaluate(()=>{const boxes=['Header','BagCategoryScroll','InventoryArea','CommerceScroll','GlobalNavigation'].map(name=>{const n=f.find(name),b=n.getComponent(f.cc.UITransform),corners=[[0,0],[1,1]].map(([x,y])=>b.convertToWorldSpaceAR(new f.cc.Vec3((x-b.anchorX)*b.width,(y-b.anchorY)*b.height)));return{name,xMin:corners[0].x,xMax:corners[1].x,yMin:corners[0].y,yMax:corners[1].y};}),size=f.cc.view.getVisibleSize();return{boxes,size};});
   assert.ok(layout.boxes.every(b=>b.xMin>=-1&&b.xMax<=layout.size.width+1&&b.yMin>=-1&&b.yMax<=layout.size.height+1),JSON.stringify(layout));assert.equal(await raw(),beforeBrowse);
  }
  checks.push('Three viewport sizes with capsule and gesture insets retain visible controls and an unchanged player archive.');
  await act('nav','supply');await act('shop-category','planting');
  await page.evaluate(()=>{globalThis.wx=undefined;f.cc.sys.getSafeAreaRect=f.safeArea;});await page.setViewportSize({width:414,height:736});await tap('Category_planting');
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},fresh=new LocalPlaySession(storage,LOCAL_CAMPAIGN),profile=fresh.snapshot(),now=Date.now();
  profile.wallet.coins=2580;profile.stamina={version:1,lives:3,recoveryAt:now,lastAt:now};const partial=JSON.stringify(profile);
  await page.evaluate(({key,saved})=>{f.cc.sys.localStorage.setItem(key,saved);const Session=System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession,catalog=System.get('chunks:///_virtual/LocalLevelCatalog.ts');f.h().app=Session.browse(f.cc.sys.localStorage,catalog.activeCampaign());f.h().render();},{key:LOCAL_PLAY_SAVE_KEY,saved:partial});await ready();
  assert.ok(await page.evaluate(()=>f.find('Products').getComponentsInChildren('ShopProductItem').some(p=>p.stateCaption?.node.active&&p.stateCaption.string==='解锁条件'&&!p.price.node.active&&!p.currencyIcon.node.active)),'Locked products use the full native state caption without a coin or numeric price.');
  await page.screenshot({path:out+'/shop-planting-locked.png'});await act('shop-category','stamina');
  const tick=await page.evaluate(()=>{const shared=f.get('SharedPageHeaderView');shared.staminaCount.string='pending';f.h().tick();return{count:shared.staminaCount.string,coin:f.find('Products').getComponentsInChildren('ShopProductItem').find(p=>p.node.name==='Product_stamina.coin').price.string};});assert.equal(tick.count,'3/5');assert.ok(Number(tick.coin)>0);
  assert.equal(await raw(),partial);await page.screenshot({path:out+'/shop-stamina-partial.png'});
  checks.push('Locked products keep a distinct full-width condition caption; partial stamina shows the real price and the shared header refreshes on the existing recovery tick without modifying the archive.');
  const rich=JSON.parse(saved);rich.wallet.coins=2580;rich.stamina={version:1,lives:3,recoveryAt:Date.now(),lastAt:Date.now()};const reviewSaved=JSON.stringify(rich);
  await page.evaluate(({key,saved})=>{f.cc.sys.localStorage.setItem(key,saved);const Session=System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession,catalog=System.get('chunks:///_virtual/LocalLevelCatalog.ts');f.h().app=Session.browse(f.cc.sys.localStorage,catalog.activeCampaign());f.h().render();},{key:LOCAL_PLAY_SAVE_KEY,saved:reviewSaved});await ready();
  for(const category of ['tools','planting','stamina']){await tap('Category_'+category);await page.evaluate(()=>f.find('ProductScroll').getComponent(f.cc.ScrollView).scrollToTop(0));await page.waitForTimeout(150);await page.screenshot({path:out+'/review-'+category+'.png'});assert.equal(await raw(),reviewSaved);}
  await tap('Stamina');await page.waitForFunction(()=>!!f.find('StaminaCoin'));await page.screenshot({path:out+'/stamina-dialog.png'});await tap('CloseModal');assert.equal(await raw(),reviewSaved);
  const price=Number(await page.evaluate(()=>f.find('Products').getComponentsInChildren('ShopProductItem').find(p=>p.node.name==='Product_stamina.coin').price.string));
  await tap('Buy_stamina.coin');await page.waitForFunction(()=>!!f.find('ConfirmCoinLife'));assert.equal(await raw(),reviewSaved);await tap('CancelCoinLife');assert.equal(await raw(),reviewSaved);
  await tap('Buy_stamina.coin');await page.waitForFunction(()=>!!f.find('ConfirmCoinLife'));await tap('ConfirmCoinLife');const recovered=JSON.parse(await raw());assert.equal(recovered.wallet.coins,rich.wallet.coins-price);assert.equal(recovered.stamina.lives,4);
  checks.push('The stamina card keeps the real quoted price, cancellation preserves the archive, and confirmed purchase spends that price once and restores exactly one life.');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors,realWechatDeviceVerified:false},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
 }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}finally{await session.close();await host?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
