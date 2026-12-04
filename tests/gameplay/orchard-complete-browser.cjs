const {managedBrowser}=require('./helpers/managed-browser.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {gesture}=require('./browser-helpers.cjs'),{growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
const out='temp/gameplay-checks/orchard-complete/';fs.mkdirSync(out,{recursive:true});
const url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/';
(async()=>{
 const session=await managedBrowser({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']}),browser=session.browser;
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true}),page=await context.newPage(),errors=[],notices=[];
 page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('Ignored attempt to cancel a touchstart event with cancelable=false'))errors.push(m.text());else if(m.type()==='warning'){if(m.text().startsWith('internal error:'))errors.push(m.text());else notices.push(m.text());}});
 const install=()=>page.evaluate(async src=>{const cc=await System.import('cc');window.f={cc,best:eval('('+src+')'),scene:()=>cc.director.getScene(),
  b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),
  features:()=>cc.director.getScene()?.getComponentInChildren('MapFeaturesController'),bag:()=>cc.director.getScene()?.getComponentInChildren('BackpackController'),shop:()=>cc.director.getScene()?.getComponentInChildren('ShopController')};
 },growthConnection.toString());
 const ready=(kind)=>page.waitForFunction(kind=>kind==='launch'?f.scene()?.getComponentInChildren('LaunchScreen')?.ready:kind==='map'?f.m()?.ready&&!f.m().busy:kind==='garden'?f.g()?.model&&!f.g().busy:kind==='bag'?f.bag()?.ready&&!f.bag().busy:kind==='shop'?f.shop()?.ready&&!f.shop().busy:!!f.b()?.board&&!f.b().busy,kind);
 const battle=kind=>page.waitForFunction(kind=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind===kind&&(!f.b().dialogs.panel||Math.abs(f.b().dialogs.panel.scale.x-1)<.003),kind);
 const tap=async name=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const p=await page.evaluate(name=>{
  const aliases={Camp:f.features()?.side.campButton?.node,Backpack:f.features()?.side.backpackButton?.node,Orchard:f.features()?.side.orchardButton?.node};
  const find=n=>{if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}return null;};
  const n=aliases[name]||f.b()?.dialogs?.actionNode?.(name)||f.features()?.panel?.part(name)||f.shop()?.popup?.part(name)||find(f.scene());if(!n?.activeInHierarchy)throw Error('Missing visible UI '+name);
  const at=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+at.x/s.width*r.width,y:r.y+(1-at.y/s.height)*r.height};
 },name);await page.touchscreen.tap(p.x,p.y);};
 const profile=()=>page.evaluate(()=>(f.b()||f.bag()||f.shop()||f.g()||f.m()).app.snapshot());
 const receipt=async(title,count)=>{
  await page.waitForFunction(title=>f.shop().popup?.dialogFrame.titleLabel.string===title&&!f.shop().busy,title);
  assert.equal(await page.evaluate(()=>f.shop().popup.fields.find(l=>l.node.name==='RewardCount0').string),'×'+count);
  const p=await profile();await page.screenshot({path:out+`receipt-${title}-${count}.png`});await tap('Close');
  await page.waitForFunction(()=>!f.shop().popup&&!f.shop().busy);assert.deepEqual(await profile(),p);
 };

 const raw=()=>page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
 const begin=async()=>{await ready('launch');await page.evaluate(()=>f.scene().getComponentInChildren('LaunchScreen').begin());};
 const panel=()=>page.waitForFunction(()=>f.features()?.panelId==='orchard'&&!f.features().busy&&f.features().panel?.node.activeInHierarchy);
 const orchard=async()=>{await tap('Camp');await tap('Orchard');await panel();};
 const fields=(owner,name)=>page.evaluate(({owner,name})=>{const v=owner==='panel'?f.features().panel:owner==='popup'?f.shop().popup:owner==='bag'?f.bag().view:f.shop().view;return v.fields.find(l=>l.node.name===name)?.string;},{owner,name});
 try{
  await page.goto(url,{waitUntil:'networkidle'});await install();await ready('launch');
  await page.evaluate(()=>{const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
   const app=new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN),p=app.snapshot();for(let n=1;n<=70;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestStars:2,bestScore:3000};
   p.fruitCampaign={version:1,learned:7,recipes:{}};p.wallet.coins=333;p.materials={fruitDew:200};p.character.experience=120;f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
   app.start('fruit.intro.071');app.submit(app.hint());const prefs=JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1')||'{}');prefs.location='map';f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify(prefs));
  });await begin();await ready('map');const main=(await profile()).activeRun;assert.equal(main.board.status,'ready');
  await orchard();assert.equal(await fields('panel','ClaimDewText'),'领取果露 ×3');await tap('ClaimDew');assert.equal((await profile()).materials.fruitDew,203);
  for(const size of [{width:390,height:844},{width:360,height:640},{width:768,height:1024}]){
   await page.setViewportSize(size);await page.waitForTimeout(160);const bounds=await page.evaluate(()=>{const v=f.features().panel,names=['HarvestStart','DailyStart','ExchangeMaterials','Continue'],s=f.cc.view.getVisibleSize();return names.map(name=>{const n=v.part(name),b=n.getComponent(f.cc.UITransform),p=b.convertToWorldSpaceAR(new f.cc.Vec3());return{name,x:p.x,y:p.y,w:b.width*n.worldScale.x,h:b.height*n.worldScale.y,width:s.width,height:s.height};});});
   for(const b of bounds)assert.ok(b.x-b.w/2>=0&&b.x+b.w/2<=b.width&&b.y-b.h/2>=0&&b.y+b.h/2<=b.height,JSON.stringify(b));
   await page.screenshot({path:out+`orchard-${size.width}x${size.height}.png`});
  }
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);await tap('Continue');await tap('Backpack');await ready('bag');await tap('Tab_materials');
  assert.equal(await fields('bag','DetailName'),'果露');await tap('DetailAction');await ready('shop');assert.equal(await page.evaluate(()=>f.shop().category),'materials');
  await page.screenshot({path:out+'material-shop.png'});await tap('CraftFive');await page.waitForFunction(()=>f.shop()?.popup?.node.activeInHierarchy&&!f.shop().busy);
  assert.equal(await page.evaluate(()=>f.shop().popup.images.find(s=>s.node.name==='PriceCoin').spriteFrame.uuid===f.shop().materialArt.fruitDew.uuid),true);
  const beforeBuy=await profile();await page.evaluate(()=>{f.shop().original=f.shop().app.repository.storage;f.shop().app.repository.storage={getItem:k=>f.shop().original.getItem(k),setItem:()=>{throw Error('test quota');}};});
  await tap('Confirm');await page.waitForTimeout(100);assert.deepEqual(await profile(),beforeBuy);assert.match(await fields('popup','Note'),/未保存/);
  await page.evaluate(()=>f.shop().app.repository.storage=f.shop().original);await tap('Confirm');await receipt('合成成功',5);
  assert.equal((await profile()).materials.fruitDew,53);assert.equal((await profile()).materials.harvestBadge,5);assert.deepEqual((await profile()).inventory,beforeBuy.inventory);
  await tap('CraftOne');await page.waitForFunction(()=>!!f.shop()?.popup&&!f.shop().busy);await tap('Confirm');await receipt('合成成功',1);
  await tap('Offer_fruit.orchard-guardian-boy');await page.waitForFunction(()=>!!f.shop()?.popup&&!f.shop().busy);
  assert.equal(await page.evaluate(()=>f.shop().popup.images.find(s=>s.node.name==='PriceCoin').spriteFrame.uuid===f.shop().materialArt.harvestBadge.uuid),true);
  await tap('Confirm');await receipt('兑换成功',1);
  const bought=await profile();assert.equal(bought.materials.fruitDew,23);assert.equal(bought.materials.harvestBadge,0);assert.deepEqual(bought.workshop.ownedAvatars,['orchard-guardian-boy']);assert.deepEqual(bought.inventory,beforeBuy.inventory);
  await tap('Offer_fruit.orchard-guardian-boy');assert.equal(await page.evaluate(()=>f.shop().popup),null);
  for(const size of [{width:390,height:844},{width:360,height:640},{width:768,height:1024}]){
   await page.setViewportSize(size);await page.waitForTimeout(180);
   const layout=await page.evaluate(()=>{const s=f.shop(),c=f.cc,owned=s.view.part('Products').getChildByName('Offer_fruit.orchard-guardian-boy').getComponent('FeaturePanelView'),tab=s.view.part('TabMaterials'),face=tab.getChildByName('MaterialsSelected'),box=face.getComponent(c.UITransform);return{ownedTextX:owned.part('PriceRow').position.x,ownedPlateX:owned.part('PriceFaceRow').position.x,scaleX:face.scale.x,scaleY:face.scale.y,height:box.height*face.scale.y,width:box.width*face.scale.x,stock:s.view.part('Inventory_hint').active,balance:s.view.part('WorkshopBalances').active,legacy:s.view.fields.find(l=>l.node.name==='DewBalance').node.active};});
   assert.equal(layout.ownedTextX,layout.ownedPlateX);assert.equal(layout.scaleX,layout.scaleY);assert.ok(Math.abs(layout.height-58)<.01);assert.ok(Math.abs(layout.width-190)<.01);assert.equal(layout.stock,false);assert.equal(layout.balance,true);assert.equal(layout.legacy,false);
   await page.screenshot({path:out+`workshop-${size.width}x${size.height}.png`});
  }
  await page.setViewportSize({width:390,height:844});await tap('Back');await ready('bag');assert.equal(await page.evaluate(()=>f.bag().category),'materials');assert.equal(await fields('bag','DetailOwnership'),'拥有 ×23');
  await tap('Tab_avatars');await tap('avatar.orchard-guardian-boy');assert.match(await fields('bag','DetailOwnership'),/果园限定/);await tap('DetailAction');
  assert.equal(await page.evaluate(()=>f.bag().preferences.avatar),'orchard-guardian-boy');const avatarUuid=await page.evaluate(()=>f.bag().avatarArt.get('orchard-guardian-boy').uuid);
  await page.screenshot({path:out+'backpack-exclusive-avatar.png'});await tap('Back');await ready('map');assert.deepEqual((await profile()).activeRun,main);
  await page.waitForFunction(uuid=>f.m()?.marker?.portrait?.getChildByPath('Float/Portrait')?.getComponent(f.cc.Sprite)?.spriteFrame?.uuid===uuid,avatarUuid);
  await orchard();await tap('HarvestStart');await battle('intro');assert.ok((await profile()).suspendedRuns.main);await page.screenshot({path:out+'harvest-intro.png'});await tap('StartLevel');await battle('none');
  const nextPath=()=>page.evaluate(()=>{const b=f.b().app.snapshot().activeRun.board,a=System.get('chunks:///_virtual/BoardTopology.ts').areAdjacent;return f.best(b,a)||f.b().app.hint();});
  await gesture(page,await nextPath());await ready('battle');const saved=await raw(),harvest=(await profile()).activeRun;
  await page.reload({waitUntil:'networkidle'});await install();await begin();await battle('none');assert.equal(await raw(),saved);assert.deepEqual((await profile()).activeRun,harvest);
  while((await profile()).activeRun.board.status==='ready'){await gesture(page,await nextPath());await ready('battle');}
  await battle('result');const won=await profile();assert.equal(won.activeRun.board.status,'won');const earned=won.activeRun.settlement.score>=21000?6:won.activeRun.settlement.score>=18000?5:4;assert.equal(won.materials.fruitDew,23+earned);assert.equal(won.activeRun.settlement.fruitDew,earned);assert.equal(won.activeRun.settlement.stars,earned===6?3:earned===5?2:1);const rewardRow=await page.evaluate(()=>{const u=f.b().dialogs.content,c=f.cc;return{iconYs:['CoinIcon','DewIcon','ExperienceIcon'].map(name=>u.find(name).position.y),visible:u.find('DewReward').active,dew:u.find('DewValue').getComponent(c.Label).string,coin:u.find('CoinValue').getComponent(c.Label).string,kind:u.find('RewardKind').getComponent(c.Label).string,x:u.find('DewReward').position.x,left:u.find('CoinReward').position.x,right:u.find('ExperienceReward').position.x};});assert.equal(new Set(rewardRow.iconYs).size,1);assert.equal(rewardRow.visible,true);assert.equal(rewardRow.x,0);assert.ok(rewardRow.left<0&&rewardRow.right>0);assert.match(rewardRow.dew,new RegExp(String(earned)));assert.equal(rewardRow.coin,'+0');assert.ok(!rewardRow.kind.includes('果露 +'));
  assert.equal(won.character.experience,120);assert.equal(won.wallet.coins,333);assert.equal(Object.keys(won.levels).length,70);await page.screenshot({path:out+'harvest-win.png'});
  await tap('ReplayLevel');await battle('intro');assert.doesNotMatch(await page.evaluate(()=>f.b().dialogs.content.find('LevelName').getComponent(f.cc.Label).string),/首次领取|补差额|本次无重复|通关果露/);
  await tap('StartLevel');await battle('none');
  while((await profile()).activeRun.board.status==='ready'){await gesture(page,await nextPath());await ready('battle');}
  await battle('result');const repeated=await profile(),repeatTier=repeated.activeRun.settlement.score>=21000?6:repeated.activeRun.settlement.score>=18000?5:4,repeatEarned=Math.max(0,repeatTier-earned);
  assert.equal(repeated.materials.fruitDew,won.materials.fruitDew+repeatEarned);assert.equal(repeated.orchardRewards.harvestCompleted,won.orchardRewards.harvestCompleted);
  await page.evaluate(()=>f.b().returnToMap());await ready('garden');assert.deepEqual((await profile()).activeRun,main);
  await page.evaluate(()=>f.g().continueAdventure());await battle('intro');await page.screenshot({path:out+'main-intro.png'});await tap('StartLevel');await battle('none');const usable=await profile();await tap('SwapTool');await page.waitForTimeout(120);await tap('SwapTool');
  assert.equal((await profile()).inventory.hint,usable.inventory.hint);assert.deepEqual((await profile()).activeRun.board,usable.activeRun.board);
  const production=await raw();
  for(const sample of ['ice','double-ice','mixed']){
   await page.goto(url+'?orchardTest='+sample,{waitUntil:'networkidle'});await install();await begin();await ready('battle');if((await page.evaluate(()=>f.b()?.dialogs.kind))==='intro'){await battle('intro');await tap('StartLevel');}await battle('none');
   assert.equal(await raw(),production);const p=await profile();assert.ok(p.activeRun.board.iceObjective);assert.match(p.activeRun.context.runId,/^playtest\./);
   if(sample!=='mixed'){
    assert.equal(p.activeRun.board.cells.find(c=>c.id==='r1c2').cover.hp,sample==='ice'?1:2);
    await gesture(page,['r1c2','r1c3','r2c4']);await ready('battle');const after=await profile(),cover=after.activeRun.board.cells.find(c=>c.id==='r1c2').cover;
    assert.equal(cover?.hp,sample==='ice'?undefined:1);assert.equal(after.activeRun.board.turn,1);
   }else assert.equal(p.activeRun.board.mechanic.kind,'fruit-growth');
   await page.screenshot({path:out+`test-${sample}.png`});assert.equal(await raw(),production);
   if(sample==='double-ice'){
    let turns=0;while((await profile()).activeRun.board.status==='ready'){
     assert.ok(turns++<20);const path=await page.evaluate(()=>{const c=f.b(),b=c.app.snapshot().activeRun.board,a=System.get('chunks:///_virtual/BoardTopology.ts').areAdjacent,cells=b.cells.filter(c=>c.piece&&!c.cover&&!c.piece.effect);
      for(const x of cells)for(const y of cells)if(x!==y&&x.piece.kind===y.piece.kind&&a(b,x.id,y.id)){const z=cells.find(z=>z!==x&&z!==y&&z.piece.kind===x.piece.kind&&a(b,y.id,z.id));if(z)return[x.id,y.id,z.id];}return c.app.hint();});
     await page.evaluate(p=>f.b().submit(p),path);await ready('battle');
    }
    await battle('result');assert.equal((await profile()).activeRun.board.status,'lost');assert.equal((await profile()).activeRun.settlement.fruitDew,undefined);
    assert.ok((await profile()).activeRun.board.iceObjective.remaining>0);await page.screenshot({path:out+'ice-loss.png'});
    const bytes=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1'));
    await page.reload({waitUntil:'networkidle'});await install();await begin();await battle('result');assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1')),bytes);
    await tap('RetryLevel');await battle('intro');assert.equal((await profile()).activeRun.board.iceObjective.remaining,(await profile()).activeRun.board.iceObjective.required);
   }
  }
  for(const grade of ['normal','hard','trial']){
   await page.goto(url+'?orchardTest='+grade,{waitUntil:'networkidle'});await install();await begin();await ready('battle');
   if((await page.evaluate(()=>f.b()?.dialogs.kind))==='intro'){await battle('intro');await tap('StartLevel');}await battle('none');
   assert.equal(await page.evaluate(()=>f.b().level.fruit.recipe.version),await page.evaluate(()=>System.get('chunks:///_virtual/FruitCampaign.ts').CURRENT_FRUIT_RECIPE));assert.equal(await page.evaluate(()=>f.b().level.fruit.difficulty),grade);
   assert.equal((await profile()).activeRun.board.kinds.length,6);
   await gesture(page,await nextPath());await ready('battle');await page.screenshot({path:out+`planner-${grade}.png`});assert.equal(await raw(),production);
  }
  await page.goto(url+'?orchardTest=variety',{waitUntil:'networkidle'});await install();await begin();await battle('intro');
  assert.match(await page.evaluate(()=>f.b().dialogs.content.find('LevelName').getComponent(f.cc.Label).string),/香蕉初见/);
  await page.screenshot({path:out+'variety-banana-intro.png'});await tap('StartLevel');await battle('none');
  const visibleFruit=()=>page.evaluate(()=>{const b=f.b(),board=b.app.snapshot().activeRun.board;return{
   palette:b.level.piecePalette,art:Object.fromEntries(Object.entries(b.theme.definition.appearances).map(([k,a])=>[k,a.path])),
   kinds:board.kinds.length,matching:board.cells.filter(c=>c.active&&c.piece).every(c=>b.board.nodes.get(c.id)?.getChildByName('PieceVisual')?.getComponent(f.cc.Sprite)?.spriteFrame?.uuid===b.theme.pieces[c.piece.kind].normal.uuid),
  };});
  assert.equal((await visibleFruit()).palette.red,'banana');assert.equal((await visibleFruit()).art.red,'pieces/banana');assert.equal((await visibleFruit()).matching,true);
  await gesture(page,await nextPath());await ready('battle');await page.screenshot({path:out+'variety-banana-board.png'});
  const varietySave=await profile(),varietyBytes=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1'));
  await page.reload({waitUntil:'networkidle'});await install();await begin();await battle('none');
  assert.deepEqual(await profile(),varietySave);assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1')),varietyBytes);assert.equal((await visibleFruit()).matching,true);
  const artCheck=await page.evaluate(async()=>{const {FRUIT_APPEARANCES}=System.get('chunks:///_virtual/FruitAppearances.ts'),{initialFruitVariety}=System.get('chunks:///_virtual/FruitVariety.ts'),b=f.b();let checked=0;
   for(const fruit of FRUIT_APPEARANCES){const palette=initialFruitVariety().palette;if(!Object.values(palette).includes(fruit.id))palette.red=fruit.id;
    const theme=await b.assets.theme('fruit',palette);for(const piece of Object.values(theme.pieces))if(!piece.normal.texture?.width||!piece.selected.texture?.width||piece.normal.uuid===piece.selected.uuid)throw Error('Invalid fruit art '+fruit.id);checked++;}
   return{checked,cached:b.assets.themes.size,unchanged:b.theme.definition.appearances.red.path};
  });assert.equal(artCheck.checked,32);assert.ok(artCheck.cached<=8);assert.equal(artCheck.unchanged,'pieces/banana');
  // Change to the next test recipe within the same Battle scene to exercise asynchronous art preparation.
  await page.evaluate(()=>{const b=f.b(),p=b.app.snapshot(),{selectFruitVariety}=System.get('chunks:///_virtual/FruitVariety.ts'),prior=p.fruitCampaign.recipes['fruit.intro.027'];
   p.activeRun=null;p.fruitCampaign.recipes['fruit.intro.052']={...prior,ordinal:52,variety:selectFruitVariety(prior.variety.state,52,{familiar:true,plant:false})};
   f.cc.sys.localStorage.setItem('guolianmeng.playtest.v1',JSON.stringify(p));void b.startLevel('fruit.intro.052');});await battle('intro');
  assert.match(await page.evaluate(()=>f.b().dialogs.content.find('LevelName').getComponent(f.cc.Label).string),/西瓜初见/);await tap('StartLevel');await battle('none');
  const watermelon=await visibleFruit();assert.equal(watermelon.palette.pink,'watermelon');assert.equal(watermelon.art.pink,'pieces/watermelon');assert.equal(watermelon.kinds,6);assert.equal(watermelon.matching,true);
  await page.screenshot({path:out+'variety-watermelon-board.png'});assert.equal(await raw(),production);
  await page.goto(url+'?orchardTest=daily',{waitUntil:'networkidle'});await install();await begin();await battle('intro');assert.equal((await profile()).activeRun.context.side.mode,'daily');assert.equal((await profile()).activeRun.context.side.reward,2);
  await page.screenshot({path:out+'daily-intro.png'});await tap('StartLevel');await battle('none');await gesture(page,await nextPath());await ready('battle');const daily=(await profile()).activeRun;
  await page.evaluate(()=>f.b().returnToMap());await ready('garden');await orchard();assert.match(await fields('panel','DailyStartText'),/继续/);await tap('DailyStart');await battle('none');assert.deepEqual((await profile()).activeRun,daily);assert.equal(await raw(),production);
  const freshContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true}),fresh=await freshContext.newPage();fresh.on('pageerror',e=>errors.push(e.message));
  fresh.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&m.text().startsWith('internal error:'))errors.push(m.text());});
  await fresh.goto(url,{waitUntil:'networkidle'});await fresh.evaluate(async()=>{window.qcc=await System.import('cc');window.qscene=()=>qcc.director.getScene();});
  await fresh.waitForFunction(()=>qscene()?.getComponentInChildren('LaunchScreen')?.ready);await fresh.evaluate(()=>qscene().getComponentInChildren('LaunchScreen').begin());
  await fresh.waitForFunction(()=>qscene()?.getComponentInChildren('MapPageController')?.ready);await fresh.evaluate(()=>qscene().getComponentInChildren('MapPageController').continueAdventure());
  await fresh.waitForFunction(()=>{const c=qscene()?.getComponentInChildren('GameplayScreen')?.controller;return c?.board&&!c.busy&&c.dialogs.kind==='intro';});
  const opening=await fresh.evaluate(()=>{const c=qscene().getComponentInChildren('GameplayScreen').controller,d=c.hud.root.getChildByPath('GoalCard/BridgeDevice');return{board:c.app.snapshot().activeRun.board,collection:d.getChildByName('CollectionGuide').active,bridge:d.getChildByName('BridgeArtwork').active,unlocked:c.app.orchardStatus().materialUnlocked,samples:System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.samples};});
  assert.equal(opening.collection,true);assert.equal(opening.bridge,false);assert.equal(opening.unlocked,false);assert.equal(opening.samples,false);assert.equal(opening.board.mechanic,undefined);assert.equal(opening.board.bridge.cells.length,0);
  await fresh.screenshot({path:out+'formal-opening.png'});await freshContext.close();
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',viewports:3,productionIsolation:true,craftRollback:true,exclusivePurchaseAndEquip:true,tabGeometry:true,independentRewardColumn:true,mainResume:true,cappedReplayRewards:true,plannedDifficulty:true,scoreBasedRewards:true,iceAndCombination:true,realIceDefeatAndRetry:true,dailyResume:true,formalOpening:true,errors,notices},null,2)+'\n');console.log('Orchard UI, exchange/use, saved main/harvest, defeat/retry, daily and test isolation passed');
 }catch(e){await page.screenshot({path:out+'failure.png'}).catch(()=>{});console.error(errors);console.error(await page.evaluate(()=>({scene:f?.scene()?.name,dialog:f?.b()?.dialogs.kind,busy:f?.b()?.busy,feature:f?.features()?.panelId})).catch(()=>null));throw e;}
 finally{await session.close();}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
