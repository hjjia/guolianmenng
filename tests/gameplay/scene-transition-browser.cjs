const assert = require('node:assert/strict');
const fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');

const output = 'temp/gameplay-checks/scene-transition';

(async () => {
    fs.mkdirSync(output, { recursive: true });
    const session = await managedBrowser({
        headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'],
    });
    try {
        const page = await session.browser.newPage({ viewport: { width: 390, height: 864 }, hasTouch: true });
        const errors = [], ready = name => page.waitForFunction(name => f.component(name)?.ready, name);
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            const scene = () => cc.director.getScene();
            const component = name => scene()?.getComponentInChildren(name);
            window.f = { cc, scene, component, garden: () => component('GardenMapController'),
                battle: () => component('GameplayScreen')?.controller,
                archive: () => cc.sys.localStorage.getItem('guolianmeng.local.play.v1'), frames: [] };
        });
        await ready('LaunchScreen');
        await page.evaluate(() => f.component('LaunchScreen').begin());
        await ready('MapPageController');
        await page.evaluate(async () => {
            const map = f.component('MapPageController'), profile = map.app.snapshot();
            profile.character.experience = 200000;
            for (const [chapter, count] of [['intro', 20], ['advanced', 19]]) {
                for (let stage = 1; stage <= count; stage++) {
                    const id = 'fruit.' + chapter + '.' + String(stage).padStart(3, '0');
                    profile.levels[id] = { clears: 1, bestScore: 3000, bestStars: 3 };
                }
            }
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(profile));
            map.reloadProgress();
            await map.enterGarden('chapter.fruit.advanced');
        });
        await page.waitForFunction(() => f.garden()?.model && !f.garden().busy);
        await page.evaluate(() => {
            const { adventureAssets } = System.get('chunks:///_virtual/SceneNavigation.ts');
            const load = adventureAssets.loadCommon;
            const acquire = adventureAssets.acquirePrefab;
            adventureAssets.loadCommon = function (...args) {
                if (f.hold !== 'battle') return load.apply(this, args);
                return new Promise((resolve, reject) => { f.release = () => load.apply(this, args).then(resolve, reject); });
            };
            adventureAssets.acquirePrefab = function (bundle, path) {
                if (f.hold !== 'garden' || bundle !== 'garden-map-art') return acquire.call(this, bundle, path);
                return new Promise((resolve, reject) => {
                    f.release = () => acquire.call(this, bundle, path).then(resolve, reject);
                    f.fail = () => reject(new Error('Simulated garden package failure'));
                });
            };
            f.cc.director.on(f.cc.Director.EVENT_AFTER_DRAW, () => {
                const scene = f.scene()?.name;
                const garden = f.garden(), battle = f.battle();
                let visible;
                if (scene === 'Battle') visible = !!battle?.board?.root.activeInHierarchy && !!battle?.hud?.root.activeInHierarchy;
                if (scene === 'GardenMap') {
                    const map = garden?.mapView;
                    visible = !!map?.levelAnchor(20) && !!map.background?.tiles.some(({ node }) => {
                        const sprite = node.getComponent(f.cc.Sprite);
                        return node.activeInHierarchy && !!sprite?.spriteFrame?.texture;
                    });
                }
                if (scene === 'AtlasMap') visible = !!f.component('AtlasMapView')?.ready;
                if (['Shop', 'Camp', 'Backpack'].includes(scene)) {
                    const sprite = f.component('GrowthEditorView')?.node.getChildByPath('GardenBackdrop/Artwork')?.getComponent(f.cc.Sprite);
                    visible = !!sprite?.node.activeInHierarchy && !!sprite.spriteFrame?.texture;
                }
                f.frames.push({ scene, visible });
            });
        });
        const hold = async (kind, action) => {
            await page.evaluate(({ kind, action }) => {
                f.hold = kind;
                f.release = null;
                f.frames = [];
                f.before = f.archive();
                if (action === 'start') void f.garden().continueAdventure();
                else void f.battle().returnToMap();
            }, { kind, action });
            await page.waitForFunction(() => typeof f.release === 'function');
            await page.waitForFunction(() => f.frames.length >= 2);
            await page.waitForTimeout(210);
        };
        const assertPending = async scene => {
            const report = await page.evaluate(() => ({
                scene: f.scene().name,
                unexpected: f.frames.filter(frame => frame.scene !== f.scene().name || !frame.visible),
                archiveUnchanged: f.archive() === f.before,
            }));
            assert.deepEqual(report, { scene, unexpected: [], archiveUnchanged: true });
        };
        const finish = () => page.evaluate(() => { f.hold = null; f.release(); });
        const assertFrames = async (from, to) => {
            const observed = await page.evaluate(() => f.frames);
            assert.ok(observed.some(frame => frame.scene === to), 'Missing a drawn frame for ' + to);
            assert.ok(observed.every(frame => (frame.scene === from || frame.scene === to) && frame.visible), JSON.stringify(observed));
        };

        await hold('battle', 'start');
        await assertPending('GardenMap');
        await finish();
        await page.waitForFunction(() => f.battle()?.board && !f.battle().busy && f.frames.some(frame => frame.scene === 'Battle'));
        assert.equal(await page.evaluate(() => f.battle().level.id), 'fruit.advanced.020');
        await assertFrames('GardenMap', 'Battle');

        await hold('garden', 'back');
        await assertPending('Battle');
        await page.evaluate(() => { f.hold = null; f.fail(); });
        await page.waitForFunction(() => f.battle() && !f.battle().busy);
        await assertPending('Battle');
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('guolianmeng.ui.preferences.v1')).location), 'game');

        await hold('garden', 'back');
        await assertPending('Battle');
        await finish();
        await page.waitForFunction(() => f.garden()?.model && !f.garden().busy && f.frames.some(frame => frame.scene === 'GardenMap'));
        await assertFrames('Battle', 'GardenMap');
        assert.equal(await page.evaluate(() => f.archive() === f.before), true);
        await page.screenshot({ path: output + '/blossom-brook.png' });

        await page.evaluate(() => { f.frames = []; return f.garden().returnToMap(); });
        await ready('MapPageController');
        await page.waitForFunction(() => f.frames.some(frame => frame.scene === 'AtlasMap'));
        await assertFrames('GardenMap', 'AtlasMap');

        for (const hub of ['Shop', 'Camp', 'Backpack']) {
            await page.evaluate(hub => { f.frames = []; return f.component('MapFeaturesController').open(hub.toLowerCase()); }, hub);
            await ready(hub + 'Controller');
            await page.waitForFunction(hub => f.frames.some(frame => frame.scene === hub), hub);
            await assertFrames('AtlasMap', hub);
            await page.evaluate(hub => { f.frames = []; f.component(hub + 'Controller').act('back'); }, hub);
            await ready('MapPageController');
            await page.waitForFunction(() => f.frames.some(frame => frame.scene === 'AtlasMap'));
            await assertFrames(hub, 'AtlasMap');
        }
        assert.deepEqual(errors, []);
        console.log('Scene transitions preserve visible frames, including a delayed or failed garden return from level 20.');
    } finally {
        await session.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
