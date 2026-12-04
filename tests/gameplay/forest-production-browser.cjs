const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {gesture,tap}=require('./browser-helpers.cjs');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,localLevel}=require(root+'gameplay/levels/LocalLevelCatalog.js');
const {companionLevel}=require(root+'gameplay/levels/CompanionCampaign.js');
const {generateGardenLevel}=require(root+'gameplay/levels/InfiniteGardenLevels.js');
const references=new Map(JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rescue-candidates-2026-11-25.json')).candidates.map(row=>[row.candidate.id,row.reference.actions]));
const headerOnly=process.argv.includes('--header-only');
const selectedStage=Number(process.argv.find(value=>value.startsWith('--stage='))?.slice('--stage='.length)||0);
const output=process.env.FOREST_PRODUCTION_OUTPUT||(headerOnly?'output/forest-header-simplification-2026-11-25':'output/wechat-forest-production-rescue-2026-11-25');fs.mkdirSync(output,{recursive:true});
const url=process.env.FOREST_PRODUCTION_URL||'http://127.0.0.1:18769/';
const id=n=>'pet.intro.'+String(n).padStart(3,'0');
function fixture(stage,known){
    const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},p=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();
    p.character.experience=1000000;
    for(let n=1;n<stage;n++)p.levels[id(n)]={clears:1,bestScore:3000,bestStars:2};
    p.otherGardens={version:1,recipes:{},companionCourses:{pet:{version:1,known}}};
    return {p,storage};
}
function oldFixture(){
    const {p,storage}=fixture(1,0);LOCAL_CAMPAIGN.prepare(p,localLevel(id(1),p));
    const row=JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rock-candidates-2026-11-24.json')).candidates.find(r=>!r.candidate.features.length&&r.candidate.colors===5&&r.reference.actions.length>2);
    const ref=p.otherGardens.recipes[id(1)];ref.version=13;ref.companion.candidate=row.candidate.id;
    const old=companionLevel(generateGardenLevel('chapter.pet.intro',1),ref),source={...LOCAL_CAMPAIGN,prepare:undefined,migrateProfile:undefined,resolve:(key,profile)=>key===old.id?old:localLevel(key,profile)};
    storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const app=new LocalPlaySession(storage,source);app.start(old.id);app.submit(row.reference.actions[0]);return app.snapshot();
}
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[],cases=[];page.setDefaultTimeout(60000);
    page.on('pageerror',e=>errors.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const frames=()=>page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));
    async function clickPoint(selector){
        const p=await page.evaluate(selector=>{
            let n;if(selector==='launch')n=f.get('LaunchScreen').startButton.node;
            if(selector==='forest')n=f.get('AtlasMapView').entries[1].getComponentInChildren(f.cc.Button).node;
            if(selector==='continue')n=f.get('MapContinueView').button.node;
            const pos=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();
            return{x:r.x+pos.x/s.width*r.width,y:r.y+(1-pos.y/s.height)*r.height};
        },selector);await page.touchscreen.tap(p.x,p.y);
    }
    async function enter(profile){
        await page.goto(url,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.System);
        await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,get:name=>cc.director.getScene()?.getComponentInChildren(name)};f.b=()=>f.get('GameplayScreen')?.controller;f.views=()=>f.b().board.root.getComponentsInChildren('ForestRescueActorView');});
        await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);
        await page.evaluate(profile=>{
            localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(profile));
            localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({sound:false,vibration:false,guideSeen:true,battleGuideSeen:true,seenBattleLessons:['pet.basics'],worldExperienceInviteSeen:true,location:'map'}));
        },profile);
        await clickPoint('launch');await page.waitForFunction(()=>f.get('AtlasMapView')?.ready&&!f.get('MapPageController')?.busy);
        await page.evaluate(()=>f.get('AtlasMapView').focus('chapter.pet.intro',0));await frames();await clickPoint('forest');
        await page.waitForFunction(()=>f.get('GardenMapController')?.model&&!f.get('GardenMapController')?.busy);await frames();await clickPoint('continue');
        await page.waitForFunction(()=>f.b()?.board&&!f.b().busy);await frames();
        if(await page.evaluate(()=>f.b().dialogs.kind==='intro')){const stage=await page.evaluate(()=>f.b().app.snapshot().activeRun.context.levelId.split('.').pop());await page.screenshot({path:output+'/intro-'+stage+'.png'});await tap(page,'StartLevel');}
        await page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='none');await frames();
        await page.evaluate(()=>f.b().board.stopGuide());
    }
    async function inspect(){return page.evaluate(()=>{
        const b=f.b(),p=b.app.snapshot(),s=p.activeRun.board;
        return{profile:p,board:s,recipe:p.otherGardens.recipes[s.levelId],sourceKey:b.app.source.saveKey||'guolianmeng.local.play.v1',
            flags:System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST,
            actors:f.views().map(v=>({net:v.captureNet.active,flower:v.frame.node.active,status:v.rescueStatus.string})),
            header:b.hud.root.getComponentsInChildren(f.cc.Label).filter(l=>l.node.parent.name==='EnclosureHeader').map(l=>l.string),
            labels:b.hud.root.getComponentsInChildren(f.cc.Label).map(l=>l.string)};
    });}
    try{
        for(const [stage,known]of [[1,0],...(headerOnly?[[3,0]]:[]),[9,0],[21,1],[41,3],[71,7],[111,15],[133,31]].filter(([stage])=>!selectedStage||stage===selectedStage)){
            console.log('Opening production forest stage',stage);
            await enter(fixture(stage,known).p);let s=await inspect();
            assert.equal(s.sourceKey,LOCAL_PLAY_SAVE_KEY);assert(Object.values(s.flags).every(value=>!value));assert.equal(s.recipe.version,14);
            assert(s.actors.every(a=>a.net&&!a.flower&&a.status==='待解困'));assert(s.board.mechanic.animals.every(a=>a.enclosure.length&&a.vines===1));
            assert.equal(s.header.length,4);assert.equal(s.header[0],'帮伙伴回家');assert.equal(s.header[1],`0 / ${s.board.mechanic.animals.length}`);assert.equal(s.header[3],'?');
            assert(s.header[2].length<=20&&!s.header[2].includes('\n'));
            await page.screenshot({path:output+'/production-stage-'+stage+'.png'});
            if(stage===1){
                const style=await page.evaluate(async()=>{
                    const b=f.b(),prefab=b.art.forestRescueActor,v=prefab.data.getComponent('ForestRescueActorView'),net=v.captureNet.getChildByName('Visual');
                    const status=v.enclosureHeader.getChildByName('Status');
                    f.style={prefab,v,width:net.getComponent(f.cc.UITransform).width,x:net.position.x,font:v.rescueStatus.fontSize,
                        statusFont:status.getComponent(f.cc.Label).fontSize,statusWidth:status.getComponent(f.cc.UITransform).width,statusX:status.position.x};
                    net.getComponent(f.cc.UITransform).width+=9;net.setPosition(net.position.x+3,net.position.y);v.rescueStatus.fontSize+=2;prefab.compileCreateFunction();
                    status.getComponent(f.cc.Label).fontSize+=2;status.getComponent(f.cc.UITransform).width+=7;status.setPosition(status.position.x+3,status.position.y);prefab.compileCreateFunction();
                    await b.board.render(b.app.snapshot().activeRun.board,b.theme);b.updateHud();const live=f.views()[0],label=b.hud.root.getComponentsInChildren(f.cc.Label).find(l=>l.node.name==='Status'&&l.node.parent.name==='EnclosureHeader');
                    return{width:live.captureNet.getChildByName('Visual').getComponent(f.cc.UITransform).width,x:live.captureNet.getChildByName('Visual').position.x,font:live.rescueStatus.fontSize,
                        statusFont:label.fontSize,statusWidth:label.node.getComponent(f.cc.UITransform).width,statusX:label.node.position.x};
                });
                for(const [width,height]of [[360,640],[430,932],[390,844]]){
                    await page.setViewportSize({width,height});await page.evaluate(async()=>{const b=f.b();await b.board.render(b.app.snapshot().activeRun.board,b.theme);b.updateHud();b.board.stopGuide();});await frames();
                    assert.deepEqual(await page.evaluate(()=>{const v=f.views()[0],n=v.captureNet.getChildByName('Visual'),l=f.b().hud.root.getComponentsInChildren(f.cc.Label).find(l=>l.node.name==='Status'&&l.node.parent.name==='EnclosureHeader');return{width:n.getComponent(f.cc.UITransform).width,x:n.position.x,font:v.rescueStatus.fontSize,statusFont:l.fontSize,statusWidth:l.node.getComponent(f.cc.UITransform).width,statusX:l.node.position.x};}),style);
                    await page.screenshot({path:output+'/production-layout-'+width+'.png'});
                }
                await page.evaluate(async()=>{const e=f.style,n=e.v.captureNet.getChildByName('Visual'),status=e.v.enclosureHeader.getChildByName('Status');n.getComponent(f.cc.UITransform).width=e.width;n.setPosition(e.x,n.position.y);e.v.rescueStatus.fontSize=e.font;
                    status.getComponent(f.cc.Label).fontSize=e.statusFont;status.getComponent(f.cc.UITransform).width=e.statusWidth;status.setPosition(e.statusX,status.position.y);e.prefab.compileCreateFunction();const b=f.b();await b.board.render(b.app.snapshot().activeRun.board,b.theme);b.updateHud();});
                checks.push('native net size, offset and label typography survive repeated rendering and three phone sizes in the release build');
            }
            if(headerOnly){
                const point=await page.evaluate(()=>{const l=f.b().hud.root.getComponentsInChildren(f.cc.Label).find(l=>l.node.name==='Help'&&l.node.parent.name==='EnclosureHeader'),p=l.node.worldPosition,r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+p.x/s.width*r.width,y:r.y+(1-p.y/s.height)*r.height};});
                await page.touchscreen.tap(point.x,point.y);await page.waitForFunction(()=>f.b().dialogs.kind==='bridge'&&!f.b().busy);await frames();
                await page.screenshot({path:output+'/help-stage-'+stage+'.png'});await tap(page,'CloseBridgeHelp');
                await page.waitForFunction(()=>f.b().dialogs.kind==='none'&&!f.b().busy);
                if(stage===1){
                    for(const path of references.get(s.recipe.companion.candidate)){
                        await page.waitForFunction(()=>!f.b().busy);if((await inspect()).board.status!=='ready')break;
                        await gesture(page,path);await page.waitForFunction(()=>!f.b().busy);
                        const current=await inspect();
                        if(current.board.status==='ready'&&Object.values(current.board.mechanic.vines).every(hp=>hp===0))assert(current.header.includes('清通回家路'));
                    }
                    await page.waitForFunction(()=>f.b().dialogs.kind==='result'&&!f.b().busy);
                    const home=await inspect();assert(home.header.includes('1 / 1'));assert(home.header.includes('伙伴已回家'));
                    await page.screenshot({path:output+'/header-home.png'});
                }
                cases.push({stage,header:s.header,devices:Object.keys(s.board.mechanic.devices||{})});continue;
            }
            const before=s.board;const actions=references.get(s.recipe.companion.candidate);assert(actions);const events=[];
            await page.evaluate(()=>{
                const feedback=f.b().board.feedback,play=feedback.play.bind(feedback),move=feedback.moveFixtureAlong.bind(feedback);f.events=[];
                const presentation=System.get('chunks:///_virtual/GardenMechanicPresentation.ts').mechanicPresentation('forest-rescue'),prepare=presentation.prepareCompletion;
                presentation.prepareCompletion=(board,id,target,art)=>{
                    const path=System.get('chunks:///_virtual/ForestTrailGraph.ts').rescuePath(board,id);
                    if(path)f.events.push({kind:'road',visiblePieces:path.filter(cell=>{const piece=target.pieces.get(cell);return piece?.activeInHierarchy&&piece.getChildByName('PieceVisual');}).length,at:performance.now()});
                    return prepare(board,id,target,art);
                };
                feedback.play=(node,...args)=>{const yieldPiece=node.name.startsWith('RoadYield_');if(yieldPiece)f.events.push({kind:'yield-start',at:performance.now()});return play(node,...args).then(()=>{if(yieldPiece)f.events.push({kind:'yield-end',at:performance.now()});});};
                feedback.moveFixtureAlong=(node,...args)=>{if(node.name==='WaitingAnimal')f.events.push({kind:'home',at:performance.now()});return move(node,...args);};
            });
            for(const path of actions){await page.waitForFunction(()=>!f.b().busy);if(await page.evaluate(()=>f.b().dialogs.kind==='treasure'))await tap(page,'TreasureContinue');if((await inspect()).board.status!=='ready')break;if(path)await gesture(page,path);else await tap(page,'FinishExploration');}
            await page.waitForFunction(()=>!f.b().busy);
            if(await page.evaluate(()=>f.b().dialogs.kind==='treasure'))await tap(page,'TreasureContinue');
            await page.waitForFunction(()=>f.b().dialogs.kind==='result'&&!f.b().busy);s=await inspect();assert.equal(s.board.status,'won');assert(Object.values(s.board.mechanic.vines).every(hp=>hp===0));
            events.push(...await page.evaluate(()=>f.events));assert(events.some(e=>e.kind==='home'));assert(events.some(e=>e.kind==='road'));
            if(stage===1)assert(events.some(e=>e.kind==='yield-end'));
            for(let i=0;i<events.length;i++)if(events[i].kind==='road'&&events[i].visiblePieces){
                const home=events.slice(i+1).find(e=>e.kind==='home');assert(home);
                assert.equal(events.filter(e=>e.kind==='yield-end'&&e.at>=events[i].at&&e.at<=home.at).length,events[i].visiblePieces);
            }
            assert.deepEqual(s.profile.inventory,{hint:1,hammer:3,shuffle:3});
            await page.screenshot({path:output+'/production-stage-'+stage+'-won.png'});
            cases.push({stage,candidate:s.recipe.companion.candidate,steps:before.steps,turns:s.board.turn,features:Object.keys(before.mechanic.devices||{}),events});
            fs.writeFileSync(output+'/browser-progress.json',JSON.stringify({cases,errors},null,2)+'\n');
            console.log('Production forest won',stage,s.board.turn);
        }
        if(headerOnly){
            checks.push(`${cases.length} production stages use three text rows and a native help marker; real taps open the complete rule dialog`);
            assert.deepEqual(errors,[]);fs.writeFileSync(output+'/browser-report.json',JSON.stringify({url,checks,cases,errors},null,2)+'\n');console.log(JSON.stringify({checks,cases,errors},null,2));return;
        }
        checks.push('release build: actual Launch → atlas forest entry → forest map Continue starts V14 in the production archive, with every debug flag disabled');
        checks.push('seven actual production stages, including all five mechanism lessons and a mature combination, win through legal touch links without boosters; road animals yield before homecoming');
        const old=oldFixture();await enter(old);const migrated=await inspect();assert.equal(migrated.recipe.version,13);assert.deepEqual(migrated.board.cells,old.activeRun.board.cells);
        assert.equal(migrated.profile.activeRun.context.runId,old.activeRun.context.runId);assert.equal(migrated.board.turn,old.activeRun.board.turn);
        assert.equal(migrated.board.steps,old.activeRun.board.steps+migrated.board.mechanic.animals.length*2);
        assert(migrated.actors.every(a=>a.net&&!a.flower));assert(Object.values(migrated.board.mechanic.vines).every(hp=>hp===1));
        await page.screenshot({path:output+'/production-v13-resumed.png'});
        const path=await page.evaluate(()=>f.b().app.hint());assert(path);await gesture(page,path);await page.waitForFunction(()=>!f.b().busy);
        assert.equal(await page.evaluate(()=>localStorage.getItem('guolianmeng.local.play.v1.before-forest-rescue-v14')),JSON.stringify(old));
        checks.push('a real V13 production archive resumes its original cells, run identity and used moves with independently destructible vines, hides the flower, and backs up the original bytes on the next action');
        assert.deepEqual(errors,[]);fs.writeFileSync(output+'/browser-report.json',JSON.stringify({url,checks,cases,errors},null,2)+'\n');console.log(JSON.stringify({checks,cases:cases.map(({events,...c})=>c),errors},null,2));
    }catch(e){await page.screenshot({path:output+'/browser-failure.png'}).catch(()=>{});console.error(await page.evaluate(()=>({scene:window.f?.cc.director.getScene()?.name,busy:window.f?.b()?.busy,dialog:window.f?.b()?.dialogs?.kind})).catch(()=>null));console.error(errors);throw e;}
    finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
