const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { planFruitConnection } = require('../../tools/lib/fruit-planning-player.cjs');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8779/', api = process.env.LOCAL_API_URL;
const output = 'output/offline-sync/browser/';
(async () => {
    fs.mkdirSync(output, { recursive: true });
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], calls = [], warnings = [];
    page.on('console', message => { if (message.type() === 'warning' || message.type() === 'error') warnings.push(message.text()); });
    page.setDefaultTimeout(45000); page.on('pageerror', error => errors.push(error.message));
    let offline = true, drop = false;
    await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: true, environment: 'development', baseUrl: api, gameCode: 'guolianmeng', identity: 'cloudtest' }, showAccountEntry: false });
    await page.route(api + '/**', async route => {
        const body = route.request().postDataJSON();
        const noBoards = value => { if(value&&typeof value==='object')for(const[key,child]of Object.entries(value)){assert.ok(!['board','cells','activeRun','initialBoard','suspendedRuns'].includes(key),'uploaded board field '+key);noBoards(child);} };
        if(body)noBoards(body);
        calls.push({ path: new URL(route.request().url()).pathname, method: route.request().method() });
        if (offline) return route.abort();
        if (drop && route.request().url().endsWith('/state/commands')) { drop = false; await route.fetch(); return route.abort(); }
        await route.continue();
    });
    async function init() {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'), runtime = System.get('chunks:///_virtual/GameAccountRuntime.ts');
            window.f = { cc, runtime, scene: () => cc.director.getScene(), launch: () => cc.director.getScene()?.getComponentInChildren('LaunchScreen'),
                battle: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
                app: () => cc.director.getScene()?.getComponentInChildren('MapPageController')?.app || cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller.app };
        });
        await page.waitForFunction(() => f.launch()?.ready);
    }
    async function tap(name) {
        const point = await page.evaluate(name => {
            const walk = node => node.name === name && node.activeInHierarchy ? node : node.children.map(walk).find(Boolean), node = walk(f.scene());
            if (!node) throw Error('missing active button: ' + name);
            const p = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), rect = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: rect.x + p.x / size.width * rect.width, y: rect.y + (1 - p.y / size.height) * rect.height };
        }, name); await page.touchscreen.tap(point.x, point.y);
    }
    async function enter() {
        await tap('StartAdventure'); await page.waitForFunction(() => f.scene()?.getComponentInChildren('MapPageController')?.ready);
        assert.equal(await page.evaluate(() => !!f.scene().getComponentInChildren('GameAccountDialog')), false);
    }
    async function battle() {
        await tap(await page.evaluate(() => f.scene().getComponentInChildren('MapContinueView').button.node.name));
        await page.waitForFunction(() => f.scene()?.name === 'Battle' && f.battle()?.app && !f.battle().busy);
    }
    async function synced() {
        await page.evaluate(() => f.runtime.requestGameSync(true));
        await page.waitForFunction(() => f.runtime.gameSyncStatus().state === 'ready' && !f.runtime.gameSyncStatus().pending);
    }
    try {
        await init(); await enter(); await battle();
        const started = await page.evaluate(() => f.app().snapshot().activeRun.context.syncId); assert.ok(started);
        await page.evaluate(async () => { const app = f.app(); await app.transact(() => app.submit(app.hint())); await app.transact(() => app.useHint()); });
        const board = await page.evaluate(() => JSON.stringify(f.app().snapshot().activeRun.board));
        assert.equal(await page.evaluate(() => f.app().snapshot().inventory.hint), 2);
        assert.ok(await page.evaluate(() => f.runtime.gameSyncStatus().pending >= 2));
        await page.screenshot({ path: output + 'offline-battle.png' });
        offline = false; await synced();
        assert.equal(await page.evaluate(() => JSON.stringify(f.app().snapshot().activeRun.board)), board, 'background restoration must not replace the live board');
        assert.equal(await page.evaluate(() => f.runtime.gameAccount().client.hasCredentials()), true);

        drop = true; await page.evaluate(async () => { const app = f.app(); await app.transact(() => app.useHint()); f.runtime.requestGameSync(true); });
        await page.waitForFunction(() => f.runtime.gameSyncStatus().state === 'offline');
        const afterLost = await page.evaluate(() => ({ board: f.app().snapshot().activeRun.board, hints: f.app().snapshot().inventory.hint }));
        assert.equal(afterLost.hints, 1);
        await init(); await synced(); await enter(); await battle();
        assert.equal(await page.evaluate(() => f.app().snapshot().inventory.hint), 1);
        assert.deepEqual(await page.evaluate(() => f.app().snapshot().activeRun.board), afterLost.board);
        for (let index = 0; index < 100; index++) {
            const frame = await page.evaluate(() => { const app = f.app(), p = app.snapshot(); return { result: app.settlement(), finish: app.canFinishExploration(), board: p.activeRun.board, definition: app.level(p.activeRun.context.levelId).board }; });
            if (frame.result) break;
            const path = planFruitConnection(frame.board, frame.definition)?.path;
            await page.evaluate(async ({ path, finish }) => { const app = f.app(); await app.transact(() => finish ? app.finishExploration() : app.submit(path || app.hint())); }, { path, finish: frame.finish });
        }
        assert.equal(await page.evaluate(() => f.app().settlement()?.outcome), 'won'); await synced();
        const confirmed = await page.evaluate(() => { const p = f.app().snapshot(); return { wallet: p.wallet, inventory: p.inventory, levels: p.levels }; });
        await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
        await init(); await synced(); await enter();
        assert.deepEqual(await page.evaluate(() => { const p = f.app().snapshot(); return { wallet: p.wallet, inventory: p.inventory, levels: p.levels }; }), confirmed);
        await page.screenshot({ path: output + 'restored-map.png' });
        await battle();
        assert.equal(await page.evaluate(()=>f.app().snapshot().activeRun.context.levelId),'fruit.intro.002');
        const nextBoard=await page.evaluate(()=>f.app().snapshot().activeRun.board);
        await synced();
        await page.evaluate(()=>f.battle().returnToMap(null)); await page.waitForFunction(()=>f.scene()?.getComponentInChildren('MapPageController')?.ready);
        await battle();assert.deepEqual(await page.evaluate(()=>f.app().snapshot().activeRun.board),nextBoard);
        assert.deepEqual(errors, []);
        fs.writeFileSync(output + 'report.json', JSON.stringify({ status: 'passed', realGoAPI: true, coldStartOffline: true, noLaunchDialog: true, offlineStartAndHint: true,
            backgroundRecoveryPreservesBoard: true, lostResponseAndRestart: true, realLevelCompleted: true, restoreAfterStorageClear: true, restoredMapContinue:true, resumeKeepsBoard:true, calls, errors }, null, 2) + '\n');
        console.log('浏览器离线启动、直接闯关、断网用道具、后台补交、丢响应重启及云端恢复通过。');
    } catch (error) {
        await page.screenshot({ path: output + 'failure.png' }).catch(() => {});
        console.error({ errors, sync: await page.evaluate(() => f.runtime.gameSyncStatus()).catch(() => null), calls: calls.slice(-15), warnings: warnings.slice(-8),
            diagnostic: await page.evaluate(() => ({scene:f.scene()?.name,busy:f.scene()?.getComponentInChildren('MapPageController')?.busy,
                pending:f.app()?.snapshot().pendingBattle,active:f.app()?.snapshot().activeRun?.context,
                commands:Object.entries(localStorage).filter(([k])=>k.startsWith('gameapi.outbox.v2:')).map(([k,v])=>JSON.parse(v).entries?.map(e=>e.command.name))})).catch(()=>null) }); throw error;
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
