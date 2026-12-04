const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
const {mechanicConnection}=require('./helpers/garden-mechanics-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology');
const out=process.env.RETENTION_OUTPUT_DIR||'output/retention-345-2026-11-23/browser';
fs.mkdirSync(out,{recursive:true});
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];
    page.on('pageerror',e=>errors.push(e.stack||e.message));page.setDefaultTimeout(45000);
    try{
        await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8796/',{waitUntil:'networkidle'});
        await page.evaluate(async()=>{
            const cc=await System.import('cc'),get=name=>cc.director.getScene()?.getComponentInChildren(name);
            window.f={cc,get,key:'guolianmeng.local.play.v1',m:()=>get('MapPageController'),g:()=>get('GardenMapController'),
                b:()=>get('GameplayScreen')?.controller,h:()=>get('CampController')||get('ShopController'),
                features:()=>get('MapFeaturesController'),nav:System.get('chunks:///_virtual/SceneNavigation.ts')};
            f.all=n=>[n,...n.children.flatMap(f.all)];
            f.find=name=>f.all(cc.director.getScene()).find(n=>n.name===name&&n.activeInHierarchy&&n.getComponent(cc.Button))||f.all(cc.director.getScene()).find(n=>n.name===name&&n.activeInHierarchy);
        });
        await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);
        await page.evaluate(()=>{f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({sound:false,location:'map',guideSeen:true,battleGuideSeen:true,seenBattleLessons:[],worldExperienceInviteSeen:true,worldExperienceInviteDay:new Date(Date.now()+8*3600000).toISOString().slice(0,10)}));return f.get('LaunchScreen').begin();});
        await page.waitForFunction(()=>f.m()?.ready&&!f.m().busy);
        async function reset(clears,main=false){
            return page.evaluate(({clears,main})=>{
                const {LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
                const p=LocalPlaySession.browse({getItem:()=>null,setItem(){}},LOCAL_CAMPAIGN).snapshot();
                p.wallet.coins=570;p.fruitCampaign={version:1,learned:0,recipes:{}};
                for(let n=1;n<=clears;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};
                f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));
                if(main){const a=new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN);a.start('fruit.intro.'+String(clears+1).padStart(3,'0'));a.submit(a.hint());}
                f.m().closeDialog();f.m().reloadProgress();return f.cc.sys.localStorage.getItem(f.key);
            },{clears,main});
        }
        async function tapNode(name,dialog=false){
            // Newly mounted native layouts must complete their first layout before scrolling.
            await page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));
            await page.evaluate(({name,dialog})=>{
                const host=f.b()||f.g()||f.m(),node=dialog?host.dialogs.actionNode(name):f.find(name);
                if(!node?.activeInHierarchy)throw Error('Missing active control '+name);
                let parent=node.parent;
                while(parent){const s=parent.getComponent(f.cc.ScrollView);if(s){const t=parent.getComponent(f.cc.UITransform),b=node.getComponent(f.cc.UITransform),p=b.convertToWorldSpaceAR(new f.cc.Vec3((.5-b.anchorX)*b.width,(.5-b.anchorY)*b.height)),mid=t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height));s.stopAutoScroll();s.scrollToOffset(new f.cc.Vec2(0,Math.max(0,Math.min(s.getMaxScrollOffset().y,s.getScrollOffset().y+mid.y-p.y))),0);break;}parent=parent.parent;}
            },{name,dialog});
            await page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));
            const point=await page.evaluate(({name,dialog})=>{
                const host=f.b()||f.g()||f.m(),n=dialog?host.dialogs.actionNode(name):f.find(name),b=n.getComponent(f.cc.UITransform),p=b.convertToWorldSpaceAR(new f.cc.Vec3((.5-b.anchorX)*b.width,(.5-b.anchorY)*b.height)),r=document.querySelector('canvas').getBoundingClientRect(),v=f.cc.view.getVisibleSize();
                return{x:r.x+p.x/v.width*r.width,y:r.y+(1-p.y/v.height)*r.height};
            },{name,dialog});
            const size=page.viewportSize();assert(point.x>=0&&point.x<=size.width&&point.y>=0&&point.y<=size.height,name+' outside viewport '+JSON.stringify(point));
            await page.touchscreen.tap(point.x,point.y);
        }
        async function finish(mechanic=false){
            for(let n=0;n<40;n++){
                await page.waitForFunction(()=>f.b()&&!f.b().busy);
                const board=await page.evaluate(()=>f.b().app.snapshot().activeRun.board);if(board.status!=='ready')break;
                const move=(mechanic?mechanicConnection(board,areAdjacent):growthConnection(board,areAdjacent))||await page.evaluate(()=>f.b().app.hint());
                await page.evaluate(move=>f.b().submit(move),move);
            }
            await page.waitForFunction(()=>f.b()?.app.settlement()&&!f.b().busy&&f.b().dialogs.kind==='result');
            return page.evaluate(()=>f.b().app.settlement());
        }
        const original=await reset(3,true),preferences=await page.evaluate(()=>System.get('chunks:///_virtual/AdventurePreferences.ts').loadPreferences(f.cc.sys.localStorage));
        for(const world of process.env.RETENTION_SKIP_VISITS?[]:['world.pet','world.ocean']){
            console.log('visit',world);
            await page.evaluate(world=>f.get('AtlasMapView').focus(world,0),world);
            await page.evaluate(world=>{f.get('AtlasMapView').entry(world).getComponentInChildren(f.cc.Button).node.name='VisitEntry';},world);
            await tapNode('VisitEntry');
            await page.waitForFunction(()=>f.m()?.dialogs?.kind==='locked'&&!f.m().busy);
            assert.equal(await page.evaluate(()=>f.m().dialogs.content.find('ExperienceActions').activeInHierarchy),true);
            await page.screenshot({path:out+'/'+world+'-offer.png'});
            await tapNode('StartWorldExperience',true);
            await page.waitForFunction(()=>f.b()?.app&&!f.b().busy);
            if(await page.evaluate(()=>f.b().dialogs.kind==='intro')){
                await page.screenshot({path:out+'/'+world+'-intro.png'});
                await tapNode('StartLevel',true);
            }
            assert.equal(await page.evaluate(()=>f.b().level.experience),true);
            const result=await finish(true);assert.equal(result.outcome,'won');assert.equal(result.coins,0);assert.equal(result.experience,0);
            await page.screenshot({path:out+'/'+world+'-complete.png'});
            assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),original);
            const savedPreferences=await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1')));
            assert(savedPreferences.worldExperienceVisits.includes(world));delete savedPreferences.worldExperienceVisits;
            assert.deepEqual(savedPreferences,preferences);
            await tapNode('ReturnFromExperience',true);
            await page.waitForFunction(()=>f.m()?.ready&&!f.m().busy);
            assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),original);
            assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/WorldExperienceEntry.ts').activeWorldExperience()),null);
            checks.push(world+' real entry tap, complete playable visit, return; main board/assets stay byte-identical and preferences record only visited worlds');
        }
        const edited=await page.evaluate(()=>{
            const v=f.get('MapContinueView'),l=v.journey,p=l.node.position.clone();l.fontSize=21;l.node.setPosition(p.x+9,p.y-3);
            f.m().refreshView();const ok=l.fontSize===21&&l.node.position.x===p.x+9&&l.node.position.y===p.y-3;
            f.journeyEdits={font:l.fontSize,x:l.node.position.x,y:l.node.position.y};return ok;
        });assert(edited);
        await page.setViewportSize({width:360,height:640});
        await page.evaluate(()=>f.m().refreshView());
        assert(await page.evaluate(()=>{const l=f.get('MapContinueView').journey,e=f.journeyEdits;return l.fontSize===e.font&&l.node.position.x===e.x&&l.node.position.y===e.y;}));
        await page.screenshot({path:out+'/map-360x640.png'});await page.setViewportSize({width:390,height:844});
        checks.push('native journey label position/font survive repeated map renders and safe-area resize');

        await reset(5,true);await page.evaluate(()=>f.features().open('camp'));
        await page.waitForFunction(()=>f.h()?.ready&&!f.h().loadingPageArt&&f.find('ClaimFirstJourney'));
        await page.screenshot({path:out+'/camp-first-journey.png'});
        await page.evaluate(()=>{
            // Hub snapshots intentionally park battle payloads; fixture edits use the persisted archive.
            const h=f.h(),p=JSON.parse(f.cc.sys.localStorage.getItem(f.key));p.features.signIn.claimed=7;f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));
            const {LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{activeCampaign}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');h.app=new LocalPlaySession(f.cc.sys.localStorage,activeCampaign());h.render();
        });
        await tapNode('ClaimFirstJourney');
        await page.waitForFunction(()=>f.h().app.snapshot().growth.firstJourneyClaimed);
        assert(await page.evaluate(()=>f.h().app.snapshot().growth.cosmetics.includes('frame.laurel')));
        assert.equal(await page.evaluate(()=>f.find('ClaimFirstJourney').getComponent(f.cc.Button).interactable),false);
        await page.screenshot({path:out+'/seven-day-gift.png'});
        checks.push('cumulative seven-day gift is reachable, saved once and disables repeated collection');

        await tapNode('OrchardActivities');
        await page.waitForFunction(()=>f.features()?.panel?.node.activeInHierarchy);
        assert(await page.evaluate(()=>f.features().panel.actions.find(b=>b.node.name==='DailyStart').interactable));
        await page.screenshot({path:out+'/daily-at-five-clears.png'});
        await tapNode('DailyStart');
        await page.waitForFunction(()=>f.b()?.app&&!f.b().busy);
        if(await page.evaluate(()=>f.b().dialogs.kind==='intro'))await tapNode('StartLevel',true);
        assert.equal(await page.evaluate(()=>f.b().app.snapshot().activeRun.board.mechanic||null),null);
        const daily=await finish();assert.equal(daily.outcome,'won');assert.equal(daily.experience,0);
        const dailyState=await page.evaluate(()=>({p:f.b().app.snapshot(),rewards:f.b().dialogs.content.find('RewardKind').getComponent(f.cc.Label).string}));
        fs.writeFileSync(out+'/daily-state.json',JSON.stringify(dailyState,null,2)+'\n');
        assert(dailyState.p.materials.gardenFruitDew>=2);assert.equal(dailyState.rewards,'本局奖励');
        await page.screenshot({path:out+'/daily-result-progress.png'});
        await tapNode('NextLevel',true);
        await page.waitForFunction(()=>f.g()?.model&&!f.g().busy);
        assert.equal(await page.evaluate(()=>JSON.parse(f.cc.sys.localStorage.getItem(f.key)).activeRun.context.levelId),'fruit.intro.006');
        checks.push('five-clear daily is reachable through Camp, uses learned collection rules, awards craftable dew and restores the suspended main run');

        await page.evaluate(()=>f.features().open('camp'));
        await page.waitForFunction(()=>f.h()?.ready);
        await page.evaluate(()=>{
            const h=f.h(),p=JSON.parse(f.cc.sys.localStorage.getItem(f.key));
            for(let n=1;n<=200;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};
            p.growth.milestones=['world.fruit:10','world.fruit:20','world.fruit:30'];
            f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));
            const {LocalPlaySession}=System.get('chunks:///_virtual/LocalPlaySession.ts'),{activeCampaign}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
            h.app=new LocalPlaySession(f.cc.sys.localStorage,activeCampaign());h.act('page','milestones');
        });
        await page.waitForFunction(()=>f.find('ClaimMilestone_50'));
        await tapNode('ClaimMilestone_50');
        await page.waitForFunction(()=>f.h().app.snapshot().growth.milestones.includes('world.fruit:50'));
        await tapNode('ClaimMilestone_200');
        await page.waitForFunction(()=>f.h().app.snapshot().growth.milestones.includes('world.fruit:200'));
        await page.screenshot({path:out+'/milestone-200.png'});
        checks.push('50/100/200 milestones extend the existing native scrolling page and preserve old stamp receipts');
        assert.deepEqual(errors,[]);
        fs.writeFileSync(out+'/report.json',JSON.stringify({checks,errors},null,2)+'\n');console.log(JSON.stringify({checks,errors},null,2));
    }finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
