const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = 'temp/gameplay-checks/garden-playtest/';
(async () => {
    fs.mkdirSync(out, { recursive: true });
    const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], cases = [];
    page.on('pageerror', e => errors.push(e.stack || e.message));
    page.setDefaultTimeout(45000);
    const gardenReady = () => page.waitForFunction(() => f.g()?.model && !f.g().busy);
    const atlasReady = () => page.waitForFunction(() => f.m()?.ready);
    const raw = () => page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
    const tapLevel = async number => {
        const point = await page.evaluate(number => {
            const c = f.g(); c.mapView.focus(number);
            const node = c.mapView.levelAnchor(number).getComponentInChildren('GardenLevelPointView').button.node;
            const p = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3());
            const r = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: r.left + p.x / size.width * r.width, y: r.top + (1 - p.y / size.height) * r.height };
        }, number);
        await page.touchscreen.tap(point.x, point.y);
    };
    const battleReady = () => page.waitForFunction(() => f.b()?.board && !f.b().busy && f.b().dialogs.kind === 'none');
    try {
        await page.goto(process.env.PARK_MAP_PREVIEW_URL || 'http://127.0.0.1:8767/maps/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.f = { cc, scene: () => cc.director.getScene(), m: () => cc.director.getScene()?.getComponentInChildren('MapPageController'),
                g: () => cc.director.getScene()?.getComponentInChildren('GardenMapController'), b: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller };
        });
        await atlasReady();
        const defaultProgression = await page.evaluate(() => {
            f.mode = System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST;
            const atlas = f.scene().getComponentInChildren('AtlasMapView');
            return { mode: f.mode.unlockAll, opened: atlas.entries.filter(n => n.activeInHierarchy && n.getChildByPath('IconRoot/UnlockedState').active).length,
                first: f.m().app.canEnter('fruit.intro.001'), second: f.m().app.canEnter('fruit.intro.002'), forest: f.m().app.canEnter('pet.intro.001') };
        });
        assert.deepEqual(defaultProgression, { mode: false, opened: 1, first: true, second: false, forest: false });
        const archive = await raw();
        // All-garden coverage opts into the bypass explicitly; production keeps earned progression.
        await page.evaluate(() => { f.mode.unlockAll = true; f.m().reloadProgress(); });
        assert.equal(await raw(), archive);
        const initial = await page.evaluate(() => {
            f.mode = System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST;
            const atlas = f.scene().getComponentInChildren('AtlasMapView');
            return { mode: f.mode.unlockAll, entries: atlas.entries.filter(n => n.activeInHierarchy && n.getChildByPath('IconRoot/UnlockedState').active).length,
                clouds: atlas.clouds.filter(n => n?.activeInHierarchy).length, profile: f.m().app.snapshot() };
        });
        assert.equal(initial.mode, true); assert.equal(initial.entries, 9); assert.equal(initial.clouds, 0);
        assert.deepEqual(initial.profile.levels, {}); assert.equal(Object.hasOwn(initial.profile, 'unlockedGardenIds'), false);
        for (const theme of ['fruit', 'pet', 'ocean']) for (const tier of ['intro', 'advanced', 'master']) {
            const id = `chapter.${theme}.${tier}`;
            await page.evaluate(id => f.m().enterGarden(id), id); await gardenReady();
            const state = await page.evaluate(() => {
                const c = f.g(); c.mapView.focus(50);
                const point = c.mapView.levelAnchor(50).getComponentInChildren('GardenLevelPointView');
                return { id: c.gardenId, max: c.model.maxPreview, current: c.model.currentNumber, caption: c.footer.caption.string,
                    label: point.numberLabel.string, frame: point.pedestal.spriteFrame.name, stars: point.starsRoot.active,
                    animation: point.effect.node.active, canEnter: c.app.canEnter(c.gardenId.slice(8) + '.050'),
                    fullyVisible: point.node.worldPosition.y > 216 && point.node.worldPosition.y < f.cc.view.getVisibleSize().height - 176 };
            });
            assert.equal(state.id, id); assert.equal(state.max, 50); assert.equal(state.current, 1);
            assert.equal(state.label, '50'); assert.equal(state.canEnter, true); assert.equal(state.stars, false); assert.equal(state.animation, false);
            assert.equal(state.fullyVisible, true, 'level 50 must scroll clear of both fixed HUD areas');
            assert.doesNotMatch(state.frame, /locked|current/); assert.equal(await raw(), archive);
            await page.screenshot({ path: out + theme + '-' + tier + '.jpg', type: 'jpeg', quality: 85 });
            cases.push(state);
            await page.evaluate(() => f.g().returnToMap()); await atlasReady();
        }
        for (const theme of ['fruit', 'pet', 'ocean']) {
            await page.evaluate(theme => f.m().enterGarden(`chapter.${theme}.master`), theme); await gardenReady();
            await tapLevel(50); await battleReady();
            assert.equal(await page.evaluate(() => f.b().level.id), `${theme}.master.050`);
            await page.evaluate(() => f.b().submit(f.b().app.hint())); await battleReady();
            const run = await page.evaluate(() => f.b().app.snapshot().activeRun);
            await page.evaluate(() => f.b().returnToMap()); await gardenReady();
            assert.equal(await page.evaluate(() => f.g().model.continueId), `${theme}.master.050`);
            await page.evaluate(() => f.g().continueAdventure()); await battleReady();
            assert.deepEqual(await page.evaluate(() => f.b().app.snapshot().activeRun), run);
            await page.evaluate(() => f.b().returnToMap()); await gardenReady();
            // Start each theme from the same fresh test profile, without clearing UI preferences.
            await page.evaluate(archive => {
                if (archive === null) f.cc.sys.localStorage.removeItem('guolianmeng.local.play.v1');
                else f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', archive);
                f.g().reloadProgress();
            }, archive);
            await page.evaluate(() => f.g().returnToMap()); await atlasReady();
        }
        const normal = await page.evaluate(() => {
            f.mode.unlockAll = false; f.m().reloadProgress();
            const atlas = f.scene().getComponentInChildren('AtlasMapView');
            return { opened: atlas.entries.filter(n => n.activeInHierarchy && n.getChildByPath('IconRoot/UnlockedState').active).length,
                forest: f.m().app.canEnter('pet.intro.001'), second: f.m().app.canEnter('fruit.intro.002') };
        });
        assert.deepEqual(normal, { opened: 1, forest: false, second: false }); assert.equal(await raw(), archive);
        await page.evaluate(() => f.m().enterGarden('chapter.fruit.intro')); await gardenReady();
        assert.equal(await page.evaluate(() => f.g().model.maxPreview), 21);
        await tapLevel(2); await page.waitForFunction(() => f.g()?.dialogs?.kind === 'locked' && !f.g().busy);
        assert.equal(await raw(), archive);
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + 'report.json', JSON.stringify({ status: 'passed', defaultProgression, gardens: cases, battleThemes: 3, exactResume: true, normal, errors }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', gardens: 9, levelsPerGarden: 50, battleThemes: 3, exactResume: true, normalProgressionRestored: true, errors }));
    } catch (error) {
        await page.screenshot({ path: out + 'failure.jpg', type: 'jpeg' }).catch(() => {});
        console.error(errors); throw error;
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
