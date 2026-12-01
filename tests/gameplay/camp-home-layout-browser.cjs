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
    const profile = new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot();
    profile.wallet.coins = 580;
    profile.levels['fruit.intro.001'] = { clears: 1, bestScore: 1000, bestStars: 2 };
    profile.campHome = { version: 1, revision: 1, baselineClears: 1, invited: true, houseLevel: 0 };
    return JSON.stringify(profile);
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
            window.f = { cc, get: name => cc.director.getScene()?.getComponentInChildren(name), nodes: node => [node, ...node.children.flatMap(child => f.nodes(child))] };
            f.h = () => f.get('CampController'); f.find = name => f.nodes(cc.director.getScene()).find(node => node.name === name && node.activeInHierarchy);
        });
        await page.waitForFunction(() => f.get('LaunchScreen')?.ready);
        await page.evaluate(({ raw, key }) => { f.cc.sys.localStorage.setItem(key, raw); f.get('LaunchScreen').begin(); }, { raw, key: LOCAL_PLAY_SAVE_KEY });
        await page.waitForFunction(() => f.get('MapFeaturesController')?.side && !f.get('MapFeaturesController').busy);
        await page.evaluate(() => f.get('MapFeaturesController').open('camp'));
        await page.waitForFunction(() => f.h()?.ready && !f.h().busy && !f.h().loadingPageArt);
        await page.evaluate(() => { f.get('CampHomeView').title.fontSize += 1; f.get('CampGardenView').stock.fontSize += 1; });
        for (const capsule of [false, true]) for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
            await page.setViewportSize(size);
            await page.evaluate(capsule => {
                globalThis.wx = capsule ? { getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight }), getMenuButtonBoundingClientRect: () => ({ bottom: 76, height: 32 }) } : undefined;
                f.h().editorView.fit(); for (let i = 0; i < 3; i++) { f.h().render(); f.h().editorView.flush(); }
            }, capsule);
            await page.waitForTimeout(250);
            const result = await page.evaluate(() => {
                const rect = name => { const b = f.find(name).getComponent(f.cc.UITransform).getBoundingBoxToWorld(); return { xMin: b.xMin, xMax: b.xMax, yMin: b.yMin, yMax: b.yMax, width: b.width, height: b.height }; };
                return { title: rect('CampGoalTitle'), note: rect('CampGoalNote'), progress: rect('CampGoalProgress'), goal: rect('CampGoal'), primary: rect('CampPrimary'), hero: rect('CampWorldViewport'), garden: rect('CampGarden'), field: rect('FieldViewport'), firstPlot: rect('Plot_0'), footer: rect('HomeFooter'), titleFont: f.get('CampHomeView').title.fontSize, stockFont: f.get('CampGardenView').stock.fontSize };
            });
            assert.ok(result.title.yMin >= result.note.yMax - 1, 'goal title must not overlap its note');
            assert.ok(result.note.yMin >= result.progress.yMax - 1, 'goal note must not overlap the progress');
            assert.ok(result.primary.xMin >= result.title.xMax, 'primary action must remain outside the goal text');
            assert.ok(result.garden.yMax + 1 <= result.hero.yMin, 'garden must remain separate from the courtyard');
            assert.ok(result.garden.yMin >= result.footer.yMax + 1, 'garden actions must remain above facilities');
            assert.ok(result.firstPlot.yMin >= result.field.yMin - 1 && result.firstPlot.yMax <= result.field.yMax + 1, 'the first playable plot must be fully visible');
            assert.equal(result.titleFont, 32); assert.equal(result.stockFont, 27);
            assert.equal(await page.evaluate(key => f.cc.sys.localStorage.getItem(key), LOCAL_PLAY_SAVE_KEY), raw, 'viewing and resizing must not write player progress');
            layouts.push({ ...size, capsule, ...result });
            await page.screenshot({ path: `${output}/camp-${size.width}x${size.height}${capsule ? '-wechat' : ''}.png` });
        }
        assert.deepEqual(errors, []);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => {
            globalThis.wx = undefined; f.get('CampHomeView').title.fontSize = 31; f.get('CampGardenView').stock.fontSize = 26;
            f.h().editorView.fit(); f.h().editorView.flush();
        });
        await page.waitForTimeout(200); await page.screenshot({ path: `${output}/preview.png` });
        fs.writeFileSync(`${output}/report.json`, JSON.stringify({ status: 'passed', export: process.env.COCOS_WECHAT_EXPORT, realWechatDeviceVerified: false, layouts, authoredStylesRetained: true, playerSaveUnchanged: true, errors }, null, 2) + '\n');
        console.log('营地布局验收通过：三种手机尺寸、微信胶囊安全区、任务与进度无重叠、首块花田完整可见、作者字体与存档保留。');
    } catch (error) {
        await page.screenshot({ path: `${output}/failure.png` }).catch(() => {}); throw error;
    } finally { await session.close(); await host?.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
