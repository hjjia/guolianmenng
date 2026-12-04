const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { gesture } = require('./browser-helpers.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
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
    page.on('console', m => {
        if (process.env.COCOS_WECHAT_EXPORT && m.text() === 'This device does not support WebGL2.') return;
        if (m.type() === 'error' && !m.text().includes('Ignored attempt to cancel')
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
        if (scene === 'GardenMapOrchard') { const c = root.getComponentInChildren('GardenMapController'); return c?.model && !c.busy; }
        if (scene === 'CampCollection') { const c = root.getComponentInChildren('CampController'); return c?.ready && !c.busy; }
        if (scene === 'Battle') { const c = root.getComponentInChildren('GameplayScreen')?.controller; return c?.board && !c.busy && c.dialogs.kind === 'none'; }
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
        for (const payload of [result.friend, result.timeline]) {
            assert.equal(new URL(payload.imageUrl).host, 'mmocgame.qpic.cn');
            assert.ok(payload.imageUrlId);
        }
        assert.equal(result.unchanged, true);
        return result;
    };
    try {
        await useLaunchConfiguration(page, {account:{enabled:false}, developmentAccount:{enabled:false}, showAccountEntry:false});
        await page.goto(url, { waitUntil: 'networkidle' });
        // Keep test state separate from production bindings.
        await page.evaluate(async () => { window.__guolianmengSharingTest = { cc: await System.import('cc') }; }); await ready('Launch');
        const rotation = await page.evaluate(() => {
            const { WECHAT_SHARE_TITLES, WECHAT_SHARE_IMAGES } = System.get('chunks:///_virtual/WechatSharing.ts');
            return { expected: WECHAT_SHARE_TITLES, images: WECHAT_SHARE_IMAGES, friend: Array.from({ length: 24 }, () => __guolianmengSharingMock.toFriend()),
                timeline: Array.from({ length: 24 }, () => __guolianmengSharingMock.toTimeline()) };
        });
        for (const channel of ['friend', 'timeline']) {
            const titles = rotation[channel].map(payload => payload.title);
            for (let round = 0; round < 3; round++) assert.deepEqual(titles.slice(round * 8, round * 8 + 8).sort(), [...rotation.expected[channel]].sort());
            assert.ok(titles.every((title, index) => !index || title !== titles[index - 1]));
        }
        assert.ok(rotation.timeline.every(p => p.imageUrl === rotation.images.timeline.imageUrl && p.imageUrlId === rotation.images.timeline.imageUrlId));
        for (let i = 0; i < rotation.friend.length; i += 3) {
            const covers = rotation.friend.slice(i, i + 3);
            assert.ok(rotation.images.friend.every(img => covers.some(p => p.imageUrl === img.imageUrl && p.imageUrlId === img.imageUrlId)));
        }
        await check('Launch');
        assert.equal(await page.evaluate(() => __guolianmengSharingTest.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), null);
        await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('LaunchScreen').begin()); await check('GardenMapOrchard');
        await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('GardenMapController').continueAdventure()); await check('Battle');
        await gesture(page, await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('GameplayScreen').controller.app.hint()));
        await ready('Battle');
        assert.equal(await page.evaluate(() => __guolianmengSharingTest.cc.director.getScene().getComponentInChildren('GameplayScreen').controller.app.snapshot().activeRun.board.turn), 1);
        const raw = await page.evaluate(() => __guolianmengSharingTest.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openShop({ scene: 'GardenMap',
            theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 })); await check('Shop');
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openBackpack({ scene: 'GardenMap',
            theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 })); await check('Backpack');
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').returnFromBackpack()); await check('GardenMapOrchard');
        assert.equal(await page.evaluate(() => __guolianmengSharingTest.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), raw);
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openCamp({ scene: 'GardenMap',
            theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 })); await check('CampCollection');
        assert.deepEqual(errors, []);
        console.log('分享回调验证通过，三张好友图轮换，朋友圈使用方图，六个场景共用一次注册。');
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
