const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { tap, gesture } = require('./browser-helpers.cjs');
const fs = require('node:fs'), assert = require('node:assert/strict');
const { mechanicConnection } = require('./helpers/garden-mechanics-autoplay.cjs');
const { areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8879/';
const out = process.env.OCEAN_READABILITY_OUTPUT || 'temp/gameplay-checks/ocean-readability'; fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], maps = [];
    page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Ignored attempt to cancel')
        || m.type() === 'warning' && (m.text().startsWith('internal error:') || /\b(?:TypeError|ReferenceError|SyntaxError):/.test(m.text()))) errors.push(m.text()); });
    if (process.env.COCOS_WECHAT_CODE) {
        const business = fs.readFileSync(process.env.COCOS_WECHAT_CODE, 'utf8');
        await page.route('**/assets/main/index.js', route => route.fulfill({ body: `(function(){\n${business}\n}).call(globalThis);`, contentType: 'application/javascript' }));
    }
    const atlas = () => page.waitForFunction(() => f.m()?.ready && !f.m().busy);
    const garden = () => page.waitForFunction(() => f.g()?.model && !f.g().busy);
    const battle = kind => page.waitForFunction(kind => f.b()?.board && !f.b().busy && f.b().dialogs.kind === kind, kind);
    const boot = async target => {
        await page.goto(target, { waitUntil: 'networkidle' });
        await page.evaluate(async () => { const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(),
            m: () => cc.director.getScene()?.getComponentInChildren('MapPageController'),
            g: () => cc.director.getScene()?.getComponentInChildren('GardenMapController'),
            b: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller }; });
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
    };
    try {
        await boot(url + '?unlockGardens=1');
        if (process.env.COCOS_WECHAT_CODE) {
            // A release must ignore development unlock URLs. Supply test progress only after proving that.
            assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), null);
            await page.evaluate(() => {
                const { LocalPlaySession } = System.get('chunks:///_virtual/LocalPlaySession.ts');
                const p = new LocalPlaySession(f.cc.sys.localStorage, System.get('chunks:///_virtual/LocalLevelCatalog.ts').LOCAL_CAMPAIGN).snapshot();
                p.character.experience = 171000; f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p));
            });
        }
        await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin()); await atlas();
        assert.deepEqual(await page.evaluate(() => f.scene().getComponentInChildren('AtlasMapView').entries.map(n => n.getChildByPath('IconRoot/UnlockedState').active)), Array(9).fill(true));
        for (const theme of ['pet', 'ocean']) for (const tier of ['intro', 'advanced', 'master']) {
            const id = `chapter.${theme}.${tier}`;
            await page.evaluate(id => f.m().enterGarden(id), id); await garden();
            const state = await page.evaluate(() => {
                const g = f.g(), a = g.mapView.levelAnchor(1).getComponentInChildren('GardenLevelPointView'), b = g.mapView.levelAnchor(2).getComponentInChildren('GardenLevelPointView');
                return { id: g.gardenId, current: a.pedestal.spriteFrame.name, locked: b.pedestal.spriteFrame.name,
                    currentUuid: a.pedestal.spriteFrame.uuid, lockedUuid: b.pedestal.spriteFrame.uuid,
                    currentNumber: g.model.currentNumber, states: g.model.levels.slice(0, 2).map(v => v.state) };
            });
            assert.notEqual(state.currentUuid, state.lockedUuid); assert.deepEqual(state.states, ['current', 'locked']);
            maps.push(state); await page.screenshot({ path: `${out}/${theme}-${tier}-map.png` });
            await page.evaluate(() => f.g().returnToMap()); await atlas();
        }
        await page.evaluate(() => f.m().enterGarden('chapter.ocean.intro')); await garden();
        await page.evaluate(() => f.g().continueAdventure(true)); await battle('intro'); await tap(page, 'StartLevel'); await battle('none');
        const opening = await page.evaluate(() => {
            const b = f.b(), board = b.app.snapshot().activeRun.board;
            return { guide: b.board.guide.active, cargo: board.cells.find(c => c.cargo),
                pearlArt: b.board.mechanicNodes.get(board.mechanic.pearls[0].id).getChildByName('Pearl').getComponent(f.cc.Sprite).spriteFrame.uuid,
                expectedPearl: b.art.oceanPearl.uuid, channel: b.board.root.getChildByPath('Tiles/Tile_r1c3').getComponent(f.cc.Sprite).spriteFrame.uuid,
                expectedChannel: b.art.oceanRoute.uuid, sideDirections: !!b.board.root.getChildByPath('TrailMarkers/Trail_r1c3/WaterwayDirection'),
                flowing: b.board.root.getChildByPath('Tiles/Tile_r1c3').getComponent(f.cc.Sprite).customMaterial === b.art.oceanFlow,
                exitArrow: !!b.board.root.getChildByPath('TrailMarkers/Trail_r0c3/Exit'),
                port: b.board.root.getChildByPath('TrailMarkers/Trail_r0c3/PearlPort')?.active };
        });
        assert.equal(opening.guide, true); assert.equal(opening.pearlArt, opening.expectedPearl);
        assert.equal(opening.channel, opening.expectedChannel); assert.ok(opening.port && opening.flowing);
        assert.equal(opening.sideDirections, false); assert.equal(opening.exitArrow, false);
        const idle = () => page.evaluate(() => {
            const b = f.b(), board = b.app.snapshot().activeRun.board, node = b.board.mechanicNodes.get(board.mechanic.pearls[0].id);
            return { raw: f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'), scale: node.getChildByName('Pearl').scale.x,
                glow: !!node.getComponent('OceanPearlGlow'), glints: node.children.filter(n => n.name.startsWith('PearlGlint_')).length };
        });
        const idleBefore = await idle(); await page.waitForTimeout(350); const idleAfter = await idle();
        assert.ok(idleBefore.glow); assert.equal(idleBefore.glints, 2); assert.notEqual(idleBefore.scale, idleAfter.scale); assert.equal(idleBefore.raw, idleAfter.raw);
        await page.evaluate(() => {
            const seen = new WeakSet(); window.pearlFeedback = { arrivals: 0, arrivalLive: false, trailFrames: 0 };
            const inspect = () => {
                const b = f.b(); if (!b?.board) return;
                const nodes = b.board.root.getChildByName('GardenMechanics')?.children || [];
                const live = (b.board.root.getChildByName('BoardEffects')?.children || []).filter(n => n.activeInHierarchy && n.name.startsWith('PearlArrival_'));
                pearlFeedback.arrivalLive = live.length > 0;
                live.forEach(n => { if (!seen.has(n)) { seen.add(n); pearlFeedback.arrivals++; } });
                if (nodes.some(n => n.activeInHierarchy && n.children.some(c => c.activeInHierarchy && c.name.startsWith('PearlTrail_')))) pearlFeedback.trailFrames++;
            };
            f.cc.director.on(f.cc.Director.EVENT_AFTER_DRAW, inspect);
        });
        await page.screenshot({ path: out + '/ocean-first-level.png' });
        await gesture(page, ['r1c2', 'r1c3', 'r1c4']); await battle('none');
        const cargoRow = await page.evaluate(id => f.b().app.snapshot().activeRun.board.cells.find(c => c.cargo === id).row, opening.cargo.cargo);
        assert.ok(cargoRow < opening.cargo.row);
        await tap(page, 'BridgeDevice'); await battle('bridge');
        assert.deepEqual(await page.evaluate(() => ['Before', 'After'].map(name => !!f.b().dialogs.content.find(name).getChildByName('PearlDeliveryExample'))), [true, true]);
        await page.screenshot({ path: out + '/ocean-help.png' }); await tap(page, 'CloseBridgeHelp'); await battle('none');

        const captureArrival = (async () => {
            await page.waitForFunction(() => pearlFeedback.arrivalLive);
            await page.waitForTimeout(100); await page.screenshot({ path: out + '/ocean-pearl-arrival.png' });
        })();
        await Promise.all([captureArrival, (async () => {
            for (let n = 0; n < 14; n++) {
                const board = await page.evaluate(() => f.b().app.snapshot().activeRun.board); if (board.status !== 'ready') break;
                const path = mechanicConnection(board, areAdjacent); assert.ok(path); await gesture(page, path);
                await page.waitForFunction(() => f.b()?.board && !f.b().busy && ['none', 'result'].includes(f.b().dialogs.kind));
            }
            await battle('result');
        })()]);
        const pearlEffects = await page.evaluate(() => ({ ...pearlFeedback, delivered: f.b().app.snapshot().activeRun.board.mechanic.delivered.length,
            liveEffects: f.b().board.root.getChildByName('BoardEffects').children.filter(n => n.name.startsWith('PearlArrival_')).length }));
        assert.equal(pearlEffects.arrivals, 1); assert.equal(pearlEffects.delivered, 1); assert.equal(pearlEffects.liveEffects, 0); assert.ok(pearlEffects.trailFrames > 0);

        // Isolated browser fixture for the first tide lesson. Real user saves are never touched.
        await page.evaluate(() => {
            const p = f.b().app.snapshot(); p.activeRun = null; p.tutorial.firstConnectionComplete = true;
            for (let i = 1; i <= 2; i++) p.levels['ocean.intro.00' + i] = { clears: 1, bestScore: 3000, bestStars: 3 };
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p));
            const { LocalPlaySession } = System.get('chunks:///_virtual/LocalPlaySession.ts');
            new LocalPlaySession(f.cc.sys.localStorage, System.get('chunks:///_virtual/LocalLevelCatalog.ts').LOCAL_CAMPAIGN).start('ocean.intro.003');
            const prefs = JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1')); prefs.location = 'game';
            f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify(prefs));
        });
        await boot(url); await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin()); await battle('intro');
        await tap(page, 'StartLevel'); await battle('none');
        const tide = await page.evaluate(() => f.b().app.snapshot().activeRun.board.mechanic.tides[0]);
        const gate = () => page.evaluate(id => {
            const b = f.b(), marker = b.board.root.getChildByPath('TrailMarkers/Trail_' + id), board = b.app.snapshot().activeRun.board;
            return { elapsed: board.mechanic.elapsed, closed: !!marker.getChildByName('TideGateClosed'), open: !!marker.getChildByName('TideGateOpen'),
                countdown: marker.getChildByPath('TideCounter/TideCountdown')?.getComponent(f.cc.Label).string,
                medallion: !!marker.getChildByPath('TideCounter/TideMedallion'),
                playable: board.cells.find(c => c.id === id).active,
                header: b.hud.root.getChildByPath('GoalCard/BridgeDevice/MechanicGuide/TideForecast').getComponent(f.cc.Label).string };
        }, tide.cells[0]);
        assert.deepEqual({ ...(await gate()), header: undefined }, { elapsed: 0, closed: true, open: false, countdown: '3', medallion: true, playable: false, header: undefined });
        await page.screenshot({ path: out + '/ocean-gate-closed.png' });
        for (let i = 0; i < tide.turn; i++) {
            const path = await page.evaluate(() => f.b().app.hint()); assert.ok(path);
            await gesture(page, path); await battle('none');
            const current = await gate(); assert.equal(current.elapsed, i + 1);
            if (i + 1 < tide.turn) { assert.equal(current.countdown, String(tide.turn - i - 1)); assert.equal(current.open, false); }
        }
        const opened = await gate(); assert.equal(opened.closed, false); assert.equal(opened.open, true); assert.equal(opened.playable, true);
        assert.match(opened.header, /潮门已开/); await page.screenshot({ path: out + '/ocean-gate-open.png' });
        const cancellation = await page.evaluate(async () => {
            const b = f.b(), before = f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'), parent = b.board.root.getChildByName('BoardEffects');
            const actor = new f.cc.Node('CancellationProbe'); actor.parent = parent; actor.addComponent(f.cc.UITransform);
            const task = System.get('chunks:///_virtual/OceanPearlArrival.ts').playPearlArrival(actor, parent);
            const effect = parent.children.find(n => n.name === 'PearlArrival_CancellationProbe'); effect.active = false;
            let timer; try { await Promise.race([task, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Arrival cancellation stalled')), 1000); })]); }
            finally { clearTimeout(timer); }
            const restored = actor.activeInHierarchy && actor.scale.x === 1 && actor.position.y === 0; actor.destroy();
            return { restored, cleaned: !parent.children.some(n => n.name === 'PearlArrival_CancellationProbe'), unchanged: before === f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1') };
        });
        assert.deepEqual(cancellation, { restored: true, cleaned: true, unchanged: true });
        for (const size of [{ width: 360, height: 640 }, { width: 768, height: 1024 }]) {
            await page.setViewportSize(size); await page.waitForTimeout(150); await page.screenshot({ path: out + `/ocean-${size.width}.png` });
        }
        assert.deepEqual(errors, []); const report = { maps, opening, pearlActuallyFell: true, pearlEffects, cancellation, opened, errors };
        fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ status: 'passed', gardens: maps.length, nativeGesture: true, pearlFell: true, tideOpened: true, pearlEffects, cancellation, errors }));
    } catch (e) { await page.screenshot({ path: out + '/failure.png' }).catch(() => {}); console.error(errors); throw e; }
    finally { await session.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
