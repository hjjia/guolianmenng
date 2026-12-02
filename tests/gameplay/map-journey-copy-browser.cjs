/** Touch the shared map entrances against the exported Cocos scenes. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { wechatWebHost } = require('./helpers/wechat-web-host.cjs');
const out = process.env.MAP_JOURNEY_OUTPUT || 'output/map-entries-2026-12-02';
fs.mkdirSync(out, { recursive: true });

(async () => {
    const host = process.env.COCOS_WECHAT_EXPORT ? await wechatWebHost(process.env.COCOS_WECHAT_EXPORT) : null;
    const browser = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await browser.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [], checks = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(30000);
    await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: false }, showAccountEntry: false });
    const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const world = () => page.waitForFunction(() => f.get('MapPageController')?.ready && f.side()?.eventsButton.interactable);
    const level = () => page.waitForFunction(() => f.get('GardenMapController')?.model && !f.get('GardenMapController').busy && f.side()?.eventsButton.interactable);
    const activities = () => page.waitForFunction(() => f.find('EventPanel'));
    const tap = async name => {
        await page.waitForFunction(name => !!f.find(name), name);
        await frames();
        const point = await page.evaluate(name => f.center(f.find(name)), name);
        await page.touchscreen.tap(point.x, point.y);
    };
    const screenshot = async name => { await frames(); await page.screenshot({ path: out + '/' + name + '.png' }); };
    try {
        await page.goto(host?.url || process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:18768/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'), module = name => System.get('chunks:///_virtual/' + name + '.ts');
            const nodes = n => [n, ...n.children.flatMap(nodes)];
            window.f = { cc, module, nav: module('SceneNavigation'), key: 'guolianmeng.local.play.v1',
                get: name => cc.director.getScene()?.getComponentInChildren(name),
                find: name => nodes(cc.director.getScene()).find(n => n.name === name && n.activeInHierarchy),
                rect: n => n.getComponent(cc.UITransform).getBoundingBoxToWorld() };
            f.center = n => {
                const t = n.getComponent(cc.UITransform), p = t.convertToWorldSpaceAR(new cc.Vec3((.5 - t.anchorX) * t.width, (.5 - t.anchorY) * t.height));
                const v = cc.view.getVisibleSize(), r = document.querySelector('canvas').getBoundingClientRect();
                return { x: r.left + p.x / v.width * r.width, y: r.top + (1 - p.y / v.height) * r.height };
            };
            f.side = () => f.get('MapFeaturesController')?.side;
            f.footer = () => f.get('MapContinueView');
        });
        await page.waitForFunction(() => f.get('LaunchScreen')?.ready);
        await page.evaluate(() => {
            const profile = new (f.module('LocalPlaySession').LocalPlaySession)({ getItem: () => null, setItem() {} }, f.module('LocalLevelCatalog').LOCAL_CAMPAIGN).snapshot();
            for (let n = 1; n <= 3; n++) profile.levels['fruit.intro.00' + n] = { clears: 1, bestStars: 2, bestScore: 3000 };
            profile.character.experience = 120; profile.wallet.coins = 580;
            f.cc.sys.localStorage.setItem(f.key, JSON.stringify(profile));
            f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ avatar: 'orchard-guardian-girl', sound: false,
                battleGuideSeen: true, worldExperienceInviteSeen: true, worldExperienceInviteDay: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10) }));
            return f.nav.loadAdventureScene('AtlasMap');
        });
        await world();
        assert.equal(await page.evaluate(() => f.footer().caption.string), '开始第4关');
        await screenshot('世界地图');
        await tap('EventsEntry'); await activities();
        assert.deepEqual(await page.evaluate(() => f.side().activities.entries.filter(b => b.node.active).map(b => b.node.name)), ['gifts','spin']);
        await screenshot('活动中心'); await tap('Upcoming');
        assert.deepEqual(await page.evaluate(() => f.side().activities.entries.filter(b => b.node.active).map(b => [b.node.name,b.interactable])), [['orchard',false]]);
        await screenshot('即将开放'); await tap('Close');
        await tap('EnterArrow'); await level();
        assert.equal(await page.evaluate(() => f.footer().journey.string), '晴风果乡');
        await screenshot('关卡地图');
        checks.push('Tap the unlocked island plaque and use the same route card on the level map.');
        await tap('EventsEntry'); await tap('spin');
        await page.waitForFunction(() => f.get('CampController')?.activityPage === 'wheel');
        const closePoint = await page.evaluate(() => f.center(f.get('CampController').modal.getComponent('GrowthDialogShell').closeNode));
        await page.touchscreen.tap(closePoint.x, closePoint.y); await level(); await activities();
        await tap('Close'); await tap('DailyEntry');
        await page.waitForFunction(() => f.get('CampController')?.ready && f.get('CampController').state.page === 'services');
        assert.equal(await page.evaluate(() => f.get('CampController').backCaption), '‹ 返回地图');
        const backPoint = await page.evaluate(() => f.center(f.find('Return')));
        await page.touchscreen.tap(backPoint.x, backPoint.y); await level();
        checks.push('Daily tasks and the wheel return to the originating route, and the wheel reopens the activity list.');
        for (const [width, height] of [[360,640],[390,844],[430,932]]) {
            await page.setViewportSize({width,height}); await frames();
            const bounds = await page.evaluate(() => {
                const s = f.side(), h = f.get('MapHeaderView');
                return [h.profileButton.node,h.backButton.node,s.staminaButton.node,h.coinsLabel.node,h.settingsButton.node,s.dailyButton.node,s.eventsButton.node,
                    f.footer().button.node,s.shopButton.node,s.campButton.node,s.backpackButton.node,s.worldButton.node].map(n => {
                    const p=f.center(n);return [p.x,p.y];
                });
            });
            bounds.forEach(([x,y]) => assert(x > 0 && x < width && y > 0 && y < height));
            assert(bounds[5][0] < bounds[6][0] && bounds[7][1] < bounds[8][1]);
            for (let i = 8; i < 11; i++) assert(bounds[i][0] < bounds[i+1][0]);
        }
        await page.setViewportSize({width:390,height:844});
        await tap('MapBack'); await world();
        const original = await page.evaluate(() => {
            const storage = f.cc.sys.localStorage, raw = storage.getItem(f.key), profile = JSON.parse(raw);
            profile.character.experience = 100000;
            storage.setItem(f.key, JSON.stringify(profile)); f.get('MapPageController').reloadProgress();
            return raw;
        });
        for (const [id, name] of [['world.pet','绒绒森境'],['world.ocean','珊瑚幻海']]) {
            await page.evaluate(id => f.get('MapPageController').enterGarden(id), id);
            await level();
            assert.equal(await page.evaluate(() => f.footer().journey.string), name);
            await tap('WorldEntry'); await world();
        }
        await page.evaluate(raw => { f.cc.sys.localStorage.setItem(f.key, raw); f.get('MapPageController').reloadProgress(); }, original);
        checks.push('The forest and ocean level maps use the same navigation and return to the world map.');
        const raw = await page.evaluate(() => {
            const app = new (f.module('LocalPlaySession').LocalPlaySession)(f.cc.sys.localStorage, f.module('LocalLevelCatalog').LOCAL_CAMPAIGN);
            app.start('fruit.intro.004'); app.submit(app.hint()); f.get('MapPageController').reloadProgress(); return f.cc.sys.localStorage.getItem(f.key);
        });
        assert.equal(await page.evaluate(() => f.footer().caption.string), '继续本局');
        const style = await page.evaluate(() => {
            const label = f.footer().journey; label.fontSize += 2; label.node.setPosition(label.node.position.x + 5, label.node.position.y);
            f.get('MapPageController').refreshView(); return [label.fontSize,label.node.position.x];
        });
        await tap('EventsEntry'); await tap('Close');
        assert.deepEqual(await page.evaluate(() => [f.footer().journey.fontSize,f.footer().journey.node.position.x]), style);
        assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem(f.key)), raw);
        await tap('Continue'); await page.waitForFunction(() => f.get('GameplayScreen')?.controller?.app);
        checks.push('All four tabs stay on screen at three phone sizes. Resuming uses the saved run and refresh keeps authored styles.');
        assert.deepEqual(errors, []);
        fs.writeFileSync(out+'/report.json',JSON.stringify({status:'passed',checks,errors},null,2)+'\n');
        console.log(checks.join('\n'));
    } catch (error) {
        await screenshot('failure').catch(() => {}); throw error;
    } finally { await browser.close(); await host?.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
