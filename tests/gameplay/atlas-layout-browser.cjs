const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.ATLAS_LAYOUT_OUT||'temp/gameplay-checks/atlas-v3/';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:720,height:1280},hasTouch:true}),errors=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 const install=()=>page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),a:()=>cc.director.getScene()?.getComponentInChildren('AtlasMapView'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,features:()=>cc.director.getScene()?.getComponentInChildren('MapFeaturesController'),bounds:n=>{const t=n.getComponent(cc.UITransform),p=t.convertToWorldSpaceAR(new cc.Vec3(-t.width*t.anchorX,-t.height*t.anchorY)),q=t.convertToWorldSpaceAR(new cc.Vec3(t.width*(1-t.anchorX),t.height*(1-t.anchorY)));return{x:p.x,y:p.y,width:q.x-p.x,height:q.y-p.y,left:p.x,right:q.x,bottom:p.y,top:q.y};}};});
 const atlas=()=>page.waitForFunction(()=>f.m()?.ready&&f.a());
 const garden=()=>page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
 const point=async(type,index)=>page.evaluate(({type,index})=>{let n;if(type==='garden')n=f.a().entries[index].getComponentInChildren(f.cc.Button).node;else if(type==='back')n=f.g().header.backButton.node;else if(type==='profile')n=f.m().header.profileButton.node;else if(type==='settings')n=f.m().header.settingsButton.node;else if(type==='continue')n=f.m().footer.button.node;else if(type==='events')n=f.features().side.eventsButton.node;else if(type==='camp')n=f.features().side.campButton.node;else if(type==='shop')n=f.features().side.shopButton.node;else if(type==='shopback')n=f.cc.director.getScene().getComponentInChildren('ShopController').bindings.find(f.cc.director.getScene().getComponentInChildren('ShopController').root,'Return');const t=n.getComponent(f.cc.UITransform),p=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.left+p.x/s.width*r.width,y:r.top+(1-p.y/s.height)*r.height};},{type,index});
 const tap=async(type,index)=>{const p=await point(type,index);await page.touchscreen.tap(p.x,p.y);};
 const geometry=()=>page.evaluate(()=>({screen:f.cc.view.getVisibleSize(),map:f.bounds(f.a().scroll.node),header:f.bounds(f.m().header.node),dock:f.bounds(f.m().footer.node),profile:f.bounds(f.m().header.profileButton.node),settings:f.bounds(f.m().header.settingsButton.node),actions:[f.features().side.shopButton.node,f.features().side.campButton.node,f.features().side.worldButton.node,f.m().footer.button.node].map(f.bounds),xp:{label:f.m().header.levelLabel.string,markers:f.m().header.leafMarkers.length,progress:f.m().header.experienceBar.progress,fillActive:f.m().header.experienceBar.barSprite.node.active,fillWidth:f.m().header.experienceBar.barSprite.node.getComponent(f.cc.UITransform).width}}));
 const checkLayout=g=>{
  assert.ok(Math.abs(g.map.top-g.screen.height)<1&&Math.abs(g.map.bottom)<1,'scenery fills the screen behind the floating HUD');
  assert.ok(Math.abs(g.header.top-g.screen.height)<1&&g.dock.bottom>=-1);
  assert.ok(g.profile.height>=80&&g.settings.height>=80);
  for(let i=0;i<g.actions.length;i++){const b=g.actions[i];assert.ok(b.bottom>=g.dock.bottom&&b.top<=g.dock.top&&b.left>=0&&b.right<=g.screen.width);for(let j=i+1;j<g.actions.length;j++)assert.ok(b.right<=g.actions[j].left||g.actions[j].right<=b.left||b.top<=g.actions[j].bottom||g.actions[j].top<=b.bottom,'separate dock hit areas');}
 };
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();await atlas();
  // This fixture checks hidden regions under earned progression, independently of the playtest switch.
  await page.evaluate(()=>{System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll=false;f.m().reloadProgress();});
  await page.waitForTimeout(200);
  const fresh=await geometry();checkLayout(fresh);assert.equal(fresh.xp.label,'Lv.1');assert.equal(fresh.xp.markers,0);assert.equal(fresh.xp.progress,0);assert.equal(fresh.xp.fillActive,false);assert.equal(await page.evaluate(()=>f.m().header.placeLabel.string),'世界地图');
  const chrome=await page.evaluate(()=>{const a=f.m().header,n=f.cc.director.getScene().getChildByName('Canvas').getChildByName('MapHudAtmosphere');return{fontIsTtf:a.placeLabel.font instanceof f.cc.TTFFont,titleHasSprite:!!a.placeLabel.node.getComponent(f.cc.Sprite),fontSize:a.placeLabel.fontSize,veils:n.children.map(c=>({name:c.name,material:!!c.getComponent(f.cc.Sprite)?.customMaterial,blocks:!!c.getComponent(f.cc.BlockInputEvents),uvY:Array.from(c.getComponent(f.cc.Sprite).spriteFrame.uv).filter((_,i)=>i%2===1)}))};});
  assert.ok(chrome.fontIsTtf&&!chrome.titleHasSprite&&chrome.fontSize>=30);assert.equal(chrome.veils.length,2);assert.ok(chrome.veils.every(v=>v.material&&!v.blocks));for(const veil of chrome.veils){assert.equal(Math.min(...veil.uvY),0);assert.equal(Math.max(...veil.uvY),1,'gradient must span the full texture UV to fade completely into the map');}
  await page.evaluate(()=>{f.m().preferences.language='en';f.m().refreshView();});await page.waitForTimeout(100);
  const english=await page.evaluate(()=>({title:f.m().header.placeLabel.string,ornaments:f.m().header.placeLabel.node.children.filter(n=>n.name.startsWith('TitleFlourish')).map(n=>n.active)}));
  assert.equal(english.title,'World Map');assert.deepEqual(english.ornaments,[]);await page.screenshot({path:out+'fruit-english.png'});
  await page.evaluate(()=>{f.m().preferences.language='zh';f.m().refreshView();});await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(()=>f.m().header.placeLabel.node.children.filter(n=>n.name.startsWith('TitleFlourish')).map(n=>n.active)),[]);
  await page.screenshot({path:out+'fruit-fresh.png'});
  // The world title stays in place while the scenery scrolls.
  await page.evaluate(()=>f.a().scroll.scrollToOffset(new f.cc.Vec2(0,200),.1));await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>f.m().header.placeLabel.string),'世界地图');await page.screenshot({path:out+'unknown-region.png'});
  await page.evaluate(()=>{const p=f.m().app.snapshot();p.activeRun=null;p.wallet.coins=12345;p.character.experience=75;for(const t of ['fruit','pet'])for(let n=1;n<=6;n++)p.levels[t+'.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));f.m().reloadProgress();});
  const xp=await geometry();assert.equal(xp.xp.label,'Lv.2');assert.equal(xp.xp.progress,.125);assert.equal(xp.xp.fillActive,true);assert.ok(Math.abs(xp.xp.fillWidth-8.75)<.1);
  await page.evaluate(()=>{const p=f.m().app.snapshot();p.character.experience=30*76*75;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));f.m().reloadProgress();});
  const names=['chapter.fruit.intro','chapter.pet.intro','chapter.ocean.intro'],visits=[];
  for(let i=0;i<names.length;i++){
   await page.evaluate(id=>f.a().focus(id,0),names[i]);await page.waitForTimeout(120);
   const view=await page.evaluate(index=>({title:f.m().header.placeLabel.string,button:f.bounds(f.a().entries[index].getComponentInChildren(f.cc.Button).node),map:f.bounds(f.a().scroll.node),scale:f.a().entries[index].scale.x}),i);
   assert.equal(view.title,'世界地图');assert.ok(view.scale>0);assert.ok(view.button.top<=view.map.top+1&&view.button.bottom>=view.map.bottom-1,'full entry hit area remains within the map');
   await page.screenshot({path:out+['fruit','forest','ocean'][i]+'-region.png'});
   await tap('garden',i);await garden();assert.equal(await page.evaluate(()=>f.g().gardenId),names[i]);
   const gardenXp=await page.evaluate(()=>{
    const h=f.g().header, halfWidth=h.profileButton.node.getComponent(f.cc.UITransform).width/2;
    const fits=node=>Math.abs(node.position.x)+node.getComponent(f.cc.UITransform).width/2<=halfWidth;
    return {portrait:h.portrait.node.active,nickname:h.profileCaption.string,fits:fits(h.portrait.node)&&fits(h.profileCaption.node)};
   });assert.equal(gardenXp.portrait,true);assert.ok(gardenXp.nickname);assert.equal(gardenXp.fits,true);
   await tap('back');await atlas();visits.push({garden:names[i],...view});
  }
  // At the northernmost garden the portrait stays inside the map rather than colliding with the HUD.
  await page.evaluate(()=>{f.m().app.start('ocean.intro.001');f.m().reloadProgress();f.a().focus('chapter.ocean.intro',0);});await page.waitForTimeout(120);
  const portrait=await page.evaluate(()=>({box:f.bounds(f.m().marker.portrait),map:f.bounds(f.a().scroll.node)}));assert.ok(portrait.box.top<=portrait.map.top-96&&portrait.box.bottom>=portrait.map.bottom+136);
  await page.evaluate(()=>{const p=f.m().app.snapshot();p.activeRun=null;f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));f.m().reloadProgress();});
  await tap('events');await page.waitForFunction(()=>f.features().side.activities.node.active);const menu=await page.evaluate(()=>f.bounds(f.features().side.activities.node.getChildByName('EventPanel')));assert.ok(menu.bottom>=0&&menu.left>=0&&menu.right<=720);await page.touchscreen.tap(15,640);assert.equal(await page.evaluate(()=>f.features().side.activities.node.active),false);await atlas();
  await tap('profile');await page.waitForFunction(()=>f.m()?.dialogs?.kind==='profile'&&!f.m().busy);await page.evaluate(()=>f.m().closeDialog());await atlas();
  await tap('settings');await page.waitForFunction(()=>f.m()?.dialogs?.kind==='pause'&&!f.m().busy);await page.evaluate(()=>f.m().closeDialog());await atlas();
  await tap('shop');await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('ShopController')?.ready);await tap('shopback');await atlas();
  const sizes=[];
  for(const size of [{width:390,height:844},{width:430,height:932},{width:768,height:1024}]){
   await page.setViewportSize(size);await page.waitForTimeout(400);
   for(const [i,theme]of ['fruit','pet','ocean'].entries()){
    await page.evaluate(theme=>f.a().focus('chapter.'+theme+'.intro',0),theme);await page.waitForTimeout(120);const g=await geometry();checkLayout(g);sizes.push({size,theme,...g});await page.screenshot({path:out+`${theme}-${size.width}x${size.height}.png`});
   }
  }
  const expectedLevel=await page.evaluate(()=>f.m().level.id);await tap('continue');await page.waitForFunction(id=>f.b()?.app&&f.b()?.board&&f.b().level.id===id,expectedLevel);
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'layout-report.json',JSON.stringify({status:'passed',fresh,chrome,english,xp,visits,portrait,menu,sizes,errors},null,2)+'\n');console.log(JSON.stringify({status:'passed',gardens:names.length,sizes:4,themes:3,compactExperience:true,allDockActions:true,errors}));
 }catch(e){await page.screenshot({path:out+'layout-failure.png'}).catch(()=>{});console.error(errors);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
