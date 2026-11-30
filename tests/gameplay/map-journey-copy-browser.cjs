const fs=require('node:fs'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const out=process.env.MAP_JOURNEY_OUTPUT||'output/map-journey-copy-2026-11-23/browser';fs.mkdirSync(out,{recursive:true});
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],checks=[];
    page.on('pageerror',error=>errors.push(error.stack||error.message));page.setDefaultTimeout(45000);
    const frames=()=>page.evaluate(()=>new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,()=>f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,resolve))));
    try{
        await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8796/',{waitUntil:'networkidle'});
        await page.evaluate(async()=>{
            const cc=await System.import('cc'),get=name=>cc.director.getScene()?.getComponentInChildren(name);
            window.f={cc,get,m:()=>get('MapPageController'),g:()=>get('GardenMapController'),key:'guolianmeng.local.play.v1',prefs:'guolianmeng.ui.preferences.v1',
                nav:System.get('chunks:///_virtual/SceneNavigation.ts'),session:System.get('chunks:///_virtual/LocalPlaySession.ts'),catalog:System.get('chunks:///_virtual/LocalLevelCatalog.ts'),worlds:System.get('chunks:///_virtual/WorldCatalog.ts')};
        });
        await page.waitForFunction(()=>f.get('LaunchScreen')?.ready);
        await page.evaluate(()=>{
            const p=new f.session.LocalPlaySession({getItem:()=>null,setItem(){}},f.catalog.LOCAL_CAMPAIGN).snapshot();
            for(let n=1;n<=3;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};
            f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));
            const app=new f.session.LocalPlaySession(f.cc.sys.localStorage,f.catalog.LOCAL_CAMPAIGN);app.start('fruit.intro.004');app.submit(app.hint());
            f.raw=f.cc.sys.localStorage.getItem(f.key);
            f.cc.sys.localStorage.setItem(f.prefs,JSON.stringify({sound:false,battleGuideSeen:true,location:'map',worldExperienceInviteSeen:true,worldExperienceInviteDay:new Date(Date.now()+8*3600000).toISOString().slice(0,10)}));
        });
        await page.evaluate(()=>f.nav.loadAdventureScene('AtlasMap'));await page.waitForFunction(()=>f.m()?.ready);await frames();
        const read=()=>page.evaluate(()=>{const label=f.get('MapContinueView').journey;return {active:label.node.activeInHierarchy,text:label.string};});
        assert.match((await read()).text,/森林与海洋.*可免费体验/);assert.match((await read()).text,/点击未开放的园区入口/);assert(!(await read()).text.includes('前往世界地图'));
        await page.screenshot({path:out+'/world-both.png'});
        const style=await page.evaluate(()=>{const label=f.get('MapContinueView').journey;label.fontSize=21;label.node.setPosition(label.node.position.x+9,label.node.position.y-3);return {font:label.fontSize,x:label.node.position.x,y:label.node.position.y};});
        for(const [visits,title]of [[['world.pet'],'珊瑚幻海'],[['world.ocean'],'绒绒森境']]){
            await page.evaluate(visits=>{f.m().preferences.worldExperienceVisits=visits;f.m().savePreferences();f.m().refreshView();},visits);
            assert((await read()).text.startsWith(title));
        }
        await page.evaluate(()=>{f.m().preferences.worldExperienceVisits=['world.pet','world.ocean'];f.m().savePreferences();f.m().refreshView();});
        assert(!(await read()).text.includes('体验'));assert.match((await read()).text,/旅途纪念/);
        checks.push('world map follows each world visit and falls back to a journey target after both visits; copy gives an action on the current map');
        await page.evaluate(()=>{
            const p=JSON.parse(f.raw);p.worldUnlocks={version:1,opened:['world.pet'],nextSequence:2};
            p.discoveries={known:f.worlds.GARDEN_WORLDS.filter(w=>w.id!=='world.ocean').flatMap(w=>[w.id,...w.districts.map(d=>d.id)]),pending:[]};
            f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));f.m().preferences.worldExperienceVisits=[];f.m().savePreferences();f.m().reloadProgress();
        });
        assert((await read()).text.startsWith('珊瑚幻海'));
        await page.screenshot({path:out+'/world-ocean-only.png'});
        await page.setViewportSize({width:360,height:640});await frames();await page.evaluate(()=>f.m().refreshView());
        assert.deepEqual(await page.evaluate(()=>{const l=f.get('MapContinueView').journey;return {font:l.fontSize,x:l.node.position.x,y:l.node.position.y};}),style);
        await page.screenshot({path:out+'/world-360x640.png'});await page.setViewportSize({width:390,height:844});await frames();
        await page.evaluate(()=>{const p=JSON.parse(f.cc.sys.localStorage.getItem(f.key));p.worldUnlocks={version:1,opened:['world.pet','world.ocean'],nextSequence:3};p.discoveries={known:f.worlds.GARDEN_WORLDS.flatMap(w=>[w.id,...w.districts.map(d=>d.id)]),pending:[]};f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));f.m().reloadProgress();});
        assert(!(await read()).text.includes('体验'));assert.match((await read()).text,/旅途纪念/);
        await page.screenshot({path:out+'/world-unlocked.png'});
        checks.push('permanent forest unlock leaves only ocean copy; both permanent unlocks remove experience copy; author font and position survive state changes and resize');
        const baseline=await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key));
        for(const [index,world]of ['world.fruit','world.pet','world.ocean','world.fruit'].entries()){
            await page.evaluate(world=>f.m().enterGarden(world),world);await page.waitForFunction(()=>f.g()?.model&&!f.g().busy);await frames();
            const clean=()=>page.evaluate(()=>{const v=f.get('MapContinueView'),node=v.node.getChildByName('JourneyProgress');return v.journey===null&&(!node||!node.activeInHierarchy);});
            assert(await clean());
            await page.evaluate(()=>{f.g().refreshView();f.get('MapContinueView').message('');});
            await page.setViewportSize({width:360,height:640});await frames();assert(await clean());
            const name=world+(index===3?'-reentered':'');
            await page.screenshot({path:out+'/'+name+'-clean-360x640.png'});await page.setViewportSize({width:390,height:844});await frames();
            await page.screenshot({path:out+'/'+name+'-clean.png'});
            await page.evaluate(()=>f.g().returnToMap(null));await page.waitForFunction(()=>f.m()?.ready);await frames();
            assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem(f.key)),baseline);
            checks.push(name+' level map stays free of journey text after refresh, empty message, resize and return; main archive is unchanged');
        }
        assert.deepEqual(errors,[]);fs.rmSync(out+'/failure.png',{force:true});
        fs.writeFileSync(out+'/report.json',JSON.stringify({checks,errors},null,2)+'\n');console.log(JSON.stringify({checks,errors},null,2));
    }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error('page errors',errors);throw error;}
    finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
