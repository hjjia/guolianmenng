/** Removing the unreleased editor leaves a fixed authored camp and independent commerce intact. */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { wechatWebHost } = require('./helpers/wechat-web-host.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { freshHubState } = require('../../temp/gameplay-tests/ui/gameplay/GrowthHubState.js');
const out = process.env.CAMP_RETIREMENT_OUTPUT || 'output/camp-decoration-retirement-2026-11-27/browser';
fs.mkdirSync(out, { recursive: true });
const native = JSON.parse(fs.readFileSync('assets/bundles/growth-ui/prefabs/CampHomePage.prefab'));
const authoredPose = Object.fromEntries(['CampFox'].map(name => {
    const node = native.find(o => o.__type__ === 'cc.Node' && o._name === name);
    return [name, { x: node._lpos.x, y: node._lpos.y, scale: node._lscale.x }];
}));
function fixture() {
    const values = new Map(), disk = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
    let app = new LocalPlaySession(disk, LOCAL_CAMPAIGN), p = app.snapshot();
    p.wallet.coins = 50000; p.character.experience = 200000;
    for (let n = 1; n <= 10; n++) p.levels['fruit.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 1000, bestStars: 2 };
    p.campHome = { version: 1, revision: 5, baselineClears: 1, invited: true, houseLevel: 1, housePlacement: { u: .32, v: .64 },
        placement: { u: .05, v: .95, space: 'courtyard' }, foxPlacement: { u: .9, v: .1, space: 'courtyard', frame: 'open-camp' } };
    p.campInventory = { version: 1, revision: 3, nextId: 2, firstHomeGift: true,
        owned: { 'camp.leaf-ball': 1, 'camp.little-bell': 1, 'camp.flower-lantern': 1, 'camp.little-flowerpot': 1 },
        placements: [{ id: 1, product: 'camp.little-bell', position: { u: .2, v: .3 } }] };
    disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); app = new LocalPlaySession(disk, LOCAL_CAMPAIGN);
    app.start('fruit.intro.011'); return JSON.stringify(app.snapshot());
}
(async () => {
    const host = process.env.COCOS_WECHAT_EXPORT ? await wechatWebHost(process.env.COCOS_WECHAT_EXPORT) : null;
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true });
    await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: false }, showAccountEntry: false });
    page.setDefaultTimeout(45000);
    const errors = [], checks = [], raw = fixture();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && /TypeError|ReferenceError|SyntaxError/.test(message.text())) errors.push(message.text()); });
    const ready = async () => { await page.waitForFunction(() => f.h()?.ready && !f.h().busy && !f.h().loadingPageArt); await page.waitForTimeout(120); };
    const act = async (action, arg) => { await page.evaluate(({ action, arg }) => f.h().act(action, arg), { action, arg }); await ready(); };
    const pose = () => page.evaluate(() => Object.fromEntries(['CampFox'].map(name => {
        const n = f.find(name); return [name, { x: n.position.x, y: n.position.y, scale: n.scale.x }];
    })));
    const archive = () => page.evaluate(() => f.cc.sys.localStorage.getItem(f.key));
    const point = name => page.evaluate(name => {
        const n = f.find(name), t = n.getComponent(f.cc.UITransform), v = f.cc.view.getVisibleSize();
        const p = t.convertToWorldSpaceAR(new f.cc.Vec3((.5 - t.anchorX) * t.width, (.5 - t.anchorY) * t.height));
        const r = document.querySelector('canvas').getBoundingClientRect();
        return { x: r.left + p.x / v.width * r.width, y: r.top + (1 - p.y / v.height) * r.height };
    }, name);
    try {
        await page.goto(host?.url || process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'), get = name => cc.director.getScene()?.getComponentInChildren(name);
            window.f = { cc, key: 'guolianmeng.local.play.v1', get, nodes: n => [n, ...n.children.flatMap(child => f.nodes(child))] };
            f.h = () => get('CampController') || get('ShopController') || get('BackpackController');
            f.find = name => f.nodes(cc.director.getScene()).find(n => n.name === name && n.activeInHierarchy);
        });
        await page.waitForFunction(() => f.get('LaunchScreen')?.ready);
        const shop = freshHubState('supply', 'world.fruit'), bag = freshHubState('backpack', 'world.fruit');
        shop.shopCategory = 'camp'; bag.bagTab = 'camp';
        await page.evaluate(({ raw, shop, bag }) => {
            f.cc.sys.localStorage.setItem(f.key, raw);
            f.cc.sys.localStorage.setItem('guolianmeng.growth.ui.v1', JSON.stringify({ Shop: shop, Backpack: bag }));
            f.get('LaunchScreen').begin();
        }, { raw, shop, bag });
        await page.waitForFunction(() => f.get('MapFeaturesController')?.side && !f.get('MapFeaturesController').busy);
        await page.evaluate(() => f.get('MapFeaturesController').open('camp')); await ready();
        assert.deepEqual(await pose(), authoredPose); assert.equal(await archive(), raw);
        assert.equal(await page.evaluate(() => !!f.get('CampHousePlacementView') || !!f.find('CampDwelling')), false);
        assert.equal(await page.evaluate(() => f.nodes(f.cc.director.getScene()).some(n => /^(CampDecorate|CampDecorationControls|CampStockFooter|CampFurnishings)$/.test(n.name))), false);
        checks.push('Old development placements are ignored; the fixed scene uses native positions without rewriting the archive.');
        const p = await point('CampFox'); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(100);
        assert.ok(await page.evaluate(() => f.get('CampHomeView').greetings.includes(f.get('CampHomeView').title.string)));
        assert.equal(await archive(), raw);
        checks.push('Touching the fox retains its authored response and does not create a layout or transaction.');
        const cdp = await page.context().newCDPSession(page);
        for (const name of ['CampFox']) {
            const p = await point(name);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x + 45, y: p.y + 75 }] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        await cdp.detach(); await page.waitForTimeout(300);
        assert.deepEqual(await pose(), authoredPose); assert.equal(await archive(), raw);
        assert.equal(await page.evaluate(() => !!f.get('CampHousePlacementView') || !!f.find('CampDwelling')), false);
        checks.push('Real touch drags cannot move the fox or save decoration data.');
        await page.evaluate(() => {
            const n = f.find('CampFox'); n.setPosition(n.position.x + 17, n.position.y + 9); n.setScale(1.4, 1.4, 1);
            const label = f.get('CampHomeView').title; label.fontSize += 1; f.editedFont = label.fontSize;
        });
        const edited = await pose();
        for (const size of [{ width: 360, height: 640 }, { width: 393, height: 852 }, { width: 430, height: 932 }]) {
            await page.setViewportSize(size); await page.waitForTimeout(180);
            await page.evaluate(() => { for (let i = 0; i < 3; i++) f.h().render(); }); await ready();
            assert.deepEqual(await pose(), edited); assert.equal(await page.evaluate(() => f.get('CampHomeView').title.fontSize), await page.evaluate(() => f.editedFont));
            await page.screenshot({ path: path.join(out, 'camp-' + size.width + 'x' + size.height + '.png') });
        }
        checks.push('Native position, scale and typography edits survive repeated data rendering and three phone sizes.');
        await act('page', 'services'); await act('back'); assert.deepEqual(await pose(), authoredPose); assert.equal(await archive(), raw);
        await page.screenshot({ path: path.join(out, 'camp-fixed.png') });
        checks.push('Re-entering camp recreates the authored layout and keeps the original battle, wallet and home progress.');
        await act('nav', 'supply');
        assert.deepEqual(await page.evaluate(() => f.h().root.getComponentInChildren('ShopCatalogView').data.categories.map(c => c.id)), ['tools', 'planting', 'stamina', 'avatars', 'frames', 'backgrounds']);
        assert.equal(await page.evaluate(() => f.h().state.shopCategory), 'tools');
        await page.screenshot({ path: path.join(out, 'shop.png') });
        checks.push('The retired shop category falls back to tools, while supplies and personal collectibles remain available.');
        await act('shop-product', 'hint.single'); await page.waitForFunction(() => !!f.h().modal);
        const buy = await point('ConfirmPurchase'); await page.touchscreen.tap(buy.x, buy.y); await ready();
        const purchasedRaw = await archive(), purchased = JSON.parse(purchasedRaw), before = JSON.parse(raw);
        assert.equal(purchased.wallet.coins, before.wallet.coins - 90); assert.equal(purchased.inventory.hint, before.inventory.hint + 1);
        assert.deepEqual(purchased.activeRun, before.activeRun); assert.deepEqual(purchased.campInventory, before.campInventory);
        await page.evaluate(() => f.h().closeModal()); await act('nav', 'backpack');
        assert.equal(await page.evaluate(() => f.h().state.bagTab), 'all');
        assert.equal(await page.evaluate(() => f.nodes(f.cc.director.getScene()).some(n => ['BagTab_camp', 'BagCampFilters', 'CampBagDetail'].includes(n.name))), false);
        assert.ok(await page.evaluate(() => !f.h().presentation.inventoryRows().some(item => item.id.startsWith('camp.'))));
        for (const tab of ['all', 'tools', 'materials', 'cosmetics', 'special']) await act('bag-tab', tab);
        await act('bag-tab', 'cosmetics');
        assert.equal(await page.evaluate(() => f.find('BagTab_cosmetics').getComponentInChildren(f.cc.Label).string), '收藏');
        assert.equal(await archive(), purchasedRaw); await page.screenshot({ path: path.join(out, 'backpack.png') });
        checks.push('Normal purchases still spend the correct coins, preserve the battle, and the backpack excludes camp goods while keeping five categories.');
        await act('nav', 'camp'); await page.evaluate(() => f.h().act('camp-primary'));
        await page.waitForFunction(() => !!f.get('GameplayScreen')?.controller?.board);
        assert.deepEqual(await page.evaluate(() => f.get('GameplayScreen').controller.app.snapshot().activeRun), purchased.activeRun);
        checks.push('The retained camp primary action resumes the exact existing board.');
        assert.deepEqual(errors, []);
        fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ status: 'passed', export: process.env.COCOS_WECHAT_EXPORT,
            es5: process.env.WECHAT_HUB_ES5 === '1', scope: host ? 'Actual WeChat export code/assets with Cocos WebGL1 and touch input; not a WeChat device.' : 'Actual Cocos Web export, native prefabs and touch input; not a WeChat device.', checks, errors }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', checks: checks.length, errors }));
    } catch (error) {
        await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
        console.error({ errors, message: error.message }); throw error;
    } finally { await session.close(); if (host) await host.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
