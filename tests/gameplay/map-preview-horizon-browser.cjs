/** Earned three-world maps show exactly twenty future levels and never grant progress while browsing. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const out='temp/gameplay-checks/map-preview-horizon',key='guolianmeng.atlas-preview.v1';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[],failed=[],cases=[];
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url());});
 await page.addInitScript(()=>localStorage.setItem('guolianmeng.local.play.v1','production sentinel'));
 try{
  await page.goto((process.env.GARDEN_ROUTE_PREVIEW_URL||'http://127.0.0.1:8789/')+'?atlasTest=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.System);await page.evaluate(async()=>{
   const cc=await System.import('cc'),get=n=>cc.director.getScene()?.getComponentInChildren(n);
   window.q={cc,get,map:()=>get('MapPageController'),garden:()=>get('GardenMapController'),view:()=>get('GardenMapThemeView')};
  });await page.waitForFunction(()=>q.map()?.ready);
  await page.evaluate(key=>{
   const p=q.map().app.snapshot();p.character.experience=30*56*55;
   for(const [theme,count]of [['fruit',0],['pet',20],['ocean',40]])for(let n=1;n<=count;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:3000,bestStars:2};
   q.cc.sys.localStorage.setItem(key,JSON.stringify(p));q.map().reloadProgress();
   q.cc.sys.localStorage.setItem('guolianmeng.garden.route.preview.view.v1',JSON.stringify({'chapter.fruit.intro':{currentNumber:1,offset:999999,layoutVersion:14}}));
  },key);
  for(const [theme,current]of [['fruit',1],['pet',21],['ocean',41]]){
   const before=await page.evaluate(key=>q.cc.sys.localStorage.getItem(key),key);
   await page.evaluate(theme=>q.map().enterGarden('world.'+theme),theme);await page.waitForFunction(()=>q.garden()?.model&&!q.garden().busy);
   const result=await page.evaluate(()=>{
    const c=q.garden(),m=c.model,v=q.view(),s=v.getComponent(q.cc.ScrollView);
    return {garden:m.gardenId,current:m.currentNumber,end:m.maxPreview,future:m.levels.filter(l=>l.number>m.currentNumber).map(l=>({number:l.number,state:l.state})),
     continueId:m.continueId,scroll:s.getScrollOffset().y,maxScroll:s.getMaxScrollOffset().y,unlockAll:m.unlockAll};
   });
   assert.equal(result.garden,`chapter.${theme}.intro`);assert.equal(result.current,current);assert.equal(result.end,current+20);assert.equal(result.future.length,20);
   assert.ok(result.future.every(l=>l.state==='locked'));assert.equal(result.unlockAll,false);assert.equal(result.continueId,`${theme}.intro.${String(current).padStart(3,'0')}`);
   assert.ok(result.scroll>=0&&result.scroll<=result.maxScroll+.1,'old 70-level scroll offsets must be clamped to the shorter map');
   await page.evaluate(n=>q.garden().enterNumber(n),current+21);assert.equal(await page.evaluate(()=>q.garden().dialogs?.kind||'none'),'none');
   await page.evaluate(n=>q.garden().enterNumber(n),current+20);await page.waitForFunction(()=>q.garden()?.dialogs?.kind==='locked'&&!q.garden().busy);
   await page.evaluate(()=>q.garden().closeDialog());await page.waitForFunction(()=>q.garden().dialogs.kind==='none');
   await page.evaluate(n=>q.view().focus(n),current+20);await page.waitForTimeout(200);await page.screenshot({path:`${out}/${theme}-end.png`});
   assert.equal(await page.evaluate(key=>q.cc.sys.localStorage.getItem(key),key),before);
   cases.push(result);await page.evaluate(()=>q.garden().returnToMap());await page.waitForFunction(()=>q.map()?.ready);
  }
  assert.equal(await page.evaluate(()=>q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),'production sentinel');
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',cases,errors,failed},null,2)+'\n');console.log(JSON.stringify({status:'passed',cases:cases.map(({garden,current,end})=>({garden,current,end})),errors,failed}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error({errors,failed});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
