/** Exercise the rendered tabs while controlling the timing of Cocos asset callbacks. */
const assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const checks = [], errors = [];
    let page;
    async function start() {
        const context = await session.browser.newContext({ viewport: { width: 390, height: 844 } });
        page = await context.newPage();
        page.setDefaultTimeout(45000);
        page.on('pageerror', error => errors.push(error.stack || error.message));
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            const scene = () => cc.director.getScene();
            window.f = {
                cc, scene, h: () => ['Shop', 'Backpack', 'Camp'].map(name => scene()?.getComponentInChildren(name + 'Controller')).find(Boolean),
                map: () => scene()?.getComponentInChildren('MapPageController'), features: () => scene()?.getComponentInChildren('MapFeaturesController'),
                calls: [], held: [],
            };
        });
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => f.map()?.ready && f.features()?.side);
        await page.evaluate(() => {
            f.archive = f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1');
            const proto = Object.getPrototypeOf(f.cc.assetManager.getBundle('main')), original = proto.load;
            proto.load = function (path, ...args) {
                f.calls.push({ bundle: this.name, path, rendered: !!f.h()?.base?.activeInHierarchy });
                if (path === f.hold) {
                    const callback = args.pop();
                    return original.call(this, path, ...args, (...reply) => f.held.push({
                        release: () => callback(...reply), fail: () => callback(new Error('expected resource failure')),
                    }));
                }
                return original.call(this, path, ...args);
            };
            f.release = fail => {
                f.hold = '';
                f.held.splice(0).forEach(item => fail ? item.fail() : item.release());
            };
        });
        return context;
    }
    const ready = () => page.waitForFunction(() => f.h()?.ready && !f.h().loadingPageArt && f.h().base?.activeInHierarchy);
    const unchanged = async () => assert.equal(await page.evaluate(() => f.archive === f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), true);
    try {
        let context = await start();
        await page.evaluate(() => { f.hold = 'art/CU-01/spriteFrame'; void f.features().open('shop'); });
        await page.waitForFunction(() => f.held.length === 1);
        assert.equal(await page.evaluate(() => f.scene().name), 'AtlasMap');
        await unchanged();
        await page.evaluate(() => f.release(true));
        await page.waitForFunction(() => !f.features().busy);
        assert.equal(await page.evaluate(() => f.scene().name), 'AtlasMap');
        await page.evaluate(() => { f.hold = 'art/XF-07/spriteFrame'; void f.features().open('shop'); });
        await ready();
        assert.equal(await page.evaluate(() => f.h().state.shopCategory), 'tools');
        assert.deepEqual(await page.evaluate(() => f.calls.filter(c => c.bundle === 'growth-portraits' && !c.rendered)), []);
        assert.equal(await page.evaluate(() => f.h().root.getComponentInChildren('ShopCatalogView').previewIcons.length), 0);
        await page.waitForFunction(() => f.held.length === 1 && f.h().state.shopCategory === 'tools');
        checks.push('商店先显示道具，之后自动预载头像；首屏失败可从地图重试');

        await page.evaluate(() => f.h().act('shop-category', 'avatars'));
        await ready();
        assert.equal(await page.evaluate(() => f.h().renderedState.shopCategory), 'avatars');
        assert.equal(await page.evaluate(() => !!f.h().toastNode), false);
        await page.evaluate(() => f.h().act('shop-category', 'tools'));
        await ready();
        await page.evaluate(() => f.release(false));
        await page.waitForFunction(() => f.h().bindings.frames.has('XF-07'));
        assert.equal(await page.evaluate(() => f.h().renderedState.shopCategory), 'tools');
        await page.waitForFunction(() => [...f.h().bindings.frames.keys()].filter(key => /^(AV|XF)-/.test(key)).length === 20);
        assert.deepEqual(await page.evaluate(() => {
            const count = f.calls.length;
            f.h().act('shop-category', 'avatars');
            return { extraRequests: f.calls.length - count, category: f.h().renderedState.shopCategory };
        }), { extraRequests: 0, category: 'avatars' });
        await page.evaluate(() => f.h().act('back'));
        await page.waitForFunction(() => f.map()?.ready && f.features()?.side);
        await page.evaluate(() => void f.features().open('shop'));
        await ready();
        assert.equal(await page.evaluate(() => f.h().renderedState.shopCategory), 'tools');
        await unchanged();
        checks.push('头像未载完也能切换，迟到图片不会覆盖道具，预载后不再发起请求，重新进店回到道具');
        await context.close();

        context = await start();
        await page.evaluate(() => { f.hold = 'avatars/boy/spriteFrame'; void f.features().open('backpack'); });
        await ready();
        await page.waitForFunction(() => f.held.length === 1);
        assert.equal(await page.evaluate(() => f.h().renderedState.bagTab), 'all');
        await page.evaluate(() => f.h().act('bag-kind', 'avatars'));
        await ready();
        assert.equal(await page.evaluate(() => f.h().renderedState.bagCosmetic), 'avatars');
        assert.equal(await page.evaluate(() => !!f.h().toastNode), false);
        await page.evaluate(() => f.release(false));
        await page.waitForFunction(() => f.h().bindings.frames.has('avatar:boy'));
        await unchanged();
        checks.push('背包默认显示全部，等待头像资源时仍可切换装扮筛选');
        await context.close();

        context = await start();
        await page.evaluate(() => { f.hold = 'art/MT-09/spriteFrame'; void f.features().open('camp'); });
        await ready();
        await page.waitForFunction(() => f.held.length === 1 && f.h().state.page === 'camp');
        await page.evaluate(() => f.h().act('page', 'commissions'));
        await page.evaluate(() => f.h().act('page', 'wheel'));
        await page.waitForFunction(() => f.h().activityPage === 'wheel' && !!f.h().modal);
        await page.evaluate(() => f.release(false));
        await page.waitForFunction(() => f.h().bindings.frames.has('MT-09'));
        assert.equal(await page.evaluate(() => f.h().activityPage), 'wheel');
        await unchanged();
        checks.push('营地首屏显示活动入口，后台预载时可以打开其他活动');

        await page.evaluate(() => {
            f.h().act('back');
            f.hold = 'art/XF-08/spriteFrame';
            f.h().page('collection', 'world.ocean', true);
            f.h().avatar('portrait.night');
        });
        await page.waitForFunction(() => f.held.length === 1);
        await ready();
        assert.equal(await page.evaluate(() => f.h().renderedState.page), 'collection');
        assert.equal(await page.evaluate(() => !!f.h().modal), false);
        await page.evaluate(() => f.release(false));
        await page.waitForFunction(() => !!f.h().modal && f.h().state.avatar === 'portrait.night');
        assert.equal(await page.evaluate(() => f.h().bindings.find(f.h().modal, 'AvatarLarge').getComponent('GrowthImageSlot').artwork.spriteFrame.name), 'XF-08');
        await unchanged();
        checks.push('收藏可先显示列表，稍后打开实际头像详情，存档保持一致');
        await context.close();

        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
    } catch (error) {
        await page?.screenshot({ path: 'temp/hub-loading-failure.png' }).catch(() => {});
        throw error;
    } finally {
        await session.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
