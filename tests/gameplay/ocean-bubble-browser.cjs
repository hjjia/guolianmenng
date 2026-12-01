const {managedBrowser}=require('./helpers/managed-browser.cjs'),{tap,gesture}=require('./browser-helpers.cjs');
const {useLaunchConfiguration}=require('./helpers/launch-configuration.cjs');
const {mechanicConnection}=require('./helpers/garden-mechanics-autoplay.cjs'),{areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const fs=require('node:fs'),assert=require('node:assert/strict'),out='temp/gameplay-checks/ocean-bubble/';fs.mkdirSync(out,{recursive:true});
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']}),page=await session.browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true}),errors=[];
    page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
    await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
    await page.addInitScript(()=>localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({sound:false,battleGuideSeen:true,worldExperienceInviteSeen:true,worldExperienceVisits:['world.pet','world.ocean']})));
    try{
        await page.goto((process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8879/')+'?gardenTest=ocean-bubble',{waitUntil:'networkidle'});
        await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller};});
        await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.scene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(()=>f.scene()?.getComponentInChildren('MapPageController')?.ready||!!f.b()?.board);if(await page.evaluate(()=>!!f.scene()?.getComponentInChildren('MapPageController')))await page.evaluate(()=>f.scene().getComponentInChildren('MapPageController').continueAdventure());
        const ready=kind=>page.waitForFunction(kind=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind===kind,kind);
        const profile=()=>page.evaluate(()=>f.b().app.snapshot());await page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&['intro','none'].includes(f.b().dialogs.kind));if(await page.evaluate(()=>f.b().dialogs.kind==='none'))await page.evaluate(()=>f.b().showIntro());await ready('intro');
        assert.match(await page.evaluate(()=>f.b().dialogs.content.find('District').getComponent(f.cc.Label).string),/蓄气/);
        await tap(page,'StartLevel');await ready('none');
        const inspect=()=>page.evaluate(()=>{const b=f.b(),board=b.app.snapshot().activeRun.board,lift=board.mechanic.bubbles[0],node=b.board.mechanicNodes.get(lift.id),v=node.getComponent('OceanBubbleLift');
            const landing=board.cells.find(c=>c.id===lift.landing),point=b.board.root.getComponent(f.cc.UITransform).convertToWorldSpaceAR(b.board.position(landing));
            return{charge:board.mechanic.charges[lift.id],phase:v.model.phase,reservoir:v.body.active,landing:v.landing.active,
                landingAligned:Math.abs(point.x-v.landing.worldPosition.x)<.01&&Math.abs(point.y-v.landing.worldPosition.y)<.01,
                caption:v.caption.string,status:b.hud.root.getChildByPath('GoalCard/BridgeDevice')?.getComponentsInChildren(f.cc.Label).map(l=>l.string),registered:!!node};});
        const initial=await inspect();assert.equal(initial.registered,true);assert.equal(initial.phase,'charging');assert.equal(initial.charge,0);assert.equal(initial.landing,false);assert.equal(initial.landingAligned,true);
        const idle=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1'));await page.waitForTimeout(650);assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1')),idle);
        for(const size of [{width:360,height:640},{width:390,height:844},{width:768,height:1024}]){await page.setViewportSize(size);await page.waitForTimeout(120);await page.screenshot({path:out+'charging-'+size.width+'.png'});}
        await page.setViewportSize({width:390,height:844});await page.waitForTimeout(120);await tap(page,'BridgeDevice');await ready('bridge');
        assert.match(await page.evaluate(()=>f.b().dialogs.content.find('Purpose').getComponent(f.cc.Label).string),/任意位置/);
        assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('Device').getComponent(f.cc.Sprite).spriteFrame.uuid===f.b().art.oceanBubbleConch.uuid),true);
        assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('Before').getComponentsInChildren(f.cc.Sprite).filter(s=>s.node.name.startsWith('ChargeFish_')).length),4);
        await page.screenshot({path:out+'help-after.png'});await tap(page,'CloseBridgeHelp');await ready('none');
        await page.evaluate(()=>{window.bubbleFrames={charging:0,motes:0,riding:0,minRideY:Infinity,maxRideY:-Infinity,landing:0};
            f.cc.director.on(f.cc.Director.EVENT_AFTER_DRAW,()=>{const b=f.b();if(!b?.board)return;
                for(const device of b.board.root.getComponentsInChildren('OceanBubbleLift')){if(device.pending)bubbleFrames.charging++;bubbleFrames.motes=Math.max(bubbleFrames.motes,device.motes.length);if(device.landing?.active)bubbleFrames.landing++;}
                for(const ride of b.board.root.getComponentsInChildren('OceanBubbleRide'))if(ride.lifting&&ride.overlay?.active){bubbleFrames.riding++;bubbleFrames.minRideY=Math.min(bubbleFrames.minRideY,ride.node.position.y);bubbleFrames.maxRideY=Math.max(bubbleFrames.maxRideY,ride.node.position.y);}
            });});
        let captureError;const rideCapture=page.waitForFunction(()=>f.b()?.board?.root.getComponentsInChildren('OceanBubbleRide').some(r=>r.lifting&&r.overlay?.active&&r.node.position.y>-150&&r.node.position.y<-50))
            .then(()=>page.screenshot({path:out+'pearl-rising.png'})).catch(e=>{captureError=e;});
        const states=[];let won=false,attempts=0;
        for(attempts=1;attempts<=4;attempts++){
            let turn=0;
            while((await profile()).activeRun.board.status==='ready'){
                if(turn>=64)throw Error('Bubble test moves did not progress');
                const board=(await profile()).activeRun.board,path=mechanicConnection(board,areAdjacent);assert.ok(path);await gesture(page,path);
                await page.waitForFunction(()=>f.b()?.board&&!f.b().busy);const next=await inspect();states.push({attempt:attempts,turn:++turn,...next});assert.equal(next.landingAligned,true);
                if(next.charge>0&&next.phase==='charging')await page.screenshot({path:out+'partial-charge.png'});
                if(next.phase==='bring-pearl')await page.screenshot({path:out+'bring-pearl.png'});
                if(next.phase==='clear-fish'||next.phase==='clear-barrier')await page.screenshot({path:out+'clear-landing.png'});
            }
            won=(await profile()).activeRun.board.status==='won';if(won)break;
            if(attempts<4){await page.evaluate(()=>f.b().startLevel(f.b().level.id));await ready('intro');await tap(page,'StartLevel');await ready('none');}
        }
        assert.equal(won,true);await ready('result');await rideCapture;if(captureError)throw captureError;const animation=await page.evaluate(()=>({...bubbleFrames}));
        assert.ok(animation.charging>0);assert.ok(animation.motes>=4);assert.ok(animation.riding>0);assert.ok(animation.maxRideY-animation.minRideY>160);
        const final=await inspect();assert.equal(final.phase,'spent');assert.equal(final.reservoir,false);assert.equal(final.landing,false);await page.screenshot({path:out+'delivered.png'});
        const saved=await profile();const cancellation=await page.evaluate(async()=>{
            const b=f.b(),scene=f.scene(),{OceanBubbleLift}=System.get('chunks:///_virtual/OceanBubbleLift.ts'),{OceanBubbleRide}=System.get('chunks:///_virtual/OceanBubbleRide.ts');
            const source=new f.cc.Node('ConchCancellationProbe');source.addComponent(f.cc.UITransform);scene.addChild(source);
            const model={id:'probe',cell:'r1c2',landing:'r3c2',pearl:'pearl',charge:0,required:2,phase:'charging'},c=source.addComponent(OceanBubbleLift);
            c.initialize(model,new f.cc.Vec3(),new f.cc.Vec3(0,200),b.art.oceanBubbleConch,'en');
            const bounded=p=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject(Error('Animation cancellation stalled')),1500))]);
            const charge=c.receive({...model,charge:1},[new f.cc.Vec3(80,120)]);source.active=false;await bounded(charge);
            const chargeDone=!c.pending&&!c.motes.length;source.destroy();
            const actor=new f.cc.Node('RideCancellationProbe');actor.addComponent(f.cc.UITransform);scene.addChild(actor);const ride=actor.addComponent(OceanBubbleRide),motion=ride.play([new f.cc.Vec3(),new f.cc.Vec3(0,200)],[1]);
            for(let frame=0;frame<30&&!ride.lifting;frame++)await new Promise(resolve=>f.cc.director.once(f.cc.Director.EVENT_AFTER_UPDATE,resolve));const started=ride.lifting;actor.active=false;await bounded(motion);const rideDone=!ride.release&&!ride.overlay;actor.destroy();return{chargeDone,started,rideDone};
        });assert.deepEqual(cancellation,{chargeDone:true,started:true,rideDone:true});assert.deepEqual(await profile(),saved);
        assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),null);assert.deepEqual(errors,[]);
        fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',attempts,initial,states,animation,cancellation,formalArchiveUntouched:true,errors},null,2)+'\n');console.log(JSON.stringify({passed:true,attempts,animation,cancellation}));
    }catch(e){await page.screenshot({path:out+'failure.png'}).catch(()=>{});throw e;}finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
