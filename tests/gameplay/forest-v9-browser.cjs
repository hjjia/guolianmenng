const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture, tap } = require('./browser-helpers.cjs');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { planForestConnection } = require('../../tools/lib/forest-planning-player.cjs');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8879/';
const directory = 'temp/gameplay-checks/forest-v9/browser/'; fs.mkdirSync(directory, { recursive: true });
const sets = [['bridge'], ['mushroom', 'log'], ['bridge', 'gates', 'log'], ['bridge', 'gates', 'log', 'treasure'], ['bridge', 'mushroom', 'gates', 'log']];
const fixtures = [];
for (const tier of ['intro', 'advanced', 'master']) for (const route of ['short', 'bend', 'long']) for (let symmetry = 0; symmetry < 4; symmetry++) for (const mechanics of sets) {
    const stage = 101, ref = { version: 9, ordinal: 101, layout: 0, featureReady: 15, bridgeReady: true,
        forestPlan: { difficulty: route === 'short' ? 'rest' : route === 'bend' ? 'normal' : 'trial', route, symmetry, pressure: 5, mechanics } };
    fixtures.push({ tier, stage, ref });
}
for (const tier of ['intro', 'advanced', 'master']) fixtures.push({ tier, stage: 1000001,
    ref: { version: 9, ordinal: 1000001, layout: 0, bridgeReady: true, featureReady: 15,
        forestPlan: { difficulty: 'trial', route: 'long', symmetry: 3, pressure: 8, mechanics: sets[4] } } });
