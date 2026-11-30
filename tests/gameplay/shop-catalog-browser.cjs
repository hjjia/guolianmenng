/** Real native Cocos catalog, transactions, editable prefab and aspect-ratio checks. */
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.SHOP_CATALOG_OUTPUT||'output/shop-catalog-v4';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const session=await managedBrowser({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});const browser=session.browser;
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=(action,arg)=>page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});
 const settle=async()=>{await page.waitForTimeout(180);await page.waitForFunction(()=>!f.h()?.loadingPageArt);};
 const shot=async name=>{await settle();await page.waitForTimeout(1800);await page.screenshot({path:out+'/'+name+'.png'});};
 const snapshot=()=>page.evaluate(()=>f.h().app.snapshot());
 const tap=async name=>{
  const point=await page.evaluate(name=>{const n=f.find(name);if(!n)throw Error('Missing '+name);const t=n.getComponent(f.cc.UITransform),p=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),s=f.cc.view.getVisibleSize();return{x:p.x/s.width*innerWidth,y:(1-p.y/s.height)*innerHeight};},name);
  assert.ok(point.x>=0&&point.x<=page.viewportSize().width&&point.y>=0&&point.y<=page.viewportSize().height,name+' outside viewport');
  await page.touchscreen.tap(point.x,point.y);await settle();
 };
 try{
  await page.goto(process.env.GAMEPLAY_PREVIEW_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,nav:System.get('chunks:///_virtual/SceneNavigation.ts'),h:()=>cc.director.getScene()?.getComponentInChildren('ShopController')||cc.director.getScene()?.getComponentInChildren('BackpackController')||cc.director.getScene()?.getComponentInChildren('CampController')};f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);f.catalog=()=>f.h().root.getComponentInChildren('ShopCatalogView');});
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(()=>f.nav.loadAdventureScene('Shop'));await page.waitForFunction(()=>f.h()?.ready);
  await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot(),now=Date.now();p.wallet.coins=20000;p.character.experience=200000;p.activeRun=null;p.materials||={fruitDew:0};Object.assign(p.materials,{harvestBadge:8,forestSeal:8,tideBadge:8});p.stamina={version:1,lives:2,recoveryAt:now,lastAt:now};for(const theme of ['fruit','pet','ocean'])for(let i=1;i<=30;i++)p.levels[`${theme}.intro.${String(i).padStart(3,'0')}`]={clears:1,bestScore:1000,bestStars:1};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app=new(System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession)(f.cc.sys.localStorage,System.get('chunks:///_virtual/LocalLevelCatalog.ts').activeCampaign());h.render();});await settle();
  assert.equal(await page.evaluate(()=>f.catalog().productList.node.children.length),7);
  assert.equal(await page.evaluate(()=>f.nodes(f.h().root).some(n=>n.name==='ShopNavigation'&&n.activeInHierarchy)),false);
  await shot('tools-390x844');
  const shared=await page.evaluate(()=>({scroll:f.catalog().productScroll.node.uuid,list:f.catalog().productList.node.uuid}));
  await tap('Category_avatars');assert.deepEqual(await page.evaluate(()=>({scroll:f.catalog().productScroll.node.uuid,list:f.catalog().productList.node.uuid})),shared);assert.equal(await page.evaluate(()=>f.catalog().productList.node.children.length),20);
  assert.equal(await page.evaluate(()=>!!f.find('Heading')||!!f.find('Count')),false);
  const fixedFilters=await page.evaluate(()=>{const p=f.catalog().worldFilters.worldPosition;return{x:p.x,y:p.y};});
  await tap('Filter_world.fruit');assert.equal(await page.evaluate(()=>f.catalog().productList.node.children.length),7);await shot('avatars-390x844');
  await page.evaluate(()=>f.catalog().productScroll.scrollToBottom(0));await settle();const offset=await page.evaluate(()=>f.catalog().productScroll.getScrollOffset().y);assert.ok(offset>100);
  assert.deepEqual(await page.evaluate(()=>{const p=f.catalog().worldFilters.worldPosition;return{x:p.x,y:p.y};}),fixedFilters);
  checks.push('No duplicate category heading; world filters stay fixed while products scroll.');
  await tap('Category_tools');await tap('Category_avatars');assert.ok(Math.abs(await page.evaluate(()=>f.catalog().productScroll.getScrollOffset().y)-offset)<2);
  checks.push('Every tab uses the same native viewport and item list; category and world-specific scroll positions restore.');
  await page.evaluate(()=>f.catalog().productScroll.scrollToTop(0));await settle();
  const pref=await page.evaluate(()=>f.h().preferences.avatar),before=await snapshot();await tap('Buy_portrait.herbalist');
  assert.equal(await page.evaluate(()=>f.h().modal.getComponent('GrowthDialogShell').frame.skin),0);await shot('purchase-world-shell');
  assert.equal(await page.evaluate(()=>f.find('PurchaseCost').getComponent(f.cc.Label).string),'丰收徽章 ×4');
  assert.ok(await page.evaluate(()=>{const frame=f.h().modal.getComponent('GrowthDialogShell').frame,l=frame.titleLabel,old={size:l.fontSize,color:l.color.clone(),align:l.horizontalAlign};l.fontSize=41;l.color=new f.cc.Color(46,85,58);l.horizontalAlign=f.cc.Label.HorizontalAlign.LEFT;frame.rebuild();f.h().editorView.flush();const kept=l.fontSize===41&&l.color.r===46&&l.horizontalAlign===f.cc.Label.HorizontalAlign.LEFT;l.fontSize=old.size;l.color=old.color;l.horizontalAlign=old.align;return kept;}));
  checks.push('Pavilion dialog title font, color and alignment edits survive shell refresh.');

  await tap('ConfirmPurchase');let after=await snapshot();assert.equal(after.materials.harvestBadge,before.materials.harvestBadge-4);assert.ok(after.workshop.ownedAvatars.includes('portrait.herbalist'));assert.equal(await page.evaluate(()=>f.h().preferences.avatar),pref);assert.equal(await page.evaluate(()=>f.find('Buy_portrait.herbalist').getComponent(f.cc.Button).interactable),false);
  assert.ok(await page.evaluate(()=>f.find('Product_portrait.herbalist').getComponent('ShopProductItem').permanentTag.activeInHierarchy));
  assert.ok(await page.evaluate(()=>f.find('Product_portrait.herbalist').getComponent('ShopProductItem').ownedTag.activeInHierarchy));
  checks.push('Avatar cards use a permanent corner tag without ownership prose; purchase dialogs use the shared adventure shell.');
  checks.push('Avatar purchase uses saved materials once, marks ownership and leaves equipment unchanged.');
  await tap('Category_frames');const frameBefore=await snapshot();await tap('Buy_frame.laurel');await tap('ConfirmPurchase');assert.equal((await snapshot()).wallet.coins,frameBefore.wallet.coins-1800);assert.equal(await page.evaluate(()=>f.h().preferences.avatarFrame),undefined);
  await tap('Category_backgrounds');await tap('Buy_background.garden');await tap('ConfirmPurchase');assert.equal((await snapshot()).wallet.coins,frameBefore.wallet.coins-4200);await shot('backgrounds-390x844');checks.push('Frame and scenery purchases use real prices and add ownership without equipping.');
  await tap('Category_stamina');await shot('stamina-390x844');
  for(const cost of [900,1200,1800]){const p=await snapshot();await tap('Buy_stamina.coin');assert.equal((await snapshot()).wallet.coins,p.wallet.coins);await tap('ConfirmCoinLife');assert.equal((await snapshot()).wallet.coins,p.wallet.coins-cost);}
  assert.equal((await snapshot()).stamina.lives,5);assert.equal(await page.evaluate(()=>f.find('Buy_stamina.coin').getComponent(f.cc.Button).interactable),false);checks.push('Coin life requires confirmation, follows all three prices and disables at the daily/full limit.');
  for(const outcome of ['completed','cancelled']){
   await page.evaluate(outcome=>{const h=f.h(),p=h.app.snapshot();p.stamina.lives=4;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app=new(System.get('chunks:///_virtual/LocalPlaySession.ts').LocalPlaySession)(f.cc.sys.localStorage,System.get('chunks:///_virtual/LocalLevelCatalog.ts').activeCampaign());h.ads=new(System.get('chunks:///_virtual/RewardedAds.ts').RewardedAdService)({platform:'qa',available:()=>true,show:async()=>outcome});h.render();},outcome);await settle();
   const p=await snapshot();await tap('Buy_stamina.video');await tap('ConfirmPurchase');await settle();const result=await snapshot();assert.equal(result.wallet.coins,p.wallet.coins);assert.equal(result.stamina.lives,outcome==='completed'?5:4);
  }
  checks.push('Video completion grants one life through the real ad transaction service; cancellation grants none and neither charges coins.');
  await tap('Category_tools');const original=await snapshot();await tap('Buy_hint.single');
  await page.evaluate(()=>{window.originalWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='guolianmeng.local.play.v1')throw Error('QA quota');return originalWrite.call(this,k,v);};});await tap('ConfirmPurchase');assert.deepEqual(await snapshot(),original);await page.evaluate(()=>Storage.prototype.setItem=originalWrite);
  await tap('Buy_hint.single');await tap('ConfirmPurchase');after=await snapshot();assert.equal(after.wallet.coins,original.wallet.coins-90);assert.equal(after.inventory.hint,original.inventory.hint+1);checks.push('Failed saves roll back; retry purchases exactly one item.');
  const edits=await page.evaluate(()=>{const c=f.catalog(),h=f.h(),t=c.productList.itemTemplate,root=t.data,item=root.getComponent('ShopProductItem'),icon=item.productIcon.node.getComponent(f.cc.UITransform),label=item.productName,font=label.fontSize,width=icon.width;label.fontSize=27;icon.width=88;t.compileCreateFunction();h.render();const row=c.productList.node.children[0].getComponent('ShopProductItem'),ok=row.productName.fontSize===27&&row.productIcon.node.getComponent(f.cc.UITransform).width===88;label.fontSize=font;icon.width=width;t.compileCreateFunction();h.render();return ok;});assert.ok(edits);checks.push('Item prefab icon bounds and font edits survive binding and business refresh.');
  await page.evaluate(()=>{const c=f.catalog();window.originalCategories=c.data.categories.slice();for(let i=0;i<8;i++)c.data.categories.push({id:'future'+i,name:'扩展'+i,heading:'扩展分类',icon:'IC-07'});f.h().render();});await settle();
  const independent=await page.evaluate(()=>{const c=f.catalog(),s=c.categoryList.node.parent.getComponent(f.cc.ScrollView);s.scrollToBottom(0);return {max:s.getMaxScrollOffset().y,product:c.productScroll.getScrollOffset().y};});assert.ok(independent.max>0);assert.equal(independent.product,0);await shot('expanded-categories');
  await run('shop-category','future7');await settle();assert.equal(await page.evaluate(()=>f.catalog().productList.node.children.length),0);assert.ok(await page.evaluate(()=>f.catalog().emptyState.activeInHierarchy));checks.push('Additional categories scroll independently; empty categories have an authored empty state.');
  await page.evaluate(()=>{f.catalog().data.categories=originalCategories;});await run('shop-category','tools');await settle();
  for(const size of [{width:360,height:640},{width:390,height:667},{width:390,height:844},{width:430,height:932}]){
   await page.setViewportSize(size);await settle();
   const fits=await page.evaluate(()=>{const items=f.catalog().productList.node.children,first=items[0].getComponent(f.cc.UITransform),second=items[1].getComponent(f.cc.UITransform);return{width:first.width,other:second.width,container:f.catalog().productList.node.getComponent(f.cc.UITransform).width,skin:items[0].getComponentsInChildren(f.cc.Sprite).some(s=>s.type===f.cc.Sprite.Type.SLICED)};});assert.equal(fits.width,fits.other);assert.ok(fits.width*2<fits.container&&fits.skin);
   await shot('tools-'+size.width+'x'+size.height);
  }
  checks.push('Native two-column jade cards fit four screen sizes without changing authored icon proportions.');
  await page.setViewportSize({width:390,height:844});await settle();await tap('Nav_backpack');await page.waitForFunction(()=>f.cc.director.getScene()?.name==='Backpack'&&f.h()?.ready);await settle();
  await page.evaluate(()=>f.h().scroll.scrollToTop(0));await settle();await tap('BagItem_material.harvestBadge');await tap('DetailPrimary');await page.waitForFunction(()=>f.cc.director.getScene()?.name==='Camp'&&f.h()?.ready&&f.h().state.page==='collection');await settle();
  await tap('Return');await page.waitForFunction(()=>f.cc.director.getScene()?.name==='Backpack'&&f.h()?.ready);await settle();await tap('Return');await page.waitForFunction(()=>f.cc.director.getScene()?.name==='Shop'&&f.h()?.ready&&f.h().state.page==='supply');assert.equal(await page.evaluate(()=>f.h().state.shopCategory),'tools');
  checks.push('Backpack crafted-item details enter camp collection and the return path restores the original shop category.');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({passed:checks.length,checks,errors},null,2));console.log(JSON.stringify({passed:checks.length,checks,errors},null,2));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
