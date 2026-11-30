const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const out=path.resolve(process.env.ROUTE_GUIDANCE_OUTPUT||'output/route-native-flow');fs.mkdirSync(out,{recursive:true});
const base=process.env.GARDEN_ROUTE_PREVIEW_URL||'http://127.0.0.1:8791/';
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const origin=Date.now(),page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,recordVideo:{dir:out,size:{width:390,height:844}}}).catch(async error=>{await browser.close();throw error;});
 const errors=[],failed=[],checks=[],clips=[],states=[];page.setDefaultTimeout(45000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url());});
 await page.addInitScript(()=>{
  if(localStorage.getItem('route-guidance-seeded'))return;localStorage.setItem('route-guidance-seeded','1');
  localStorage.setItem('guolianmeng.local.play.v1','production sentinel');
  localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({battleGuideSeen:true,guideSeen:true,sound:false,seenBattleLessons:['pet.basics','ocean.basics','pet.bridge','pet.mushroom','pet.gates','pet.log','pet.treasure','ocean.reef','ocean.tide','ocean.shell','ocean.bubble','ocean.coral','fruit.irrigation']}));
 });
 const ready=()=>page.waitForFunction(()=>q.battle()?.board&&!q.battle().busy&&q.battle().dialogs.kind==='none');
 async function enter(theme,n){
  await page.evaluate(async({theme,n})=>{
   const app=q.battle()?.app||q.map().app,id=`${theme}.intro.${String(n).padStart(3,'0')}`;
   await Promise.all([q.nav.preloadAdventureScene('Battle'),q.nav.prepareBattle(id,app.previewLevel(id))]);
   app.start(id);await q.nav.loadAdventureScene('Battle');
  },{theme,n});await ready();await page.waitForTimeout(200);
 }
 const state=()=>page.evaluate(()=>{
  const c=q.battle(),v=c.board.routeGuidance,live=Array.from(v.visuals.values()).filter(r=>r.node.active);
  return{level:c.level.id,kind:c.app.snapshot().activeRun.board.mechanic.kind,segments:live.filter(r=>r.node.parent===v.segments).length,
   corners:live.filter(r=>r.node.parent===v.corners).length,belowPieces:v.node.parent.getSiblingIndex()<c.board.root.getChildByName('Pieces').getSiblingIndex(),angles:Array.from(new Set(live.filter(r=>r.node.parent===v.segments).map(r=>Math.round(r.node.angle)))),
   closed:live.filter(r=>r.node.parent===v.segments&&r.instance.getProperty('routeData').z===0).length};
 });
 try{
  await page.goto(base+'?atlasTest=all',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.System);
  await page.evaluate(async()=>{const cc=await System.import('cc'),get=n=>cc.director.getScene()?.getComponentInChildren(n);window.q={cc,get,map:()=>get('MapPageController'),battle:()=>get('GameplayScreen')?.controller};});
  await page.waitForFunction(()=>q.map()?.ready);await page.evaluate(()=>q.nav=System.get('chunks:///_virtual/SceneNavigation.ts'));
  await page.evaluate(()=>{
   q.checkJoins=()=>{
    const v=q.battle().board.routeGuidance,unit=v.segmentTemplate.data.getComponent(q.cc.UITransform).width;
    const parts=Array.from(v.visuals.values()).filter(r=>r.node.active).map(r=>{
     const box=r.node.getComponent(q.cc.UITransform),data=r.instance.getProperty('routeData'),geometry=r.instance.getProperty('geometryData');
     const corner=data.w>.5,radius=geometry.z*unit;
     const from=box.convertToWorldSpaceAR(new q.cc.Vec3(corner?0:-box.width/2,corner?-geometry.w*radius:0));
     const to=box.convertToWorldSpaceAR(new q.cc.Vec3(corner?radius:box.width/2,0));
     return{from,to,start:data.x,end:data.x+data.y,period:r.instance.getProperty('flowParams').y,corner};
    });
    let joins=0;for(const a of parts)for(const b of parts)if(a!==b&&q.cc.Vec3.distance(a.to,b.from)<.02){
     const mismatch=Math.abs(a.end-b.start),phase=Math.min(mismatch%a.period,a.period-mismatch%a.period);
     if(phase>.001)throw Error('Route phase is discontinuous at a native joint: '+phase);joins++;
    }
    return{parts:parts.length,joins};
   };
  });
  await enter('pet',20);const forest=await state();assert.equal(forest.segments,0);assert.equal(forest.corners,0);states.push(forest);
  for(const [theme,n,name]of [['fruit',171,'irrigation']]){
   await enter(theme,n);const current=await state();assert.ok(current.segments>0);assert.ok(current.corners>0);assert.equal(current.belowPieces,true);assert.ok(current.closed>0);current.joints=await page.evaluate(()=>q.checkJoins());assert.ok(current.joints.joins>0);states.push(current);
   const before=await page.evaluate(()=>q.battle().app.snapshot());
   clips.push({name,start:(Date.now()-origin)/1000,duration:4});await page.waitForTimeout(4000);await page.screenshot({path:out+'/'+name+'.png'});
   const retained=await page.evaluate(async()=>{const c=q.battle(),v=c.board.routeGuidance,old=Array.from(v.visuals.values()).map(r=>r.node.uuid);
    await c.board.render(c.app.snapshot().activeRun.board,c.theme);
    return{old,next:Array.from(v.visuals.values()).map(r=>r.node.uuid)};});
   assert.deepEqual(retained.next,retained.old);assert.deepEqual(await page.evaluate(()=>q.battle().app.snapshot()),before);
  }
  await enter('pet',133);const merged=await state();assert.equal(merged.segments,0);assert.equal(merged.corners,0);states.push(merged);
  await enter('ocean',137);assert.equal(await page.evaluate(()=>q.battle().board.routeGuidance.node.active),false);
  assert.ok(await page.evaluate(()=>q.battle().board.root.getChildByName('Tiles').getComponentsInChildren(q.cc.Sprite).some(s=>s.customMaterial?.name?.includes('Ocean'))),'ocean keeps its existing water material');
  await enter('fruit',171);
  checks.push('forest no longer renders road animation; irrigation retains native flow below pieces; ocean keeps existing water only');

  const native=await page.evaluate(async()=>{
   const c=q.battle(),v=c.board.routeGuidance,p=v.segmentTemplate,n=p.data,box=n.getComponent(q.cc.UITransform),s=n.getComponent(q.cc.Sprite),m=v.brookMaterial;
   q.nativeBefore={radius:v.cornerRadius,size:box.contentSize.clone(),position:n.position.clone(),scale:n.scale.clone(),angle:n.angle,color:s.color.clone(),flow:m.getProperty('flowParams').clone(),tint:m.getProperty('flowColor').clone()};
   v.cornerRadius=37;box.setContentSize(box.width,120);n.setPosition(3,-4);n.angle=11;n.setScale(1,1.15,1);s.color=new q.cc.Color(200,220,255);
   const flow=m.getProperty('flowParams').clone();flow.x=.43;m.setProperty('flowParams',flow);m.setProperty('flowColor',new q.cc.Vec4(.85,.45,1,.87));p.compileCreateFunction();
   for(const r of v.visuals.values()){r.node.removeFromParent();r.node.destroy();}v.visuals.clear();
   await c.board.render(c.app.snapshot().activeRun.board,c.theme);
   q.nativeState=()=>{const v=q.battle().board.routeGuidance,r=Array.from(v.visuals.values()).find(r=>r.node.active&&r.node.parent===v.segments),b=r.node.getComponent(q.cc.UITransform);
    return{radius:v.cornerRadius,cornerRadii:Array.from(new Set(Array.from(v.visuals.values()).filter(r=>r.node.active&&r.node.parent===v.corners).map(r=>r.instance.getProperty('geometryData').z))),height:b.height,color:[r.sprite.color.r,r.sprite.color.g,r.sprite.color.b],scaleY:r.node.scale.y,angleOffset:r.angle,offset:[r.offset.x,r.offset.y],speed:r.instance.getProperty('flowParams').x,tint:Array.from(['x','y','z','w'],k=>r.instance.getProperty('flowColor')[k])};};
   return q.nativeState();
  });
  assert.equal(native.radius,37);assert.ok(native.cornerRadii.every(r=>Math.abs(r-.37)<.001));assert.equal(native.height,120);assert.deepEqual(native.color,[200,220,255]);assert.ok(Math.abs(native.scaleY-1.15)<.001);assert.equal(native.angleOffset,11);assert.deepEqual(native.offset,[3,-4]);assert.ok(Math.abs(native.speed-.43)<.001);assert.ok(Math.abs(native.tint[0]-.85)<.001);
  for(const [width,height]of [[360,640],[430,932],[390,844]]){await page.setViewportSize({width,height});await page.evaluate(async()=>{const c=q.battle();await c.board.render(c.app.snapshot().activeRun.board,c.theme);});assert.deepEqual(await page.evaluate(()=>q.nativeState()),native);}
  await page.screenshot({path:out+'/authoring-persisted.png'});
  checks.push('native template height, tint, rotation offset, scale, position and material speed/color survive repeated rendering and viewport changes');
  await page.evaluate(async()=>{
   const c=q.battle(),v=c.board.routeGuidance,p=v.segmentTemplate,n=p.data,b=q.nativeBefore;v.cornerRadius=b.radius; n.getComponent(q.cc.UITransform).setContentSize(b.size);n.setPosition(b.position);n.setScale(b.scale);n.angle=b.angle;n.getComponent(q.cc.Sprite).color=b.color;
   v.brookMaterial.setProperty('flowParams',b.flow);v.brookMaterial.setProperty('flowColor',b.tint);p.compileCreateFunction();
   for(const r of v.visuals.values()){r.node.removeFromParent();r.node.destroy();}v.visuals.clear();await c.board.render(c.app.snapshot().activeRun.board,c.theme);
  });

  const probe=await page.evaluate(()=>{const c=q.battle();q.probeHidden=c.board.root.children.filter(n=>n!==c.board.routeGuidance.node.parent&&n.active);q.probeHidden.forEach(n=>n.active=false);q.probeHud=c.hud.root.active;c.hud.root.active=false;return JSON.stringify(c.app.snapshot());});
  await page.screenshot({path:out+'/flow-frame-a.png'});await page.waitForTimeout(270);await page.screenshot({path:out+'/flow-frame-b.png'});
  const decode=file=>execFileSync('/opt/homebrew/bin/ffmpeg',['-v','error','-i',file,'-f','rawvideo','-pix_fmt','rgba','pipe:1'],{maxBuffer:16*1024*1024});
  const frameA=decode(out+'/flow-frame-a.png'),frameB=decode(out+'/flow-frame-b.png');assert.equal(frameA.length,frameB.length);let changed=0;
  for(let i=0;i<frameA.length;i+=4)if(Math.max(Math.abs(frameA[i]-frameB[i]),Math.abs(frameA[i+1]-frameB[i+1]),Math.abs(frameA[i+2]-frameB[i+2]))>12)changed++;
  const diff={changed};
  assert.ok(diff.changed>80,'the guide-only shader must animate in rendered pixels');
  assert.equal(await page.evaluate(()=>JSON.stringify(q.battle().app.snapshot())),probe);
  await page.evaluate(()=>{q.probeHidden.forEach(n=>n.active=true);q.battle().hud.root.active=q.probeHud;});
  checks.push('the GPU guide alone changes rendered pixels over time while gameplay state remains identical');

  const touch=await page.evaluate(()=>{const c=q.battle(),board=c.app.snapshot().activeRun.board,t=c.board.root.getComponent(q.cc.UITransform),r=document.querySelector('canvas').getBoundingClientRect(),size=q.cc.view.getVisibleSize();
   return{revision:c.app.snapshot().activeRun.boardRevision,points:c.app.hint().map(id=>{const p=t.convertToWorldSpaceAR(c.board.position(board.cells.find(c=>c.id===id)));return{x:r.x+p.x/size.width*r.width,y:r.y+(1-p.y/size.height)*r.height};})};});
  await page.mouse.move(touch.points[0].x,touch.points[0].y);await page.mouse.down();for(const p of touch.points)await page.mouse.move(p.x,p.y,{steps:2});await page.mouse.up();
  await page.waitForFunction(revision=>!q.battle().busy&&q.battle().app.snapshot().activeRun.boardRevision!==revision,touch.revision);
  assert.equal(await page.evaluate(()=>q.battle().app.snapshot().activeRun.board.turn),1);
  assert.ok((await page.evaluate(()=>q.checkJoins())).joins>0);
  checks.push('a real pointer connection still reaches the board through the guide overlay and updates the route after refill');
  assert.equal(await page.evaluate(()=>q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),'production sentinel');assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  const video=page.video();await page.close();const recorded=await video.path();
  for(const clip of clips){execFileSync('/opt/homebrew/bin/ffmpeg',['-y','-ss',String(clip.start+.4),'-i',recorded,'-t','3.2','-an','-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart',out+'/'+clip.name+'.mp4'],{stdio:'ignore'});}
  const report={status:'passed',checks,states,native,diff,errors,failed,clips};fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error({errors,failed});console.error(e);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
