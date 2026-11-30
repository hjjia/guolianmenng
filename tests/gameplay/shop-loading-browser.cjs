const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const out = 'temp/gameplay-checks/shop-loading/';

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const errors = [], checks = [];
    const start = async () => {
        const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
        page.setDefaultTimeout(45000); page.on('pageerror', error => errors.push(error.stack || error.message));
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene() };
            f.shop = () => f.scene()?.getComponentInChildren('ShopController');
            f.features = () => f.scene()?.getComponentInChildren('MapFeaturesController');
            f.map = () => f.scene()?.getComponentInChildren('MapPageController');
        });
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => f.map()?.ready && f.features()?.side);
        await page.evaluate(() => {
            const profile = f.map().app.snapshot();
            for (let n = 1; n <= 20; n++) profile.levels['fruit.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
            profile.fruitCampaign = { version: 1, learned: 127, recipes: {} };
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(profile)); f.map().reloadProgress(); f.features().refresh();
            f.archive = f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1');
            f.nav = System.get('chunks:///_virtual/SceneNavigation.ts');
            f.calls = []; f.held = []; f.frames = 0; f.blankFrames = 0;
            f.watch = () => { if (f.scene()?.name === 'Shop') { f.frames++; if (!f.shop()?.contentRoot.activeInHierarchy) f.blankFrames++; } };
            f.cc.director.on(f.cc.Director.EVENT_AFTER_DRAW, f.watch);
            f.prototype = Object.getPrototypeOf(f.cc.assetManager.getBundle('main')); f.originalLoad = f.prototype.load;
            f.prototype.load = function (path, ...args) {
                f.calls.push(path);
                const hold = f.mode === 'common' && ['ui/hint/spriteFrame', 'ui/hammer/spriteFrame', 'ui/shuffle/spriteFrame', 'global/coin/spriteFrame'].includes(path)
                    || f.mode === 'workshop' && (path === 'prefabs/WorkshopRecipeCard' || path.startsWith('avatars/orchard-'));
                if (hold) { const callback = args.pop(); return f.originalLoad.call(this, path, ...args, (...reply) => f.held.push({ path, release: () => callback(...reply), fail: () => callback(new Error('expected shop load failure')) })); }
                return f.originalLoad.call(this, path, ...args);
            };
            f.release = () => { f.mode = ''; const held = f.held.splice(0); held.forEach(item => item.release()); };
        });
        return page;
    };
    const tap = async (page, name) => {
        const point = await page.evaluate(name => {
            const node = f.shop().view.part(name), p = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), rect = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: rect.x + p.x / size.width * rect.width, y: rect.y + (1 - p.y / size.height) * rect.height };
        }, name);
        await page.touchscreen.tap(point.x, point.y);
    };
    const unchanged = page => page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1') === f.archive);
    let page;
    try {
        page = await start();
        await page.evaluate(() => { f.mode = 'common'; void f.features().open('shop'); });
        await page.waitForFunction(() => f.held.length === 4);
        await page.waitForTimeout(1800);
        assert.equal(await page.evaluate(() => f.scene().name), 'AtlasMap', 'cold shop assets must leave the map rendered');
        await page.screenshot({ path: out + 'cold-map.png' });
        assert.equal(await page.evaluate(() => f.calls.some(path => path === 'prefabs/WorkshopRecipeCard' || path.startsWith('avatars/orchard-'))), false, 'ordinary supplies must not request workshop-only assets');
        await page.evaluate(() => f.release()); await page.waitForFunction(() => f.shop()?.ready);
        assert.equal(await page.evaluate(() => f.blankFrames), 0);
        assert.equal(await unchanged(page), true);
        checks.push('Cold entry keeps the map visible and excludes workshop assets');

        await page.evaluate(() => { f.mode = 'workshop'; }); await tap(page, 'TabMaterials');
        await page.waitForFunction(() => f.held.length === 3);
        await page.waitForTimeout(400);
        assert.equal(await page.evaluate(() => f.shop().category), 'packs');
        assert.equal(await page.evaluate(() => f.shop().contentRoot.activeInHierarchy && f.shop().view.part('Products').children.some(node => node.activeInHierarchy)), true);
        await page.screenshot({ path: out + 'workshop-loading.png' });
        await page.evaluate(() => f.release()); await page.waitForFunction(() => f.shop()?.category === 'materials' && !f.shop().loadingCategory);
        assert.equal(await page.evaluate(() => f.shop().view.part('Products').getChildByName('CraftRecipe').activeInHierarchy), true);
        assert.equal(await unchanged(page), true);
        checks.push('Workshop assets load on demand in parallel while supplies remain visible');
        await page.close();

        page = await start();
        await page.evaluate(() => { f.mode = 'common'; void f.nav.loadAdventureScene('Shop'); });
        await page.waitForFunction(() => f.held.length === 4 && !!f.shop());
        await page.waitForTimeout(1800);
        assert.equal(await page.evaluate(() => f.shop().contentRoot.activeInHierarchy && !f.shop().ready), true, 'direct entry must render a loading shop instead of a black scene');
        assert.equal(await page.evaluate(() => f.shop().view.part('Products').children.filter(node => node.activeInHierarchy).length), 0, 'authored product samples must remain hidden');
        assert.equal(await page.evaluate(() => ['TabTools', 'TabPacks', 'TabMaterials'].some(id => f.shop().view.part(id).activeInHierarchy)), false, 'uninitialized category samples must remain hidden');
        await page.screenshot({ path: out + 'direct-loading.png' });
        await tap(page, 'Back'); await page.waitForFunction(() => f.map()?.ready);
        await page.evaluate(() => f.release()); await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => f.scene().name), 'AtlasMap'); assert.equal(await unchanged(page), true);
        assert.equal(await page.evaluate(() => f.blankFrames), 0);
        checks.push('Direct loading shows the shop shell, supports Back, and ignores late completion');
        await page.close();

        page = await start();
        await page.evaluate(() => { f.mode = 'common'; void f.features().open('shop'); });
        await page.waitForFunction(() => f.held.length === 4);
        await page.evaluate(() => { f.mode = ''; f.held.splice(0).forEach(item => item.fail()); });
        await page.waitForFunction(() => !f.features().busy);
        assert.equal(await page.evaluate(() => f.scene().name), 'AtlasMap'); assert.equal(await unchanged(page), true);
        await page.evaluate(() => { void f.features().open('shop'); }); await page.waitForFunction(() => f.shop()?.ready);
        assert.equal(await page.evaluate(() => f.blankFrames), 0); assert.equal(await unchanged(page), true);
        checks.push('Failed preparation stays on the map and the next attempt succeeds');
        await page.close();

        page = await start();
        await page.evaluate(() => { f.mode = 'common'; void f.features().open('shop'); });
        await page.waitForFunction(() => f.held.length === 4);
        await page.evaluate(() => { void f.nav.loadAdventureScene('Backpack'); });
        await page.waitForFunction(() => f.scene()?.name === 'Backpack');
        await page.evaluate(() => f.release());
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('BackpackController')?.ready);
        await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => f.scene().name), 'Backpack'); assert.equal(await unchanged(page), true);
        checks.push('Leaving the map cancels a pending shop transition');
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + 'report.json', JSON.stringify({ status: 'passed', heldLoadingMilliseconds: 1800, checks, errors }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', checks, errors }));
    } catch (error) { await page?.screenshot({ path: out + 'failure.png' }).catch(() => {}); throw error; }
    finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
