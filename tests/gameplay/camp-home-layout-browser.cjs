/** Inspect actual native layout and preserve player data across mobile safe-area changes. */
const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { wechatWebHost } = require('./helpers/wechat-web-host.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const output = process.env.CAMP_LAYOUT_OUTPUT || 'output/camp-redesign-2026-11-30/layout';
function fixture() {
    const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
    const now = Date.now() - 300100, profile = new LocalPlaySession(storage, LOCAL_CAMPAIGN, () => now).snapshot();
    profile.wallet.coins = 580;
    for (let i = 1; i <= 4; i++) profile.levels['fruit.intro.' + String(i).padStart(3, '0')] = { clears: 1, bestScore: 1000, bestStars: 2 };
    profile.campHome = { version: 1, revision: 3, baselineClears: 1, invited: true, houseLevel: 2 };
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN, () => now);
    const command = input => assert.equal(app.campGardenCommand({ ...input, revision: app.campGardenStatus().revision }), true);
    command({ type: 'claimSeeds' });
    for (const plot of [0, 1]) { command({ type: 'plant', plot, cropId: 'moon' }); command({ type: 'water', plot }); }
    return JSON.stringify(app.snapshot());
}
(async () => {
    fs.mkdirSync(output, { recursive: true });
    const host = process.env.COCOS_WECHAT_EXPORT ? await wechatWebHost(process.env.COCOS_WECHAT_EXPORT) : null;
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], layouts = [];
    page.setDefaultTimeout(45000); page.on('pageerror', error => errors.push(error.message));
    await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: false }, showAccountEntry: false });
    const raw = fixture();
    try {
        await page.goto(host?.url || process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8779/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.f = { cc, get: name => cc.director.getScene()?.getComponentInChildren(name), nodes: node => [node, ...node.children.flatMap(child => f.nodes(child))], safeArea: cc.sys.getSafeAreaRect };
            f.h = () => f.get('CampController'); f.find = name => f.nodes(cc.director.getScene()).find(node => node.name === name && node.activeInHierarchy);
        });
        await page.waitForFunction(() => f.get('LaunchScreen')?.ready);
        await page.evaluate(({ raw, key }) => { f.cc.sys.localStorage.setItem(key, raw); f.get('LaunchScreen').begin(); }, { raw, key: LOCAL_PLAY_SAVE_KEY });
        await page.waitForFunction(() => f.get('MapFeaturesController')?.side && !f.get('MapFeaturesController').busy);
        await page.evaluate(() => f.get('MapFeaturesController').open('camp'));
        await page.waitForFunction(() => f.h()?.ready && !f.h().busy && !f.h().loadingPageArt);
        const authoredFonts = await page.evaluate(() => {
            const title = f.get('CampHomeView').title, stock = f.get('CampGardenView').stock, header = f.get('CampHomeView').header.title;
            const result = { title: title.fontSize, stock: stock.fontSize, header: header.fontSize };
            title.fontSize += 1; stock.fontSize += 1; header.fontSize += 2;
            return result;
        });
        for (const capsule of [false, true]) for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
            await page.setViewportSize(size);
            await page.evaluate(capsule => {
                globalThis.wx = capsule ? { getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight }), getMenuButtonBoundingClientRect: () => ({ bottom: 76, height: 32 }) } : undefined;
                f.cc.sys.getSafeAreaRect = capsule ? () => {
                    const size = f.cc.view.getVisibleSize(), bottom = 34 * size.height / innerHeight;
                    return new f.cc.Rect(0, bottom, size.width, size.height - bottom);
                } : f.safeArea;
                f.h().editorView.fit(); for (let i = 0; i < 3; i++) { f.h().render(); f.h().editorView.flush(); }
            }, capsule);
            await page.waitForTimeout(250);
            const result = await page.evaluate(() => {
                const rect = name => {
                    const node = f.nodes(f.cc.director.getScene()).find(node => node.name === name), t = node.getComponent(f.cc.UITransform);
                    const p = [[0, 0], [1, 1]].map(([x, y]) => t.convertToWorldSpaceAR(new f.cc.Vec3((x - t.anchorX) * t.width, (y - t.anchorY) * t.height)));
                    return { xMin: p[0].x, xMax: p[1].x, yMin: p[0].y, yMax: p[1].y, width: p[1].x - p[0].x, height: p[1].y - p[0].y, visible: node.activeInHierarchy };
                };
                const fit = f.get('CampHomeView').node.getComponent('GrowthViewportFit');
                const plot=f.find('Plot_3').getComponent('CampGardenPlotView'),lock=plot.stages[0].getChildByName('Lock'),price=plot.stages[0].getChildByName('OpenPrice'),center=node=>{const t=node.getComponent(f.cc.UITransform);return t.convertToWorldSpaceAR(new f.cc.Vec3((.5-t.anchorX)*t.width,(.5-t.anchorY)*t.height)).x;};
                return { title: rect('CampGoalTitle'), note: rect('CampGoalNote'), progress: rect('CampGoalProgress'), progressBar: rect('ProgressBar'), progressCaption: rect('ProgressCaption'), goal: rect('CampGoal'), primary: rect('CampPrimary'), hero: rect('CampWorldViewport'), garden: rect('CampGarden'), field: rect('FieldViewport'), firstPlot: rect('Plot_0'), footer: rect('HomeFooter'), fox: rect('CampFox'), titleFont: f.get('CampHomeView').title.fontSize, stockFont: f.get('CampGardenView').stock.fontSize, headerFont:f.get('CampHomeView').header.title.fontSize,priceCenters:{lock:center(lock),plate:center(price),value:center(price.getChildByName('PriceValue'))},fit: { gap: fit.bottomGap, footerHeight: fit.footer.getComponent(f.cc.UITransform).height, footerBottom: fit.footer.getComponent(f.cc.Widget).bottom, viewportBottom: fit.viewport.getComponent(f.cc.Widget).bottom } };
            });
            assert.ok(result.title.yMin >= result.note.yMax - 1, 'goal title must not overlap its note');
            assert.ok(!result.note.visible || !result.progress.visible, 'The compact wish card shows its note or progress in the same row.');
            assert.ok(result.title.yMin >= result.progress.yMax - 1, 'goal title must remain above the progress');
            assert.ok(result.primary.xMin >= result.title.xMax, 'primary action must remain outside the goal text');
            assert.ok(result.garden.yMax <= result.hero.yMin + 1, 'garden must remain separate from the courtyard: ' + JSON.stringify({ garden: result.garden, hero: result.hero, fit: result.fit }));
            assert.ok(result.footer.yMin >= result.hero.yMin - 1 && result.footer.yMax <= result.hero.yMax + 1, 'side facilities must remain inside the courtyard: '+JSON.stringify({size,capsule,footer:result.footer,hero:result.hero}));
            assert.ok(result.footer.xMin >= result.fox.xMax - 1, 'side facilities must leave the fox unobstructed');
            assert.ok(result.firstPlot.yMin >= result.field.yMin - 1 && result.firstPlot.yMax <= result.field.yMax + 1, 'the first playable plot must be fully visible');
            assert.equal(result.titleFont, authoredFonts.title + 1); assert.equal(result.stockFont, authoredFonts.stock + 1);
            assert.equal(result.headerFont,authoredFonts.header+2);
            assert.ok(Math.abs(result.priceCenters.lock-result.priceCenters.plate)<1&&Math.abs(result.priceCenters.plate-result.priceCenters.value)<1,'Lock, paper and price remain centered: '+JSON.stringify(result.priceCenters));
            assert.ok(Math.abs(result.progressBar.xMin-result.progressCaption.xMin)<1&&Math.abs(result.progressBar.xMax-result.progressCaption.xMax)<1,'Wish progress text and track use the same native bounds.');
            assert.equal(await page.evaluate(key => f.cc.sys.localStorage.getItem(key), LOCAL_PLAY_SAVE_KEY), raw, 'viewing and resizing must not write player progress');
            layouts.push({ ...size, capsule, ...result });
            await page.screenshot({ path: `${output}/camp-${size.width}x${size.height}${capsule ? '-wechat' : ''}.png` });
        }
        assert.deepEqual(errors, []);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(authoredFonts => {
            globalThis.wx = undefined; f.cc.sys.getSafeAreaRect = f.safeArea; f.get('CampHomeView').title.fontSize = authoredFonts.title; f.get('CampGardenView').stock.fontSize = authoredFonts.stock; f.get('CampHomeView').header.title.fontSize=authoredFonts.header;
            f.h().editorView.fit(); f.h().editorView.flush();
        }, authoredFonts);
        await page.waitForTimeout(200); await page.screenshot({ path: `${output}/preview.png` });
        const navigationUuid = JSON.parse(fs.readFileSync('assets/bundles/growth-ui/prefabs/CampUI.prefab.meta')).uuid;
        const expectedNavigation = await page.evaluate(uuid => {
            const prefab = f.cc.assetManager.assets.get(uuid);
            if (!prefab?.data) throw Error('公共导航源 Prefab 未载入');
            const entry = f.nodes(prefab.data).find(node => node.name === 'Nav_camp'), caption = entry.getChildByName('Caption').getComponent(f.cc.Label), style = entry.getComponent('GrowthSelectionStyle'), icon = entry.getChildByName('Icon');
            caption.fontSize += 3; style.selectedInk = new f.cc.Color(103, 64, 30); icon.setPosition(icon.position.x + 3, icon.position.y + 2, icon.position.z);
            prefab.compileCreateFunction();
            return { font: caption.fontSize, color: { r: style.selectedInk.r, g: style.selectedInk.g, b: style.selectedInk.b }, icon: { x: icon.position.x, y: icon.position.y } };
        }, navigationUuid);
        await page.evaluate(() => f.h().act('page', 'services'));
        await page.waitForFunction(() => f.cc.director.getScene()?.name === 'CampServices' && f.h()?.ready && !f.h().busy);
        await page.evaluate(() => f.h().act('back'));
        await page.waitForFunction(() => f.h()?.ready && !f.h().busy && !f.h().loadingPageArt);
        const actualNavigation = await page.evaluate(() => {
            for (let i = 0; i < 3; i++) { f.h().render(); f.h().editorView.flush(); }
            const entry = f.h().editorView.pageNavigation.getChildByName('Nav_camp'), caption = entry.getChildByName('Caption').getComponent(f.cc.Label), icon = entry.getChildByName('Icon');
            return { font: caption.fontSize, color: { r: caption.color.r, g: caption.color.g, b: caption.color.b }, icon: { x: icon.position.x, y: icon.position.y } };
        });
        assert.deepEqual(actualNavigation, expectedNavigation, 'source prefab edits must survive navigation, selection state and repeated rendering');
        assert.equal(await page.evaluate(key => f.cc.sys.localStorage.getItem(key), LOCAL_PLAY_SAVE_KEY), raw);
        assert.deepEqual(errors, []);
        fs.writeFileSync(`${output}/report.json`, JSON.stringify({ status: 'passed', export: process.env.COCOS_WECHAT_EXPORT, realWechatDeviceVerified: false, layouts, authoredStylesRetained: true, sourcePrefabOverridesRetained: true, playerSaveUnchanged: true, errors }, null, 2) + '\n');
        console.log('营地布局验收通过：三种手机尺寸、微信胶囊安全区、任务与进度无重叠、首块花田完整可见、作者字体与存档保留。');
    } catch (error) {
        await page.screenshot({ path: `${output}/failure.png` }).catch(() => {}); throw error;
    } finally { await session.close(); await host?.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
