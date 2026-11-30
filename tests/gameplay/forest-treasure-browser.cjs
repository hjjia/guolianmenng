const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {tap,gesture}=require('./browser-helpers.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.FOREST_TREASURE_OUTPUT_DIR||'temp/gameplay-checks/forest-treasure/';fs.mkdirSync(out,{recursive:true});
const beside=[['r5c4','r5c5','r5c6'],['r3c4','r3c5','r3c6']];

(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const cases=[];
    try{
        for(const mode of ['pending','awarded','claimed','legacy-claimed']){
            const context=await session.browser.newContext({viewport:{width:390,height:844},hasTouch:true}),page=await context.newPage(),errors=[];
            page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
            page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Ignored attempt to cancel'))errors.push(m.text());});
            const install=()=>page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller};});
            const begin=async()=>{await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.scene().getComponentInChildren('LaunchScreen').begin());};
            const ready=kind=>page.waitForFunction(kind=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind===kind
                &&(!f.b().dialogs.panel||Math.abs(f.b().dialogs.panel.scale.x-1)<.003),kind);
            const profile=()=>page.evaluate(()=>f.b().app.snapshot());
            const raw=()=>page.evaluate(()=>f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
            const loot=()=>page.evaluate(()=>{const panel=f.b().dialogs.panel;return Object.fromEntries(['TreasureRewardName','TreasureRewardAmount','TreasureRewardNote']
                .map(name=>{const walk=n=>n.name===name?n:n.children.map(walk).find(Boolean);return[name,walk(panel).getComponent(f.cc.Label).string];}));});
            try{
                await page.goto(process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8767/',{waitUntil:'networkidle'});await install();
                await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
                await page.evaluate(mode=>{
                    const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=System.get('chunks:///_virtual/LocalPlaySession.ts');
                    const {LOCAL_CAMPAIGN}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
                    const id='pet.intro.009',p=new LocalPlaySession(f.cc.sys.localStorage,LOCAL_CAMPAIGN).snapshot();
                    p.character.experience=200000;p.inventory.hammer=30;p.tutorial={firstConnectionComplete:true};
                    for(let n=1;n<9;n++)p.levels['pet.intro.00'+n]={clears:1,bestScore:3000,bestStars:3};
                    p.otherGardens={version:1,forestBridgeLearned:true,forestBridgePracticed:true,forestDevicesLearned:15,
                        recipes:{[id]:{version:7,ordinal:9,layout:8,lesson:'treasure',bridgeReady:true,featureReady:15}}};
                    if(mode.includes('claimed')){
                        p.levels[id]={clears:1,bestScore:3000,bestStars:3};p.materials={fruitDew:0,forestEmblem:8};
                        p.forestRewards={version:1,levels:{[id]:{version:2,scores:[1000,2000],paid:2,treasurePaid:true}}};
                    }
                    f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
                    const app=new LocalPlaySession(f.cc.sys.localStorage,mode==='legacy-claimed'?{...LOCAL_CAMPAIGN,prepare:undefined}:LOCAL_CAMPAIGN);app.start(id);
                    if(mode==='awarded')for(const cell of ['r1c3','r3c3','r5c3'])app.useBooster('hammer',cell);
                    const opening=app.snapshot();for(const c of opening.activeRun.board.cells)if(c.piece){c.piece.kind='red';delete c.piece.effect;}
                    f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(opening));
                    f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify({location:'game',language:'zh',guideSeen:true}));
                },mode);
                await begin();await ready('intro');await tap(page,'StartLevel');await ready('none');
                const opening=await profile();
                if(mode==='claimed'){
                    assert.equal(opening.otherGardens.recipes['pet.intro.009'].treasureClaimed,true);
                    assert.equal(opening.activeRun.board.mechanic.devices,undefined);
                    assert.ok(opening.activeRun.board.cells.find(c=>c.id==='r4c5').piece);
                    assert.ok(await page.evaluate(()=>{const b=f.b();return !b.board.mechanicNodes.has('treasure')
                        &&b.board.nodes.has('r4c5')&&b.board.root.getChildByPath('Tiles/Tile_r4c5')
                        &&b.hud.root.getChildByPath('GoalCard/BridgeDevice/MechanicGuide/RescueTitle').activeInHierarchy;}));
                    for(const path of beside){await gesture(page,path);await ready('none');}
                    const saved=await profile();await page.reload({waitUntil:'networkidle'});await install();await begin();await ready('none');assert.deepEqual(await profile(),saved);
                    await page.screenshot({path:out+'claimed-no-chest.png'});
                    for(const id of ['r1c3','r3c3','r5c3']){await page.evaluate(id=>f.b().useBooster('hammer',id),id);await page.waitForFunction(()=>!f.b().busy);}
                    await ready('result');const finished=await profile();assert.equal(finished.activeRun.settlement.forestTreasure||0,0);assert.equal(finished.materials.forestEmblem,8);
                    assert.ok(!(await page.evaluate(()=>f.b().dialogs.content.find('RewardKind').getComponent(f.cc.Label).string)).includes('宝箱'));
                    await page.reload({waitUntil:'networkidle'});await install();await begin();await ready('result');assert.deepEqual(await profile(),finished);
                    assert.deepEqual(errors,[]);cases.push({mode,status:'passed',chest:false,bonus:0,errors});console.log('Forest treasure claimed: replay has ordinary pieces, no chest or optional chest objective, and stable reload');continue;
                }
                await gesture(page,beside[0]);await ready('none');
                if(mode==='pending'){
                    const before=await profile(),bytes=await raw();
                    await page.evaluate(()=>{const app=f.b().app;f.storage=app.repository.storage;app.repository.storage={getItem:k=>f.storage.getItem(k),setItem:()=>{throw Error('test quota');}};});
                    await gesture(page,beside[1]);await ready('none');assert.deepEqual(await profile(),before);assert.equal(await raw(),bytes);
                    await page.evaluate(()=>{f.b().app.repository.storage=f.storage;});
                }
                await gesture(page,beside[1]);await ready('treasure');
                const contents=await loot(),saved=await profile();
                assert.equal(contents.TreasureRewardName,'森灵徽记');assert.equal(contents.TreasureRewardAmount,'×1');
                assert.ok(contents.TreasureRewardNote.includes(mode==='pending'?'通关后':mode==='awarded'?'已计入':'已领取'));
                assert.equal(saved.activeRun.board.mechanic.deviceProgress.treasureFound,true);
                if(mode!=='awarded')assert.equal(saved.materials?.forestEmblem||0,opening.materials?.forestEmblem||0);
                assert.equal(await page.evaluate(()=>f.b().board.enabled),false);
                await page.evaluate(path=>f.b().submit(path),beside[0]);assert.deepEqual(await profile(),saved,'the reward notice blocks further moves');
                for(const size of [{width:390,height:844},{width:360,height:640},{width:720,height:1600},{width:768,height:1024}]){
                    await page.setViewportSize(size);await page.waitForTimeout(140);
                    assert.ok(await page.evaluate(()=>{
                        const panel=f.b().dialogs.panel,canvas=document.querySelector('canvas').getBoundingClientRect(),visible=f.cc.view.getVisibleSize();
                        const labels=panel.getComponentsInChildren(f.cc.Label).filter(l=>l.node.activeInHierarchy);
                        return labels.every(l=>{const box=l.node.getComponent(f.cc.UITransform),bounds=box.getBoundingBoxToWorld();
                            return bounds.xMin>=-.5&&bounds.xMax<=visible.width+.5&&bounds.yMin>=-.5&&bounds.yMax<=visible.height+.5;
                        })&&canvas.width>0;
                    }),'all chest notice text stays on screen');
                    await page.screenshot({path:out+`${mode}-${size.width}.png`});
                }
                await page.setViewportSize({width:390,height:844});await page.waitForTimeout(140);await tap(page,'TreasureContinue');
                await ready(mode==='awarded'?'result':'none');assert.deepEqual(await profile(),saved,'dismissing never grants another reward');
                if(mode==='pending'){
                    await page.reload({waitUntil:'networkidle'});await install();await begin();await ready('none');assert.deepEqual(await profile(),saved);
                    assert.ok(await page.evaluate(()=>{const b=f.b(),m=b.app.snapshot().activeRun.board.mechanic;
                        return b.board.mechanicNodes.get(m.devices.treasure.id).getChildByName('ChestReward').getComponent(f.cc.Sprite).spriteFrame===b.art.forestEmblem;
                    }),'the opened chest keeps a visible emblem after refresh');
                    await page.screenshot({path:out+'pending-restored.png'});
                }
                if(mode!=='awarded'){
                    for(const id of ['r1c3','r3c3','r5c3']){await page.evaluate(id=>f.b().useBooster('hammer',id),id);await page.waitForFunction(()=>!f.b().busy);}
                    await ready('result');
                }
                const finished=await profile(),bonus=finished.activeRun.settlement.forestTreasure||0;
                assert.equal(bonus,mode.includes('claimed')?0:1);
                if(bonus)assert.ok((await page.evaluate(()=>f.b().dialogs.content.find('RewardKind').getComponent(f.cc.Label).string)).includes('宝箱森灵徽记 +1'));
                if(mode.includes('claimed'))assert.equal(finished.materials.forestEmblem,8);
                await page.screenshot({path:out+mode+'-result.png'});
                await page.reload({waitUntil:'networkidle'});await install();await begin();await ready('result');assert.deepEqual(await profile(),finished);
                assert.deepEqual(errors,[]);cases.push({mode,status:'passed',bonus,viewports:4,errors});console.log(`Forest treasure ${mode}: content, receipt, blocking input, reload and result passed`);
            }catch(error){await page.screenshot({path:out+mode+'-failure.png'}).catch(()=>{});throw error;}
            finally{await context.close();}
        }
        fs.writeFileSync(out+'report.json',JSON.stringify({status:'passed',cases},null,2));
    }finally{await session.close();}
})().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
