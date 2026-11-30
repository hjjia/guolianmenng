const {managedBrowser}=require('./helpers/managed-browser.cjs'),{tap,gesture}=require('./browser-helpers.cjs');
const {mechanicConnection}=require('./helpers/garden-mechanics-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='temp/gameplay-checks/ocean-opening/';fs.mkdirSync(out,{recursive:true});
const url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8879/';
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']}),errors=[],cases=[];
    try{for(const n of [1,2,3,4,5,27,46,77]){
        const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true});page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
        try{
            await page.goto(url,{waitUntil:'networkidle'});
            await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller};});
            await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
            await page.evaluate(n=>{
                const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
                const {generateGardenLevel}=System.get('chunks:///_virtual/InfiniteGardenLevels.ts'),{newOtherGardenRef,completeOtherGardenLesson}=System.get('chunks:///_virtual/OtherGardenCampaign.ts'),{oceanLevel}=System.get('chunks:///_virtual/OceanCampaign.ts');
                const p=new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN).snapshot();p.character.experience=200000;p.tutorial={firstConnectionComplete:true};p.materials={fruitDew:17,forestEmblem:9,tidalCrystal:7};
                p.otherGardens={version:1,recipes:{}};
                for(let i=1;i<n;i++){
                    const base=generateGardenLevel('chapter.ocean.intro',i),ref=newOtherGardenRef(base,p);p.otherGardens.recipes[base.id]=ref;
                    completeOtherGardenLesson(p,oceanLevel(base,ref));p.levels[base.id]={clears:1,bestScore:3000,bestStars:3};
                }
                const worlds=System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_WORLDS;p.discoveries={known:worlds.flatMap(w=>[w.id,...w.districts.map(d=>d.id)]),pending:[]};
                f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN).start('ocean.intro.'+String(n).padStart(3,'0'));
                f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({location:'game',language:'zh',guideSeen:true}));f.scene().getComponentInChildren('LaunchScreen').begin();
            },n);
            const ready=kind=>page.waitForFunction(kind=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind===kind,kind);
            await ready('intro');const initial=await page.evaluate(()=>{const b=f.b(),p=b.app.snapshot();return{level:b.level,board:p.activeRun.board,receipt:p.activeRun.context.oceanReward};});
            if(n<=5){assert.equal(initial.board.kinds.length,5);assert.equal(initial.board.steps,[10,10,10,16,20][n-1]);assert.equal(initial.receipt,undefined);}
            if(n===27||n===77){assert.match(initial.level.title.zh,/初见/);const d=await page.evaluate(()=>f.b().app.snapshot().otherGardens.recipes[f.b().level.id].variety.discovery);
                assert.ok(initial.board.kinds.includes(d.slot));assert.equal(initial.level.piecePalette[d.slot],d.id);}
            if(n===46)assert.equal(initial.board.kinds.length,7);
            await tap(page,'StartLevel');await ready('none');
            const art=await page.evaluate(()=>{const b=f.b(),s=b.app.snapshot().activeRun.board;return{keys:s.kinds,paths:s.kinds.map(k=>b.theme.definition.appearances[k].path),
                loaded:s.kinds.every(k=>b.theme.pieces[k].normal.texture?.width>0&&b.theme.pieces[k].selected.texture?.width>0),
                matches:s.cells.filter(c=>c.piece).every(c=>{const frame=b.board.nodes.get(c.id)?.getChildByName('PieceVisual')?.getComponent(f.cc.Sprite)?.spriteFrame?.uuid,
                    art=b.theme.pieces[c.piece.kind];return frame===art.normal.uuid||frame===art.selected.uuid;})};});
            assert.equal(art.loaded,true);assert.equal(art.matches,true);assert.equal(new Set(art.paths).size,art.keys.length);
            await page.screenshot({path:out+'stage-'+n+'.png'});let attempts=1;
            if(n<=5){
                let won=false;
                for(;attempts<=5;attempts++){
                    while(await page.evaluate(()=>f.b().app.snapshot().activeRun.board.status==='ready')){
                        const board=await page.evaluate(()=>f.b().app.snapshot().activeRun.board),path=mechanicConnection(board,areAdjacent);assert.ok(path);await gesture(page,path);
                        await page.waitForFunction(()=>f.b()?.board&&!f.b().busy);
                    }
                    won=await page.evaluate(()=>f.b().app.snapshot().activeRun.board.status==='won');
                    if(won)break;
                    if(attempts<5){await page.evaluate(()=>f.b().startLevel(f.b().level.id));await ready('intro');await tap(page,'StartLevel');await ready('none');}
                }
                assert.equal(won,true);await ready('result');const saved=await page.evaluate(()=>f.b().app.snapshot());
                assert.equal(saved.materials.tidalCrystal,7);assert.equal(saved.materials.fruitDew,17);assert.equal(saved.materials.forestEmblem,9);assert.equal(saved.oceanRewards,undefined);
                assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('DewReward').active),false);
                assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('ScoreValue').getComponent(f.cc.Label).string),String(saved.activeRun.settlement.score));
                await page.screenshot({path:out+'stage-'+n+'-reward.png'});
                const before=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
                const resumed=await page.evaluate(()=>{const {LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');return new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN).snapshot();});
                assert.deepEqual(resumed,saved);assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),before);
            }
            cases.push({n,steps:initial.board.steps,kinds:initial.board.kinds.length,attempts,art});console.log(JSON.stringify({n,passed:true,attempts}));
        }catch(e){await page.screenshot({path:out+'failure-'+n+'.png'}).catch(()=>{});throw e;}finally{await page.close();}
    }
    assert.deepEqual(errors,[]);fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',cases,errors},null,2)+'\n');
    }finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
