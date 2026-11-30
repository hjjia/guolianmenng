const {ROUTES}=require('../../temp/gameplay-tests/gameplay/platform/gameapi/endpoints.js');
const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const editorPreview = process.env.COCOS_EDITOR_PREVIEW === '1';
const runtimeModule = editorPreview ? require('node:url').pathToFileURL(require('node:path').resolve('assets/scripts/ui/gameplay/GameAccountRuntime.ts')).href : 'chunks:///_virtual/GameAccountRuntime.ts';
const url = process.env.COCOS_GAMEPLAY_URL || (editorPreview ? 'http://localhost:7456/' : 'http://127.0.0.1:8779/');
const api = process.env.LOCAL_API_URL || 'http://127.0.0.1:8080';
const output = process.env.LOCAL_PREVIEW_OUTPUT || 'output/local-api-preview/browser/';
function stableProfile(raw) {
    const p=JSON.parse(raw);
    return {wallet:p.wallet,inventory:p.inventory,levels:p.levels,materials:p.materials,equipment:p.equipment,
        run:p.activeRun&&{id:p.activeRun.context.runId,syncId:p.activeRun.context.syncId,level:p.activeRun.context.levelId,board:p.activeRun.board}};
}
(async () => {
    fs.mkdirSync(output, { recursive: true });
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: editorPreview ? { width: 1100, height: 1700 } : { width: 390, height: 844 }, hasTouch: true }), errors = [], calls = [];
    await useLaunchConfiguration(page,{account:{enabled:false},developmentAccount:{enabled:true,environment:'development',baseUrl:api,gameCode:'guolianmeng',identity:process.env.LOCAL_API_IDENTITY||'developer'},showAccountEntry:false});
    page.setDefaultTimeout(45000); page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (request.url().startsWith(api)) calls.push({ method: request.method(), path: new URL(request.url()).pathname }); });
    async function init(waitForSync=true) {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.evaluate(async ({ runtimeModule, editorPreview }) => { const cc = await System.import('cc'), runtime = editorPreview ? await System.import(runtimeModule) : System.get(runtimeModule); window.f = { cc, runtime, scene: () => cc.director.getScene(), launch: () => cc.director.getScene()?.getComponentInChildren('LaunchScreen'), dialog: () => cc.director.getScene()?.getComponentInChildren('GameAccountDialog') }; }, { runtimeModule, editorPreview });
        await page.waitForFunction(() => f.launch()?.ready);
        if(waitForSync)await page.evaluate(()=>f.runtime.authenticateGameAccount());
    }
    async function tap(name) {
        const point = await page.evaluate(name => {
            const walk = node => node.name === name && node.activeInHierarchy ? node : node.children.map(walk).find(Boolean);
            const node = walk(f.scene()); if (!node) throw Error('Missing active node: ' + name);
            const p = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), rect = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: rect.x + p.x / size.width * rect.width, y: rect.y + (1 - p.y / size.height) * rect.height };
        }, name); await page.touchscreen.tap(point.x, point.y);
    }
    try {
        const manifest = await (await page.request.post(api + ROUTES.developmentLogin, { data: { game_code: 'guolianmeng' } })).json(); assert.equal(manifest.data.mode, 'development');
        await init(); assert.equal(await page.evaluate(() => typeof window.wx), 'undefined');
        await tap('StartAdventure');
        await page.waitForFunction(() => f.scene()?.name === 'AtlasMapV4' && f.scene().getComponentInChildren('MapPageController')?.ready);
        const identity = await page.evaluate(() => {
            const account = f.runtime.gameAccount();
            return { mode: account.mode, current: account.client.current(), authenticated: account.client.hasCredentials() };
        });
        assert.equal(identity.mode, 'development'); assert.equal(identity.authenticated, true); assert.equal(identity.current.player.game_id, manifest.data.gameId);
        assert.ok(calls.some(call => call.method === 'POST' && call.path.endsWith('/auth/login')));
        assert.ok(calls.some(call => call.method === 'GET' && call.path.endsWith('/display-profile')));
        assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('guolianmeng.local.play.v1')).wallet));
        await page.evaluate(() => f.scene().getComponentInChildren('MapHeaderView').profileButton.node.emit(f.cc.Button.EventType.CLICK));
        await page.waitForFunction(() => !!f.scene().getComponentInChildren('GameAccountEntry')); await page.waitForTimeout(400);
        await tap('AccountProfileEntry'); await page.waitForFunction(() => f.dialog()?.titleLabel.string==='开发者账号');
        assert.equal(await page.evaluate(() => f.dialog().titleLabel.string), '开发者账号');
        assert.equal(await page.evaluate(() => f.dialog().authorizeButton.node.active), false);
        assert.equal(await page.evaluate(() => f.dialog().privacyButton.node.active), false);
        assert.equal(await page.evaluate(() => f.dialog().continueLabel.string), '继续游戏');
        await page.screenshot({ path: output + 'local-account.png' }); await tap('ContinueLocal');
        await page.evaluate(async () => {const app=f.scene().getComponentInChildren('MapPageController').app;await app.transact(()=>app.start('fruit.intro.001'));});
        await page.evaluate(()=>f.runtime.authenticateGameAccount());
        const archive = await page.evaluate(() => localStorage.getItem('guolianmeng.local.play.v1'));
        await init(); await tap('StartAdventure');
        await page.waitForFunction(() => f.scene()?.name === 'AtlasMapV4' && f.scene().getComponentInChildren('MapPageController')?.ready);
        assert.equal(await page.evaluate(() => f.runtime.gameAccount().client.current().player.id), identity.current.player.id);
        assert.deepEqual(stableProfile(await page.evaluate(() => localStorage.getItem('guolianmeng.local.play.v1'))), stableProfile(archive));
        await page.route(api + '/**', route => route.abort()); await init(false); await tap('StartAdventure');
        await page.waitForFunction(() => f.scene()?.name === 'AtlasMapV4');
        assert.equal(await page.evaluate(()=>!!f.dialog()),false);
        assert.deepEqual(stableProfile(await page.evaluate(() => localStorage.getItem('guolianmeng.local.play.v1'))), stableProfile(archive));
        assert.deepEqual(errors, []);
        fs.writeFileSync(output + 'report.json', JSON.stringify({ status: 'passed', realLocalAPI: true, mockedWechat: false, realCreatorPreview: editorPreview, developmentEnvironment: true, calls, errors }, null, 2) + '\n');
        console.log('浏览器通过真实本地 API 完成登录、资料读取、重入及断网回退');
    } catch (error) { await page.screenshot({ path: output + 'failure.png' }).catch(() => {}); console.error(errors); throw error; }
    finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
