/** Native scene boundaries, return history, failed preload and archive preservation. */
const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const out=process.env.CAMP_SCENES_OUTPUT||'output/camp-scenes-2026-11-26';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await session.browser.newPage({viewport:{width:393,height:852},hasTouch:true});page.setDefaultTimeout(45000);
 const errors=[],checks=[];page.on('pageerror',e=>errors.push(e.message));
 const ready=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);await page.waitForTimeout(180);};
 const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await ready();};
 const scene=()=>page.evaluate(()=>f.cc.director.getScene().name);
 const tap=async name=>{const p=await page.evaluate(name=>{const n=f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);if(!n)throw Error(name);const t=n.getComponent(f.cc.UITransform),v=f.cc.view.getVisibleSize(),p=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height));return{x:p.x/v.width*innerWidth,y:(1-p.y/v.height)*innerHeight};},name);await page.touchscreen.tap(p.x,p.y);await ready();};
 try{
  await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});
  await page.evaluate(async()=>{
   window.f={cc:await System.import('cc'),nav:System.get('chunks:///_virtual/SceneNavigation.ts'),calls:[],held:[]};
   f.h=()=>f.cc.director.getScene()?.getComponentInChildren('CampController')||f.cc.director.getScene()?.getComponentInChildren('BackpackController')||f.cc.director.getScene()?.getComponentInChildren('ShopController');
   f.nodes=n=>[n,...n.children.flatMap(f.nodes)];
   const proto=Object.getPrototypeOf(f.cc.assetManager.getBundle('main')),preload=proto.preloadScene;
   proto.preloadScene=function(name,...args){
    f.calls.push(name);const callback=args[args.length-1];
    if(name===f.fail){f.fail='';setTimeout(()=>callback(Error('expected scene preload failure')),30);return;}
    if(name===f.hold)args[args.length-1]=(...result)=>f.held.push(()=>callback(...result));
    return preload.call(this,name,...args);
   };
  });
  await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(()=>f.nav.openCamp({scene:'AtlasMap',theme:'fruit',gardenId:'chapter.fruit.intro',offset:0}));await ready();
  assert.equal(await scene(),'Camp');assert.deepEqual(await page.evaluate(()=>f.h().editorView.pageKeys),['camp']);
  assert.ok(await page.evaluate(()=>!f.calls.some(n=>/^Camp(?:Workshop|Collection|Gifts|Milestones|Services)$/.test(n))));
  checks.push('The home scene contains only the courtyard and never preloads a detail scene before entry.');
  assert.equal(await page.evaluate(()=>!!f.cc.assetManager.getBundle('camp-scenes')),false);
  await page.evaluate(()=>{
   const h=f.h(),p=h.app.snapshot();p.activeRun=null;p.wallet.coins=5000;p.character.experience=200000;
   p.levels=Object.fromEntries(Array.from({length:30},(_,i)=>['fruit.intro.'+String(i+1).padStart(3,'0'),{clears:1,bestScore:1000,bestStars:1}]));
   p.campHome={version:1,revision:3,baselineClears:1,invited:true,houseLevel:2};
   f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.render();f.archive=f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1');
  });await ready();
  await page.evaluate(()=>f.fail='CampGifts');await act('page','gifts');assert.equal(await scene(),'Camp');
  await page.evaluate(async()=>{
   const bundle=f.cc.assetManager.getBundle('camp-scenes');
   const prefab=await new Promise((resolve,reject)=>bundle.load('ui/CampGiftsUI',f.cc.Prefab,(e,p)=>e?reject(e):resolve(p)));
   const node=f.nodes(prefab.data).find(n=>n.name==='PageTitle'),label=node.getComponent(f.cc.Label);
   f.authored={prefab,node,font:label.fontSize,position:node.position.clone()};
   label.fontSize=41;node.setPosition(node.position.x+7,node.position.y,node.position.z);prefab.compileCreateFunction();
  });
  const retained=()=>page.evaluate(()=>{const n=f.nodes(f.h().root).find(n=>n.name==='PageTitle');return n.getComponent(f.cc.Label).fontSize===41&&n.position.x===f.authored.position.x+7;});
  await act('page','gifts');assert.equal(await scene(),'CampGifts');assert.ok(await retained());
  await page.evaluate(()=>{f.h().render();f.h().render();});await ready();assert.ok(await retained());
  await tap('Return');assert.equal(await scene(),'Camp');await act('page','gifts');assert.ok(await retained());
  await page.evaluate(()=>{const a=f.authored;a.node.getComponent(f.cc.Label).fontSize=a.font;a.node.setPosition(a.position);a.prefab.compileCreateFunction();});
  await tap('Return');assert.equal(await scene(),'Camp');
  checks.push('Failed scene preload retains the home and archive; retry opens the destination.');
  checks.push('Native prefab font and position edits survive repeated data rendering and scene re-entry.');
  for(const [name,key]of [['CampWorkshop','workshop'],['CampCollection','collection'],['CampGifts','gifts'],['CampMilestones','milestones'],['CampServices','services']]){
   await act('page',key);assert.equal(await scene(),name);assert.deepEqual(await page.evaluate(()=>f.h().editorView.pageKeys),[key]);
   assert.equal(await page.evaluate(()=>!!f.h().root.getComponentInChildren('CampHomeView')),false);
   await page.screenshot({path:out+'/'+key+'.png'});await tap('Return');assert.equal(await scene(),'Camp');
  }
  checks.push('Five real native scenes render their own page without the courtyard; touch Back returns home.');
  await page.setViewportSize({width:393,height:640});await ready();
  await act('page','workshop');await act('world','world.pet');await act('quantity','2');
  await page.evaluate(()=>f.h().scroll.scrollToBottom(0));await page.waitForTimeout(220);
  const scroll=await page.evaluate(()=>f.h().scroll.getScrollOffset().y);
  assert.ok(scroll>0,'A short viewport must exercise a real saved scroll offset.');
  await act('page','collection');assert.equal(await scene(),'CampCollection');await act('world','world.ocean');await tap('Return');
  assert.equal(await scene(),'CampWorkshop');assert.equal(await page.evaluate(()=>f.h().state.world),'world.pet');
  assert.equal(await page.evaluate(()=>f.h().state.quantity),3);assert.ok(Math.abs(await page.evaluate(()=>f.h().scroll.getScrollOffset().y)-scroll)<2,JSON.stringify({expected:scroll,actual:await page.evaluate(()=>f.h().scroll.getScrollOffset().y)}));
  await tap('Return');assert.equal(await scene(),'Camp');
  await page.setViewportSize({width:393,height:852});await ready();
  checks.push('Workshop → collection → workshop restores world, quantity and scroll offset.');
  await act('page','workshop');await page.evaluate(()=>f.h().openAvatarCollection('world.ocean','portrait.night'));await ready();
  await page.waitForFunction(()=>f.h().modal&&f.h().state.avatar==='portrait.night');assert.equal(await scene(),'CampCollection');
  await page.evaluate(()=>f.h().closeModal());await tap('Return');assert.equal(await scene(),'CampWorkshop');await tap('Return');
  checks.push('A workshop target transfers to the collection scene and opens the requested portrait.');
  await act('nav','backpack');assert.equal(await scene(),'Backpack');await act('bag-destination','collection');
  assert.equal(await scene(),'CampCollection');assert.match(await page.evaluate(()=>f.h().backCaption),/背包/);await tap('Return');assert.equal(await scene(),'Backpack');
  await act('nav','camp');assert.equal(await scene(),'Camp');
  checks.push('Backpack → camp collection → backpack preserves the cross-hub return contract.');
  for(const key of ['wheel','quests','commissions']){
   await act('page',key);assert.equal(await scene(),'Camp');assert.equal(await page.evaluate(()=>f.h().activityPage),key);
   await page.evaluate(()=>f.h().closeModal());await ready();
  }
  checks.push('Three lightweight activities remain dialogs in the home scene.');
  await page.evaluate(()=>{f.hold='CampMilestones';f.h().act('page','milestones');});await page.waitForFunction(()=>f.held.length===1);
  await page.evaluate(()=>f.nav.loadAdventureScene('Backpack'));await ready();
  await page.evaluate(()=>{f.hold='';f.held.splice(0).forEach(release=>release());});await page.waitForTimeout(300);assert.equal(await scene(),'Backpack');
  checks.push('A stale preload cannot navigate away from a newer scene.');
  await page.evaluate(()=>{f.nav.saveHubReturn('Camp',{scene:'AtlasMap',theme:'fruit',gardenId:'chapter.fruit.intro',offset:0,campPage:'workshop'});return f.nav.loadAdventureScene('CampServices');});await ready();
  assert.equal(await page.evaluate(()=>f.h().state.page),'services');assert.match(await page.evaluate(()=>f.h().backCaption),/营地/);await tap('Return');assert.equal(await scene(),'Camp');
  checks.push('Direct detail-scene entry chooses its own page and has a home fallback despite stale preferences.');
  for(const size of [{width:360,height:640},{width:393,height:852},{width:430,height:932}]){
   await page.setViewportSize(size);await ready();await act('page','services');
   assert.ok(await page.evaluate(()=>{const nav=f.nodes(f.h().root).find(n=>n.name==='GlobalNavigation'),r=nav.getComponent(f.cc.UITransform).getBoundingBoxToWorld(),v=f.cc.view.getVisibleSize();return r.xMin>=-1&&r.yMin>=-1&&r.xMax<=v.width+1&&r.yMax<=v.height+1;}));
   await page.screenshot({path:out+'/services-'+size.width+'x'+size.height+'.png'});await tap('Return');
  }
  assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')===f.archive),true);
  checks.push('Three phone sizes preserve shared navigation; browsing scenes never rewrites gameplay progress.');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/scenes-report.json',JSON.stringify({status:'passed',checks,errors},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
 }catch(error){console.error(await page.evaluate(()=>({scene:f.cc.director.getScene()?.name,state:f.h()?.state})).catch(()=>({})));await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
