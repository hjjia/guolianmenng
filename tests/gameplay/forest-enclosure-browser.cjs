const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture, tap } = require('./browser-helpers.cjs');
const output = process.env.FOREST_RESCUE_OUTPUT || 'output/forest-rescue-trial-2026-11-25';
const previewKey = 'guolianmeng.forest-rescue-route-preview.v1';
const base = process.env.FOREST_RESCUE_PREVIEW_URL || 'http://127.0.0.1:18767/maps/';

(async () => {
    fs.mkdirSync(output, { recursive: true });
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    page.setDefaultTimeout(45000);
    const errors = [], checks = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.addInitScript(() => {
        if (localStorage.getItem('enclosure-test-seeded')) return;
        localStorage.setItem('enclosure-test-seeded', '1');
        localStorage.setItem('guolianmeng.local.play.v1', 'formal archive sentinel');
        localStorage.setItem('guolianmeng.forest-rescue-preview.v1', 'previous trial archive sentinel');
        localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ sound: false, vibration: false,
            guideSeen: true, battleGuideSeen: true, seenBattleLessons: ['pet.basics', 'pet.rescue-vines', 'pet.bridge'], location: 'game' }));
    });
    const frames = () => page.evaluate(() => new Promise(resolve => f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW,
        () => f.cc.director.once(f.cc.Director.EVENT_AFTER_DRAW, resolve))));
    const ready = () => page.waitForFunction(() => f.b()?.board && !f.b().busy && f.b().dialogs.kind === 'none');
    async function open(stage = 1, reset = false) {
        if (reset) await page.evaluate(key => localStorage.removeItem(key), previewKey);
        await page.goto(base + '?gardenTest=forest-rescue-' + stage, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.System);
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.f = { cc, get: name => cc.director.getScene()?.getComponentInChildren(name) };
            f.b = () => f.get('GameplayScreen')?.controller;
            f.views = () => f.b().board.root.getComponentsInChildren('ForestRescueActorView');
        });
        await ready(); await page.evaluate(() => { f.graph = System.get('chunks:///_virtual/ForestTrailGraph.ts'); f.b().board.stopGuide(); }); await frames();
    }
    async function state() {
        return page.evaluate(() => {
            const b = f.b(), board = b.app.snapshot().activeRun.board, state = board.mechanic;
            return { board, rescued: state.rescued, status: board.status,
                vines: state.animals.map(a => state.vines?.[a.id] || 0),
                exits: state.animals.map(a => f.graph.forestRescueExitOpen(board, a.id)),
                fences: board.cells.filter(cell => cell.obstacle?.kind === 'fence').map(cell => cell.id),
                open: state.animals.map(a => f.graph.reachableTrailCells(board, state).includes(a.cell)),
                net: f.views().map(v => v.captureNet.active), flower: f.views().some(v => v.frame.node.active),
                labels: f.views().map(v => v.rescueStatus.string),
                header: b.hud.root.getComponentsInChildren(f.cc.Label).filter(l => l.node.parent.name === 'EnclosureHeader').map(l => l.string),
                raw: localStorage.getItem('guolianmeng.forest-rescue-route-preview.v1') };
        });
    }
    async function hit(cell, settle = true) {
        const point = await page.evaluate(cell => {
            const c = f.b(); f.revision = c.app.snapshot().activeRun.boardRevision;
            c.armHammer();
            if (!c.armedHammer) throw Error('Cannot arm hammer');
            const position = c.board.root.getComponent(f.cc.UITransform).convertToWorldSpaceAR(c.board.position(c.app.snapshot().activeRun.board.cells.find(c => c.id === cell)));
            const rect = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: rect.x + position.x / size.width * rect.width, y: rect.y + (1 - position.y / size.height) * rect.height };
        }, cell);
        await page.touchscreen.tap(point.x, point.y);
        await page.waitForFunction(() => f.b().app.snapshot().activeRun.boardRevision !== f.revision);
        if (settle) { await page.waitForFunction(() => !f.b().busy); await frames(); }
    }
    try {
        await open();
        let value = await state(); assert.deepEqual(value.vines, [1]); assert.deepEqual(value.exits, [false]); assert.deepEqual(value.net, [true]); assert(!value.flower);
        assert.deepEqual(value.header, ['帮伙伴回家', '0 / 1', '相邻消除藤蔓', '?']);
        assert(value.header.every(text => !text.includes('固定点')));
        await page.screenshot({ path: output + '/01-enclosed.png' });
        checks.push('the companion is visibly enclosed; the header requires only one route home and no all-sides counter');

        await page.evaluate(() => f.b().showBridgeInfo());
        await page.waitForFunction(() => f.b().dialogs.kind === 'bridge'); await frames();
        assert.equal(await page.evaluate(() => f.b().dialogs.panel.getComponentsInChildren(f.cc.Label).filter(label => label.string === '相邻消除，解除围困' || label.string === '围栏可留，伙伴回家').length), 2);
        assert(await page.evaluate(() => {
            const samples = f.b().dialogs.panel.getComponentsInChildren(f.cc.UITransform).map(view => view.node).filter(node => node.name === 'EnclosureExample');
            const after = samples.find(node => node.getChildByName('RescuedStar').active);
            return after && ['AnchorUp', 'AnchorLeft', 'AnchorDown'].every(name => after.getChildByName(name).active)
                && !after.getChildByName('AnchorRight').active;
        }));
        await page.screenshot({ path: output + '/help.png' });
        await tap(page, 'CloseBridgeHelp'); await ready();
        checks.push('the help dialog uses native before/after enclosure diagrams matching the actual rules');

        const original = value.raw;
        const style = await page.evaluate(async () => {
            const c = f.b(), prefab = c.art.forestRescueActor, view = prefab.data.getComponent('ForestRescueActorView');
            f.style = { prefab, view, width: view.captureNet.getChildByName('Visual').getComponent(f.cc.UITransform).width,
                x: view.captureNet.getChildByName('Visual').position.x, font: view.rescueStatus.fontSize };
            const net = view.captureNet.getChildByName('Visual');
            net.getComponent(f.cc.UITransform).width += 9; net.setPosition(net.position.x + 3, net.position.y);
            view.rescueStatus.fontSize += 2; prefab.compileCreateFunction();
            await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.updateHud();
            const live = f.views()[0];
            return { width: live.captureNet.getChildByName('Visual').getComponent(f.cc.UITransform).width,
                x: live.captureNet.getChildByName('Visual').position.x, font: live.rescueStatus.fontSize };
        });
        for (const [width, height] of [[360, 640], [430, 932], [390, 844]]) {
            await page.setViewportSize({ width, height });
            await page.evaluate(async () => { const c = f.b(); await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.updateHud(); c.board.stopGuide(); });
            await frames();
            assert.deepEqual(await page.evaluate(() => { const v = f.views()[0], net = v.captureNet.getChildByName('Visual');
                return { width: net.getComponent(f.cc.UITransform).width, x: net.position.x, font: v.rescueStatus.fontSize }; }), style);
            await page.screenshot({ path: output + `/layout-${width}.png` });
        }
        assert.equal((await state()).raw, original);
        await page.evaluate(async () => {
            const e = f.style, net = e.view.captureNet.getChildByName('Visual');
            net.getComponent(f.cc.UITransform).width = e.width; net.setPosition(e.x, net.position.y); e.view.rescueStatus.fontSize = e.font;
            e.prefab.compileCreateFunction(); const c = f.b(); await c.board.render(c.app.snapshot().activeRun.board, c.theme);
        });
        checks.push('native net size, offset and status typography survive repeated rendering and three viewport sizes without archive writes');

        await hit('r4c3');
        value = await state(); assert.deepEqual(value.exits, [true]); assert.deepEqual(value.open, [false]); assert.equal(value.fences.length, 3);
        assert.deepEqual(value.vines, [1]); assert.deepEqual(value.net, [true]); assert.deepEqual(value.labels, ['待解困']);
        await page.screenshot({ path: output + '/02-exit-open-vines-still-hold.png' });
        let saved = value.raw; await open(); assert.equal((await state()).raw, saved);
        checks.push('opening the exit does not consume a vine layer or hide it; that independent state survives reload');
        await hit('r4c3'); value = await state();
        assert.deepEqual(value.vines, [0]);
        assert.deepEqual(value.net, [false]); assert.equal(value.status, 'ready'); assert.deepEqual(value.labels, ['等路通']);
        assert(value.header.includes('清通回家路'));
        await page.screenshot({ path: output + '/02-free-road-blocked.png' });
        saved = value.raw;
        await open(); assert.equal((await state()).raw, saved);
        checks.push('an actual adjacent clear consumes the vine, removes it visually and leaves the friend waiting for its road with three side fences intact');

        await page.evaluate(() => {
            const feedback = f.b().board.feedback, play = feedback.play.bind(feedback), walk = feedback.moveFixtureAlong.bind(feedback);
            f.events = [];
            feedback.play = (node, ...args) => {
                const yieldPiece = node.name.startsWith('RoadYield_');
                if (yieldPiece) f.events.push({ type: 'yield-start', name: node.name, at: performance.now() });
                return play(node, ...args).then(() => { if (yieldPiece) f.events.push({ type: 'yield-end', name: node.name, at: performance.now() }); });
            };
            feedback.moveFixtureAlong = (node, ...args) => {
                if (node.name === 'WaitingAnimal') f.events.push({ type: 'home-start', at: performance.now() });
                return walk(node, ...args);
            };
        });
        await hit('r2c3', false);
        await page.waitForFunction(() => f.events.some(e => e.type === 'yield-start'));
        await page.screenshot({ path: output + '/03-road-animals-yield.png' });
        const committed = await state();
        await page.waitForFunction(() => f.events.some(e => e.type === 'home-start'));
        await page.screenshot({ path: output + '/04-homecoming.png' });
        await page.waitForFunction(() => !f.b().busy && f.b().dialogs.kind === 'result');
        const events = await page.evaluate(() => f.events), ends = events.filter(e => e.type === 'yield-end'), home = events.find(e => e.type === 'home-start');
        assert(ends.length && home); assert(ends.every(event => event.at <= home.at));
        value = await state(); assert.equal(value.status, 'won'); assert.deepEqual(value.board, committed.board);
        assert.equal(value.fences.length, 3);
        assert(await page.evaluate(() => {
            const c = f.b(), b = c.app.snapshot().activeRun.board, path = new Set(f.graph.rescuePath(b, 'friend'));
            return Array.from(c.board.nodes).every(([id, node]) => !path.has(id) || !node.active);
        }));
        await page.screenshot({ path: output + '/05-rescued.png' });
        checks.push('road pieces finish their native side-step/fade before homecoming starts; playback changes no score, pieces, steps or saved board');
        await tap(page, 'NextLevel'); await ready();
        assert.equal(await page.evaluate(() => f.b().app.snapshot().activeRun.context.levelId), 'pet.intro.002');
        checks.push('the normal Next button enters the bridge trial from the first trial');

        await open(1, true); await hit('r2c3');
        value = await state(); assert.deepEqual(value.exits, [false]); assert.equal(value.status, 'ready'); assert.deepEqual(value.net, [true]);
        await page.screenshot({ path: output + '/06-road-clear-exit-blocked.png' });
        await hit('r4c3'); value = await state();
        assert.deepEqual(value.open, [true]); assert.deepEqual(value.vines, [1]); assert.deepEqual(value.net, [true]);
        assert.equal(value.status, 'ready'); assert.equal(value.fences.length, 3);
        await page.screenshot({ path: output + '/06-road-open-vines-still-hold.png' });
        await page.evaluate(() => {
            const c = f.b(), original = c.present.bind(c); f.lastMove = null;
            c.present = result => { f.lastMove = result; return original(result); };
        });
        for (let turn = 0; turn < 14 && (await state()).status === 'ready'; turn++) {
            const path = await page.evaluate(() => { const c = f.b(), Session = System.get('chunks:///_virtual/LevelSession.ts').LevelSession;
                return new Session(c.level.board, 0, c.app.snapshot().activeRun.board).hint(); });
            assert(path); const beforeTurn = (await state()).board.turn;
            await gesture(page, path); await page.waitForFunction(() => !f.b().busy); value = await state();
            assert(value.board.turn > beforeTurn, 'the real touch link must be accepted');
            if (value.vines[0] === 0) assert(await page.evaluate(() => f.lastMove.mechanicProgress.some(p => p.id === 'vines.friend' && p.completed)));
        }
        value = await state(); assert.equal(value.status, 'won'); assert.deepEqual(value.vines, [0]);
        checks.push('a fully open road keeps the friend visibly bound; real touch links produce a vine-damage event before rescue can complete');

        await open(3, true); await hit('r1c3'); await hit('r4c1'); value = await state();
        assert.deepEqual(value.rescued, []); assert.deepEqual(value.vines, [1,1]);
        await hit('r4c1'); value = await state();
        assert.deepEqual(value.rescued, ['friend.left']); assert.equal(value.status, 'ready'); assert.equal(value.fences.length, 7);
        assert(value.header.includes('1 / 2')); assert(value.header.includes('相邻消除藤蔓'));
        assert(await page.evaluate(() => {
            const c = f.b(), board = c.app.snapshot().activeRun.board;
            return board.cells.filter(cell => cell.piece).every(cell => c.board.nodes.get(cell.id)?.active);
        }));
        await page.screenshot({ path: output + '/07-one-friend-rescued.png' });
        await hit('r4c5'); assert.equal((await state()).status, 'ready');
        await hit('r4c5'); value = await state(); assert.equal(value.status, 'won');
        assert(value.header.includes('2 / 2')); assert(value.header.includes('伙伴已回家'));
        checks.push('each friend rescues through its own exit; partial rescue restores all remaining playable pieces');

        for (const stage of [2, 3]) {
            await open(stage, true); await page.screenshot({ path: output + `/stage-${stage}.png` });
            let partial = false;
            for (let turn = 0; turn < 24 && (await state()).status === 'ready'; turn++) {
                const path = await page.evaluate(() => {
                    const c = f.b(), Session = System.get('chunks:///_virtual/LevelSession.ts').LevelSession;
                    return new Session(c.level.board, 0, c.app.snapshot().activeRun.board).hint();
                });
                assert(path); await gesture(page, path); await page.waitForFunction(() => !f.b().busy);
                value = await state(); if (value.rescued.length === 1 && stage === 3 && value.status === 'ready') partial = true;
            }
            assert.equal((await state()).status, 'won');
            assert((await state()).vines.every(hp => hp === 0));
            if (stage === 2) assert((await state()).board.bridge.activated);
            checks.push(`stage ${stage} completes with legal touch links and no boosters${partial ? ', including independent partial rescue' : ''}`);
        }
        assert.equal(await page.evaluate(() => localStorage.getItem('guolianmeng.local.play.v1')), 'formal archive sentinel');
        assert.equal(await page.evaluate(() => localStorage.getItem('guolianmeng.forest-rescue-preview.v1')), 'previous trial archive sentinel');
        assert.deepEqual(errors, []);
        fs.writeFileSync(output + '/browser-report.json', JSON.stringify({ checks, events, errors }, null, 2) + '\n');
        fs.rmSync(output + '/failure.png', { force: true }); console.log(JSON.stringify({ checks, errors }, null, 2));
    } catch (error) {
        await page.screenshot({ path: output + '/failure.png' }).catch(() => {}); console.error({ errors }); throw error;
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
