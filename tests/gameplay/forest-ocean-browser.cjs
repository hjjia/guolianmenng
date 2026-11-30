const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture, tap } = require('./browser-helpers.cjs');
const { mechanicConnection } = require('./helpers/garden-mechanics-autoplay.cjs');
const { areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = process.env.FOREST_OCEAN_OUTPUT_DIR || 'temp/gameplay-checks/forest-ocean/'; fs.mkdirSync(out, { recursive: true });
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const cases = [], devEntries = process.env.GARDEN_SKIP_DEV_ENTRIES ? [] : ['forest', 'forest-bridge-lesson', 'forest-bridge-rescue', 'forest-mushroom', 'forest-gates', 'forest-log', 'forest-treasure', 'ocean'];
    try {
        const fixtures = ['pet', 'ocean'].flatMap(theme => [1, 2, 3].map(stage => ({ theme, tier: 'intro', stage })));
        fixtures.push(...[6, 7, 8, 9].map(stage => ({ theme: 'pet', tier: 'intro', stage })), { theme: 'pet', tier: 'intro', stage: 4 }, { theme: 'pet', tier: 'intro', stage: 5 }, { theme: 'pet', tier: 'master', stage: 20 }, { theme: 'pet', tier: 'advanced', stage: 9 }, { theme: 'ocean', tier: 'advanced', stage: 9 });
        for (const { theme, tier, stage } of fixtures.filter(f => !process.env.GARDEN_BROWSER_CASES || process.env.GARDEN_BROWSER_CASES.split(',').some(key => key === f.theme + ':' + f.stage || key === f.theme + ':' + f.tier + ':' + f.stage))) {
            const visual = theme + (tier === 'intro' ? '' : '-' + tier);
            const context = await session.browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }), page = await context.newPage(), errors = [];
            page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.stack || e.message));
            page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Ignored attempt to cancel')
                || m.type() === 'warning' && m.text().startsWith('internal error:')) errors.push(m.text()); });
            const install = () => page.evaluate(async () => {
                const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(),
                    b: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller };
            });
            const ready = kind => page.waitForFunction(kind => f.scene()?.name === 'Battle' && f.b()?.board && !f.b().busy
                && (f.b().dialogs.kind || 'none') === kind && (!f.b().dialogs.panel || Math.abs(f.b().dialogs.panel.scale.x - 1) < .003), kind);
            const profile = () => page.evaluate(() => f.b().app.snapshot());
            const dismissTreasure = async () => {
                await page.waitForFunction(() => !f.b().busy);
                if (await page.evaluate(() => f.b().dialogs.kind === 'treasure')) {
                    await page.waitForFunction(() => Math.abs(f.b().dialogs.panel.scale.x - 1) < .003);
                    await tap(page, 'TreasureContinue');
                    await page.waitForFunction(() => !f.b().busy);
                }
            };
            const raw = () => page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
            const begin = async () => { await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
                await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin()); };
            try {
                await page.goto(url, { waitUntil: 'networkidle' }); await install();
                await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
                await page.evaluate(({ theme, tier, stage }) => {
                    const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = System.get('chunks:///_virtual/LocalPlaySession.ts');
                    const { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
                    const levelId = theme + '.' + tier + '.' + String(stage).padStart(3, '0');
                    const app = new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN), p = app.snapshot(); p.character.experience = 200000;
                    p.tutorial = { firstConnectionComplete: true };
                    for (let n = 1; n < stage; n++) p.levels[theme + '.' + tier + '.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 3 };
                    if (stage >= 9 && tier !== 'intro') {
                        const hard = tier === 'master';
                        // Use a current forest recipe to exercise bridge art and layered brambles explicitly.
                        const recipe = theme === 'pet' ? { version: 9, ordinal: hard ? 20 : 29, layout: 8, bridgeReady: true, featureReady: 0,
                            forestPlan: { difficulty: hard ? 'hard' : 'normal', route: 'bend', symmetry: 0, mechanics: ['bridge'], pressure: hard ? 2 : 1 } }
                            : { version: 2, ordinal: stage, layout: 5 };
                        p.otherGardens = { version: 1, forestBridgeLearned: true, forestBridgePracticed: true, forestDevicesLearned: 15,
                            recipes: { [levelId]: recipe } };
                    }
                    if (theme === 'pet' && tier === 'intro' && stage >= 6 && stage <= 9) p.otherGardens = { version: 1, recipes: {}, forestBridgeLearned: true, forestBridgePracticed: true, forestDevicesLearned: (1 << (stage - 6)) - 1 };
                    if (theme === 'pet' && stage === 5) p.otherGardens = { version: 1, recipes: {}, forestBridgeLearned: true };
                    f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
                    new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN).start(levelId);
                    f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ location: 'game', language: 'zh', guideSeen: true }));
                }, { theme, tier, stage });
                await begin(); await ready('intro');
                const opening = await profile(), board = opening.activeRun.board;
                assert.equal(board.mechanic?.kind, theme === 'pet' ? stage === 4 ? undefined : 'forest-rescue' : 'ocean-delivery');
                for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 768, height: 1024 }]) {
                    await page.setViewportSize(size); await page.waitForTimeout(120); await page.screenshot({ path: out + `${visual}-${stage}-intro-${size.width}.png` });
                }
                await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(180); await tap(page, 'StartLevel'); await ready('none');
                await page.screenshot({ path: out + `${visual}-${stage}-opening.png` });
                if (stage !== 4) assert.ok(await page.evaluate(() => f.b().board.root.getChildByName('TrailMarkers').children.length > 0));
                assert.equal(board.objectives.length, board.bridge.energyMode==='target-pieces'?1:0); assert.ok(board.kinds.length >= 5);
                if (theme === 'pet' && stage !== 4) {
                    assert.ok(await page.evaluate(() => { const b=f.b(), camp=b.board.mechanicNodes.get('camp');
                        return camp.getChildByName('RescueVisual').getComponent(f.cc.Sprite).spriteFrame === b.art.forestCamp;
                    }));
                    assert.ok(await page.evaluate(() => { const b = f.b(), s = b.app.snapshot().activeRun.board;
                        return s.cells.filter(c => c.obstacle?.kind === 'fence').every(c => { const n = b.board.obstacleNodes.get(c.id);
                            return n.getComponentsInChildren(f.cc.Label).length === 0 && n.getChildByName('FenceVisual').getComponent(f.cc.Sprite).spriteFrame === (c.obstacle.hp === 2 ? b.art.forestFenceTwo : b.art.forestFenceOne); }); }));
                    if (stage === 1) assert.ok(await page.evaluate(() => f.b().board.guide.active));
                }
                if(theme==='pet') assert.ok(await page.evaluate(()=>{ const b=f.b(),s=b.app.snapshot().activeRun.board;
                    return s.cells.filter(c=>c.piece).every(c=>[111.8,130].some(size=>Math.abs(b.board.nodes.get(c.id).getChildByName('PieceVisual').getComponent(f.cc.UITransform).width-size)<.1))
                        && (!s.mechanic || s.mechanic.animals.every(a=>{const n=b.board.mechanicNodes.get(a.id);
                            return Math.abs(n.getComponentInChildren('ForestRescueActorView').portrait.node.getComponent(f.cc.UITransform).width-111.8)<.1;
                        }));
                }));
                const checkForestArt = async () => {
                    if (theme !== 'pet') return;
                    assert.ok(await page.evaluate(() => { const b=f.b(), s=b.app.snapshot().activeRun.board, root=b.board.root;
                        const labels=['Tiles','TrailMarkers','Obstacles','GardenMechanics'].flatMap(name=>root.getChildByName(name).getComponentsInChildren(f.cc.Label));
                        return labels.length===0 && s.cells.filter(c=>c.fixture).every(c=>!!root.getChildByPath('Tiles/Tile_'+c.id))
                            && s.cells.filter(c=>c.piece?.effect).every(c=>!b.board.nodes.get(c.id).getChildByName('SpecialOutline'))
                            && s.bridge.cells.filter(id=>s.cells.find(c=>c.id===id).active).every(id=>{
                                const frame=root.getChildByPath('Tiles/Tile_'+id+'/Visual').getComponent(f.cc.Sprite).spriteFrame;
                                return s.mechanic.trails.includes(id)?frame!==b.art.cell:frame===b.art.cell;
                            });
                    }), 'forest cells have native ground under fixtures without text or added effect outlines');
                };
                const deviceVisual = () => page.evaluate(() => { const b=f.b(), m=b.app.snapshot().activeRun.board.mechanic, v=m?.devices, p=m?.deviceProgress;
                    if(!v?.mushroom&&!v?.treasure)return null;
                    const icon=b.board.mechanicNodes.get(v.mushroom?.id||v.treasure?.id).getChildByName(v.mushroom?'Mushroom':'TreasureChest');
                    const plan=icon.parent.getChildByName(icon.name+'Plan');
                    return {opacity:icon.getComponent(f.cc.UIOpacity).opacity, frame:icon.getComponent(f.cc.Sprite).spriteFrame.uuid,
                        stableSilhouette:!!plan&&plan.getComponent(f.cc.Sprite).grayscale&&plan.getComponent(f.cc.UIOpacity).opacity>=200&&plan.getSiblingIndex()<icon.getSiblingIndex(),
                        full:v.mushroom?p.charge===v.mushroom.required:p.treasureFound};
                });
                await checkForestArt();
                if (theme==='pet' && board.mechanic?.devices) assert.ok(await page.evaluate(() => {
                    const b=f.b(), s=b.app.snapshot().activeRun.board, v=s.mechanic.devices;
                    const ids=[v.mushroom?.id,v.treasure?.id,v.log?.id,...(v.gates?['gate.0','gate.1']:[])].filter(Boolean);
                    return ids.every(id=>b.board.mechanicNodes.get(id).getChildByName('DeviceGround')?.getComponent(f.cc.Sprite).spriteFrame===b.art.forestDeviceGround)
                        && (!v.gates || b.board.root.getChildByPath('Tiles/Tile_'+v.gates.button+'/Visual').getComponent(f.cc.Sprite).spriteFrame===b.art.forestSwitchTile);
                }), 'devices have their own ground and the leaf switch occupies a full tile');
                if (theme==='pet' && board.bridge.cells.length===0) {
                    for (const size of [{width:390,height:844},{width:360,height:640},{width:720,height:1600},{width:768,height:1024}]) {
                        await page.setViewportSize(size); await page.waitForTimeout(120);
                        const labels=await page.evaluate(()=>{const root=f.b().hud.root.getChildByPath('GoalCard/BridgeDevice/MechanicGuide');
                            const names=f.b().app.snapshot().activeRun.board.mechanic.devices?['DeviceTitle','DeviceProgress','DeviceTap']:['RescueTitle','RescueProgress','RescueHelp','RescueTap'];
                            return names.map(name=>{const n=root.getChildByName(name),box=n.getComponent(f.cc.UITransform),label=n.getComponent(f.cc.Label);
                                return {name,top:n.position.y+box.height/2,bottom:n.position.y-box.height/2,text:label.string,lineHeight:label.lineHeight,height:box.height};});
                        });
                        assert.ok(labels.every(l=>l.text&&l.top<=90&&l.bottom>=-56&&l.lineHeight<=l.height),JSON.stringify(labels));
                        for(let i=1;i<labels.length;i++)assert.ok(labels[i-1].bottom>=labels[i].top,'header text rows must not overlap');
                        await page.screenshot({path:out+`${visual}-${stage}-header-${size.width}.png`});
                    }
                    await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(120);
                }
                const water=theme==='pet'?await page.evaluate(()=>{const b=f.b(),n=b.board.root.getChildByName('Tiles').children.find(n=>n.name.startsWith('ForestGap_'));
                    if(!n)return null;
                    const id=n.name.slice('ForestGap_'.length),c=b.app.snapshot().activeRun.board.cells.find(c=>c.id===id),p=n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()),r=document.querySelector('#GameCanvas').getBoundingClientRect(),size=f.cc.view.getVisibleSize();
                    return {id,active:c.active,piece:c.piece,x:r.x+p.x/size.width*r.width,y:r.y+(size.height-p.y)/size.height*r.height};
                }):null;
                if(water){assert.equal(water.active,false);assert.equal(water.piece,null);const before=await profile();
                    await page.touchscreen.tap(water.x,water.y);await ready('none');assert.deepEqual(await profile(),before,'water is fixed terrain, not a playable piece');}
                const initialDevice = theme==='pet' ? await deviceVisual() : null;
                if(initialDevice) {
                    assert.equal(initialDevice.opacity<255,!initialDevice.full);
                    assert.equal(initialDevice.stableSilhouette,true,'uncharged devices retain a visible gray silhouette');
                }
                assert.ok(await page.evaluate(() => { const b = f.b(), state = b.app.snapshot().activeRun.board;
                    return b.board.root.getChildByName('TrailMarkers').children.every(node => {
                        const cell = state.cells.find(c => c.id === node.name.slice(6)); return node.position.clone().subtract(b.board.position(cell)).length() < .01; }); }));
                if (theme === 'ocean') assert.equal(await page.evaluate(() => f.b().board.root.getChildByName('GardenMechanics').children.filter(n => n.name.startsWith('Cargo_')).length), board.mechanic.pearls.length);
                const bridgeMode = theme === 'pet' && board.bridge.cells.length > 0;
                if (bridgeMode) assert.ok(await page.evaluate(() => { const b=f.b(), s=b.app.snapshot().activeRun.board;
                    return s.bridge.cells.filter(id=>!s.cells.find(c=>c.id===id).active).every(id=>
                        b.board.root.getChildByPath('Tiles/BridgePreview_'+id+'/DormantDevice').getComponent(f.cc.Sprite).spriteFrame===b.art.energy)
                        && b.hud.root.getChildByPath('GoalCard/BridgeDevice/BridgeArtwork/BridgePlan').getComponent(f.cc.Sprite).spriteFrame===b.art.bridge;
                }), 'growth bridge uses the feat/new-game preview glyph and header bridge');
                assert.deepEqual(await page.evaluate(() => { const d = f.b().hud.root.getChildByPath('GoalCard/BridgeDevice');
                    return { bridge: d.getChildByName('BridgeArtwork').active, rescue: d.getChildByName('MechanicGuide').active,
                        caption: d.getChildByName('BridgeCaption').active }; }),
                    { bridge: bridgeMode, rescue: !bridgeMode, caption: false });
                await tap(page, 'BridgeDevice'); await ready('bridge');
                assert.ok((await page.evaluate(() => f.b().dialogs.content.find('Purpose').getComponent(f.cc.Label).string)).includes(theme === 'pet' ? bridgeMode ? '能量' : board.mechanic.devices ? board.mechanic.devices.mushroom ? '蘑菇' : board.mechanic.devices.gates ? '按钮' : board.mechanic.devices.log ? '圆木' : '宝箱' : '草丛' : '珍珠'));
                if (theme === 'pet' && !bridgeMode) assert.ok(await page.evaluate(() => !!f.b().dialogs.content.find('Before').getChildByName(f.b().app.snapshot().activeRun.board.mechanic.devices ? 'ForestDeviceExample' : 'RescueExample')));
                await page.screenshot({ path: out + `${visual}-${stage}-help.png` }); await tap(page, 'CloseBridgeHelp'); await ready('none');
                if (bridgeMode) {
                    for (const size of [{ width: 360, height: 640 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
                        await page.setViewportSize(size); await page.waitForTimeout(160);
                        const bounds = await page.evaluate(() => { const d = f.b().hud.root.getChildByPath('GoalCard/BridgeDevice');
                            return ['BridgeCaption', 'BridgeArtwork', 'BridgeMeter', 'BridgeEnergy'].map(name => {
                                const n = d.getChildByName(name), box = n.getComponent(f.cc.UITransform);
                                return { name, top: n.position.y + box.height / 2, bottom: n.position.y - box.height / 2, active: n.active,
                                    ...(name === 'BridgeCaption' ? { font: n.getComponent(f.cc.Label).fontSize } : {}) }; }); });
                        assert.equal(bounds[0].active, false); assert.equal(bounds[0].font, 16);
                        assert.ok(bounds.slice(1).every(b => b.active && b.top < 92 && b.bottom > -92));
                        assert.ok(bounds[1].bottom >= bounds[2].top); assert.ok(bounds[2].bottom >= bounds[3].top);
                        await page.screenshot({ path: out + `${visual}-${stage}-header-${size.width}.png` });
                    }
                }
                const first = await page.evaluate(() => f.b().app.hint()), before = await profile(), bytes = await raw();
                if(board.mechanic?.devices?.log)await page.evaluate(()=>{const b=f.b(),original=b.board.feedback.moveFixture;f.logRoll=[];
                    b.board.feedback.moveFixture=function(actor,from,to,rolling){if(rolling)f.logRoll.push({actor:actor.name,containsGround:!!actor.getChildByName('DeviceGround'),groundAnchored:!!b.board.mechanicNodes.get('log').getChildByName('DeviceGround')});return original.call(this,actor,from,to,rolling);};
                });
                await page.evaluate(() => { const app = f.b().app; f.storage = app.repository.storage; app.repository.storage = {
                    getItem: key => f.storage.getItem(key), setItem: () => { throw Error('test quota'); } }; });
                await page.evaluate(path => f.b().submit(path), first); await page.waitForFunction(() => !f.b().busy);
                assert.deepEqual(await profile(), before); assert.equal(await raw(), bytes);
                await page.evaluate(() => { f.b().app.repository.storage = f.storage; });
                await gesture(page, first); await dismissTreasure(); await ready('none');
                await page.screenshot({ path: out + `${visual}-${stage}-after-first.png` });
                if (bridgeMode) assert.equal(await page.evaluate(() => f.b().hud.root.getChildByPath('GoalCard/BridgeDevice/BridgeEnergy').getComponent(f.cc.Label).string), `${(await profile()).activeRun.board.bridge.energy} / ${board.bridge.threshold}`);
                const saved = await profile(), savedBytes = await raw(); assert.equal(saved.activeRun.board.turn, 1);
                if(board.mechanic?.devices?.log&&saved.activeRun.board.mechanic.deviceProgress.logFallen) {
                    assert.deepEqual(await page.evaluate(()=>f.logRoll),[{actor:'RoundLog',containsGround:false,groundAnchored:true}]);
                    const log=board.mechanic.devices.log;
                    assert.ok(log.vacatedCells.every(id=>{
                        const c=saved.activeRun.board.cells.find(c=>c.id===id);
                        return c.active&&!c.fixture&&c.piece;
                    }),'a rolled log releases all three cells for gravity');
                    assert.ok(await page.evaluate(ids=>{const b=f.b();return !b.board.mechanicNodes.has('log')&&ids.every(id=>
                        b.board.nodes.has(id)&&b.board.root.getChildByPath('Tiles/Tile_'+id));},log.vacatedCells));
                }
                const savedDevice = theme==='pet' ? await deviceVisual() : null;
                if(savedDevice) assert.ok(savedDevice.opacity>=initialDevice.opacity);
                await page.reload({ waitUntil: 'networkidle' }); await install(); await begin(); await ready('none');
                assert.deepEqual(await profile(), saved); assert.equal(await raw(), savedBytes);
                await checkForestArt();
                if(savedDevice) assert.deepEqual(await deviceVisual(),savedDevice,'device brightness and artwork survive reload');
                if (theme === 'pet' && stage === 20) {
                    const root = (await profile()).activeRun.board.cells.find(c => c.cover?.kind === 'bramble' && c.cover.hp === 2);
                    assert.ok(root, 'the fixture must still have a reinforced bramble after the first move');
                    const { id } = root;
                    const netFrame = () => page.evaluate(id => { const b = f.b(), frame = b.board.obstacleNodes.get(id)?.getChildByName('Visual')?.getComponent(f.cc.Sprite).spriteFrame;
                        return frame === b.art.forestGrassTwo ? 'double' : frame === b.art.forestGrassOne ? 'single' : !frame ? 'clear' : 'other'; }, id);
                    assert.equal(await netFrame(), 'double'); await page.screenshot({ path: out + 'net-double.png' });
                    for (const state of ['single', 'clear']) { await page.evaluate(id => f.b().useBooster('hammer', id), id); await ready('none');
                        assert.equal(await netFrame(), state); await page.screenshot({ path: out + 'net-' + state + '.png' }); }
                    assert.ok(await page.evaluate(() => !f.b().board.root.getChildByName('Obstacles').children.some(c => c.getChildByPath('IceDurability/IceHP')?.getComponent(f.cc.Label).string === '草')));
                }
                let turns = 1;
                while ((await profile()).activeRun.board.status === 'ready') {
                    if (++turns > 20) throw Error('Diagnostic player exceeded move budget');
                    const path = mechanicConnection((await profile()).activeRun.board, areAdjacent);
                    await page.evaluate(path => f.b().submit(path), path); await page.waitForFunction(() => !f.b().busy);
                    await dismissTreasure();
                    if ((await profile()).activeRun.board.status === 'ready') await page.screenshot({ path: out + `${visual}-${stage}-board.png` });
                }
                await ready('result'); const finished = await profile(); if (stage <= 9 && tier === 'intro') assert.equal(finished.activeRun.board.status, 'won');
                assert.deepEqual(finished.inventory, theme === 'pet' && stage === 20 ? { ...opening.inventory, hammer: opening.inventory.hammer - 2 } : opening.inventory);
                assert.equal(finished.activeRun.settlement.coins > 0, finished.activeRun.board.status === 'won');
                assert.ok(finished.wallet.coins >= opening.wallet.coins + finished.activeRun.settlement.coins);
                const m = finished.activeRun.board.mechanic;
                if (finished.activeRun.board.status === 'won' && m) assert.equal(theme === 'pet' ? m.rescued.length : m.delivered.length, theme === 'pet' ? m.animals.length : m.pearls.length);
                if (stage === 9 && tier !== 'intro') { assert.ok(board.mechanic.kind === 'forest-rescue' ? board.bridge.cells.length : board.mechanic.tides.length && board.iceObjective); }
                if (theme === 'pet' && m?.rescued.length) assert.ok(await page.evaluate(() => {
                    const b = f.b(), s = b.app.snapshot().activeRun.board.mechanic;
                    return s.rescued.every(id => { const fixture = b.board.root.getChildByPath('GardenMechanics/Fixture_' + id);
                        return fixture?.getChildByName('RescueFrame') && fixture.getChildByName('RescuedStar') && !fixture.getChildByName('WaitingAnimal'); });
                }));
                await checkForestArt();
                if(theme==='pet') {
                    const finalDevice=await deviceVisual();
                    if(finalDevice?.full) assert.equal(finalDevice.opacity,255);
                    if(m?.deviceProgress?.treasureFound) assert.equal(finalDevice.frame,await page.evaluate(()=>f.b().art.forestTreasureOpen.uuid));
                }
                assert.ok(await page.evaluate(()=>{const b=f.b();return b.app.snapshot().activeRun.board.cells.filter(c=>c.piece?.effect).every(c=>{
                    const n=b.board.nodes.get(c.id);return n?.getChildByName('SpecialMarker')&&!n.getChildByName('SpecialOutline');
                });}));
                await page.screenshot({ path: out + `${visual}-${stage}-win.png` });
                assert.deepEqual(errors, []); cases.push({ theme, tier, stage, outcome: finished.activeRun.board.status, turns, quotaRollback: true, exactRestore: true, errors });
                console.log(`${theme} ${stage}: gestures, help, layouts, quota rollback, restore and result passed (${turns} moves)`);
            } catch (error) {
                await page.screenshot({ path: out + `${visual}-${stage}-failure.png` }).catch(() => {});
                console.error({ theme, stage, errors, state: await page.evaluate(() => ({ scene: f.scene()?.name, busy: f.b()?.busy, dialog: f.b()?.dialogs.kind })).catch(() => null) });
                throw error;
            } finally { await context.close(); }
        }
        const context = await session.browser.newContext({ viewport: { width: 390, height: 844 } }), page = await context.newPage();
        try {
            await page.goto(url, { waitUntil: 'networkidle' });
            await page.evaluate(async () => {
                const cc = await System.import('cc'), { LocalPlaySession } = System.get('chunks:///_virtual/LocalPlaySession.ts');
                const { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
                new LocalPlaySession(cc.sys.localStorage, LOCAL_CAMPAIGN).start('fruit.intro.001');
            });
            const formal = await page.evaluate(async () => (await System.import('cc')).sys.localStorage.getItem('guolianmeng.local.play.v1'));
            for (const entry of devEntries) {
                await page.goto(url + '?gardenTest=' + entry, { waitUntil: 'networkidle' });
                await page.evaluate(async () => { const cc = await System.import('cc'); window.cc = cc; });
                await page.waitForFunction(() => cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
                await page.evaluate(() => cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
                await page.waitForFunction(() => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller?.board
                    && !cc.director.getScene().getComponentInChildren('GameplayScreen').controller.busy);
                const state = await page.evaluate(() => {
                    const c = cc.director.getScene().getComponentInChildren('GameplayScreen').controller;
                    return { formal: cc.sys.localStorage.getItem('guolianmeng.local.play.v1'), source: c.app.source.saveKey,
                        kind: c.app.snapshot().activeRun.board.mechanic?.kind };
                });
                assert.equal(state.formal, formal); assert.equal(state.source, 'guolianmeng.playtest.v1');
                assert.equal(state.kind, entry === 'forest-bridge-lesson' ? undefined : entry.startsWith('forest') ? 'forest-rescue' : 'ocean-delivery');
                console.log(`${entry} development URL: isolated archive passed`);
            }
        } finally { await context.close(); }
        fs.writeFileSync(out + (process.env.GARDEN_BROWSER_CASES ? 'browser-selected.json' : 'browser.json'), JSON.stringify({ status: 'passed', cases, devEntries }, null, 2));
    } finally { await session.close(); }
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
