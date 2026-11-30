const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { gesture, ready: battleReady, tap } = require('./browser-helpers.cjs');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';
(async () => {
    const session = await managedBrowser({ headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [];
    page.setDefaultTimeout(60000);
    if (process.env.COCOS_WECHAT_CODE) {
        // The WeChat package uses CommonJS file scope; a browser script tag otherwise leaks protection helpers into cc/window.
        const businessCode = fs.readFileSync(process.env.COCOS_WECHAT_CODE, 'utf8');
        await page.route('**/assets/main/index.js', route => route.fulfill({
            body: `(function () {\n${businessCode}\n}).call(globalThis);\n`, contentType: 'application/javascript',
        }));
    }
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Ignored attempt to cancel')
        || m.type() === 'warning' && (m.text().startsWith('internal error:') || /\b(?:TypeError|ReferenceError|SyntaxError):/.test(m.text()))) errors.push(m.text()); });
    await page.addInitScript(() => {
        window.__guolianmengSharingMock = { friend: 0, timeline: 0, menus: [] };
        window.wx = { canIUse: () => true,
            onShareAppMessage(f) { __guolianmengSharingMock.friend++; __guolianmengSharingMock.toFriend = f; },
            onShareTimeline(f) { __guolianmengSharingMock.timeline++; __guolianmengSharingMock.toTimeline = f; },
            showShareMenu(options) { __guolianmengSharingMock.menus.push(options.menus); } };
    });
    const ready = scene => page.waitForFunction(scene => {
        const root = __guolianmengSharingTest.cc.director.getScene(); if (root?.name !== scene) return false;
        if (scene === 'Launch') return root.getComponentInChildren('LaunchScreen')?.ready;
        if (scene === 'AtlasMap') { const c = root.getComponentInChildren('MapPageController'); return c?.ready && !c.busy; }
        if (scene === 'GardenMap') { const c = root.getComponentInChildren('GardenMapController'); return c?.model && !c.busy; }
        if (scene === 'Battle') { const c = root.getComponentInChildren('GameplayScreen')?.controller; return c?.board && !c.busy; }
        const c = root.getComponentInChildren(scene === 'Shop' ? 'ShopController' : 'BackpackController'); return c?.ready && !c.busy;
    }, scene);
    const check = async scene => {
        await ready(scene);
        const result = await page.evaluate(() => {
            const key = 'guolianmeng.local.play.v1', before = __guolianmengSharingTest.cc.sys.localStorage.getItem(key);
            const friend = __guolianmengSharingMock.toFriend(), timeline = __guolianmengSharingMock.toTimeline();
            return { friend, timeline, registrations: [__guolianmengSharingMock.friend, __guolianmengSharingMock.timeline], menus: __guolianmengSharingMock.menus,
                unchanged: __guolianmengSharingTest.cc.sys.localStorage.getItem(key) === before };
        });
        assert.deepEqual(result.registrations, [1, 1]); assert.deepEqual(result.menus, [['shareAppMessage', 'shareTimeline']]);
        assert.equal(result.friend.query, 'source=friend'); assert.equal(result.timeline.query, 'source=timeline');
        assert.equal(result.friend.imageUrl, await page.evaluate(()=>__guolianmengSharingTest.cc.assetManager.getBundle('resources').base+'share/friend.jpg'));
        assert.equal(Object.hasOwn(result.timeline, 'imageUrl'), false); assert.equal(Object.hasOwn(result.timeline, 'imageUrlId'), false);
        assert.equal(result.unchanged, true);
        return result;
    };
    try {
        await page.goto(url, { waitUntil: 'networkidle' });
        // Keep test state separate from production bindings.
        await page.evaluate(async () => { window.__guolianmengSharingTest = { cc: await System.import('cc') }; }); await ready('Launch');
        const rotation = await page.evaluate(() => {
            const { WECHAT_SHARE_TITLES } = System.get('chunks:///_virtual/WechatSharing.ts');
            return { expected: WECHAT_SHARE_TITLES, friend: Array.from({ length: 24 }, () => __guolianmengSharingMock.toFriend().title),
                timeline: Array.from({ length: 24 }, () => __guolianmengSharingMock.toTimeline()) };
        });
        for (const channel of ['friend', 'timeline']) {
            const titles = channel === 'timeline' ? rotation.timeline.map(payload => payload.title) : rotation.friend;
            for (let round = 0; round < 3; round++) assert.deepEqual(titles.slice(round * 8, round * 8 + 8).sort(), [...rotation.expected[channel]].sort());
            assert.ok(titles.every((title, index) => !index || title !== titles[index - 1]));
        }
        assert.ok(rotation.timeline.every(payload => !Object.hasOwn(payload, 'imageUrl') && !Object.hasOwn(payload, 'imageUrlId')));
        await check('Launch');
        assert.equal(await page.evaluate(() => __guolianmengSharingTest.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), null);
        await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('LaunchScreen').begin()); await check('AtlasMap');
        await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('MapPageController').enterGarden('chapter.fruit.intro')); await check('GardenMap');
        await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('GardenMapController').continueAdventure()); await check('Battle');
        await battleReady(page, 'guide'); await tap(page, 'DismissBattleGuide');
        await battleReady(page, 'intro'); await tap(page, 'StartLevel'); await battleReady(page, 'none');
        await gesture(page, await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('GameplayScreen').controller.app.hint()));
        await battleReady(page, 'none');
        assert.equal(await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('GameplayScreen').controller.app.snapshot().activeRun.board.turn), 1);
        const raw = await page.evaluate(() => __guolianmengSharingTest.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openShop({ scene: 'GardenMap',
            theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 })); await check('Shop');
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openBackpack({ scene: 'GardenMap',
            theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 })); await check('Backpack');
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').returnFromBackpack()); await check('GardenMap');
        assert.equal(await page.evaluate(() => __guolianmengSharingTest.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), raw);
        assert.deepEqual(errors, []);
        console.log('WeChat SDK simulation passed: independent 8-title rotations, Moments uses the default game icon, six scenes, a real clearing gesture, one registration per app and exact archive preservation.');
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
