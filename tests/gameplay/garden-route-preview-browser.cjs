/** The three continuous route previews share numbering, while keeping their own authored scenery. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.GARDEN_ROUTE_PREVIEW_URL || 'http://127.0.0.1:8789/';
const out = process.env.GARDEN_ROUTE_OUTPUT || 'output/three-garden-routes/';
const worlds = [
    { theme: 'fruit', scene: 'GardenMapOrchard', title: '晴风果乡', sections: ['晨露果园', '花溪庄园', '金叶秘园'] },
    { theme: 'pet', scene: 'GardenMapForest', title: '绒绒森境', sections: ['松果营地', '树屋聚落', '月光秘林'] },
    { theme: 'ocean', scene: 'GardenMapOcean', title: '珊瑚幻海', sections: ['珍珠花园', '珊瑚回廊', '星潮海渊'] },
];

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    page.setDefaultTimeout(30000);
    const errors = [], report = [];
    page.on('pageerror', error => errors.push(error.message));
    const screenshot = name => page.screenshot({ path: path.join(out, name + '.png') });
    const atlasReady = () => page.waitForFunction(() => q.scene()?.name === 'AtlasMapV4' && q.get('MapPageController')?.ready);
    const mapReady = name => page.waitForFunction(name => q.scene()?.name === name && q.map()?.model && !q.map().busy, name);
    const battleReady = (id, number) => page.waitForFunction(({ id, number }) => q.scene()?.name === 'Battle' && q.battle()?.board && !q.battle().busy
        && q.battle().level.id === id && q.battle().level.order === number, { id, number });
    const seek = async number => { await page.evaluate(n => q.view().focus(n), number); await page.waitForTimeout(150); };
    // Scenery comparisons need later progress now that the map follows the real 20-level horizon.
    const frontier = async (theme,number) => page.evaluate(({theme,number})=>{
        const c=q.map(),p=c.app.snapshot();p.activeRun=null;delete p.initialBoard;
        for(const id of Object.keys(p.levels))if(id.startsWith(theme+'.intro.'))delete p.levels[id];
        for(let n=1;n<number;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:3000,bestStars:2};
        q.cc.sys.localStorage.setItem('guolianmeng.atlas-preview.v1',JSON.stringify(p));c.reloadProgress();
    },{theme,number});
    async function tap(type, value) {
        const point = await page.evaluate(({ type, value }) => {
            const { cc } = q;
            const node = type === 'world' ? q.atlas().entry('world.' + value).getChildByName('HitArea')
                : type === 'level' ? q.view().levelAnchor(value)?.getComponentInChildren('GardenLevelPointView')?.node
                : q.map().dialogs.content.actionNode('ConfirmLevelChange');
            if (!node?.activeInHierarchy) throw new Error('Missing target ' + type + ' ' + value);
            const at = node.getComponent(cc.UITransform).convertToWorldSpaceAR(new cc.Vec3());
            const canvas = document.querySelector('canvas').getBoundingClientRect(), size = cc.view.getVisibleSize();
            return { x: canvas.left + at.x / size.width * canvas.width, y: canvas.top + (1 - at.y / size.height) * canvas.height };
        }, { type, value });
        assert.ok(point.x > 0 && point.x < 390 && point.y > 45 && point.y < 790, JSON.stringify({ type, value, point }));
        await page.touchscreen.tap(point.x, point.y);
    }
    async function enterLevel(id, number) {
        await seek(number); await tap('level', number);
        await page.waitForFunction(() => q.scene()?.name === 'Battle' || q.map()?.dialogs?.kind === 'restart' && !q.map().busy);
        if (await page.evaluate(() => q.scene()?.name !== 'Battle')) await tap('confirm');
        await battleReady(id, number);
    }
    try {
        await page.goto(base + '?atlasTest=all&gardenRoute=1', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.System);
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            const scene = () => cc.director.getScene(), get = name => scene()?.getComponentInChildren(name);
            window.q = { cc, scene, get, atlas: () => get('AtlasMapView'), map: () => get('GardenMapController'),
                view: () => get('GardenMapThemeView'), battle: () => get('GameplayScreen')?.controller };
        });
        await atlasReady();
        const realSave = await page.evaluate(() => q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
        for (const world of worlds) {
            await page.evaluate(theme => q.atlas().focus('chapter.' + theme + '.intro', 0), world.theme);
            await page.waitForTimeout(150); await tap('world', world.theme); await mapReady(world.scene);
            const initial = await page.evaluate(() => {
                const m = q.map(), v = q.view();
                return { title: m.navigation.titleLabel.string, garden: m.gardenId, maxPreview: m.model.maxPreview,
                    current: m.model.currentNumber, unlocked: m.model.unlockAll, levels: m.model.levels.map(item => [item.number, item.id]),
                    sections: v.landmarks.getComponentsInChildren(q.cc.Label).map(label => label.string) };
            });
            assert.equal(initial.title, world.title); assert.equal(initial.garden, 'chapter.' + world.theme + '.intro');
            assert.equal(initial.maxPreview, 21); assert.equal(initial.unlocked, true); assert.deepEqual(initial.sections, world.sections);
            for (const [number, suffix] of [[20, 'intro.020'], [21, 'intro.021']])
                assert.ok(initial.levels.some(item => item[0] === number && item[1] === world.theme + '.' + suffix));
            await seek(1); await screenshot(world.theme + '-entrance');
            await frontier(world.theme,51);assert.equal(await page.evaluate(()=>q.map().model.maxPreview),71);
            const scenery = [];
            for (const [number, name] of [[21, 'section-21'], [41, 'section-41'], [60, 'loop-60'], [70, 'level-70']]) {
                await seek(number);
                const state = await page.evaluate(() => {
                    const v = q.view(), cc = q.cc;
                    return { tiles: v.background.tiles.map(tile => ({ index: tile.index,
                        image: tile.node.getComponent(cc.Sprite).spriteFrame.uuid,
                        transition: !!tile.transition?.node.active })),
                        activeSegments: v.segments.filter(segment => segment.node.active).length,
                        fogTheme: v.frontier.getComponent('GardenFrontierView').theme,
                        entryImage: v.routeScenery[4].uuid,
                        loopImage: v.routeScenery[v.routeScenery.length - 1].uuid };
                });
                assert.ok(state.activeSegments <= 3); assert.ok(state.tiles.length <= 3);
                if (number === 70) assert.equal(state.fogTheme, world.theme === 'pet' ? 3 : world.theme === 'ocean' ? 4 : 0);
                if (world.theme === 'pet') {
                    assert.notEqual(state.entryImage, state.loopImage);
                    if (number === 41) assert.ok(state.tiles.some(tile => tile.index === 4 && tile.image === state.entryImage && !tile.transition));
                }
                if (number >= 60) assert.ok(state.tiles.every(tile => tile.index >= 4 && !tile.transition));
                scenery.push({ number, ...state }); await screenshot(world.theme + '-' + name);
            }
            // Native touch scroll remains responsive while crossing scenery boundaries.
            await seek(21);
            const before = await page.evaluate(() => q.view().getComponent(q.cc.ScrollView).getScrollOffset().y);
            const touch = await page.context().newCDPSession(page);
            await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 345, y: 650 }] });
            for (let i = 1; i <= 8; i++) {
                await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 345, y: 650 - i * 38 }] });
                await page.waitForTimeout(16);
            }
            await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForTimeout(250); await touch.detach();
            assert.ok(Math.abs(await page.evaluate(() => q.view().getComponent(q.cc.ScrollView).getScrollOffset().y) - before) > 100);
            // Hubs restore the same route scene and pixel position.
            await seek(41);
            const offset = await page.evaluate(() => q.view().getComponent(q.cc.ScrollView).getScrollOffset().y);
            await page.evaluate(() => q.get('MapFeaturesController').open('shop'));
            await page.waitForFunction(() => q.scene()?.name === 'Shop' && q.get('ShopController')?.ready);
            await page.evaluate(() => q.get('ShopController').back()); await mapReady(world.scene);
            assert.ok(Math.abs(await page.evaluate(() => q.view().getComponent(q.cc.ScrollView).getScrollOffset().y) - offset) < 1);
            for (const [number, id] of [[21, world.theme + '.intro.021'], [41, world.theme + '.intro.041'], [70, world.theme + '.intro.070']]) {
                await frontier(world.theme,number);
                await enterLevel(id, number);
                await page.evaluate(() => q.battle().returnToLevelMap()); await mapReady(world.scene);
                const resumed = await page.evaluate(() => ({ number: q.map().model.currentNumber, id: q.map().model.continueId }));
                assert.deepEqual(resumed, { number, id });
            }
            report.push({ world: world.title, ...initial, scenery, touchScroll: true, hubReturn: true, battleEntries: [21, 41, 70] });
            await page.evaluate(() => q.map().returnToMap()); await atlasReady();
        }
        assert.equal(await page.evaluate(() => q.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), realSave);
        assert.deepEqual(errors, []);
        fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ status: 'passed', report, realSaveUntouched: true, errors }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', worlds: report.map(item => item.world), previewAhead: 20, errors }));
    } catch (error) {
        await screenshot('failure').catch(() => {}); console.error(errors); throw error;
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
