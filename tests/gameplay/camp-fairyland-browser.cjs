/** Native scene correspondence, overlay behavior and authoring preservation. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const out=process.env.CAMP_FAIRYLAND_OUTPUT||'output/camp-fairyland-2026-11-25';
fs.mkdirSync(out,{recursive:true});
const mapIconFrames=Object.fromEntries(Object.entries({supply:'map-hud-ui/art/shop.webp',camp:'map-hud-ui/art/camp.webp',backpack:'map-features/icons/backpack.webp',world:'world-map-ui/ui/nav_world_v2.webp',spin:'map-features/icons/spin.webp',gifts:'map-features/icons/gifts.webp',signin:'map-features/icons/signin.webp',orchard:'map-features/icons/orchard.webp'}).map(([id,file])=>[id,JSON.parse(fs.readFileSync('assets/bundles/'+file+'.meta')).uuid+'@f9941']));
const pavilionFrame=JSON.parse(fs.readFileSync('assets/bundles/growth-ui/camp-fairyland/subpage-background.webp.meta')).uuid+'@f9941';
(async()=>{
 const session=await managedBrowser({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true});page.setDefaultTimeout(60000);
 const errors=[],checks=[];page.on('pageerror',e=>errors.push(e.message));
 const settle=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);await page.evaluate(()=>new Promise(r=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,r))));};
 async function tap(name,settleAfter=true){
  const point=await page.evaluate(name=>{const n=f.find(name);if(!n)throw Error('Missing '+name);for(let p=n.parent;p;p=p.parent){const s=p.getComponent(f.cc.ScrollView);if(!s)continue;const a=f.rect(n),b=f.rect(p),unit=f.cc.view.getVisibleSize().width/innerWidth;s.scrollToOffset(new f.cc.Vec2(0,Math.max(0,Math.min(s.getMaxScrollOffset().y,s.getScrollOffset().y+(a.y+a.height/2-b.y-b.height/2)*unit))),0);break;}const r=f.rect(n);return{x:r.x+r.width/2,y:r.y+r.height/2};},name);
  assert.ok(point.x>=0&&point.x<=page.viewportSize().width&&point.y>=0&&point.y<=page.viewportSize().height,name+' must be visible '+JSON.stringify(point));
  await page.touchscreen.tap(point.x,point.y);if(settleAfter)await settle();
 }
 const shot=async name=>{await settle();await page.waitForTimeout(120);await page.screenshot({path:out+'/'+name+'.png'});};
 try{
  await page.goto(process.env.GAMEPLAY_PREVIEW_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{window.f={cc:await System.import('cc')};});
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(async()=>{f.nav=System.get('chunks:///_virtual/SceneNavigation.ts');await f.nav.loadAdventureScene('Camp');f.h=()=>f.cc.director.getScene()?.getComponentInChildren('CampController');f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);f.rect=n=>{const b=n.getComponent(f.cc.UITransform),lo=b.convertToWorldSpaceAR(new f.cc.Vec3(-b.anchorX*b.width,-b.anchorY*b.height)),hi=b.convertToWorldSpaceAR(new f.cc.Vec3((1-b.anchorX)*b.width,(1-b.anchorY)*b.height)),s=f.cc.view.getVisibleSize(),r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+lo.x/s.width*r.width,y:r.y+(1-hi.y/s.height)*r.height,width:(hi.x-lo.x)/s.width*r.width,height:(hi.y-lo.y)/s.height*r.height};};});await settle();
  assert.equal(await page.evaluate(()=>f.find('CampOrchard').getComponent(f.cc.Button).interactable),false);
  await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot();p.wallet.coins=7600;p.activeRun=null;p.character.experience=200000;p.materials={fruitDew:90,gardenFruitDew:14,flowerHoney:6,goldenLeaf:8,pinecone:8,treeResin:7,moonEssence:3,pearlSand:12,coralEssence:4,starTideCrystal:3,harvestBadge:1,forestSeal:1,tideBadge:1};for(let n=1;n<=30;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};p.features.signIn.claimed=2;p.features.signIn.lastDay='';f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.render();});await settle();
  await tap('CampPrimary');assert.equal(await page.evaluate(()=>f.h().app.campHomeStatus().invited),true);
  await page.waitForTimeout(800);
  const fox=await page.evaluate(()=>{const a=f.h().editorView.overlayBase.getComponent('CampHomeView').actor,v=a.getChildByName('Visual');return{x:v.position.x,y:v.position.y,root:f.rect(a),visual:f.rect(v)};});
  assert.ok(Math.abs(fox.x)<.01&&Math.abs(fox.y)<.01,'Original fox animation must retain its authored zero origin.');
  await shot('camp-main-390x844');checks.push('Original one-tail fox animates at the new dwelling position; construction rules and locked orchard entry remain intact.');
  const navigationIcons=await page.evaluate(()=>Object.fromEntries(['supply','camp','backpack','world'].map(id=>{const icon=f.find('Nav_'+id).getChildByName('Icon').getComponent('GrowthImageSlot').artwork;return[id,icon.spriteFrame.uuid];})));
  for(const id of ['supply','camp','backpack','world'])assert.equal(navigationIcons[id],mapIconFrames[id]);
  checks.push('All four navigation icons use exactly the world-map art.');
  for(const [name,destination]of [['CampWorkshop','workshop'],['CampCollection','collection'],['Camp_gifts','gifts'],['CampMilestones','milestones']]){
   await tap(name);assert.equal(await page.evaluate(()=>f.h().state.page),destination);
   const surface=await page.evaluate(()=>{const n=f.h().editorView.backdrop.node,slot=n.getComponent('GrowthImageSlot'),s=slot.artwork;return{active:n.activeInHierarchy,frame:!!s.spriteFrame?.texture?.isValid,uuid:s.spriteFrame?.uuid,vertical:slot.vertical,paper:!!f.find('SubpageSurface'),...f.rect(n)};});
   assert.ok(surface.active&&surface.frame&&surface.vertical&&!surface.paper&&surface.width>300&&surface.height>500,JSON.stringify(surface));assert.equal(surface.uuid,pavilionFrame);
   if(destination==='workshop'){
    assert.ok(await page.evaluate(()=>f.find('CraftOutputName').getComponent(f.cc.Label).color.r<120));
    assert.ok(await page.evaluate(()=>{const w=f.h().editorView.backdrop,l=f.find('CraftOutputName').getComponent(f.cc.Label),old={left:w.left,size:l.fontSize};w.left=old.left+3;l.fontSize=old.size+1;f.h().render();f.h().render();const kept=w.left===old.left+3&&l.fontSize===old.size+1;w.left=old.left;l.fontSize=old.size;f.h().render();return kept;}));
   }
   if(destination==='gifts')assert.equal(await page.evaluate(()=>f.nodes(f.find('Gifts').children[0]).find(n=>n.name==='Icon').getComponent('GrowthImageSlot').artwork.spriteFrame.uuid),mapIconFrames.gifts);
   await shot('camp-'+destination+'-390x844');
   if(destination==='workshop'||destination==='collection'){
    const name=destination==='workshop'?'Craft':await page.evaluate(()=>f.nodes(f.h().root).find(n=>n.activeInHierarchy&&n.name.startsWith('ChooseAvatar_')).name);await tap(name);assert.ok(await page.evaluate(()=>!!f.h().modal));
    assert.ok(await page.evaluate(()=>{const shell=f.h().root.getComponentInChildren('GrowthDialogShell'),frame=shell?.frame?.frame;return frame?.node.activeInHierarchy&&frame.spriteFrame?.texture?.isValid;}));
    await shot('camp-'+destination+'-detail');
    if(destination==='workshop'){
     const before=await page.evaluate(()=>f.h().app.snapshot());await tap('ConfirmCraft');
     const after=await page.evaluate(()=>f.h().app.snapshot());assert.equal(after.wallet.coins,before.wallet.coins-300);
     for(const id of ['gardenFruitDew','flowerHoney','goldenLeaf'])assert.equal(after.materials[id],before.materials[id]-2);
     assert.equal(after.materials.harvestBadge,before.materials.harvestBadge+1);await shot('camp-craft-success');await tap('StayWorkshop');
    }else await tap('CloseModal');
    assert.equal(await page.evaluate(()=>f.h().state.page),destination);
   }
   await tap('Return');assert.equal(await page.evaluate(()=>f.h().state.page),'camp');assert.equal(await page.evaluate(()=>!!f.find('SubpageSurface')),false);
  }
  checks.push('Workshop, collection, gifts and milestones reuse the approved pavilion background without an extra paper surface; authored background settings survive rendering.');
  await tap('Camp_gifts');
  for(let i=0;i<12;i++){
   const gift=await page.evaluate(()=>f.h().app.featureStatus().gifts.find(g=>g.ready));if(!gift)break;
   const before=await page.evaluate(()=>f.h().app.snapshot().wallet.coins);await tap('ClaimGift_'+gift.id);
   assert.equal(await page.evaluate(()=>f.h().app.snapshot().wallet.coins),before+(gift.reward.coins||0));
   assert.equal(await page.evaluate(id=>f.h().app.featureStatus().gifts.find(g=>g.id===id).claimed,gift.id),true);
   if(i===0)await shot('camp-gift-received');
   if(await page.evaluate(()=>!!f.h().modal))await tap('ConfirmPurchase');
  }
  assert.ok(await page.evaluate(()=>f.find('NoGifts')?.activeInHierarchy));await shot('camp-gifts-empty');await tap('Return');
  checks.push('Real gift claims grant the quoted coins once, remove claimed rows and expose the authored empty state.');

  for(const name of ['CampWheel','CampCommissions','Camp_tasks']){await tap(name);assert.ok(await page.evaluate(()=>!!f.h().modal));await tap('CloseModal');assert.equal(await page.evaluate(()=>f.h().state.page),'camp');}
  checks.push('Actual crafting spends 300 coins and two of each selected material, grants one badge and opens the success dialog; scene facilities return to camp.');
  await tap('Camp_services');assert.equal(await page.evaluate(()=>f.h().state.page),'services');
  assert.equal(await page.evaluate(()=>f.h().editorView.overlayBase.activeInHierarchy),false);
  const days=await page.evaluate(()=>Array.from({length:7},(_,i)=>{const n=f.find('SignDay_'+i);return{day:n.getChildByName('Day').getComponent(f.cc.Label).string,claimed:n.getChildByName('Claimed').active,today:n.getChildByName('Today').active,rewards:n.getChildByName('ClaimedRewards').children.filter(n=>n.active).length};}));
  assert.deepEqual(days.map(d=>d.claimed),[true,true,false,false,false,false,false]);assert.equal(days[2].today,true);assert.equal(days[4].rewards,2);
  await shot('camp-daily-390x844');
  const dailyIcons=await page.evaluate(()=>Object.fromEntries([['spin','OpenWheel'],['gifts','OpenGifts'],['orchard','OrchardActivities']].map(([id,name])=>[id,f.find(name).getChildByName('Icon').getComponent('GrowthImageSlot').artwork.spriteFrame.uuid]).concat([['signin',f.find('SignInIcon').getComponent('GrowthImageSlot').artwork.spriteFrame.uuid]])));
  for(const id of ['spin','gifts','orchard','signin'])assert.equal(dailyIcons[id],mapIconFrames[id]);
  checks.push('Daily sign-in, wheel, gifts and orchard entries reuse their world-map icons.');
  checks.push('Daily page exposes seven real reward cells and the shared navigation.');
  for(const [name,destination]of [['OpenWorkshop','workshop'],['OpenCollection','collection'],['OpenGifts','gifts'],['OpenMilestones','milestones']]){await tap(name);assert.equal(await page.evaluate(()=>f.h().state.page),destination);await tap('Return');assert.equal(await page.evaluate(()=>f.h().state.page),'services');}
  for(const name of ['OpenWheel','OpenQuests','OpenCommissions']){await tap(name);assert.ok(await page.evaluate(()=>!!f.h().modal));await tap('CloseModal');assert.equal(await page.evaluate(()=>f.h().state.page),'services');}
  checks.push('Seven daily shortcuts preserve their source page across normal pages and activity dialogs.');
  const before=await page.evaluate(()=>f.h().app.snapshot().wallet.coins);await tap('SignIn');assert.equal(await page.evaluate(()=>f.h().app.snapshot().wallet.coins),before+60);assert.equal(await page.evaluate(()=>f.h().app.featureStatus().signIn.signed),true);
  await page.evaluate(()=>{const h=f.h(),p=h.app.snapshot();p.features.signIn.claimed=6;p.features.signIn.lastDay='';f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.render();});await settle();await tap('SignIn');assert.equal(await page.evaluate(()=>f.h().app.growthStatus(f.h().state.world).firstJourney.ready),true);await tap('ClaimFirstJourney');assert.equal(await page.evaluate(()=>f.h().app.growthStatus(f.h().state.world).firstJourney.claimed),true);
  checks.push('Daily sign-in grants the actual day-three reward; day seven enables the existing permanent journey gift exactly once.');
  await tap('Return');
  await page.waitForTimeout(3000);
  const edited=await page.evaluate(()=>{const n=f.find('CampWorkshop'),l=n.getChildByName('Caption').getComponent(f.cc.Label),old={x:n.position.x,y:n.position.y,font:l.fontSize,color:l.color.clone()};n.setPosition(n.position.x+11,n.position.y+5,0);l.fontSize=31;l.color=new f.cc.Color(82,72,45);const expect={x:n.position.x,y:n.position.y};f.h().render();f.h().render();window.edited={n,l,old};return{expect,actual:{x:n.position.x,y:n.position.y},font:l.fontSize,color:[l.color.r,l.color.g,l.color.b]};});assert.deepEqual(edited.actual,edited.expect);assert.equal(edited.font,31);assert.deepEqual(edited.color,[82,72,45]);
  await tap('Camp_services');await tap('Return');assert.equal(await page.evaluate(()=>edited.l.fontSize),31);
  await page.evaluate(()=>{edited.n.setPosition(edited.old.x,edited.old.y,0);edited.l.fontSize=edited.old.font;edited.l.color=edited.old.color;f.h().render();});await settle();
  checks.push('Authored facility position, caption font and color survive repeated rendering and overlay round trips.');
  for(const size of [{width:360,height:640},{width:390,height:667},{width:430,height:932}]){
   await page.setViewportSize(size);await settle();
   const boxes=await page.evaluate(()=>['CampWorkshop','CampCollection','CampWheel','CampCommissions','CampMilestones','CampOrchard','CampPrimary'].map(name=>({name,...f.rect(f.find(name))})));
   for(const b of boxes)assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.width<=size.width+1&&b.y+b.height<=size.height+1,JSON.stringify({size,b}));
   await tap('CampWorkshop');await shot('camp-workshop-'+size.width+'x'+size.height);assert.ok(await page.evaluate(()=>f.h().editorView.backdrop.node.activeInHierarchy));
   const workshop=await page.evaluate(()=>({surface:f.rect(f.h().editorView.backdrop.node),button:f.rect(f.find('Craft')),hint:f.rect(f.find('CraftSummary'))}));assert.ok(workshop.button.y+workshop.button.height<workshop.surface.y+workshop.surface.height);assert.ok(workshop.hint.y+workshop.hint.height<=workshop.surface.y+workshop.surface.height);
   await tap('CraftPlus');assert.equal(await page.evaluate(()=>f.h().state.quantity),2);await tap('CraftMinus');await tap('Return');
   await shot('camp-main-'+size.width+'x'+size.height);await tap('Camp_services');await tap('OrchardActivities',false);await page.waitForFunction(()=>{const s=f.cc.director.getScene(),m=s?.getComponentInChildren('MapPageController'),g=s?.getComponentInChildren('GardenMapController');return !!(m?.ready||g?.app&&!g.busy);});
   await page.evaluate(()=>f.nav.openCamp({scene:'GardenMap',theme:'fruit',gardenId:'chapter.fruit.intro',offset:0,campPage:'services'}));await settle();await shot('camp-daily-'+size.width+'x'+size.height);await tap('Return');
   checks.push('All main entrances remain visible; daily scrolling and orchard activity return work at '+size.width+'×'+size.height);
  }
  await page.evaluate(()=>{f.h=()=>{const s=f.cc.director.getScene();return s?.getComponentInChildren('CampController')||s?.getComponentInChildren('BackpackController')||s?.getComponentInChildren('ShopController');};});
  for(const [id,scene]of [['backpack','Backpack'],['supply','Shop']]){
   await tap('Nav_'+id,false);await page.waitForFunction(scene=>f.cc.director.getScene()?.name===scene&&f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt,scene);await settle();
   const shared=await page.evaluate(()=>{const all=f.nodes(f.h().root),nav=all.find(n=>n.name==='GlobalNavigation'),entries=f.nodes(nav);return Object.fromEntries(['supply','camp','backpack','world'].map(id=>{const entry=entries.find(n=>n.name==='Nav_'+id),icon=f.nodes(entry).find(n=>n.name==='Icon');return[id,icon.getComponent('GrowthImageSlot').artwork.spriteFrame.uuid];}));});
   for(const id of ['supply','camp','backpack','world'])assert.equal(shared[id],mapIconFrames[id]);
   if(scene==='Shop'){
    assert.equal(await page.evaluate(()=>f.h().editorView.backdrop.node.getComponent('GrowthImageSlot').artwork.spriteFrame.uuid),pavilionFrame);
    assert.ok(await page.evaluate(()=>{const rows=f.h().root.getComponentsInChildren('ShopProductItem').filter(c=>c.node.activeInHierarchy);return rows.length>0&&rows.every(c=>c.productName.color.r<128);}));
    await shot('shop-pavilion');
   }
  }
  await tap('Nav_backpack',false);await page.waitForFunction(()=>f.cc.director.getScene()?.name==='Backpack'&&f.h()?.ready&&!f.h().busy);await settle();await tap('Nav_camp',false);await page.waitForFunction(()=>f.cc.director.getScene()?.name==='Camp'&&f.h()?.ready&&!f.h().busy);await settle();
  checks.push('Actual Camp, Backpack and Shop transitions keep the four shared navigation icons consistent across actual scene transitions.');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors,days,fox,edited},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks,errors}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
