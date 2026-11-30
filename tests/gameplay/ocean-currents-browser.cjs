const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {tap,gesture}=require('./browser-helpers.cjs');
const {mechanicConnection}=require('./helpers/garden-mechanics-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const fs=require('node:fs'),assert=require('node:assert/strict');
const url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8879/',out='temp/gameplay-checks/ocean-currents';fs.mkdirSync(out,{recursive:true});
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const errors=[],cases=[];
    try{for(const name of process.env.OCEAN_MAP_ONLY?[]:['ocean-turns','ocean-bubble','ocean-reef','ocean-shell']){
        const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true});page.setDefaultTimeout(60000);
        page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Ignored attempt to cancel'))errors.push(m.text());});
        await page.goto(url+'?gardenTest='+name,{waitUntil:'networkidle'});
        await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),
            b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
            g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController')};});
        await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(()=>f.scene().getComponentInChildren('LaunchScreen').begin());
        const settled=()=>page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&['none','result'].includes(f.b().dialogs.kind));
        await page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='intro');await tap(page,'StartLevel');await settled();
        const initial=await page.evaluate(()=>{
            const b=f.b(),board=b.app.snapshot().activeRun.board,all=[];const visit=n=>{all.push(n);n.children.forEach(visit);};visit(b.board.root);
            const shells=board.cells.filter(c=>c.cover),reefs=board.cells.filter(c=>c.obstacle),route=board.mechanic.routes?.[0];
            return {mechanic:board.mechanic,shells:shells.map(c=>({hp:c.cover.hp,uuid:b.board.obstacleNodes.get(c.id).getChildByName('ShellVisual').getComponent(f.cc.Sprite).spriteFrame.uuid,
                expected:(c.cover.hp===2?b.art.oceanShellTwo:b.art.oceanShellOne).uuid})),
                reefs:reefs.map(c=>({cell:c.id,hp:c.obstacle.hp,uuid:b.board.obstacleNodes.get(c.id).getChildByName('ReefVisual').getComponent(f.cc.Sprite).spriteFrame.uuid,
                    expected:(c.obstacle.hp===3?b.art.oceanReefThree:c.obstacle.hp===2?b.art.oceanReefTwo:b.art.oceanReefOne).uuid})),
                badges:all.filter(n=>['IceDurability','IceHP'].includes(n.name)).length,
                curves:route?.cells.map(id=>b.board.root.getChildByPath('Tiles/Tile_'+id)?.getComponent(f.cc.Sprite)).filter(s=>s?.customMaterial===b.art.oceanCurve).length||0,
                bubbles:all.filter(n=>n.name==='BubbleConch').length,formal:f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')};
        });
        assert.equal(initial.badges,0);assert.equal(initial.formal,null);initial.shells.forEach(s=>assert.equal(s.uuid,s.expected));initial.reefs.forEach(r=>assert.equal(r.uuid,r.expected));
        if(name!=='ocean-shell')assert.ok(initial.curves>0);if(name==='ocean-bubble')assert.equal(initial.bubbles,1);
        await page.screenshot({path:out+'/'+name+'-start.png'});console.log(JSON.stringify({name,phase:'ready'}));
        if(name==='ocean-reef'){
            const cell=initial.reefs[0].cell;assert.equal(initial.reefs[0].hp,3);
            for(const hp of [2,1,0]){
                await page.evaluate(cell=>f.b().useBooster('hammer',cell),cell);await settled();
                const state=await page.evaluate(cell=>{const b=f.b(),c=b.app.snapshot().activeRun.board.cells.find(c=>c.id===cell);return {hp:c.obstacle?.hp||0,
                    uuid:b.board.obstacleNodes.get(cell)?.getChildByName('ReefVisual')?.getComponent(f.cc.Sprite).spriteFrame.uuid,
                    expected:c.obstacle?(c.obstacle.hp===2?b.art.oceanReefTwo:b.art.oceanReefOne).uuid:null};},cell);
                assert.equal(state.hp,hp);if(hp)assert.equal(state.uuid,state.expected);await page.screenshot({path:out+'/reef-'+hp+'-layers.png'});
            }
        }
        if(name==='ocean-shell'){
            const shell=await page.evaluate(()=>f.b().app.snapshot().activeRun.board.cells.find(c=>c.cover?.hp===2)?.id);assert.ok(shell);
            await page.evaluate(id=>f.b().useBooster('hammer',id),shell);await settled();
            const result=await page.evaluate(id=>{const b=f.b();return {hp:b.app.snapshot().activeRun.board.cells.find(c=>c.id===id).cover?.hp,
                    uuid:b.board.obstacleNodes.get(id).getChildByName('ShellVisual').getComponent(f.cc.Sprite).spriteFrame.uuid,expected:b.art.oceanShellOne.uuid};},shell);
            assert.ok(result);assert.equal(result.hp,1);assert.equal(result.uuid,result.expected);await page.screenshot({path:out+'/shell-one-layer.png'});
        }
        let turns=0,horizontal=0,lifted=0;
        while(turns<40){
            const before=await page.evaluate(()=>f.b().app.snapshot().activeRun.board);if(before.status!=='ready')break;
            const path=mechanicConnection(before,areAdjacent);assert.ok(path);await gesture(page,path);await settled();turns++;
            const after=await page.evaluate(()=>f.b().app.snapshot().activeRun.board);console.log(JSON.stringify({name,turn:after.turn,status:after.status}));
            for(const p of before.cells.filter(c=>c.cargo)){
                const next=after.cells.find(c=>c.cargo===p.cargo),route=before.mechanic.routes?.find(r=>r.pearl===p.cargo)?.cells;
                if(next)horizontal+=Number(next.col!==p.col);
                if(route){const start=route.indexOf(p.id),end=next?route.indexOf(next.id):route.length-1;
                    for(let i=start+1;i<=end;i++)lifted+=Number(Number(route[i].slice(1).split('c')[0])>Number(route[i-1].slice(1).split('c')[0]));}
            }
        }
        const final=await page.evaluate(()=>f.b().app.snapshot().activeRun.board);assert.equal(final.status,'won',name);
        if(name==='ocean-turns')assert.ok(horizontal>0);if(name==='ocean-bubble')assert.ok(lifted>0);
        await page.screenshot({path:out+'/'+name+'-won.png'});cases.push({name,turns,horizontal,lifted,delivered:final.mechanic.delivered.length});
        await page.close();
    }
    // Samples retain free direct URLs while the garden map paints real frontier/locked artwork.
    const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await page.goto(url+'?unlockGardens=1',{waitUntil:'networkidle'});
    await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),
        m:()=>cc.director.getScene()?.getComponentInChildren('MapPageController'),g:()=>cc.director.getScene()?.getComponentInChildren('GardenMapController')};});
    await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.scene().getComponentInChildren('LaunchScreen').begin());
    await page.waitForFunction(()=>f.m()?.ready&&!f.m().busy);
    await page.evaluate(()=>{System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.samples=true;});
    const maps=[];
    for(const garden of ['chapter.pet.intro','chapter.ocean.advanced']){
        await page.evaluate(id=>f.m().enterGarden(id),garden);await page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
        const item=await page.evaluate(()=>{const g=f.g();g.mapView.focus(2);const point=g.mapView.levelAnchor(2).getComponentInChildren('GardenLevelPointView');
            return {id:g.gardenId,state:g.model.levels.find(l=>l.number===2).state,sample:System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.samples,frame:point.pedestal.spriteFrame.uuid,
                locked:point.lockedFrames.map(f=>f?.uuid),passed:point.pedestalFrames.map(f=>f?.uuid)};});
        assert.equal(item.state,'locked');assert.equal(item.sample,true);assert.ok(item.locked.includes(item.frame));assert.ok(!item.passed.includes(item.frame));
        await page.screenshot({path:out+'/'+garden+'-locked-map.png'});maps.push(item);
        await page.evaluate(()=>f.g().enterNumber(2));await page.waitForFunction(()=>f.g()?.dialogs?.kind==='locked'&&!f.g().busy);
        await page.evaluate(()=>{f.g().closeDialog();return f.g().returnToMap(null);});await page.waitForFunction(()=>f.m()?.ready&&!f.m().busy);
    }
    assert.deepEqual(errors,[]);fs.writeFileSync(out+(process.env.OCEAN_MAP_ONLY?'/maps-report.json':'/report.json'),JSON.stringify({status:'passed',cases,maps,errors},null,2));console.log(JSON.stringify({status:'passed',cases,maps:maps.length,errors}));
    }finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
