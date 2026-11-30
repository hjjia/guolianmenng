const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { tap, gesture } = require('./browser-helpers.cjs');
const out = 'temp/gameplay-checks/blossom-brook';
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';
const id = 'fruit.advanced.001';
(async () => {
    fs.mkdirSync(out, { recursive: true });
    const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
        page.setDefaultTimeout(25000);
        await page.addInitScript(() => {
            localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ battleGuideSeen: true, sound: false }));
        });
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            const find = name => cc.director.getScene()?.getComponentInChildren(name);
            window.f = { cc, launch: () => find('LaunchScreen'), map: () => find('MapPageController'), garden: () => find('GardenMapController'),
                battle: () => find('GameplayScreen')?.controller };
        });
        await page.waitForFunction(() => f.launch()?.ready);
        await page.evaluate(() => f.launch().begin());
        await page.waitForFunction(() => f.map()?.ready);
        await page.evaluate(async () => {
            const map = f.map();
            const p = map.app.snapshot();
            p.character.experience = 2400;
            for (let stage = 1; stage <= 25; stage++) p.levels['fruit.intro.' + String(stage).padStart(3, '0')] = { clears: 1, bestScore: 2000, bestStars: 2 };
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p));
            map.reloadProgress();
            await map.enterGarden('chapter.fruit.advanced');
        });
        const onMap = () => page.waitForFunction(() => f.garden()?.model && !f.garden().busy);
        const battle = () => page.waitForFunction(() => f.battle()?.board && !f.battle().busy && ['intro', 'none'].includes(f.battle().dialogs.kind));
        const startIfIntro = async () => {
            await battle();
            if (await page.evaluate(() => f.battle().dialogs.kind === 'intro')) {
                await page.waitForTimeout(330);
                await tap(page, 'StartLevel');
            }
            await page.waitForFunction(() => !f.battle().busy && f.battle().dialogs.kind === 'none');
        };
        const state = () => page.evaluate(() => f.battle().app.snapshot().activeRun.board);
        const inspect = () => page.evaluate(async () => {
            const { Sprite, Label } = await System.import('cc');
            const c = f.battle(), board = c.app.snapshot().activeRun.board, art = c.art.brook;
            const sprite = cell => c.board.tileLayer.getChildByName('Tile_' + cell)?.getComponent(Sprite)?.spriteFrame;
            const count = (name) => board.mechanic.channels.filter(id => sprite(id) === art[name]).length;
            return { id: c.level.id, sharedBackground: c.hud.background.spriteFrame === c.theme.background,
                fixtureBases: sprite(board.mechanic.source) === art.spring_ground && board.mechanic.trees.every(id => sprite(id) === art.tree_ground),
                routeFrames: [count('channel_ready'), count('channel_dry'), count('channel_wet')],
                progress: c.hud.root.getChildByPath('GoalCard/GoalItems/Goal_brook/RemainingBadge/Remaining')?.getComponent(Label)?.string };
        });
        const clipAt = id => page.evaluate(id => {
            const c = f.battle(), b = c.app.snapshot().activeRun.board;
            const point = c.board.root.getComponent(f.cc.UITransform).convertToWorldSpaceAR(c.board.position(b.cells.find(cell => cell.id === id)));
            const rect = document.querySelector('canvas').getBoundingClientRect(), view = f.cc.view.getVisibleSize();
            return { x: Math.round(rect.left + point.x / view.width * rect.width) - 21,
                y: Math.round(rect.top + (1 - point.y / view.height) * rect.height) - 21, width: 42, height: 42 };
        }, id);
        const assertMoving = async (id, label) => {
            const clip = await clipAt(id);
            const first = await page.screenshot({ clip });
            await page.waitForTimeout(230);
            const next = await page.screenshot({ clip });
            assert.equal(first.equals(next), false, `${label} should move on screen`);
        };
        await onMap();
        await page.evaluate(() => f.garden().enterNumber(1));
        await startIfIntro();
        const opening = await state();
        assert.equal(opening.mechanic.kind, 'brook-irrigation');
        assert.deepEqual(await inspect(), { id, sharedBackground: true, fixtureBases: true, routeFrames: [9,0,0], progress: '0/1' });
        assert.ok(await page.evaluate(source => {
            const spring = f.battle().board.mechanicNodes.get(source)?.getChildByName('BrookSpring');
            window.brookSpring = spring;
            window.brookTile = f.battle().board.tileLayer.getChildByName('Tile_r3c2');
            return spring?.getComponent(f.cc.Animation)?.getState('BrookSpringIdle')?.isPlaying;
        }, opening.mechanic.source));
        await assertMoving(opening.mechanic.source, 'Spring ripples');
        await page.screenshot({ path: out + '/opening.png' });
        await gesture(page, ['r3c2', 'r3c3', 'r3c4']);
        await page.waitForFunction(() => !f.battle().busy && f.battle().app.snapshot().activeRun.board.turn === 1);
        assert.deepEqual((await inspect()).routeFrames, [6,3,0]);
        assert.ok(await page.evaluate(source =>
            window.brookSpring === f.battle().board.mechanicNodes.get(source)?.getChildByName('BrookSpring'),
        opening.mechanic.source));
        assert.ok(await page.evaluate(() => window.brookTile === f.battle().board.tileLayer.getChildByName('Tile_r3c2')));
        const mid = await state();
        await page.screenshot({ path: out + '/dry-first.png' });
        await page.evaluate(() => f.battle().returnToLevelMap());
        await onMap();
        await page.evaluate(() => f.garden().continueAdventure());
        await startIfIntro();
        assert.deepEqual(await state(), mid);
        await page.evaluate(id => f.battle().startLevel(id, true), id);
        await startIfIntro();
        assert.deepEqual(await state(), opening);
        await page.evaluate(() => {
            const motion = window.brookMotion = { wave: false, arrival: false, refillDuringFlow: false };
            const feedback = f.battle().board.feedback;
            const fall = feedback.fall, play = feedback.play;
            let falling = 0;
            feedback.fall = function(...args) {
                falling++;
                return fall.apply(this, args).finally(() => { falling--; });
            };
            feedback.play = function(node, ...args) {
                if (node.name === 'BrookWaterFront' && falling) motion.refillDuringFlow = true;
                return play.call(this, node, ...args);
            };
            const watch = () => {
                const c = f.battle();
                for (const wave of c?.board.root.getChildByName('BoardEffects')?.children || []) {
                    if (wave.name === 'BrookWaterFront' && (wave.getChildByName('Crest')?.position.x || 0) > 0) motion.wave = true;
                }
                for (const fixture of c?.board.mechanicNodes.values() || []) {
                    const tree = fixture.getChildByName('BrookTree');
                    if (tree?.getChildByName('WateredRoots')?.active && (tree.getChildByName('TreeArt')?.scale.x || 0) > 1.06) motion.arrival = true;
                }
                if (!motion.arrival) requestAnimationFrame(watch);
            };
            requestAnimationFrame(watch);
        });
        await gesture(page, ['r3c2', 'r3c3', 'r3c4']);
        await page.waitForFunction(() => !f.battle().busy && f.battle().app.snapshot().activeRun.board.turn === 1);
        let checkedWater = false;
        for (let i = 0; i < 8 && (await state()).status === 'ready'; i++) {
            const { hint, turn } = await page.evaluate(() => { const c = f.battle(); return { hint: c.app.hint(), turn: c.app.snapshot().activeRun.board.turn }; });
            assert.ok(hint);
            await gesture(page, hint);
            await page.waitForFunction(turn => !f.battle().busy && f.battle().app.snapshot().activeRun.board.turn > turn, turn);
            if (!checkedWater && (await state()).status === 'ready') {
                const wet = await page.evaluate(() => {
                    const c = f.battle(), board = c.app.snapshot().activeRun.board;
                    return board.mechanic.channels.find(id => c.board.tileLayer.getChildByName('Tile_' + id)?.getComponent(f.cc.Sprite)?.customMaterial === c.art.brookWater.straight);
                });
                if (wet) {
                    await assertMoving(wet, 'Channel water');
                    await page.screenshot({ path: out + '/flow.png' });
                    checkedWater = true;
                }
            }
        }
        const settled = await page.evaluate(() => f.battle().app.settlement());
        assert.equal(settled?.outcome, 'won');
        assert.equal(settled.growthReward.material, 'flowerHoney');
        assert.ok(settled.growthReward.amount > 0);
        assert.equal((await inspect()).progress, '1/1');
        assert.deepEqual((await inspect()).routeFrames, [0,0,9]);
        assert.deepEqual(await page.evaluate(() => {
            const c = f.battle();
            return ['r5c2', 'r4c2', 'r3c2', 'r3c4'].map(id => {
                const tile = c.board.tileLayer.getChildByName('Tile_' + id);
                return [tile.getComponent(f.cc.Sprite).customMaterial === c.art.brookWater.curve, tile.angle, tile.scale.x];
            });
        }), [[true, 90, -1], [false, 0, 1], [true, 0, 1], [true, 90, -1]]);
        assert.equal(checkedWater, true);
        assert.deepEqual(await page.evaluate(() => window.brookMotion), { wave: true, arrival: true, refillDuringFlow: true });
        await page.screenshot({ path: out + '/won.png' });
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ level: id, gesture: true, restored: true, retry: true, settlement: settled, screenshots: out }));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
