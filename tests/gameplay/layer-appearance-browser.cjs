const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { tap } = require('./browser-helpers.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = 'temp/gameplay-checks/forest-devices/layers/'; fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const cases = [];
    try { for (const lesson of ['reinforced', 'double-ice']) {
        const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = []; page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
        const install = () => page.evaluate(async () => { const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(), b: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller }; });
        const ready = kind => page.waitForFunction(kind => f.b()?.board && !f.b().busy && f.b().dialogs.kind === kind, kind);
        const begin = async () => { await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready); await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin()); };
        try {
            await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' }); await install();
            await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
            await page.evaluate(lesson => { const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = System.get('chunks:///_virtual/LocalPlaySession.ts'), { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
                const p = new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN).snapshot(); p.inventory.hammer = 9; p.tutorial = { firstConnectionComplete: true };
                p.fruitCampaign = { version: 1, learned: 127, recipes: { 'fruit.intro.001': { version: 4, ordinal: 161, learned: 127, lesson } } };
                f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); new LocalPlaySession(f.cc.sys.localStorage, { ...LOCAL_CAMPAIGN, prepare: undefined }).start('fruit.intro.001');
                f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ location: 'game', language: 'zh', guideSeen: true }));
            }, lesson);
            await begin(); await ready('intro'); await tap(page, 'StartLevel'); await ready('none');
            const id = await page.evaluate(ice => f.b().app.snapshot().activeRun.board.cells.find(c => (ice ? c.cover : c.obstacle)?.hp === 2).id, lesson === 'double-ice');
            const appearance = () => page.evaluate(({ id, ice }) => { const b = f.b(), root = b.board.obstacleNodes.get(id), visual = root?.getChildByName(ice ? 'IceVisual' : 'CrateVisual');
                return { labels: root?.getComponentsInChildren(f.cc.Label).length || 0, frame: visual?.getComponent(f.cc.Sprite).spriteFrame.uuid,
                    single: (ice ? b.art.frost : b.art.crate).uuid, double: (ice ? b.art.frostReinforced : b.art.crateReinforced).uuid }; }, { id, ice: lesson === 'double-ice' });
            let a = await appearance(); assert.equal(a.labels, 0); assert.equal(a.frame, a.double); assert.notEqual(a.single, a.double);
            for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }]) { await page.setViewportSize(size); await page.waitForTimeout(160); await page.screenshot({ path: out + lesson + '-double-' + size.width + '.png' }); }
            await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(160); await page.evaluate(id => f.b().useBooster('hammer', id), id); await ready('none');
            a = await appearance(); assert.equal(a.frame, a.single); assert.equal(a.labels, 0); await page.screenshot({ path: out + lesson + '-single.png' });
            const saved = await page.evaluate(() => f.b().app.snapshot()); await page.reload({ waitUntil: 'networkidle' }); await install(); await begin(); await ready('none');
            assert.deepEqual(await page.evaluate(() => f.b().app.snapshot()), saved); a = await appearance(); assert.equal(a.frame, a.single);
            await page.evaluate(id => f.b().useBooster('hammer', id), id); await ready('none'); assert.equal((await appearance()).frame, undefined);
            await page.screenshot({ path: out + lesson + '-clear.png' }); assert.deepEqual(errors, []); cases.push({ lesson, doubleToSingleToClear: true, noDigits: true, exactRestore: true, errors });
            console.log(lesson + ': distinct art, no numbers, hammer transitions and reload passed');
        } finally { await page.close(); }
    } fs.writeFileSync(out + 'report.json', JSON.stringify({ status: 'passed', cases }, null, 2)); } finally { await session.close(); }
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
