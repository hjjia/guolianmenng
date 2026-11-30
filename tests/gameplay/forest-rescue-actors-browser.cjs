const assert=require('node:assert/strict'),fs=require('node:fs');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {tap,gesture}=require('./browser-helpers.cjs');
const out=process.env.FOREST_RESCUE_OUTPUT||'output/forest-rescue-target-2026-11-23/browser';fs.mkdirSync(out,{recursive:true});
const references=new Map(JSON.parse(fs.readFileSync('docs/game-renewal/inventory/companion-candidates-2026-11-22.json')).candidates.map(row=>[row.candidate.id,row.reference.actions]));
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];
    page.on('pageerror',error=>errors.push(error.stack||error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});page.setDefaultTimeout(60000);
    const frames=()=>page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));
    try{
        await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8796/',{waitUntil:'networkidle'});
        await page.evaluate(async()=>{
            const cc=await System.import('cc'),get=name=>cc.director.getScene()?.getComponentInChildren(name);
            window.f={cc,get,b:()=>get('GameplayScreen')?.controller,key:'guolianmeng.local.play.v1',nav:System.get('chunks:///_virtual/SceneNavigation.ts'),
                session:System.get('chunks:///_virtual/LocalPlaySession.ts'),catalog:System.get('chunks:///_virtual/LocalLevelCatalog.ts')};
            f.views=()=>f.b().board.root.getComponentsInChildren('ForestRescueActorView');
        });
        await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);
        async function ready(){
            await page.waitForFunction(()=>f.b()?.board&&!f.b().busy);await frames();
            if(await page.evaluate(()=>f.b().dialogs.kind==='intro')){await tap(page,'StartLevel');await page.waitForFunction(()=>!f.b().busy&&f.b().dialogs.kind==='none');}
            await page.evaluate(()=>f.b().board.stopGuide());await frames();
        }
        async function seed(legacy=false){
            await page.evaluate(legacy=>{
                const p=new f.session.LocalPlaySession({getItem:()=>null,setItem(){}},f.catalog.LOCAL_CAMPAIGN).snapshot();p.character.experience=1000000;
                for(let n=1;n<=3;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};
                if(legacy)p.otherGardens={version:1,forestBridgeLearned:true,forestBridgePracticed:true,forestDevicesLearned:15,
                    recipes:{'pet.intro.001':{version:9,ordinal:101,layout:0,bridgeReady:true,featureReady:15,forestPlan:{difficulty:'normal',route:'short',symmetry:1,pressure:5,mechanics:['bridge']}}}};
                f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));new f.session.LocalPlaySession(f.cc.sys.localStorage,f.catalog.LOCAL_CAMPAIGN).start('pet.intro.001');
                f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({sound:false,battleGuideSeen:true,guideSeen:true,seenBattleLessons:[],location:'game',worldExperienceInviteSeen:true}));
            },legacy);
            await page.evaluate(()=>f.nav.loadAdventureScene('Battle'));await ready();
        }
        async function inspect(){
            return page.evaluate(()=>{
                const b=f.b(),used=Object.values(b.theme.pieces).flatMap(p=>[p.normal.uuid,p.selected.uuid]);
                const actors=f.views().filter(v=>v.waitingActor.activeInHierarchy).map(v=>({uuid:v.portrait.spriteFrame.uuid,
                    id:v.characters.find(c=>c.frame.uuid===v.portrait.spriteFrame.uuid)?.id,
                    idle:v.idle.getState(v.idle.defaultClip.name)?.isPlaying,clip:v.idle.defaultClip.name}));
                const presentation=System.get('chunks:///_virtual/GardenMechanicPresentation.ts').mechanicPresentation('forest-rescue');
                return {actors,used,goal:presentation.goals(b.app.snapshot().activeRun.board,b.art,b.theme)[0].icon.uuid};
            });
        }
        function distinct(state){assert(state.actors.length);for(const actor of state.actors){assert(!state.used.includes(actor.uuid),actor.id+' is also a piece');assert(actor.idle);assert.equal(actor.clip,'ForestRescueIdle');}assert.equal(state.goal,state.actors[0].uuid);}
        await seed();distinct(await inspect());
        const original=await page.evaluate(()=>({raw:f.cc.sys.localStorage.getItem(f.key),board:f.b().app.snapshot().activeRun.board}));
        const pose=()=>page.evaluate(()=>f.views().map(v=>{const n=v.waitingActor.getChildByName('IdleMotion');return {y:n.position.y,scale:n.scale.y,angle:n.angle};}));
        const a=await pose();await page.waitForTimeout(220);assert.notDeepEqual(await pose(),a);
        await page.screenshot({path:out+'/waiting-current.png'});
        checks.push('waiting animals use different pictures from the full piece palette, share the HUD goal portrait, and play the authored idle loop');

        const point=await page.evaluate(()=>{const v=f.views()[0],p=v.waitingActor.worldPosition,r=document.querySelector('canvas').getBoundingClientRect(),s=f.cc.view.getVisibleSize();return{x:r.x+p.x/s.width*r.width,y:r.y+(1-p.y/s.height)*r.height};});
        await page.touchscreen.tap(point.x,point.y);await frames();assert.equal(await page.evaluate(()=>f.b().app.snapshot().activeRun.board.turn),original.board.turn);
        assert.equal(await page.evaluate(()=>f.b().board.feedback.selectedCount),0);
        checks.push('tapping a waiting friend does not select it or spend a move');

        await page.evaluate(()=>{f.originalTheme=f.b().theme;});
        const palettes=[['fox','red_panda','squirrel','raccoon','panda','koala'],['hedgehog','ferret','chinchilla','rabbit','sheep','chick','fox']];
        for(const ids of palettes){
            await page.evaluate(async ids=>{const slots=['red','yellow','orange','pink','purple','green','blue'],palette=Object.fromEntries(ids.map((id,i)=>[slots[i],id]));
                const b=f.b();b.theme=await b.assets.theme('pet',palette);await b.board.render(b.app.snapshot().activeRun.board,b.theme);},ids);
            await frames();distinct(await inspect());await page.screenshot({path:out+'/palette-'+ids.length+'.png'});
        }
        await page.evaluate(async()=>{f.b().theme=f.originalTheme;await f.b().board.render(f.b().app.snapshot().activeRun.board,f.originalTheme);});await frames();
        checks.push('six- and seven-species visual palettes exclude all their normal and selected piece pictures from rescue targets');

        const authored=await page.evaluate(async()=>{
            const b=f.b(),prefab=b.art.forestRescueActor,view=prefab.data.getComponent('ForestRescueActorView'),node=view.portrait.node,box=node.getComponent(f.cc.UITransform);
            f.editor={prefab,view,width:box.width,x:node.position.x};box.width+=13;node.setPosition(node.position.x+4,node.position.y);prefab.compileCreateFunction();
            await b.board.render(b.app.snapshot().activeRun.board,b.theme);const live=f.views()[0].portrait.node;
            return {width:live.getComponent(f.cc.UITransform).width,x:live.position.x};
        });
        await page.setViewportSize({width:360,height:640});await frames();await page.evaluate(async()=>{const b=f.b();await b.board.render(b.app.snapshot().activeRun.board,b.theme);});await frames();
        assert.deepEqual(await page.evaluate(()=>{const n=f.views()[0].portrait.node;return {width:n.getComponent(f.cc.UITransform).width,x:n.position.x};}),authored);
        await page.screenshot({path:out+'/waiting-360x640.png'});
        await page.evaluate(async()=>{const e=f.editor,n=e.view.portrait.node;n.getComponent(f.cc.UITransform).width=e.width;n.setPosition(e.x,n.position.y);e.prefab.compileCreateFunction();const b=f.b();await b.board.render(b.app.snapshot().activeRun.board,b.theme);});
        await page.setViewportSize({width:390,height:844});await frames();
        assert.deepEqual(await page.evaluate(()=>({raw:f.cc.sys.localStorage.getItem(f.key),board:f.b().app.snapshot().activeRun.board})),original);
        checks.push('authored portrait size and offset survive repeated fresh renders, animation and small-screen resize without changing the archive');

        await page.evaluate(()=>f.nav.loadAdventureScene('Battle'));await ready();distinct(await inspect());
        assert.deepEqual(await page.evaluate(()=>({raw:f.cc.sys.localStorage.getItem(f.key),board:f.b().app.snapshot().activeRun.board})),original);
        await page.evaluate(()=>{
            const b=f.b(),feedback=b.board.feedback,move=feedback.moveFixtureAlong.bind(feedback);f.walks=[];
            feedback.moveFixtureAlong=function(actor,points,...rest){if(actor.name==='WaitingAnimal')f.walks.push({name:actor.name,animated:!!actor.getComponent(f.cc.Animation),parent:actor.parent.name,steps:points.length});return move(actor,points,...rest);};
        });
        const candidate=await page.evaluate(()=>f.b().app.snapshot().otherGardens.recipes['pet.intro.001'].companion.candidate),actions=references.get(candidate);assert(actions);
        for(const path of actions){
            await page.waitForFunction(()=>!f.b().busy);const board=await page.evaluate(()=>f.b().app.snapshot().activeRun.board);if(board.status!=='ready')break;
            assert(path);await gesture(page,path);
        }
        await page.waitForFunction(()=>f.b().dialogs.kind==='result'&&!f.b().busy);
        assert.equal(await page.evaluate(()=>f.b().app.settlement().outcome),'won');
        const walks=await page.evaluate(()=>f.walks);assert(walks.length);assert(walks.every(w=>w.animated&&w.steps>1));
        assert(await page.evaluate(()=>f.views().every(v=>!v.waitingActor.active&&v.rescuedStar.active)));
        await page.screenshot({path:out+'/rescued-result.png'});
        checks.push('the exact saved board restores; legal touch play rescues friends using the detached animated actor and finishes with rescued stars');

        await seed(true);distinct(await inspect());const legacy=await page.evaluate(()=>({raw:f.cc.sys.localStorage.getItem(f.key),board:f.b().app.snapshot().activeRun.board,recipe:f.b().app.snapshot().otherGardens.recipes['pet.intro.001']}));
        await page.evaluate(()=>f.nav.loadAdventureScene('Battle'));await ready();distinct(await inspect());
        assert.deepEqual(await page.evaluate(()=>({raw:f.cc.sys.localStorage.getItem(f.key),board:f.b().app.snapshot().activeRun.board,recipe:f.b().app.snapshot().otherGardens.recipes['pet.intro.001']})),legacy);
        await page.screenshot({path:out+'/legacy-v9.png'});
        checks.push('a frozen version-nine forest run restores its original board and recipe byte-for-byte while using the new visual actor');
        assert.deepEqual(errors,[]);fs.rmSync(out+'/failure.png',{force:true});fs.writeFileSync(out+'/report.json',JSON.stringify({checks,walks,errors},null,2)+'\n');console.log(JSON.stringify({checks,walks,errors},null,2));
    }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error('page errors',errors);throw error;}
    finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
