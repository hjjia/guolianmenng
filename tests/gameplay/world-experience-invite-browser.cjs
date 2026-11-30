const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology');
const out=process.env.EXPERIENCE_INVITE_OUTPUT||'output/world-experience-reminders-2026-11-23/browser';fs.mkdirSync(out,{recursive:true});
const references=new Map(JSON.parse(fs.readFileSync('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json')).candidates.map(row=>[row.candidate.id,row.reference.actions]));
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];
    page.on('pageerror',e=>errors.push(e.stack||e.message));page.setDefaultTimeout(45000);
    const frames=()=>page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));
    try{
        await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8796/',{waitUntil:'networkidle'});
        await page.evaluate(async()=>{
            const cc=await System.import('cc'),get=name=>cc.director.getScene()?.getComponentInChildren(name);
            window.f={cc,get,key:'guolianmeng.local.play.v1',prefs:'guolianmeng.ui.preferences.v1',b:()=>get('GameplayScreen')?.controller,
                nav:System.get('chunks:///_virtual/SceneNavigation.ts'),session:System.get('chunks:///_virtual/LocalPlaySession.ts'),catalog:System.get('chunks:///_virtual/LocalLevelCatalog.ts')};
            f.host=()=>f.b()||get('MapPageController');
        });
        await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);
        async function finishModel(target){
            const opening=await page.evaluate(target=>{const app=f[target],run=app.snapshot().activeRun;return {turn:run.board.turn,candidate:app.level(run.context.levelId).fruit?.recipe.candidate};},target);
            if(opening.turn===0&&references.has(opening.candidate)){
                for(const action of references.get(opening.candidate)){
                    const result=await page.evaluate(({target,action})=>action?f[target].submit(action):f[target].finishExploration(),{target,action});
                    assert.equal(result.accepted,true);
                }
                return page.evaluate(target=>f[target].snapshot().activeRun.board.status,target);
            }
            for(let n=0;n<45;n++){
                const board=await page.evaluate(target=>f[target].snapshot().activeRun.board,target);
                if(board.status!=='ready')return board.status;
                const move=growthConnection(board,areAdjacent)||await page.evaluate(target=>f[target].hint(),target);
                await page.evaluate(({target,move})=>f[target].submit(move),{target,move});
            }
            throw Error('Model did not finish');
        }
        async function showWin(stage,seen=false,forestOpen=false){
            await page.evaluate(({stage,seen,forestOpen})=>{
                const p=new f.session.LocalPlaySession({getItem:()=>null,setItem(){}},f.catalog.LOCAL_CAMPAIGN).snapshot();
                for(let n=1;n<stage;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};
                p.fruitCampaign={version:1,learned:0,recipes:{}};
                if(forestOpen)p.worldUnlocks={version:1,opened:['world.pet'],nextSequence:2};
                f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));
                f.cc.sys.localStorage.setItem(f.prefs,JSON.stringify({language:'zh',sound:false,vibration:true,avatar:'boy',guideSeen:true,battleGuideSeen:true,seenBattleLessons:[],worldExperienceInviteSeen:seen}));
                f.a=new f.session.LocalPlaySession(f.cc.sys.localStorage,f.catalog.LOCAL_CAMPAIGN);f.a.start('fruit.intro.'+String(stage).padStart(3,'0'));
            },{stage,seen,forestOpen});
            assert.equal(await finishModel('a'),'won');
            // Model an existing forest unlock whose separate discovery announcement was already seen.
            if(forestOpen)await page.evaluate(()=>{const ids=f.a.snapshot().discoveries?.pending||[];if(ids.length)f.a.acknowledgeDiscoveries(ids);});
            await page.evaluate(()=>f.nav.loadAdventureScene('Battle'));
            await page.waitForFunction(()=>f.b()?.app&&!f.b().busy&&f.b().dialogs.kind==='result');await frames();
        }
        async function tap(alias){
            await frames();
            const p=await page.evaluate(alias=>{
                const n=alias==='DismissDiscovery'?f.get('DiscoveryNoticeView')?.later?.node:f.host().dialogs.actionNode(alias);if(!n?.activeInHierarchy)throw Error('Missing '+alias);
                const t=n.getComponent(f.cc.UITransform),p=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)),r=document.querySelector('canvas').getBoundingClientRect(),v=f.cc.view.getVisibleSize();
                return{x:r.x+p.x/v.width*r.width,y:r.y+(1-p.y/v.height)*r.height};
            },alias);
            const viewport=page.viewportSize();assert(p.x>0&&p.x<viewport.width&&p.y>0&&p.y<viewport.height,alias+' is outside the screen');
            await page.touchscreen.tap(p.x,p.y);
        }
        const inviteReady=()=>page.waitForFunction(()=>f.host()?.dialogs?.kind==='experience-invite'&&!f.host().busy);
        const mainReady=id=>page.waitForFunction(id=>f.b()?.app&&!f.b().busy&&f.b().app.snapshot().activeRun?.context.levelId===id&&!f.b().level.experience,id);
        async function mapReady(){
            for(let n=0;n<3;n++){
                await page.waitForFunction(()=>f.get('MapPageController')&&(f.get('MapPageController').ready||f.get('DiscoveryNoticeView')?.overlay?.activeInHierarchy));
                await frames();
                if(await page.evaluate(()=>!!f.get('DiscoveryNoticeView')?.overlay?.activeInHierarchy))await tap('DismissDiscovery');
                else return;
            }
            await page.waitForFunction(()=>f.get('MapPageController')?.ready);
        }
        async function enterMap(state={}){
            await page.evaluate(async state=>{
                const preferences=JSON.parse(f.cc.sys.localStorage.getItem(f.prefs));Object.assign(preferences,state);
                f.cc.sys.localStorage.setItem(f.prefs,JSON.stringify(preferences));await f.nav.loadAdventureScene('AtlasMap');
            },state);
            await mapReady();await frames();
        }
        async function assertExperienceEmphasis(){
            const sizes=await page.evaluate(()=>{
                const ui=f.host().dialogs.content,box=name=>{const r=ui.find(name).getComponent(f.cc.UITransform).getBoundingBoxToWorld();return {width:r.width,height:r.height};};
                return {secondary:box('ContinueAdventure'),primary:['Forest','Ocean'].filter(name=>ui.find(name+'Card').activeInHierarchy).map(name=>({button:box('Visit'+name),picture:box(name+'Picture')}))};
            });
            for(const item of sizes.primary){assert(item.button.width>sizes.secondary.width);assert(item.button.height>sizes.secondary.height);assert(item.picture.width+1>=item.button.width,JSON.stringify(sizes));}
        }
        console.log('initial invitation and decline');
        await showWin(3);
        const before=await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key));
        assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('JourneyGoal').active),false);
        assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('ReturnMapCaption').getComponent(f.cc.Label).string),'返回地图');
        await page.screenshot({path:out+'/result-level3.png'});
        await tap('NextLevel');await inviteReady();await frames();
        assert(await page.evaluate(()=>f.b().dialogs.content.find('ForestCard').active&&f.b().dialogs.content.find('OceanCard').active));
        await assertExperienceEmphasis();
        assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),before);
        assert.equal(await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.prefs)).worldExperienceInviteSeen),true);
        assert.equal(await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.prefs)).worldExperienceInviteDay),await page.evaluate(()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10)));
        await page.screenshot({path:out+'/invite-both.png'});
        const authored=await page.evaluate(()=>{
            const ui=f.b().dialogs.content,n=ui.find('InviteIntro'),l=n.getComponent(f.cc.Label),p=n.position.clone();
            l.fontSize=24;n.setPosition(p.x+7,p.y-3);ui.prepare({});f.b().dialogs.layout();
            return l.fontSize===24&&n.position.x===p.x+7&&n.position.y===p.y-3;
        });assert(authored);
        await page.setViewportSize({width:360,height:640});await frames();
        await assertExperienceEmphasis();
        await page.screenshot({path:out+'/invite-360x640.png'});
        await tap('ContinueAdventure');await mainReady('fruit.intro.004');
        await page.setViewportSize({width:390,height:844});
        checks.push('normal settlement retains Return to map; first eligible Next introduces a visit once after rewards and decline continues to level 4 on a small screen');

        await enterMap();assert.equal(await page.evaluate(()=>!!f.host().dialogs?.root.active),false);
        checks.push('the first introduction counts toward the daily limit; returning to the map on the same day shows no second invitation');
        await page.evaluate(()=>f.nav.loadAdventureScene('Battle'));await mainReady('fruit.intro.004');

        console.log('persisted acknowledgement');
        await page.evaluate(()=>{f.a=f.b().app;});assert.equal(await finishModel('a'),'won');
        await page.evaluate(()=>f.nav.loadAdventureScene('Battle'));
        await page.waitForFunction(()=>f.b()?.app&&!f.b().busy&&f.b().dialogs.kind==='result');
        assert.equal(await page.evaluate(()=>f.b().preferences.worldExperienceInviteSeen),true);
        await tap('NextLevel');await mainReady('fruit.intro.005');
        checks.push('acknowledgement survives battle reload; next victory continues without another automatic invitation');

        console.log('compact result and prefab editor values');
        await showWin(5,true);
        const compact=await page.evaluate(()=>{
            const ui=f.b().dialogs.content,n=ui.find('JourneyGoal'),l=n.getComponent(f.cc.Label),t=n.getComponent(f.cc.UITransform);
            return {active:n.active,text:l.string,font:l.fontSize,height:t.height,wrap:l.enableWrapText};
        });assert(compact.active);assert(!compact.text.includes('\n'));assert.equal(compact.font,20);assert.equal(compact.height,30);assert.equal(compact.wrap,false);
        await page.screenshot({path:out+'/result-compact.png'});
        const preserved=await page.evaluate(()=>{
            const prefab=f.cc.assetManager.getBundle('dialog-ui').get('dialogs/DialogWin',f.cc.Prefab),body=prefab.data.getComponent('DialogContentView');
            const edits=body.sections.map(section=>{const n=section.getChildByName('JourneyGoal'),l=n.getComponent(f.cc.Label);return {n,l,font:l.fontSize,x:n.position.x};});
            for(const e of edits){e.l.fontSize=18;e.n.setPosition(e.x+8,e.n.position.y);}
            prefab.compileCreateFunction();f.b().showResult();
            const n=f.b().dialogs.content.find('JourneyGoal'),ok=n.getComponent(f.cc.Label).fontSize===18&&n.position.x===8;
            for(const e of edits){e.l.fontSize=e.font;e.n.setPosition(e.x,e.n.position.y);}prefab.compileCreateFunction();f.b().showResult();return ok;
        });assert(preserved);
        checks.push('result uses a compact single line; modified native prefab position/font survive a fresh result render');

        console.log('direct forest visit');
        await showWin(3);await tap('NextLevel');await inviteReady();
        const main=await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key));
        const preferences=await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.prefs)));
        await page.evaluate(()=>{
            const bundle=f.cc.assetManager.bundles.find(b=>b.getSceneInfo('Battle')),original=bundle.loadScene;
            f.restoreLoad=()=>{bundle.loadScene=original;};
            bundle.loadScene=function(name,callback){if(name==='Battle')callback(new Error('Simulated visit load failure'));else return original.call(this,name,callback);};
        });
        await tap('VisitForest');await page.waitForFunction(()=>f.b().dialogs.content.find('ExperienceNote').getComponent(f.cc.Label).string.includes('暂未打开'));
        assert.deepEqual(await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.prefs)).worldExperienceVisits||[]),[]);
        await page.evaluate(()=>f.restoreLoad());
        await tap('VisitForest');
        await page.waitForFunction(()=>f.b()?.app&&!f.b().busy&&f.b().level.experience&&f.b().level.worldId==='world.pet');
        if(await page.evaluate(()=>f.b().dialogs.kind==='intro'))await tap('StartLevel');
        assert.equal(await page.evaluate(()=>f.b().app.submit(f.b().app.hint()).accepted),true);
        await page.screenshot({path:out+'/direct-forest.png'});
        await page.evaluate(()=>f.b().returnToMap(null));await mapReady();
        assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),main);
        const visited=await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.prefs)));
        assert.deepEqual(visited.worldExperienceVisits,['world.pet']);delete visited.worldExperienceVisits;assert.deepEqual(visited,preferences);
        checks.push('a failed scene load does not count as a visit; retry enters forest, records only that world, and preserves settled main progress and other preferences');

        console.log('daily reminder and cancellation');
        await enterMap({worldExperienceInviteDay:'2000-01-01'});await inviteReady();await frames();
        assert(await page.evaluate(()=>!f.host().dialogs.content.find('ForestCard').active&&f.host().dialogs.content.find('OceanCard').active));
        assert.equal(await page.evaluate(()=>f.host().dialogs.content.find('ContinueAdventureCaption').getComponent(f.cc.Label).string),'暂不体验');
        await assertExperienceEmphasis();
        await page.screenshot({path:out+'/daily-ocean-only.png'});
        const singleEdits=await page.evaluate(()=>{
            const ui=f.host().dialogs.content,n=ui.find('VisitOcean'),t=n.getComponent(f.cc.UITransform),caption=ui.find('VisitOceanCaption').getComponent(f.cc.Label);
            t.width+=12;caption.fontSize+=1;ui.prepare({});f.host().dialogs.layout();
            return {width:t.width,font:caption.fontSize};
        });
        await page.setViewportSize({width:360,height:640});await frames();
        assert.deepEqual(await page.evaluate(()=>{const ui=f.host().dialogs.content;return {width:ui.find('VisitOcean').getComponent(f.cc.UITransform).width,font:ui.find('VisitOceanCaption').getComponent(f.cc.Label).fontSize};}),singleEdits);
        await assertExperienceEmphasis();await page.screenshot({path:out+'/daily-ocean-360x640.png'});
        const dailyMain=await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key));
        await tap('ContinueAdventure');await mapReady();
        await page.setViewportSize({width:390,height:844});await frames();
        assert.equal(await page.evaluate(()=>!!f.host().dialogs.root.active),false);
        assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),dailyMain);
        await enterMap();assert.equal(await page.evaluate(()=>!!f.host().dialogs?.root.active),false);
        checks.push('on a later day the map offers only the unvisited ocean; declining stays on the map and repeated map entry that day stays quiet');

        console.log('single choice');
        await showWin(3,false,true);await tap('NextLevel');await inviteReady();await frames();
        assert(await page.evaluate(()=>!f.b().dialogs.content.find('ForestCard').active&&f.b().dialogs.content.find('OceanCard').active));
        const centered=await page.evaluate(()=>{const n=f.b().dialogs.content.find('WorldChoices');return {x:n.position.x,width:n.getComponent(f.cc.UITransform).width};});
        assert.equal(centered.x,0);assert.equal(centered.width,await page.evaluate(()=>f.b().dialogs.content.find('OceanCard').getComponent(f.cc.UITransform).width));
        await assertExperienceEmphasis();
        await page.screenshot({path:out+'/invite-ocean-only.png'});
        const oceanMain=await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key));await tap('VisitOcean');
        await page.waitForFunction(()=>f.b()?.app&&!f.b().busy&&f.b().level.experience&&f.b().level.worldId==='world.ocean');
        await page.evaluate(()=>f.b().returnToMap(null));await mapReady();
        assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),oceanMain);
        assert.deepEqual(await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.prefs)).worldExperienceVisits),['world.ocean']);
        await enterMap({worldExperienceInviteDay:'2000-01-01'});assert.equal(await page.evaluate(()=>!!f.host().dialogs?.root.active),false);
        checks.push('already-open worlds are omitted; the remaining native choice centers and enters ocean directly');

        console.log('fully visited or unlocked');
        await enterMap({worldExperienceVisits:['world.pet','world.ocean']});assert.equal(await page.evaluate(()=>!!f.host().dialogs?.root.active),false);
        await page.evaluate(()=>{const p=JSON.parse(f.cc.sys.localStorage.getItem(f.key));p.worldUnlocks={version:1,opened:['world.pet','world.ocean'],nextSequence:3};f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));});
        await enterMap({worldExperienceVisits:[]});assert.equal(await page.evaluate(()=>!!f.host().dialogs?.root.active),false);
        checks.push('both worlds visited, both permanently unlocked, or one of each permanently stop automatic invitations');

        console.log('single forest layout');
        await showWin(3);
        await page.evaluate(()=>{f.b().preferences.worldExperienceVisits=['world.ocean'];f.b().savePreferences();});
        await tap('NextLevel');await inviteReady();await frames();
        assert(await page.evaluate(()=>f.host().dialogs.content.find('ForestCard').active&&!f.host().dialogs.content.find('OceanCard').active));
        await assertExperienceEmphasis();await page.screenshot({path:out+'/invite-forest-only.png'});
        await tap('ContinueAdventure');await mainReady('fruit.intro.004');
        checks.push('both single-world native layouts emphasize the picture and visit action over defer; authored sizes survive refresh and small-screen resize');

        console.log('cancel while visit scene is pending');
        await showWin(3);await tap('NextLevel');await inviteReady();
        await page.evaluate(()=>{
            const bundle=f.cc.assetManager.bundles.find(b=>b.getSceneInfo('Battle')),original=bundle.loadScene;
            f.restoreLoad=()=>{bundle.loadScene=original;};f.pendingActivate=null;
            bundle.loadScene=function(name,callback){return original.call(this,name,(...args)=>{if(name==='Battle')f.pendingActivate=()=>callback(...args);else callback(...args);});};
        });
        await tap('VisitForest');await page.waitForFunction(()=>!!f.pendingActivate);
        await tap('ContinueAdventure');await mainReady('fruit.intro.004');
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/WorldExperienceEntry.ts').activeWorldExperience()),null);
        assert.deepEqual(await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.prefs)).worldExperienceVisits||[]),[]);
        await page.evaluate(()=>{f.restoreLoad();f.pendingActivate();});
        await page.waitForFunction(()=>System.get('chunks:///_virtual/WorldExperienceEntry.ts').activeWorldExperience()===null);
        await mainReady('fruit.intro.004');
        checks.push('continuing during a delayed visit cancels its activation; the late scene callback cannot replace level 4');
        assert.deepEqual(errors,[]);fs.rmSync(out+'/failure.png',{force:true});
        fs.writeFileSync(out+'/report.json',JSON.stringify({checks,errors},null,2)+'\n');
        console.log(JSON.stringify({checks,errors},null,2));
    }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error('page errors',errors);throw error;}
    finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
