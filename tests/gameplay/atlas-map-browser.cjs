const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/atlas/';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:720,height:1280},hasTouch:true}),errors=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 const install=()=>page.evaluate(async source=>{const cc=await System.import('cc');System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll=false;window.f={cc,m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),a:()=>cc.director.getScene()?.getComponentInChildren('AtlasMapView'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,n:()=>cc.director.getScene()?.getComponentInChildren('DiscoveryNoticeView'),best:eval('('+source+')'),adjacent:(b,a,z)=>{const x=b.cells.find(c=>c.id===a),y=b.cells.find(c=>c.id===z);if(!x?.active||!y?.active)return false;const dr=Math.abs(x.row-y.row),dc=Math.abs(x.col-y.col);return Math.max(dr,dc)===1&&(!dr||!dc||!!b.cells.find(c=>c.row===x.row&&c.col===y.col)?.active&&!!b.cells.find(c=>c.row===y.row&&c.col===x.col)?.active);}};},bestConnection.toString());
 const atlas=()=>page.waitForFunction(()=>f.m()?.ready&&f.a());
 const garden=()=>page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
 const battle=()=>page.waitForFunction(()=>f.b()?.app&&f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='none');
 const center=async(type,index)=>await page.evaluate(({type,index})=>{let n;if(type==='garden')n=f.a().entries[index].getComponentInChildren(f.cc.Button).node;else if(type==='locate')n=f.cc.director.getScene().getComponentInChildren('MapSideActionsView').worldButton.node;else if(type==='continue')n=(f.m()||f.g()).footer.button.node;else if(type==='notice')n=f.n().confirm.node;else if(type==='noticeLater')n=f.n().later.node;else if(type==='close')n=f.m().dialogs.actionNode('CloseLockedGarden');else if(type==='back')n=f.g().header.backButton.node;else if(type==='shopback')n=f.cc.director.getScene().getComponentInChildren('ShopController').view.part('Back');else if(type==='shop')n=f.cc.director.getScene().getComponentInChildren('MapFeaturesController').side.shopButton.node;const p=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.left+p.x/s.width*r.width,y:r.top+(1-p.y/s.height)*r.height};},{type,index});
 const click=async(type,index)=>{const p=await center(type,index);await page.touchscreen.tap(p.x,p.y);};
 const scroll=()=>page.evaluate(()=>{const p=f.a().scroll.getScrollOffset();return{x:p.x,y:p.y}});
 const clear=(theme,total)=>page.evaluate(({theme,total})=>{const c=f.m()||f.g(),p=c.app.snapshot();p.activeRun=null;for(let n=1;n<=total;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:3000,bestStars:3};f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));c.reloadProgress();},{theme,total});
 const solve=async()=>{
  const settlement=await page.evaluate(async()=>{const c=f.b();for(let n=0;c.app.snapshot().activeRun.board.status==='ready'&&n<100;n++){const b=c.app.snapshot().activeRun.board,p=f.best(b,f.adjacent)||c.app.hint();if(!c.app.submit(p).accepted)throw Error('Rejected autoplay');}const settlement=c.app.settlement();await c.board.render(c.app.snapshot().activeRun.board,c.theme);c.refreshView();c.showResult();return settlement;});
  // Result assets load on demand; navigation stays blocked until the dialog is ready.
  await page.waitForFunction(()=>f.b()?.dialogs.kind==='result'&&!f.b().busy);return settlement;
 };
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});await install();await atlas();await page.evaluate(()=>f.m().reloadProgress());await page.waitForTimeout(500);
  const initial=await page.evaluate(()=>({scene:f.cc.director.getScene().name,active:f.a().entries.map(n=>n.active),labels:f.a().regionLabels.map(n=>n.active),clouds:f.a().clouds.slice(1).map(n=>n.active),open:f.a().entries.slice(0,3).map(n=>n.getChildByPath('IconRoot/UnlockedState').active),raw:f.m().app.snapshot()}));
  assert.equal(initial.scene,'AtlasMap');assert.deepEqual(initial.active,[true,true,true,false,false,false,false,false,false]);assert.deepEqual(initial.labels,[]);assert.deepEqual(initial.clouds,[true,true]);assert.deepEqual(initial.open,[true,false,false]);
  await page.screenshot({path:out+'initial.png'});
  await page.evaluate(()=>f.m().enterGarden('chapter.pet.intro'));assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'AtlasMap');
  // A real finger drag starting over an entry must pan vertically without triggering its button.
  const before=await scroll(),start=await center('garden',0),cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start.x,y:start.y}]});
  for(let i=1;i<=15;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x-i*12,y:start.y+i*20}]});await page.waitForTimeout(17);}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(700);
  const dragged=await scroll();assert.ok(Math.abs(dragged.x-before.x)<1&&Math.abs(dragged.y-before.y)>100);assert.equal(await page.evaluate(()=>f.cc.director.getScene().name),'AtlasMap');
  await page.screenshot({path:out+'unknown-clouds.png'});
  await page.evaluate(()=>f.a().focus('chapter.fruit.advanced',0));await page.waitForTimeout(100);const raw=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
  await click('garden',1);await page.waitForFunction(()=>f.m()?.dialogs?.kind==='locked'&&!f.m().busy);assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),raw);await click('close');
  await click('locate');await page.waitForTimeout(500);await clear('fruit',5);
  const visit=await scroll();await click('garden',0);await garden();assert.equal(await page.evaluate(()=>f.g().gardenId),'chapter.fruit.intro');
  await click('continue');await battle();assert.equal(await page.evaluate(()=>f.b().level.id),'fruit.intro.006');
  const fruit=await solve();assert.equal(fruit.outcome,'won');assert.deepEqual(await page.evaluate(()=>f.b().app.snapshot().discoveries.pending),['world.pet','chapter.pet.intro']);assert.equal(await page.evaluate(()=>!!f.n()),false);
  await page.evaluate(()=>f.b().returnToMap());await page.waitForFunction(()=>f.n()?.overlay?.active);assert.equal(await page.evaluate(()=>f.n().worldNames[0].string),'绒绒森境');assert.equal(await page.evaluate(()=>f.n().gardenNames[0].string),'松果营地');
  assert.deepEqual(await page.evaluate(()=>f.g().app.snapshot().discoveries.pending),[]);await page.screenshot({path:out+'forest-unlocked.png'});await click('noticeLater');await garden();
  await click('back');await atlas();await page.waitForTimeout(500);const restored=await scroll();assert.ok(Math.abs(restored.x-visit.x)<2&&Math.abs(restored.y-visit.y)<2);
  assert.deepEqual(await page.evaluate(()=>f.a().entries.map(n=>n.active)),[true,true,true,true,true,true,false,false,false]);assert.deepEqual(await page.evaluate(()=>f.a().clouds.slice(1).map(n=>n.active)),[false,true]);
  // A refresh preserves notice acknowledgement and the vertical browse position.
  await page.reload({waitUntil:'networkidle'});await install();await atlas();await page.waitForTimeout(500);assert.equal(await page.evaluate(()=>f.n().overlay.active),false);assert.deepEqual(await scroll(),restored);
  await clear('pet',5);await page.evaluate(()=>f.a().focus('chapter.pet.intro',0));await page.waitForTimeout(100);await click('garden',3);await garden();await click('continue');await battle();
  const forest=await solve();assert.equal(forest.outcome,'won');assert.deepEqual(await page.evaluate(()=>f.b().app.snapshot().discoveries.pending),['world.ocean','chapter.ocean.intro']);
  await page.evaluate(()=>f.b().returnToMap());await page.waitForFunction(()=>f.n()?.overlay?.active);assert.equal(await page.evaluate(()=>f.n().worldNames[0].string),'珊瑚幻海');assert.equal(await page.evaluate(()=>f.n().gardenNames[0].string),'珍珠花园');await page.screenshot({path:out+'ocean-unlocked.png'});await click('notice');await atlas();
  assert.deepEqual(await page.evaluate(()=>f.a().clouds.slice(1).map(n=>n.active)),[false,false]);
  await page.evaluate(()=>f.a().focus('chapter.ocean.intro',0));await page.waitForTimeout(200);await page.screenshot({path:out+'ocean-region.png'});
  const shopVisit=await scroll();await click('shop');await page.waitForFunction(()=>f.cc.director.getScene()?.name==='Shop'&&f.cc.director.getScene().getComponentInChildren('ShopController')?.ready);
  await click('shopback');await atlas();await page.waitForTimeout(400);const shopReturn=await scroll();await page.evaluate(()=>f.a().focus('chapter.pet.intro',0));assert.deepEqual(await scroll(),shopReturn);
  // Authored HUD and map viewport remain within the canvas on tall phones and tablets.
  const sizes=[];
  for(const size of [{width:390,height:844},{width:768,height:1024}]){
   await page.setViewportSize(size);await page.waitForTimeout(500);
   const layout=await page.evaluate(()=>{const s=f.cc.view.getVisibleSize(),scroll=f.a().scroll,box=scroll.node.getComponent(f.cc.UITransform),header=f.m().header.node;return{visible:{width:s.width,height:s.height},viewport:{width:box.width,height:box.height},verticalOnly:!scroll.horizontal&&scroll.vertical,footerActive:f.m().footer.node.active,headerActive:header.active,offset:scroll.getScrollOffset()};});
   assert.ok(Math.abs(layout.visible.width-layout.viewport.width)<2&&Math.abs(layout.visible.height-layout.viewport.height)<2);assert.ok(layout.verticalOnly&&layout.footerActive&&layout.headerActive);sizes.push({size,...layout});await page.screenshot({path:out+`map-${size.width}x${size.height}.png`});
  }
  assert.deepEqual(errors,[]);const report={status:'passed',initial,dragged,restored,fruit,forest,shopVisit,sizes,unknownBiomesConcealed:true,noticeOnceAcrossReload:true,errors};fs.writeFileSync(out+'report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:'passed',notices:['forest','ocean'],verticalPan:true,shopReturn:true,errors}));
 }catch(e){await page.screenshot({path:out+'failure.png'}).catch(()=>{});console.error(errors);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
