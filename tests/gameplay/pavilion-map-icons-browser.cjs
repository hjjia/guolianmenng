/** Verify the actual map uses the same canonical entry artwork as the pavilion pages. */
const fs=require('fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const out='output/fairyland-shared-ui-implementation-2026-11-26';
const files={ShopEntryIcon:'map-hud-ui/art/shop',CampEntryIcon:'map-hud-ui/art/camp',BackpackEntryIcon:'map-features/icons/backpack',OrchardEntryIcon:'map-features/icons/orchard',SigninIcon:'map-features/icons/signin',SpinIcon:'map-features/icons/spin',GiftsIcon:'map-features/icons/gifts'};
const expected=Object.fromEntries(Object.entries(files).map(([n,f])=>[n,JSON.parse(fs.readFileSync('assets/bundles/'+f+'.webp.meta')).uuid+'@f9941']));
(async()=>{const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 try{const page=await session.browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.GAMEPLAY_PREVIEW_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});await page.evaluate(async()=>{window.cc=await System.import('cc');window.nav=System.get('chunks:///_virtual/SceneNavigation.ts');});
  await page.waitForFunction(()=>cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>nav.loadAdventureScene('AtlasMap'));await page.waitForFunction(()=>cc.director.getScene()?.getComponentInChildren('MapPageController')?.ready);
  const actual=await page.evaluate(()=>{const visit=n=>[n,...n.children.flatMap(visit)],nodes=visit(cc.director.getScene()),names=['ShopEntryIcon','CampEntryIcon','BackpackEntryIcon','OrchardEntryIcon','SigninIcon','SpinIcon','GiftsIcon'];return Object.fromEntries(names.map(name=>{const n=nodes.find(n=>n.name===name);return[name,(n?.getComponent(cc.Sprite)||n?.getComponentInChildren(cc.Sprite))?.spriteFrame?.uuid];}));});assert.deepEqual(actual,expected);assert.deepEqual(errors,[]);
  await page.waitForTimeout(500);await page.screenshot({path:out+'/map-shared-icons.png'});fs.writeFileSync(out+'/map-browser-report.json',JSON.stringify({status:'passed',actual,errors},null,2)+'\n');console.log('Map: seven functional icons match the pavilion assets.');
 }finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
