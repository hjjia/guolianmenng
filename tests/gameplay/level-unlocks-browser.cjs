const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = 'temp/gameplay-checks/level-unlocks/'; fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], thresholds = [];
    page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
    const ready = () => page.waitForFunction(() => f.map()?.ready && !f.map().busy);
    const xp = async experience => page.evaluate(experience => {
        const p = f.map().app.snapshot(); p.character.experience = experience;
        f.cc.sys.localStorage.setItem(f.key, JSON.stringify(p)); f.map().reloadProgress();
    }, experience);
    const state = () => page.evaluate(() => ({
        visible: f.atlas().entries.map(n => n.active),
        open: f.atlas().entries.map(n => n.getChildByPath('IconRoot/UnlockedState').active),
        labels: f.atlas().entries.map(n => n.getChildByPath('IconRoot/LockedState/StatusText').getComponent(f.cc.Label).string),
    }));
    try {
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.f = { cc, key: System.get('chunks:///_virtual/LocalPlaySession.ts').LOCAL_PLAY_SAVE_KEY,
                map: () => cc.director.getScene()?.getComponentInChildren('MapPageController'),
                atlas: () => cc.director.getScene()?.getComponentInChildren('AtlasMapView') };
        });
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(async () => {
            const prefs = JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1') || '{}');
            prefs.location = 'map'; prefs.guideSeen = true;
            f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify(prefs));
            await f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin();
        }); await ready();
        // Obsolete lists cannot reveal or authorize any garden, even when they name all nine.
        await page.evaluate(() => {
            const p=f.map().app.snapshot();p.progressionVersion=2;
            p.unlockedGardenIds=System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_WORLDS.flatMap(w=>w.districts.map(d=>d.id));
            f.cc.sys.localStorage.setItem(f.key,JSON.stringify(p));f.map().reloadProgress();
        });
        const initial = await state(); assert.deepEqual(initial.visible, [true,true,true,false,false,false,false,false,false]);
        assert.match(initial.labels[1], /6级/); assert.match(initial.labels[2], /16级/);
        await page.evaluate(() => f.atlas().scroll.scrollToPercentVertical(.5, .1));
        await page.waitForFunction(() => f.atlas().title.string.includes('26级解锁'));
        assert.match(await page.evaluate(() => f.atlas().title.string), /26级解锁/);
        assert.equal(await page.evaluate(() => f.atlas().title.node.getChildByName('TitleFlourishLeft').active), false);
        await page.screenshot({ path: out + 'unknown-region-level.png' });
        await page.evaluate(() => f.atlas().focus('chapter.fruit.intro', 0));
        assert.equal(await page.evaluate(() => f.atlas().title.node.getChildByName('TitleFlourishLeft').active), true);

        await page.waitForFunction(() => f.map().marker?.portrait?.activeInHierarchy);
        const avatar = await page.evaluate(() => ({ configured: f.map().marker.buildingPortraitScale, actual: f.map().marker.portrait.scale.x }));
        assert.equal(avatar.configured, .75); assert.equal(avatar.actual, .75);
        for (const [index, level] of [1,6,16,26,36,46,56,66,76].entries()) {
            if (!index) continue;
            const total = 30 * level * (level - 1); await xp(total - 1);
            assert.equal(await page.evaluate(index => f.map().app.canEnter(System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_WORLDS.flatMap(w => w.districts)[index].levelIds[0]), index), false);
            await xp(total); const s = await state(); assert.equal(s.visible[index], true); assert.equal(s.open[index], true);
            const canEnter = await page.evaluate(index => f.map().app.canEnter(System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_WORLDS.flatMap(w => w.districts)[index].levelIds[0]), index);
            assert.equal(canEnter, true); thresholds.push({ level, total, index });
        }
        await xp(899);
        await page.evaluate(() => f.map().selectGarden('chapter.fruit.advanced'));
        await page.waitForFunction(() => f.map().dialogs?.kind === 'locked' && !f.map().busy);
        const locked = await page.evaluate(() => {
            const ui = f.map().dialogs.content;
            return ['Condition','ProgressCaption','ProgressValue'].map(name => ui.find(name).getComponent(f.cc.Label).string);
        });
        assert.match(locked[0], /6 级/); assert.match(locked[2], /Lv.5/);
        await page.screenshot({ path: out + 'locked-level-six.png' }); await page.evaluate(() => f.map().closeDialog());
        await xp(900);
        for (const size of [{width:390,height:844},{width:360,height:640},{width:768,height:1024}]) {
            await page.setViewportSize(size); await page.waitForTimeout(200);
            await page.evaluate(() => f.atlas().focus('chapter.fruit.intro', 0));
            await page.screenshot({ path: out + `avatar-${size.width}.png` });
        }
        // The XP-gated first stage is genuinely enterable, without any clears in other gardens.
        await page.evaluate(() => f.map().enterGarden('chapter.fruit.advanced'));
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('GardenMapController')?.model);
        const garden = await page.evaluate(() => {
            const g = f.cc.director.getScene().getComponentInChildren('GardenMapController');
            return { id: g.gardenId, continueId: g.model.continueId, clears: Object.keys(g.app.snapshot().levels).length };
        });
        assert.deepEqual(garden, { id: 'chapter.fruit.advanced', continueId: 'fruit.advanced.001', clears: 0 });
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + 'report.json', JSON.stringify({ status: 'passed', legacyUnlockListsIgnored: true, thresholds, avatar, locked, garden, errors }, null, 2) + '\n');
        console.log('All XP thresholds, locked level hint, enlarged atlas avatar and garden entry passed');
    } catch (error) { await page.screenshot({ path: out + 'failure.png' }).catch(() => {}); throw error; }
    finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
