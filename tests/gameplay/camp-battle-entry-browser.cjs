/** Exercise the fox's authored primary button against exported WeChat business code/assets. */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { wechatWebHost } = require('./helpers/wechat-web-host.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const directory = process.env.COCOS_WECHAT_EXPORT || 'build/local-wechatgame-official-protected/wechatgame';
const out = process.env.CAMP_ENTRY_OUTPUT || 'output/camp-battle-entry-fix-2026-11-26/protected';
fs.mkdirSync(out, { recursive: true });
function fixture(mode) {
    const values = new Map(), disk = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
    let app = new LocalPlaySession(disk, LOCAL_CAMPAIGN), p = app.snapshot();
    p.wallet.coins = 12135;
    for (let n = 1; n <= (mode === 'no-stamina' ? 10 : 1); n++)
        p.levels['fruit.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 1000, bestStars: 2 };
    if (mode === 'forest') {
        p.character.experience = 200000;
        for (let n = 1; n <= 2; n++) p.levels['pet.intro.00' + n] = { clears: 1, bestScore: 1000, bestStars: 2 };
    }
    p.campHome = { version: 1, revision: 1, baselineClears: Object.keys(p.levels).length, invited: true, houseLevel: 0 };
    p.materials = { fruitDew: 0 };
    if (mode === 'no-stamina') {
        const now = Date.now(); p.stamina = { version: 1, lives: 0, lastAt: now, recoveryAt: now };
    }
    disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); app = new LocalPlaySession(disk, LOCAL_CAMPAIGN);
    if (mode === 'resume') { app.start('fruit.intro.002'); app.submit(app.hint()); }
    return JSON.stringify(app.snapshot());
}
(async () => {
    const host = await wechatWebHost(directory), session = await managedBrowser({ headless: true,
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const errors = [], checks = [], expectedFailures = []; let page;
    try {
        for (const mode of ['locked-collection', 'resume', 'forest', 'resource-retry', 'write-retry', 'no-stamina']) {
            const context = await session.browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true });
            page = await context.newPage(); page.setDefaultTimeout(40000);
            await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:false},showAccountEntry:false});
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => {
                const text = message.text();
                if (/TypeError|ReferenceError|SyntaxError/.test(text)) errors.push(text);
                if (message.type() === 'warning' && text.includes('[GrowthHub]')) {
                    if (mode.endsWith('retry') || mode === 'no-stamina') expectedFailures.push({ mode, text });
                    else errors.push(text);
                }
            });
            await page.goto(host.url, { waitUntil: 'networkidle' });
            await page.evaluate(async () => {
                const cc = await System.import('cc'), get = name => cc.director.getScene()?.getComponentInChildren(name);
                window.f = { cc, get, launch: () => get('LaunchScreen'), features: () => get('MapFeaturesController'),
                    h: () => get('CampController') || get('ShopController'), battle: () => get('GameplayScreen')?.controller,
                    raw: () => cc.sys.localStorage.getItem('guolianmeng.local.play.v1') };
            });
            await page.waitForFunction(() => f.launch()?.ready);
            const raw = fixture(mode);
            await page.evaluate(raw => {
                f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', raw);
                const key = 'guolianmeng.ui.preferences.v1', preferences = JSON.parse(f.cc.sys.localStorage.getItem(key) || '{}');
                preferences.worldExperienceInviteSeen = true;
                preferences.worldExperienceVisits = ['world.pet', 'world.ocean'];
                f.cc.sys.localStorage.setItem(key, JSON.stringify(preferences));
            }, raw);
            await page.evaluate(() => f.launch().begin());
            await page.waitForFunction(() => f.features()?.side && !f.features().busy);
            await page.evaluate(() => f.features().open('camp'));
            const campReady = () => page.waitForFunction(() => f.h()?.ready && !f.h().busy && !f.h().loadingPageArt);
            await campReady();
            // A footer trip through the shop carries the browsed world back into the camp context.
            await page.evaluate(() => f.h().act('page', 'collection'));
            await page.waitForFunction(() => f.h()?.ready && f.h().state.page === 'collection');
            await page.evaluate(() => f.h().act('world', 'world.ocean')); await campReady();
            await page.evaluate(() => f.h().act('nav', 'supply'));
            await page.waitForFunction(() => f.get('ShopController')?.ready); await campReady();
            await page.evaluate(() => f.h().act('nav', 'camp'));
            await page.waitForFunction(() => f.h()?.ready && f.h().state.page === 'camp'); await campReady();
            assert.equal(await page.evaluate(() => f.h().state.world), 'world.ocean');
            assert.equal(await page.evaluate(() => f.h().app.canEnter('ocean.intro.001')), mode === 'forest');
            const before = await page.evaluate(() => f.raw()); assert.equal(before, raw);
            if (mode === 'resource-retry') await page.evaluate(() => {
                const nav = System.get('chunks:///_virtual/SceneNavigation.ts'), original = nav.adventureAssets.loadCommon;
                let fail = true; nav.adventureAssets.loadCommon = function (...args) {
                    if (fail) { fail = false; return Promise.reject(Error('expected battle resource failure')); }
                    return original.apply(this, args);
                };
            });
            if (mode === 'write-retry') await page.evaluate(() => {
                const disk = Object.getPrototypeOf(f.cc.sys.localStorage), original = disk.setItem;
                f.restoreWrite = () => { disk.setItem = original; };
                disk.setItem = function (key, value) {
                    if (key === 'guolianmeng.local.play.v1') throw Error('expected archive write failure');
                    return original.call(this, key, value);
                };
            });
            const clickPrimary = () => page.evaluate(() => {
                const home = f.h().root.getComponentInChildren('CampHomeView'), button = home.controls[home.controlKeys.indexOf('primary')];
                if (!button.interactable || !button.node.activeInHierarchy) throw Error('The fox action is not available.');
                button.node.emit(f.cc.Button.EventType.CLICK);
            });
            await clickPrimary();
            if (mode.endsWith('retry')) {
                await page.waitForFunction(() => !f.h()?.busy && !!f.h()?.toastNode);
                const text = await page.evaluate(() => f.h().toastNode.getComponentInChildren(f.cc.Label).string);
                assert.equal(text, '关卡暂未进入，请重试。'); assert.equal(await page.evaluate(() => f.raw()), before);
                await page.screenshot({ path: path.join(out, mode + '-failure.png') });
                if (mode === 'write-retry') await page.evaluate(() => f.restoreWrite());
                await clickPrimary();
            }
            if (mode === 'no-stamina') {
                await page.waitForFunction(() => !!f.h()?.modal?.getComponentsInChildren(f.cc.Label).some(label => label.string.includes('体力不足')));
                assert.equal(await page.evaluate(() => f.cc.director.getScene().name), 'Camp');
                assert.equal(await page.evaluate(() => f.raw()), before);
                checks.push({ mode, staminaDialogVisible: true, archiveUnchanged: true });
            } else {
                await page.waitForFunction(() => f.cc.director.getScene()?.name === 'Battle' && !!f.battle()?.board?.root.activeInHierarchy);
                const after = JSON.parse(await page.evaluate(() => f.raw())), prior = JSON.parse(before);
                assert.equal(after.activeRun.context.levelId, mode === 'forest' ? 'pet.intro.003' : 'fruit.intro.002');
                for (const key of ['wallet', 'levels', 'inventory', 'materials', 'campHome']) assert.deepEqual(after[key], prior[key], key);
                if (mode === 'resume') assert.deepEqual(after.activeRun, prior.activeRun, 'The exact unfinished board/attempt must resume.');
                checks.push({ mode, enteredLevel: after.activeRun.context.levelId, permanentAssetsUnchanged: true });
            }
            await page.screenshot({ path: path.join(out, mode + '.png') }); await context.close();
        }
        assert.deepEqual(errors, []);
        const report = { status: 'passed', export: path.resolve(directory), es5: process.env.WECHAT_HUB_ES5 === '1',
            scope: 'Exported WeChat game code/assets in Cocos WebGL1 with synthetic archives and injected failures; not a native WeChat device.', checks, expectedFailures, errors };
        fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
        for (const file of ['failure.json', 'failure.png']) fs.rmSync(path.join(out, file), { force: true });
        console.log(JSON.stringify({ status: 'passed', checks: checks.length, errors }));
    } catch (error) {
        await page?.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
        fs.writeFileSync(path.join(out, 'failure.json'), JSON.stringify({ message: error.message, errors, expectedFailures }, null, 2) + '\n'); throw error;
    } finally { await session.close(); await host.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
