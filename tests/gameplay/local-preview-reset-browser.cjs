const assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { CURRENT_FRUIT_RECIPE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    try {
        const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const ready = async () => {
            await page.waitForFunction(() => !!window.System);
            await page.evaluate(async () => { window.cc = await System.import('cc'); });
            await page.waitForFunction(() => cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        };
        await page.goto(url, { waitUntil: 'networkidle' }); await ready();
        await page.evaluate(() => {
            for (const key of ['guolianmeng.local.play.v1', 'guolianmeng.playtest.v1', 'guolianmeng.ui.preferences.v1', 'guolianmeng.atlas.visit.v1']) localStorage.setItem(key, 'old');
            localStorage.setItem('unrelated-reset-test', 'keep');
        });
        await page.goto(url + '?resetLocal=1&orchardTest=seven&gardenTest=forest', { waitUntil: 'networkidle' }); await ready();
        assert.ok(!page.url().includes('resetLocal') && !page.url().includes('orchardTest') && !page.url().includes('gardenTest'));
        assert.equal(await page.evaluate(() => localStorage.getItem('unrelated-reset-test')), 'keep');
        await page.evaluate(() => cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => !!cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller?.app?.snapshot().activeRun);
        const profile = await page.evaluate(() => cc.director.getScene().getComponentInChildren('GameplayScreen').controller.app.snapshot());
        assert.equal(profile.activeRun.context.levelId, 'fruit.intro.001'); assert.deepEqual(profile.levels, {});
        assert.equal(profile.wallet.coins, 0); assert.equal(profile.activeRun.board.turn, 0);
        assert.equal(profile.fruitCampaign.recipes['fruit.intro.001'].version, CURRENT_FRUIT_RECIPE);
        await page.reload({ waitUntil: 'networkidle' }); await ready();
        const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('guolianmeng.local.play.v1')));
        assert.deepEqual(restored, profile); assert.deepEqual(errors, []);
        console.log('Reset removed main/test progress, consumed fixture URLs, preserved unrelated storage and opened the current level one. Reload preserved the new run.');
    } finally { await session.close(); }
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
