#!/usr/bin/env node
/** Actual Creator animation capture, compact UI checks and a real gift transaction. */
const fs=require('node:fs'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {managedBrowser}=require('../tests/gameplay/helpers/managed-browser.cjs');
const out='output/pavilion-badge-effects-2026-11-26';fs.mkdirSync(out+'/frames',{recursive:true});
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const page=await session.browser.newPage({viewport:{width:393,height:852},hasTouch:true});page.setDefaultTimeout(60000);
    const checks=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
    const settle=async()=>{await page.waitForFunction(()=>f.h()?.ready&&!f.h().busy&&!f.h().loadingPageArt);await page.waitForTimeout(180);};
    const shot=async name=>{await settle();await page.screenshot({path:out+'/'+name+'.png'});};
    const act=async(action,arg)=>{await page.evaluate(({action,arg})=>f.h().act(action,arg),{action,arg});await settle();};
    try{
        await page.goto('http://127.0.0.1:8767/',{waitUntil:'networkidle'});
        await page.evaluate(async()=>{
            window.f={cc:await System.import('cc')};f.nav=System.get('chunks:///_virtual/SceneNavigation.ts');f.h=()=>f.cc.director.getScene()?.getComponentInChildren('CampController');
            f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);
            f.rect=n=>{const t=n.getComponent(f.cc.UITransform),a=t.convertToWorldSpaceAR(new f.cc.Vec3(-t.width*t.anchorX,-t.height*t.anchorY)),b=t.convertToWorldSpaceAR(new f.cc.Vec3(t.width*(1-t.anchorX),t.height*(1-t.anchorY))),v=f.cc.view.getVisibleSize();return{x:a.x/v.width*innerWidth,y:(1-b.y/v.height)*innerHeight,width:(b.x-a.x)/v.width*innerWidth,height:(b.y-a.y)/v.height*innerHeight};};
        });
        await page.waitForFunction(()=>f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(()=>f.nav.loadAdventureScene('Camp'));await settle();
        await page.evaluate(()=>{
            const h=f.h(),p=h.app.snapshot();p.wallet.coins=610;p.character.experience=200000;p.activeRun=null;
            p.levels={'fruit.intro.001':{clears:1,bestScore:1000,bestStars:1}};p.features.gifts=[];p.features.signIn.claimed=1;p.features.signIn.lastDay=h.app.featureStatus().day;
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.state.page='workshop';h.state.world='world.fruit';h.state.quantity=1;h.state.recipe=3;h.state.parents=[];h.state.scrolls={};h.render();
        });await settle();
        for(const [world,name]of [['world.fruit','fruit'],['world.pet','forest'],['world.ocean','ocean']]){
            await act('world',world);await shot('workshop-'+name);
            assert.ok(await page.evaluate(()=>{const n=f.find('CraftShowcase'),a=n.getComponent(f.cc.Animation);return a.getState(a.defaultClip.name).isPlaying&&!!f.find('OrbitRing')&&!!f.find('BadgeGlints');}));
        }
        const angle=()=>page.evaluate(()=>f.find('OrbitRing').eulerAngles.z),first=await angle();await page.waitForTimeout(350);assert.notEqual(await angle(),first);
        const alpha=()=>page.evaluate(()=>f.find('RimGlint0').getComponent(f.cc.UIOpacity).opacity),initial=await alpha();await page.waitForTimeout(250);assert.notEqual(await alpha(),initial);
        checks.push('All three world badges retain the native looping aura; the arc actually rotates and foreground rim glints actually pulse.');
        const retained=await page.evaluate(()=>{
            const n=f.find('WorkshopMagic'),old=n.position.clone();n.setPosition(old.x+4,old.y+2);f.h().render();f.h().render();const kept=n.position.x===old.x+4&&n.position.y===old.y+2;n.setPosition(old);return kept;
        });assert.ok(retained);checks.push('Authored effect-layer placement survives repeated data binding.');
        await page.evaluate(()=>{f.find('WorkshopMagic').active=false;f.find('BadgeGlints').active=false;});await shot('workshop-ocean-without-fx');
        await page.evaluate(()=>{const root=f.find('CraftShowcase');root.getChildByName('WorkshopMagic').active=true;root.getChildByName('BadgeGlints').active=true;});
        const clip=await page.evaluate(()=>{const r=f.rect(f.find('CraftShowcase'));return{x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(r.height)};});
        const started=Date.now(),frames=28,shineSamples=[];
        for(let i=0;i<frames;i++){await page.screenshot({path:out+'/frames/fx-'+String(i).padStart(3,'0')+'.png',clip});shineSamples.push(await page.evaluate(()=>{const n=f.find('Shine');return{x:n.position.x,alpha:n.getComponent(f.cc.UIOpacity).opacity};}));await page.waitForTimeout(110);}
        assert.ok(Math.max(...shineSamples.map(s=>s.x))-Math.min(...shineSamples.map(s=>s.x))>50);
        assert.ok(Math.max(...shineSamples.map(s=>s.alpha))-Math.min(...shineSamples.map(s=>s.alpha))>50);
        const seconds=(Date.now()-started)/1000,fps=frames/seconds;
        execFileSync('/opt/homebrew/bin/ffmpeg',['-loglevel','error','-y','-framerate',fps.toFixed(3),'-i',out+'/frames/fx-%03d.png','-filter_complex','split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a','-loop','0',out+'/badge-aura.gif']);
        checks.push('The preview GIF is captured from the running native Creator effect, with measured playback timing.');
        checks.push('A masked diagonal light sweep crosses the badge and fades out before returning.');

        await act('page','services');await shot('daily');
        const calendar=await page.evaluate(()=>{const a=f.rect(f.find('SignInIcon')),b=f.rect(f.find('SignHeader'));return{icon:a,header:b,inside:a.y>=b.y&&a.y+a.height<=b.y+b.height,compact:a.height<b.height*.7};});
        assert.ok(calendar.inside&&calendar.compact);checks.push('The smaller calendar fits fully inside the sign-in heading.');
        await act('page','gifts');await shot('gifts');
        const gift=await page.evaluate(()=>{const n=f.find('Gifts').children[0],icon=n.getChildByName('Icon'),dish=n.getChildByName('GiftDish'),name=n.getChildByName('Name').getComponent(f.cc.Label),source=n.getChildByName('Source').getComponent(f.cc.Label),a=f.rect(icon),b=f.rect(dish),row=f.rect(n);return{icon:a,row,clearOfDish:a.y+a.height<=b.y+1,compact:a.height<row.height*.6,smallerDescription:source.fontSize<name.fontSize};});
        assert.ok(gift.clearOfDish&&gift.compact&&gift.smallerDescription);checks.push('The reduced gift chest clears its pedestal, with smaller title/description hierarchy.');
        const reward=await page.evaluate(()=>f.h().app.featureStatus().gifts.find(g=>g.ready));assert.ok(reward);
        const coins=await page.evaluate(()=>f.h().app.snapshot().wallet.coins);
        await act('gift',reward.id);assert.equal(await page.evaluate(()=>f.h().app.snapshot().wallet.coins),coins+(reward.reward.coins||0));
        assert.ok(await page.evaluate(id=>f.h().app.featureStatus().gifts.find(g=>g.id===id).claimed,reward.id));
        checks.push('The existing gift action still grants the actual reward and records the claim.');
        assert.deepEqual(errors,[]);fs.writeFileSync(out+'/browser-report.json',JSON.stringify({status:'passed',checks,errors,calendar,gift,gif:{frames,seconds,fps}},null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
    }catch(error){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
