/** Change native authoring data, refresh and recycle; the runtime must honor the edited asset. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/map-authoring';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[],checks=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(45000);
 try{
  await page.goto((process.env.GARDEN_ROUTE_PREVIEW_URL||'http://127.0.0.1:8789/')+'?atlasTest=all',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.System);await page.evaluate(async()=>{
   const cc=await System.import('cc'),scene=()=>cc.director.getScene(),get=name=>scene()?.getComponentInChildren(name);
   window.q={cc,scene,get,map:()=>get('MapPageController'),garden:()=>get('GardenMapController'),view:()=>get('GardenMapThemeView')};
  });
  await page.waitForFunction(()=>q.map()?.ready);await page.evaluate(()=>q.map().enterGarden('world.fruit'));
  await page.waitForFunction(()=>q.garden()?.model&&!q.garden().busy);
  const container=await page.evaluate(async()=>{
   const v=q.view(),template=v.contentTemplate,box=template.data.getComponent(q.cc.UITransform),layers=template.data.getComponent('GardenMapContentView');
   const oldWidth=box.width,widget=layers.landmarks.getComponent(q.cc.Widget),oldBottom=widget.bottom;
   box.width=804;widget.bottom=27;template.compileCreateFunction();
   if(!await v.showGarden(v.currentGardenId))throw Error(v.lastError);v.render(q.garden().model,{stage:1});
   const root=v.currentContent,content=root.getComponent('GardenMapContentView'),width=root.getComponent(q.cc.UITransform).width;
   q.garden().refreshView();v.focus(21);v.focus(1);
   const state={width,after:root.getComponent(q.cc.UITransform).width,layers:root.children.map(n=>n.name),
    anchored:Math.abs(content.landmarks.position.y+root.getComponent(q.cc.UITransform).height-27)<.01,
    allLevelsInLayer:v.segments.every(s=>s.node.parent===content.levels),frontierInLayer:v.frontier.parent===content.frontier};
   box.width=oldWidth;widget.bottom=oldBottom;template.compileCreateFunction();
   if(!await v.showGarden(v.currentGardenId))throw Error(v.lastError);v.render(q.garden().model,{stage:1});
   return state;
  });
  assert.equal(container.width,804);assert.equal(container.after,804);assert.equal(container.anchored,true);
  assert.deepEqual(container.layers,['Scenery','Levels','Landmarks','Portraits','Frontier']);assert.ok(container.allLevelsInLayer&&container.frontierInLayer);
  checks.push('native content prefab owns width, layer hierarchy and landmark anchoring across refresh and reuse');

  const portrait=await page.evaluate(async()=>{
   const g=q.garden(),v=q.view(),marker=g.marker,template=v.contentTemplate,authored=template.data.getComponent('GardenMapContentView').portraits;
   const position=authored.position.clone(),scale=authored.scale.clone(),opacity=authored.getComponent(q.cc.UIOpacity),alpha=opacity.opacity;
   authored.setPosition(23,-17);authored.setScale(.87,.91,1);opacity.opacity=187;template.compileCreateFunction();
   try{
    if(!await v.showGarden(v.currentGardenId))throw Error(v.lastError);v.render(g.model,{stage:1});g.refreshView();
    const original=marker.portrait,states=[];
    for(const n of [1,70,1,41,1]){
     v.focus(n);g.refreshView();
     await new Promise(resolve=>q.cc.director.once(q.cc.Director.EVENT_AFTER_DRAW,resolve));
     const layer=v.portraitLayer,target=marker.target;
     if(!target){states.push({hidden:!marker.portrait.activeInHierarchy});continue;}
     const pedestal=target.getChildByName('Pedestal'),box=pedestal.getComponent(q.cc.UITransform);
     const expected=target.getComponent(q.cc.UITransform).convertToWorldSpaceAR(new q.cc.Vec3(
      pedestal.position.x+marker.levelPortraitOffsetX,pedestal.position.y+(1-box.anchorY)*box.height*pedestal.scale.y+marker.levelPortraitOffsetY));
     const actual=marker.portrait.worldPosition,content=v.currentContent.getComponent('GardenMapContentView');
     states.push({aboveLevels:layer.getSiblingIndex()>content.levels.getSiblingIndex(),parent:marker.portrait.parent===layer,
      effectWithPoint:marker.effect.parent===target,reused:marker.portrait===original,
      aligned:Math.abs(actual.x-expected.x)<.01&&Math.abs(actual.y-expected.y)<.01,
      alpha:layer.getComponent(q.cc.UIOpacity).opacity,expectedAlpha:Math.round(187*target.getComponent(q.cc.UIOpacity).opacity/255),
      x:layer.position.x,y:layer.position.y,scaleX:layer.scale.x,scaleY:layer.scale.y});
    }
    marker.hide();await new Promise(resolve=>q.cc.director.once(q.cc.Director.EVENT_AFTER_DRAW,resolve));
    const hidden=!marker.portrait.activeInHierarchy;g.refreshView();return {states,hidden};
   }finally{
    authored.setPosition(position);authored.setScale(scale);opacity.opacity=alpha;template.compileCreateFunction();
    if(!await v.showGarden(v.currentGardenId))throw Error(v.lastError);v.render(g.model,{stage:1});g.refreshView();
   }
  });
  for(const state of portrait.states){
   if('hidden'in state){assert.equal(state.hidden,true);continue;}
   assert.ok(state.aboveLevels&&state.parent&&state.effectWithPoint&&state.reused&&state.aligned);
   assert.equal(state.alpha,state.expectedAlpha);assert.equal(state.x,23);assert.equal(state.y,-17);
   assert.ok(Math.abs(state.scaleX-.87)<.000001&&Math.abs(state.scaleY-.91)<.000001);
  }
  assert.equal(portrait.hidden,true);assert.ok(portrait.states.filter(s=>s.parent).length>=3);
  checks.push('portrait draws above every level and preserves authored transforms, fade and reuse without lifting token effects');

  const background=await page.evaluate(async()=>{
   const v=q.view(),prefab=q.cc.assetManager.getBundle('garden-map-art').get('layouts/fruit_dew/LoopA',q.cc.Prefab);
   const node=prefab.data.getChildByName('Background'),box=node.getComponent(q.cc.UITransform),sprite=node.getComponent(q.cc.Sprite);
   const before={width:box.width,height:box.height,position:node.position.clone(),material:sprite.customMaterial};
   box.setContentSize(760,1980);node.setPosition(12,-990);sprite.customMaterial=v.routeTransition;prefab.compileCreateFunction();
   if(!await v.showGarden(v.currentGardenId))throw Error(v.lastError);v.render(q.garden().model,{stage:1});
   const state={width:v.background.width,height:v.background.tileHeight,tiles:v.background.tiles.map(t=>({x:t.node.position.x,
    width:t.node.getComponent(q.cc.UITransform).width,material:t.node.getComponent(q.cc.Sprite).customMaterial===sprite.customMaterial}))};
   box.setContentSize(before.width,before.height);node.setPosition(before.position);sprite.customMaterial=before.material;prefab.compileCreateFunction();
   if(!await v.showGarden(v.currentGardenId))throw Error(v.lastError);v.render(q.garden().model,{stage:1});return state;
  });
  assert.equal(background.width,760);assert.equal(background.height,1980);assert.ok(background.tiles.every(t=>t.x===12&&t.width===760&&t.material));
  checks.push('background dimensions, placement and material come from the authored loop prefab');

  const recovery=await page.evaluate(async()=>{
   const v=q.view(),prefab=q.cc.assetManager.getBundle('garden-map-art').get('layouts/fruit_dew/LoopA',q.cc.Prefab);
   const segment=prefab.data.getComponent('GardenSegmentView'),oldStep=segment.loopStep,oldContent=v.currentContent;
   segment.loopStep=0;prefab.compileCreateFunction();
   try{
    const accepted=await v.showGarden(v.currentGardenId),error=v.lastError;
    const same=v.currentContent===oldContent,active=oldContent.activeInHierarchy;
    v.render(q.garden().model,{stage:21});v.focus(1);
    return {accepted,error,same,active,current:v.levelAnchor(1)!==null};
   }finally{segment.loopStep=oldStep;prefab.compileCreateFunction();}
  });
  assert.equal(recovery.accepted,false);assert.match(recovery.error,/循环步长/);
  assert.ok(recovery.same&&recovery.active&&recovery.current);
  checks.push('invalid authored loop settings report an error and preserve the active map');

  const point=await page.evaluate(()=>{
   const v=q.view(),anchor=v.segments[0].anchors[0],p=anchor.getComponentInChildren('GardenLevelPointView');
   const normal=p.numberLabel,current=p.currentNumberLabel,normalBox=normal.getComponent(q.cc.UITransform);
   normal.fontSize=31;normal.color=new q.cc.Color(100,33,66);normal.node.setPosition(13,-9);normalBox.height=83;
   current.fontSize=52;current.color=new q.cc.Color(73,160,220);current.node.setPosition(-11,7);
   p.pedestal.color=new q.cc.Color(200,170,140);
   for(const state of [1,0,2,3,1])p.render({theme:0,level:1,state,stars:2});
   for(const n of [70,1,41,1]){v.focus(n);q.garden().refreshView();}
   return {normal:{font:normal.fontSize,color:[normal.color.r,normal.color.g,normal.color.b],x:normal.node.position.x,y:normal.node.position.y,height:normalBox.height},
    current:{font:current.fontSize,color:[current.color.r,current.color.g,current.color.b],x:current.node.position.x,y:current.node.position.y},
    pedestal:[p.pedestal.color.r,p.pedestal.color.g,p.pedestal.color.b],active:[normal.node.active,current.node.active],number:current.string};
  });
  assert.deepEqual(point.normal,{font:31,color:[100,33,66],x:13,y:-9,height:83});
  assert.deepEqual(point.current,{font:52,color:[73,160,220],x:-11,y:7});assert.deepEqual(point.pedestal,[200,170,140]);
  assert.deepEqual(point.active,[false,true]);assert.equal(point.number,'1');
  checks.push('native label font, color, position and pedestal tint survive all states and recycled level bindings');

  const anchors=await page.evaluate(()=>{
   const v=q.view(),segment=v.segments[0],anchor=segment.anchors[0];
   for(const s of v.segments)s.followRoad=false;anchor.setPosition(137,anchor.position.y);
   for(const n of [70,1,41,1]){v.focus(n);q.garden().refreshView();}
   const manual=anchor.position.x;
   for(const s of v.segments)s.followRoad=true;v.render(q.garden().model,{stage:1});const before=anchor.position.x;
   segment.roadOffsetsX[0]=23;v.render(q.garden().model);const edited=anchor.position.x;
   for(const n of [70,1,41,1]){v.focus(n);q.garden().refreshView();}
   return {manual,before,edited,after:anchor.position.x};
  });
  assert.equal(anchors.manual,137);assert.ok(Math.abs(anchors.edited-anchors.before-23)<.01);assert.ok(Math.abs(anchors.after-anchors.edited)<.01);
  checks.push('manual anchors and authored road offsets remain stable through map recycling');

  const fog=await page.evaluate(()=>{
   const v=q.view();v.focus(70);const f=v.frontier.getComponent('GardenFrontierView'),oldY=f.node.position.y;
   f.pointGap+=41;f.coverageHeight=3200;f.fitEdgeToFrame=false;f.edgeHeight=317;
   f.fillColors[0]=new q.cc.Color(122,111,100);f.edgeColors[0]=new q.cc.Color(131,145,159);
   q.garden().refreshView();v.focus(70);
   const gap=f.node.position.y-oldY-(317-640),box=f.node.getComponent(q.cc.UITransform);box.width=760;
   f.applyTheme(0,4200);const extended=f.opaqueBody.getComponent(q.cc.UITransform).height;
   f.applyTheme(0);return {gap,configured:f.coverageHeight,extended,restored:f.opaqueBody.getComponent(q.cc.UITransform).height,
    width:f.opaqueBody.getComponent(q.cc.UITransform).width,edge:f.paintedEdge.getComponent(q.cc.UITransform).height,
    fill:[f.opaqueBody.color.r,f.opaqueBody.color.g,f.opaqueBody.color.b],tint:[f.paintedEdge.color.r,f.paintedEdge.color.g,f.paintedEdge.color.b]};
  });
  assert.ok(Math.abs(fog.gap-41)<.01);assert.equal(fog.configured,3200);assert.equal(fog.extended,4200);assert.equal(fog.restored,3200);
  assert.equal(fog.width,760);assert.equal(fog.edge,317);assert.deepEqual(fog.fill,[122,111,100]);assert.deepEqual(fog.tint,[131,145,159]);
  checks.push('frontier theme, width, coverage, edge height and gap follow native configuration without mutating it');

  const animation=await page.evaluate(async()=>{
   const v=q.view();v.focus(1);const p=v.segments[0].anchors[0].getComponentInChildren('GardenLevelPointView'),fx=p.effect;
   const template=fx.themeEffects[0],oldScale=template.data.scale.clone();template.data.setScale(.81,.81,1);template.compileCreateFunction();
   fx.setCurrent(true,1,1);fx.setCurrent(true,0,1);
   const scale=fx.visualRoot.children[0].scale.x;fx.playCompletion();fx.setCurrent(false,0,1);
   await new Promise(r=>setTimeout(r,fx.completionClip.duration*1000+200));
   const hidden=!fx.node.active;fx.setCurrent(true,0,1);
   await new Promise(r=>setTimeout(r,fx.idleClip.duration*1000+100));
   const opacity=fx.visualRoot.getComponent(q.cc.UIOpacity).opacity;
   const graphics=v.currentContent.getComponentsInChildren(q.cc.Graphics).length;
   template.data.setScale(oldScale);template.compileCreateFunction();return {scale,hidden,opacity,graphics};
  });
  assert.ok(Math.abs(animation.scale-.81)<.000001);assert.equal(animation.hidden,true);assert.equal(animation.opacity,255);assert.equal(animation.graphics,0);
  checks.push('current-level effects use native theme prefabs and clips; completion lifecycle and prefab edits work');

  for(const size of [{width:430,height:932},{width:360,height:640},{width:390,height:844}]){
   await page.setViewportSize(size);await page.waitForTimeout(200);
   const style=await page.evaluate(()=>{const v=q.view();v.focus(1);q.garden().refreshView();const p=v.segments[0].anchors[0].getComponentInChildren('GardenLevelPointView');
    return {font:p.currentNumberLabel.fontSize,color:[p.currentNumberLabel.color.r,p.currentNumberLabel.color.g,p.currentNumberLabel.color.b],gap:v.frontier.getComponent('GardenFrontierView').pointGap};});
   assert.equal(style.font,52);assert.deepEqual(style.color,[73,160,220]);assert.equal(style.gap,117);
  }
  checks.push('authored text and frontier settings survive viewport changes');

  await page.screenshot({path:out+'/edited-authoring.png'});assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,container,portrait,background,recovery,point,anchors,fog,animation,errors},null,2)+'\n');
  console.log(JSON.stringify({status:'passed',checks,errors}));
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(errors);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
