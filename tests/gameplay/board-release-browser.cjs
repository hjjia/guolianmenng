// Physical mouse/touch regression: releasing outside a board is an END, not an OS cancellation.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { inspect, ready, tap, gesture } = require('./browser-helpers.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const output = path.resolve(process.env.BOARD_RELEASE_OUTPUT || 'temp/gameplay-checks/board-release');
fs.mkdirSync(output, { recursive: true });
const url = process.env.BOARD_RELEASE_URL || 'http://127.0.0.1:8767/';

(async () => {
 const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--use-angle=swiftshader','--enable-webgl']});
 const errors=[], checks=[];
 try {
  for (const mode of ['touch','mouse']) {
   const context=await browser.newContext({viewport:{width:720,height:1280},hasTouch:true});
   let page;
   const open = async () => {
    page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url,{waitUntil:'networkidle'});await page.evaluate(async()=>window.cc=await System.import('cc'));
    await page.waitForFunction(()=>!!cc.director.getScene());
    await page.evaluate(()=>{const prefs=JSON.parse(localStorage.getItem('guolianmeng.ui.preferences.v1')||'{}');prefs.battleGuideSeen=true;localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify(prefs));});
    await page.evaluate(async()=>{if(cc.director.getScene().name!=='Battle')await new Promise((resolve,reject)=>cc.director.loadScene('Battle',e=>e?reject(e):resolve()));});
   };
   const fresh = async () => {await page.evaluate(()=>cc.director.getScene().getComponentInChildren('GameplayScreen').controller.startLevel('fruit.intro.001'));await ready(page,'intro');await tap(page,'StartLevel');await ready(page,'none');};
   const state = () => page.evaluate(()=>{const c=cc.director.getScene().getComponentInChildren('GameplayScreen').controller;return {profile:c.app.snapshot(),enabled:c.board.enabled,busy:c.busy,dialog:c.dialogs.kind,selected:[...c.board.selected],viewTurn:c.board.state.turn,events:window.releaseEvents||[]};});
   const trail = count => page.evaluate(count=>{
    const c=cc.director.getScene().getComponentInChildren('GameplayScreen').controller,b=c.app.snapshot().activeRun.board;
    for(const last of b.cells.filter(cell=>cell.active&&cell.piece&&(cell.row===0||cell.row===b.rows-1||cell.col===0||cell.col===b.cols-1))){
     const walk=path=>{if(path.length===count)return path.map(c=>c.id).reverse();for(const next of b.cells.filter(cell=>cell.active&&cell.piece?.kind===last.piece.kind&&!path.includes(cell)&&Math.abs(cell.row-path.at(-1).row)<=1&&Math.abs(cell.col-path.at(-1).col)<=1)){const found=walk([...path,next]);if(found)return found;}return null;};
     const found=walk([last]);if(found)return found;
    }throw Error('No edge trail');
   },count);
   const pointOutside = (ids, outside) => page.evaluate(({ids,outside})=>{
    const c=cc.director.getScene().getComponentInChildren('GameplayScreen').controller,b=c.app.snapshot().activeRun.board,last=b.cells.find(cell=>cell.id===ids.at(-1)),p=c.board.position(last).clone();
    if(outside){const box=c.board.root.getComponent(cc.UITransform);if(last.col===0)p.x=-box.width/2-10;else if(last.col===b.cols-1)p.x=box.width/2+10;else if(last.row===0)p.y=-box.height/2-10;else p.y=box.height/2+10;}
    else {if(last.col===0)p.x-=45;else if(last.col===b.cols-1)p.x+=45;else if(last.row===0)p.y-=45;else p.y+=45;}
    const world=c.board.root.getComponent(cc.UITransform).convertToWorldSpaceAR(p),canvas=document.querySelector('#GameCanvas').getBoundingClientRect(),size=cc.view.getVisibleSize();
    return {x:canvas.x+world.x/size.width*canvas.width,y:canvas.y+(size.height-world.y)/size.height*canvas.height};
   },{ids,outside});
   const drag = async (ids, outside, cancel=false) => {
    await page.evaluate(()=>{const c=cc.director.getScene().getComponentInChildren('GameplayScreen').controller;window.releaseEvents=[];for(const type of [cc.Node.EventType.TOUCH_END,cc.Node.EventType.TOUCH_CANCEL])c.board.root.once(type,e=>releaseEvents.push({type:e.type,source:e.getEventCode()}));});
    const points=await inspect(page,'points',ids),end=await pointOutside(ids,outside);
    if(mode==='mouse'){
     await page.mouse.move(points[0].x,points[0].y);await page.mouse.down();for(const p of points.slice(1))await page.mouse.move(p.x,p.y,{steps:4});await page.mouse.move(end.x,end.y,{steps:4});await page.mouse.up();
    }else{
     const cdp=await page.context().newCDPSession(page);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...points[0],id:1}]});
     for(const p of [...points.slice(1),end]){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,id:1}]});await page.waitForTimeout(30);}
     await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await cdp.detach();
    }
   };
   await open();await ready(page,'intro');await tap(page,'StartLevel');await ready(page,'none');
   const untouched=(await state()).profile;await page.close();await open();await ready(page,'none');assert.deepEqual((await state()).profile,untouched);
   await drag(await trail(3),true);await page.waitForTimeout(1400);
   let after=await state();fs.writeFileSync(path.join(output,mode+'-outside.json'),JSON.stringify(after,null,2));
   assert.equal(after.profile.activeRun.board.turn,1,JSON.stringify({mode,events:after.events,busy:after.busy,selected:after.selected}));
   await ready(page,'none');after=await state();assert.equal(after.viewTurn,1);assert.equal(after.profile.activeRun.board.steps,untouched.activeRun.board.steps-1);assert.equal(after.profile.tutorial.firstConnectionComplete,true);
   checks.push(mode+': an untouched run restores exactly and a valid edge chain commits once when released outside the board');
   await fresh();await drag(await trail(3),false);await ready(page,'none');assert.equal((await state()).profile.activeRun.board.turn,1);
   await fresh();const beforeShort=(await state()).profile;await drag(await trail(2),true);assert.deepEqual((await state()).profile,beforeShort);assert.equal((await state()).selected.length,0);
   checks.push(mode+': releases in the gap outside a piece still work; short chains outside the board spend no moves');
   if(mode==='touch'){
    await fresh();const beforeCancel=(await state()).profile;await drag(await trail(3),true,true);assert.deepEqual((await state()).profile,beforeCancel);assert.equal((await state()).selected.length,0);
    await tap(page,'HammerTool');const beforeHammer=(await state()).profile;await drag([...(await trail(1))],true);assert.deepEqual((await state()).profile,beforeHammer);await tap(page,'HammerTool');
    checks.push('genuine touch cancellation and dragging a hammer outside the board never commit or spend inventory');
    await page.evaluate(()=>cc.game._onHide());await page.waitForTimeout(100);await page.evaluate(()=>cc.game._onShow());await ready(page,'pause');await tap(page,'ResumeGame');await ready(page,'none');await gesture(page,await inspect(page,'findPath',3));await ready(page,'none');assert.equal((await state()).profile.activeRun.board.turn,1);
    checks.push('background/foreground with the real engine lifecycle resumes a playable board');
   }
   await page.screenshot({path:path.join(output,mode+'.png')});await context.close();
  }
  assert.deepEqual(errors,[]);const report={status:'passed',checks,errors};fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