const expected = fixtures.map(input => {
    const level = forestLevel(generateGardenLevel('chapter.pet.' + input.tier, input.stage), input.ref);
    const game = new LevelSession(level.board, 123456), opening = game.snapshot(), path = planForestConnection(opening, level.board).path;
    assert.equal(game.submit(path).accepted, true); game.finishVictory();
    return { ...input, path, definition: level.board, opening, after: game.snapshot() };
});

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], gestures = [];
    page.setDefaultTimeout(60000); page.on('pageerror', error => errors.push(error.message));
    if (process.env.COCOS_WECHAT_CODE) {
        const code = fs.readFileSync(process.env.COCOS_WECHAT_CODE, 'utf8');
        await page.route('**/assets/main/index.js', route => route.fulfill({ contentType: 'application/javascript', body: '(function () {\n' + code + '\n}).call(globalThis);\n' }));
    }
    const install = () => page.evaluate(async () => { window.f = { cc: await System.import('cc'), b: () => f.cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller }; });
    const ready = kind => page.waitForFunction(kind => f.b()?.board && !f.b().busy && (f.b().dialogs.kind || 'none') === kind
        && (!f.b().dialogs.panel || Math.abs(f.b().dialogs.panel.scale.x - 1) < .003), kind);
    const begin = async () => {
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => f.b()?.board && !f.b().busy);
        if (await page.evaluate(() => f.b().dialogs.kind === 'intro')) { await ready('intro'); await tap(page, 'StartLevel'); }
        await ready('none');
    };
    try {
        await page.goto(url, { waitUntil: 'networkidle' }); await install();
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        const actual = await page.evaluate(inputs => {
            const { forestLevel } = System.get('chunks:///_virtual/ForestCampaign.ts');
            const { generateGardenLevel } = System.get('chunks:///_virtual/InfiniteGardenLevels.ts');
            const { LevelSession } = System.get('chunks:///_virtual/LevelSession.ts');
            return inputs.map(({ tier, stage, ref, path }) => {
                const definition = forestLevel(generateGardenLevel('chapter.pet.' + tier, stage), ref).board;
                const game = new LevelSession(definition, 123456), opening = game.snapshot();
                if (!game.submit(path).accepted) throw Error('Browser forest move rejected'); game.finishVictory();
                return JSON.parse(JSON.stringify({ definition, opening, after: game.snapshot() }));
            });
        }, expected.map(({ tier, stage, ref, path }) => ({ tier, stage, ref, path })));
        expected.forEach(({ definition, opening, after }, index) => assert.deepEqual(actual[index], JSON.parse(JSON.stringify({ definition, opening, after })), 'Forest model parity ' + index));
        for (const [index, input] of [expected[0], expected[27], expected[56], expected[59]].entries()) {
            await page.goto(url, { waitUntil: 'networkidle' }); await install();
            await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
            await page.evaluate(({ tier, stage, ref }) => {
                const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = System.get('chunks:///_virtual/LocalPlaySession.ts');
                const { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
                const p = new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN).snapshot();
                p.activeRun = null; p.character.experience = 20000000; p.tutorial = { firstConnectionComplete: true };
                const id = `pet.${tier}.${String(stage).padStart(3, '0')}`;
                p.levels[`pet.${tier}.${String(stage - 1).padStart(3, '0')}`] = { clears: 1, bestScore: 3000, bestStars: 3 };
                p.otherGardens = { version: 1, forestBridgeLearned: true, forestBridgePracticed: true, forestDevicesLearned: 15, recipes: { [id]: ref } };
                f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
                new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN).start(id);
                f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ location: 'game', language: 'zh', guideSeen: true }));
            }, input);
            await begin();
            assert.ok(await page.evaluate(() => {
                const b = f.b(), s = b.app.snapshot().activeRun.board.mechanic;
                if (!s.devices?.gates || s.devices.mushroom) return true;
                const { forestDeviceCopy } = System.get('chunks:///_virtual/ForestDeviceView.ts');
                const openCol = Number(s.devices.gates.doors[s.deviceProgress.gate].split('c')[1]);
                const otherCol = Number(s.devices.gates.doors[1 - s.deviceProgress.gate].split('c')[1]);
                return forestDeviceCopy(s, b.art, 'zh').progress === (openCol < otherCol ? '左门开 · 右门关' : '左门关 · 右门开');
            }));
            for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 768, height: 1024 }]) {
                await page.setViewportSize(viewport); await page.waitForTimeout(160);
                assert.ok(await page.evaluate(() => {
                    const b = f.b(), root = b.board.root.getComponent(f.cc.UITransform).getBoundingBoxToWorld();
                    return b.app.snapshot().activeRun.board.mechanic.trails.every(id => {
                        const tile = b.board.root.getChildByPath('Tiles/Tile_' + id);
                        if (!tile) return true; const box = tile.getComponent(f.cc.UITransform).getBoundingBoxToWorld();
                        return box.xMin >= root.xMin - 1 && box.xMax <= root.xMax + 1 && box.yMin >= root.yMin - 1 && box.yMax <= root.yMax + 1;
                    });
                }));
                await page.screenshot({ path: directory + `route-${index}-${viewport.width}.png` });
            }
            await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(160);
            const before = await page.evaluate(() => ({ board: f.b().app.snapshot().activeRun.board, definition: f.b().level.board }));
            const move = planForestConnection(before.board, before.definition); await gesture(page, move.path);
            await page.waitForFunction(() => !f.b().busy && f.b().app.snapshot().activeRun.board.turn === 1);
            const after = await page.evaluate(() => ({ board: f.b().app.snapshot().activeRun.board, raw: f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1') }));
            await page.reload({ waitUntil: 'networkidle' }); await install(); await begin();
            assert.deepEqual(await page.evaluate(() => ({ board: f.b().app.snapshot().activeRun.board, raw: f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1') })), after);
            gestures.push({ plan: input.ref.forestPlan, viewports: 3, touch: true, exactRestore: true });
        }
        assert.deepEqual(errors, []);
        const report = { passed: true, parityCases: expected.length, millionStage: true, protected: !!process.env.COCOS_WECHAT_CODE, gestures, errors };
        fs.writeFileSync(directory + (report.protected ? 'official-report.json' : 'report.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify(report));
    } finally { await session.close(); }
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
