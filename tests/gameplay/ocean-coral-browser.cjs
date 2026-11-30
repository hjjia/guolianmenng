const {managedBrowser}=require('./helpers/managed-browser.cjs'),{tap,gesture}=require('./browser-helpers.cjs');
const {mechanicConnection}=require('./helpers/garden-mechanics-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const fs=require('node:fs'),assert=require('node:assert/strict');
const url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8879/',out='temp/gameplay-checks/ocean-coral';fs.mkdirSync(out,{recursive:true});
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const errors=[],cases=[];
    try{for(const name of ['ocean-coral','ocean-coral-relay']){
        const page=await session.browser.newPage({viewport:{width:390,height:844},hasTouch:true});page.setDefaultTimeout(60000);
        page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Ignored attempt to cancel'))errors.push(m.text());});
        await page.goto(url+'?gardenTest='+name,{waitUntil:'networkidle'});
        await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller};});
        await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.scene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='intro');await tap(page,'StartLevel');
        const ready=()=>page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&['none','result'].includes(f.b().dialogs.kind));await ready();
        const revealProbe=await page.evaluate(async()=>{
            const b=f.b(),specs=[{scale:[-1,1,1],angle:0},{scale:[-1,1,1],angle:90},{scale:[1,-.8,1],angle:270},{scale:[1,1,1],angle:0}];
            const nodes=specs.map((s,i)=>{const node=new f.cc.Node('RevealTransformProbe_'+i);b.board.root.addChild(node);node.setScale(...s.scale);node.angle=s.angle;return node;});
            const device=new f.cc.Node('InactiveRevealDevice');b.board.root.addChild(device);device.active=false;
            const job=b.board.feedback.reveal([new f.cc.Vec3(0,-430)],nodes,new f.cc.Color(255,255,255),device);
            const start=nodes.map(n=>({x:n.scale.x,y:n.scale.y}));await job;
            const end=nodes.map(n=>({scale:[n.scale.x,n.scale.y,n.scale.z],angle:n.angle}));
            for(const n of [...nodes,device]){n.active=false;n.destroy();}return {specs,start,end};
        });
        revealProbe.specs.forEach((s,i)=>{assert.equal(Math.sign(revealProbe.start[i].x),Math.sign(s.scale[0]));assert.equal(Math.sign(revealProbe.start[i].y),Math.sign(s.scale[1]));
            assert.equal(revealProbe.end[i].angle,s.angle);revealProbe.end[i].scale.forEach((value,j)=>assert.ok(Math.abs(value-s.scale[j])<.001));});
        await page.evaluate(()=>{
            window.shellFeedback={receivingFrames:0,minClosed:2,idleMin:2,idleMax:0,bodyMin:2,bodyMax:0,bodyFootDrift:0,bodyAsymmetry:0,live:false,beaconFrames:0,beaconMin:255,beaconMax:0,moteMoves:0};
            window.routeFeedback={frames:0,mirroredFrames:0,wrong:[]};
            const previousMotes=new Map();
            const inspect=()=>{
                const b=f.b();if(!b?.board)return;shellFeedback.live=false;
                for(const marker of b.board.root.getChildByName('TrailMarkers').children){const port=marker.getChildByName('PearlPort'),component=port?.getComponent('OceanShellPort'),body=port?.getChildByName('ShellVisual'),lid=body?.getChildByName('ShellLid');if(!lid||!component)continue;
                    if(component.pending){shellFeedback.receivingFrames++;shellFeedback.minClosed=Math.min(shellFeedback.minClosed,lid.scale.y);if(lid.scale.y<.25)shellFeedback.live=true;}
                    else {shellFeedback.idleMin=Math.min(shellFeedback.idleMin,lid.scale.y);shellFeedback.idleMax=Math.max(shellFeedback.idleMax,lid.scale.y);
                        if(port.getChildByName('ExitBeacon')?.active){shellFeedback.bodyMin=Math.min(shellFeedback.bodyMin,body.scale.x);shellFeedback.bodyMax=Math.max(shellFeedback.bodyMax,body.scale.x);}
                    }
                    shellFeedback.bodyFootDrift=Math.max(shellFeedback.bodyFootDrift,Math.abs(body.position.y-(body.scale.y-1)*component.size/2));
                    shellFeedback.bodyAsymmetry=Math.max(shellFeedback.bodyAsymmetry,Math.abs(body.scale.x-body.scale.y));
                    const beacon=port.getChildByName('ExitBeacon');if(beacon?.active){const opacity=beacon.getChildByName('ExitHalo').getComponent(f.cc.UIOpacity).opacity;
                        shellFeedback.beaconFrames++;shellFeedback.beaconMin=Math.min(shellFeedback.beaconMin,opacity);shellFeedback.beaconMax=Math.max(shellFeedback.beaconMax,opacity);
                        const mote=beacon.getChildByName('ExitMote_0'),last=previousMotes.get(mote.uuid);
                        if(last&&mote.position.y<last.y-.01&&Math.abs(mote.position.x)<Math.abs(last.x))shellFeedback.moteMoves++;
                        previousMotes.set(mote.uuid,mote.position.clone());}
                }
                const board=b.board.state;if(board?.mechanic?.kind!=='ocean-delivery')return;
                const flow=System.get('chunks:///_virtual/OceanDeliveryGuide.ts').oceanTileFlow;
                for(const route of board.mechanic.routes||[])for(const id of route.cells){
                    const tile=b.board.root.getChildByName('Tiles').children.find(n=>n.name==='Tile_'+id&&f.cc.isValid(n,true));if(!tile)continue;
                    const expected=flow(board,id);routeFeedback.frames++;if(expected.mirrorX)routeFeedback.mirroredFrames++;
                    if(Math.sign(tile.scale.x)!==(expected.mirrorX?-1:1)&&routeFeedback.wrong.length<8)routeFeedback.wrong.push({id,scaleX:tile.scale.x,expected});
                }
            };f.cc.director.on(f.cc.Director.EVENT_AFTER_DRAW,inspect);
        });
        const inspect=()=>page.evaluate(()=>{
            const b=f.b(),board=b.app.snapshot().activeRun.board,s=board.mechanic;
            return {status:board.status,progress:s.coralProgress,corals:s.corals.length,delivered:s.delivered.length,
                routeTransforms:(s.routes||[]).flatMap(route=>route.cells.map(id=>{
                    const cell=board.cells.find(c=>c.id===id),node=cell.active?b.board.root.getChildByPath('Tiles/Tile_'+id):b.board.root.getChildByPath('TrailMarkers/Trail_'+id+'/DormantWaterway');
                    const expected=System.get('chunks:///_virtual/OceanDeliveryGuide.ts').oceanTileFlow(board,id);
                    return node?{id,active:cell.active,angle:node.angle,scaleX:node.scale.x,scaleY:node.scale.y,expected}:null;
                }).filter(Boolean)),
                total:s.pearls.length,formal:f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'),
                ports:s.exits.map(id=>{const port=b.board.root.getChildByPath('TrailMarkers/Trail_'+id+'/PearlPort'),beacon=port.getChildByName('ExitBeacon');
                    const awaiting=s.pearls.some(p=>!s.delivered.includes(p.id)&&(s.routes.find(r=>r.pearl===p.id).cells.slice(-1)[0]===id));
                    return {id,awaiting,visible:beacon.active,position:{x:port.position.x,y:port.position.y},
                        haloBelowShell:beacon.getChildByName('ExitHalo').position.y<=-port.getComponent(f.cc.UITransform).height/2,
                        ripples:beacon.children.filter(n=>n.name.startsWith('ExitRipple_')).length,motes:beacon.children.filter(n=>n.name.startsWith('ExitMote_')).length};}),
                closed:b.board.root.getChildByName('TrailMarkers').children.filter(n=>n.getChildByName('DormantWaterway')).length,
                dryMaterials:b.board.root.getChildByName('TrailMarkers').children.map(n=>n.getChildByName('DormantWaterway')?.getComponent(f.cc.Sprite)).filter(Boolean)
                    .every(sprite=>[b.art.oceanDryFlow,b.art.oceanDryCurve].includes(sprite.customMaterial)),
                coralBases:s.corals.every(c=>!b.board.root.getChildByPath('Tiles/Tile_'+c.cell)&&!!b.board.mechanicNodes.get(c.id).getChildByName('CoralGardenBed')),
                images:s.corals.map(c=>{const progress=s.coralProgress[c.id];return {id:c.id,progress,required:c.opens.length,
                    actual:b.board.mechanicNodes.get(c.id).getChildByName('LivingCoral').getComponent(f.cc.Sprite).spriteFrame.uuid,
                    expected:(progress===0?b.art.oceanCoralDormant:progress<c.opens.length?b.art.oceanCoralGrowing:b.art.oceanCoralBloom).uuid};})};
        });
        const checkRoute=(state)=>{
            const wrong=state.routeTransforms.filter(tile=>tile.angle!==tile.expected.angle||Math.sign(tile.scaleX)!==(tile.expected.mirrorX?-1:1));
            if(wrong.length)fs.writeFileSync(out+'/route-transform-failure.json',JSON.stringify({name,progress:state.progress,wrong},null,2));
            state.routeTransforms.forEach(tile=>{
            assert.equal(tile.angle,tile.expected.angle,'route rotation '+tile.id);
            assert.equal(Math.sign(tile.scaleX),tile.expected.mirrorX?-1:1,'route reflection '+tile.id);
            assert.ok(Math.abs(Math.abs(tile.scaleX)-1)<.001&&Math.abs(tile.scaleY-1)<.001,'route scale '+tile.id);
        });state.ports.forEach(port=>{assert.equal(port.visible,port.awaiting,'exit guidance '+port.id);assert.deepEqual(port.position,{x:0,y:-31});assert.equal(port.ripples,2);assert.equal(port.motes,5);});};
        const initial=await inspect();checkRoute(initial);assert.equal(initial.corals,name==='ocean-coral'?1:2);assert.equal(initial.formal,null);assert.equal(initial.closed,initial.corals*3);
        initial.images.forEach(i=>assert.equal(i.actual,i.expected));assert.equal(initial.dryMaterials,true);assert.equal(initial.coralBases,true);
        const idleArchive=await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1'));await page.waitForTimeout(2800);
        assert.equal(await page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1')),idleArchive);
        assert.ok(await page.evaluate(()=>shellFeedback.idleMax-shellFeedback.idleMin)>.01,'exit lid breathes without moving its anchor');
        assert.ok(await page.evaluate(()=>shellFeedback.bodyMax-shellFeedback.bodyMin)>.11,'the entire original shell visibly breathes');
        assert.ok(await page.evaluate(()=>shellFeedback.bodyFootDrift<.001&&shellFeedback.bodyAsymmetry<.001),'shell breath is uniform and its landing stays fixed');
        assert.ok(await page.evaluate(()=>shellFeedback.beaconFrames>0&&shellFeedback.beaconMax-shellFeedback.beaconMin>8),'exit glow animates before delivery');
        assert.ok(await page.evaluate(()=>shellFeedback.moteMoves>0),'micro lights converge toward the exit');
        if(process.env.OCEAN_GUIDANCE_ONLY){
            assert.ok(initial.ports.every(p=>p.haloBelowShell),'guidance rings remain visible below the opaque shell');
            await page.screenshot({path:out+'/'+name+'-exit-guidance.png'});
            cases.push({name,guidanceOnly:true,initial,animation:await page.evaluate(()=>({...shellFeedback}))});await page.close();continue;
        }
        await page.screenshot({path:out+'/'+name+'-dormant.png'});
        await tap(page,'BridgeDevice');await page.waitForFunction(()=>f.b()?.dialogs.kind==='bridge'&&!f.b().busy);
        assert.ok(await page.evaluate(()=>{const n=f.b().dialogs.content.find('Purpose');return (n.getComponent(f.cc.Label)||n.getComponentInChildren(f.cc.Label)).string.includes('复苏');}));
        await page.screenshot({path:out+'/'+name+'-help.png'});await tap(page,'CloseBridgeHelp');await ready();
        let captureError;
        const capture=page.waitForFunction(()=>shellFeedback.live).then(()=>page.screenshot({path:out+'/'+name+'-shell-receive.png'})).catch(error=>{captureError=error;});
        let growing=false,turns=0,previous=initial;
        while(turns<50){
            const board=await page.evaluate(()=>f.b().app.snapshot().activeRun.board);if(board.status!=='ready')break;
            const path=mechanicConnection(board,areAdjacent);assert.ok(path);await gesture(page,path);await ready();turns++;
            const next=await inspect();checkRoute(next);next.images.forEach(i=>{assert.equal(i.actual,i.expected);assert.ok(i.progress-(previous.progress[i.id]||0)<=1);});
            assert.equal(next.closed,next.images.reduce((n,c)=>n+c.required-c.progress,0));
            if(!growing&&next.images.some(i=>i.progress>0&&i.progress<i.required)){await page.screenshot({path:out+'/'+name+'-growing.png'});growing=true;}
            previous=next;console.log(JSON.stringify({name,turn:turns,progress:next.progress,status:next.status}));
        }
        const final=await inspect();assert.equal(final.status,'won');assert.equal(final.delivered,final.total);assert.ok(growing);
        final.images.forEach(c=>assert.equal(c.progress,c.required));await capture;if(captureError)throw captureError;
        const animation=await page.evaluate(()=>({...shellFeedback}));assert.ok(animation.receivingFrames>0);assert.ok(animation.minClosed<.15);
        const routeFrames=await page.evaluate(()=>({...routeFeedback}));assert.ok(routeFrames.mirroredFrames>0);assert.deepEqual(routeFrames.wrong,[],'corners stay oriented throughout reveal');
        await page.screenshot({path:out+'/'+name+'-won.png'});cases.push({name,turns,animation,routeFrames,revealProbe,final});
        await page.close();
    }
    // Disabling an exit during its animation must release its caller and restore the original lid.
    const page=await session.browser.newPage({viewport:{width:390,height:844}});await page.goto(url,{waitUntil:'networkidle'});
    await page.evaluate(async()=>{window.cc=await System.import('cc');});await page.waitForFunction(()=>!!cc.director.getScene());
    const cancellation=await page.evaluate(async()=>{
        const {OceanShellPort}=await System.import('chunks:///_virtual/OceanShellPort.ts');
        const parent=new cc.Node('ShellCancellationProbe');parent.addComponent(cc.UITransform);cc.director.getScene().addChild(parent);
        const component=parent.addComponent(OceanShellPort),frame=new cc.SpriteFrame();component.initialize(frame);
        const task=component.receive(),started=!!component.pending;parent.active=false;await task;
        const body=parent.getChildByName('ShellVisual'),restored=body.getChildByName('ShellLid').scale.y===1&&body.scale.x===1&&body.position.y===0&&!component.pending;
        parent.destroy();frame.destroy();return started&&restored;
    });assert.equal(cancellation,true);
    assert.deepEqual(errors,[]);fs.writeFileSync(out+(process.env.OCEAN_GUIDANCE_ONLY?'/guidance-report.json':'/report.json'),JSON.stringify({passed:true,cases,cancellation,errors},null,2));console.log(JSON.stringify({passed:true,cases:cases.map(c=>({name:c.name,turns:c.turns,guidanceOnly:c.guidanceOnly})),cancellation,errors}));
    }finally{await session.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
