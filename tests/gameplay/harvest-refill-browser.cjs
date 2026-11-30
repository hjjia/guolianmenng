const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
const baseline=process.argv.includes('--baseline'),tag=process.env.HARVEST_REFILL_TAG||(baseline?'before':'after');
const out='temp/gameplay-checks/harvest-refill/';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[];page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.stack||e.message));
 try{
  await page.goto(process.env.PARK_MAP_PREVIEW_URL||'http://127.0.0.1:8767/maps/',{waitUntil:'networkidle'});
  await page.evaluate(async src=>{
   const cc=await System.import('cc');window.h={cc,m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,best:eval('('+src+')'),clock:0,gaps:[],openGap:null};
   h.fonts=root=>root.getComponentsInChildren(cc.Label).map(l=>({name:l.node.name,text:l.string,font:l.font?.uuid||null,system:l.useSystemFont,bold:l.isBold,size:l.fontSize}));
  },bestConnection.toString());
  await page.waitForFunction(()=>h.m()?.ready);
  // This presentation fixture skips to level 15 without awarding campaign progress.
  await page.evaluate(()=>{System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll=true;});
  await page.evaluate(async()=>{
   // Keep the original long-harvest recipe as a compatibility/performance fixture after retuning.
   const level=System.get('chunks:///_virtual/InfiniteGardenLevels.ts').generateLegacyGardenLevel('chapter.fruit.intro',15);
   const campaign=System.get('chunks:///_virtual/LocalLevelCatalog.ts').LOCAL_CAMPAIGN;
   const {LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts');
   const app=new LocalPlaySession(h.cc.sys.localStorage,{...campaign,resolve:id=>id===level.id?level:campaign.resolve(id)});
   app.start(level.id);await new Promise((resolve,reject)=>h.cc.director.loadScene('Battle',e=>e?reject(e):resolve()));
  });
  await page.waitForFunction(()=>h.b()?.board&&!h.b().busy&&h.b().dialogs.kind==='intro');
  const introFonts=await page.evaluate(()=>h.fonts(h.b().dialogs.root));
  await page.evaluate(()=>{const c=h.b();c.dialogs.actionNode('StartLevel').emit(h.cc.Button.EventType.CLICK);c.board.stopGuide();
   const original=c.board.playHarvest;
   c.board.playHarvest=function(plan,...args){h.plan={conversions:plan.conversions.length,waves:plan.waves.length,emptyWaves:plan.waves.filter(w=>!w.cleared.length).length,actualWaves:plan.waves.filter(w=>w.cleared.length).length};return original.call(this,plan,...args);};
   h.watch=()=>{h.clock+=h.cc.game.deltaTime;const c=h.b();if(!c?.board||!c.presentation)return;
    if(c.board.nodes.size===0&&h.openGap===null)h.openGap={start:h.clock,wall:performance.now()};
    if(c.board.nodes.size>0&&h.openGap!==null){h.gaps.push({gameSeconds:h.clock-h.openGap.start,wallMilliseconds:performance.now()-h.openGap.wall});h.openGap=null;}
   };h.cc.director.on(h.cc.Director.EVENT_AFTER_UPDATE,h.watch);
  });
  let moves=0;
  while(await page.evaluate(()=>h.b().app.snapshot().activeRun.board.status==='ready')){
   assert(moves++<40);
   await page.evaluate(()=>{const c=h.b(),board=c.app.snapshot().activeRun.board,adj=(b,a,z)=>{const x=b.cells.find(c=>c.id===a),y=b.cells.find(c=>c.id===z);return !!x?.active&&!!y?.active&&Math.max(Math.abs(x.row-y.row),Math.abs(x.col-y.col))===1;};c.submit(h.best(board,adj)||c.app.hint());});
   await page.waitForFunction(()=>!h.b().busy);
  }
  await page.waitForFunction(()=>h.b().dialogs.kind==='result'&&!h.b().busy);
  const report=await page.evaluate(()=>{const c=h.b();h.cc.director.off(h.cc.Director.EVENT_AFTER_UPDATE,h.watch);
   const cells=c.app.snapshot().activeRun.board.cells.filter(v=>v.piece),visiblePieces=Array.from(c.board.nodes.values()).filter(n=>{const v=n.getChildByName('PieceVisual');return n.activeInHierarchy&&v?.activeInHierarchy&&v.scale.x>.5&&v.scale.y>.5;}).length;
   const positionsCorrect=cells.every(cell=>c.board.nodes.get(cell.id)?.position.equals(c.board.position(cell),.01));
   return {plan:h.plan,gaps:h.gaps,hudFonts:h.fonts(c.hud.root),resultFonts:h.fonts(c.dialogs.root),outcome:c.app.settlement().outcome,pieces:c.board.nodes.size,visiblePieces,positionsCorrect,modelPieces:cells.length,profile:c.app.snapshot()};});
  report.status='passed';report.moves=moves;report.introFonts=introFonts;report.errors=errors;
  assert.equal(report.outcome,'won');assert(report.plan.emptyWaves>=5,'Use a real long-harvest win to exercise already-cleared scheduled targets');assert(report.gaps.length>0);assert.equal(report.pieces,report.modelPieces);assert.equal(report.visiblePieces,report.modelPieces);assert(report.positionsCorrect);assert.deepEqual(errors,[]);
  if(!baseline){assert(Math.max(...report.gaps.map(g=>g.gameSeconds))<.6,'An empty board must begin refilling without waiting for empty scheduled waves');
   const font='89b43a83-21cb-58bb-a4a5-cd0c787edf3a';
   for(const l of [...report.hudFonts,...report.introFonts,...report.resultFonts])assert(l.font===font&&!l.system&&!l.bold,JSON.stringify(l));
  }
  await page.waitForTimeout(300);await page.screenshot({path:out+tag+'-result.png'});
  fs.writeFileSync(out+tag+'.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:'passed',tag,plan:report.plan,gaps:report.gaps,outcome:report.outcome,pieces:report.pieces,errors}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
