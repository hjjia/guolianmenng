const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture, tap } = require('./browser-helpers.cjs');
const { SHOP_OFFERS } = require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const { planFruitConnection } = require('../../tools/lib/fruit-planning-player.cjs');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';
const directory = 'temp/gameplay-checks/fruit-v10/browser/'; fs.mkdirSync(directory, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const context = await session.browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await context.newPage(), errors = [], cases = [];
    page.setDefaultTimeout(60000); page.on('pageerror', error => errors.push(error.message));
    const begin = async () => {
        await page.evaluate(async () => { window.f = { cc: await System.import('cc'),
            b: () => f.cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller }; });
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => !!f.b()?.board && !f.b().busy);
        if (await page.evaluate(() => f.b().dialogs.kind === 'intro')) {
            const point = await page.evaluate(() => {
                const node = f.b().dialogs.actionNode('StartLevel'), world = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3());
                const canvas = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
                return { x: canvas.left + world.x / size.width * canvas.width, y: canvas.top + (1 - world.y / size.height) * canvas.height };
            });
            await page.touchscreen.tap(point.x, point.y); await page.waitForFunction(() => !f.b().busy && f.b().dialogs.kind === 'none');
        }
    };
    const inspect = () => page.evaluate(() => {
        const controller = f.b(), board = controller.app.snapshot().activeRun.board;
        const goals = controller.hud.root.getChildByPath('GoalCard/GoalItems');
        const header = controller.hud.root.getChildByPath('GoalCard/BridgeDevice/MechanicGuide');
        const card = controller.hud.root.getChildByName('GoalCard').getComponent(f.cc.UITransform).getBoundingBoxToWorld();
        return { board, definition: controller.level.board, recipe: controller.level.fruit.recipe,
            goals: goals.children.filter(node => node.activeInHierarchy).map(node => node.name),
            fits: goals.children.filter(node => node.activeInHierarchy).every(node => {
                const bounds = node.getComponent(f.cc.UITransform).getBoundingBoxToWorld(), parent = goals.getComponent(f.cc.UITransform).getBoundingBoxToWorld();
                return bounds.xMin >= parent.xMin - 1 && bounds.xMax <= parent.xMax + 1;
            }), headerFits: header.children.filter(node => node.activeInHierarchy).every(node => {
                const bounds = node.getComponent(f.cc.UITransform).getBoundingBoxToWorld();
                return bounds.xMin >= card.xMin - 1 && bounds.xMax <= card.xMax + 1 && bounds.yMin >= card.yMin - 1 && bounds.yMax <= card.yMax + 1;
            }), bridgeText: header.getChildByName('CombinedBridgeProgress')?.getComponent(f.cc.Label)?.string,
            raw: f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1'), production: f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1') };
    });
    try {
        for (const name of ['triple', 'triple-ice', 'triple-growth', 'triple-bridge-growth']) {
            await page.goto(url + '?orchardTest=' + name, { waitUntil: 'networkidle' }); await begin();
            const before = await inspect(); assert.equal(before.recipe.version, 10); assert.deepEqual(before.board.objectives, []);
            assert.equal(before.goals.length, 3); assert.ok(before.fits && before.headerFits);
            if (before.board.bridgeRequired && before.board.mechanic) assert.match(before.bridgeText, /连桥/);
            for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 768, height: 1024 }]) {
                await page.setViewportSize(viewport); await page.waitForTimeout(150);
                const view = await inspect(); assert.ok(view.fits && view.headerFits); await page.screenshot({ path: directory + name + '-' + viewport.width + '.png' });
            }
            await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(150);
            const planned = planFruitConnection(before.board, before.definition); await gesture(page, planned.path);
            await page.waitForFunction(() => !f.b().busy && f.b().app.snapshot().activeRun.board.turn === 1);
            const after = await inspect(); assert.equal(after.production, before.production);
            if (after.board.bridgeRequired && after.board.mechanic) assert.ok(after.bridgeText.includes(`${after.board.bridge.energy}/${after.board.bridge.threshold}`));
            await page.reload({ waitUntil: 'networkidle' }); await begin();
            const restored = await inspect(); assert.deepEqual(restored.board, after.board); assert.equal(restored.raw, after.raw);
            cases.push({ name, goals: before.goals, kinds: before.board.kinds.length, steps: before.board.steps, restored: true });
        }
        await page.evaluate(() => {
            const profile=f.b().app.snapshot();profile.inventory.hint=0;profile.wallet.coins=500;
            for (const n of [1,2,3]) profile.levels['fruit.intro.00'+n] = {clears:1,bestScore:400,bestStars:2};
            f.cc.sys.localStorage.setItem('guolianmeng.playtest.v1',JSON.stringify(profile));f.b().refreshView();
        });
        const beforePurchase=await inspect();
        await tap(page,'SwapTool');await page.waitForFunction(()=>f.b().dialogs.kind==='shop');
        await page.waitForTimeout(350);
        await page.screenshot({path:directory+'battle-glove-shop.png'});
        const singlePrice=SHOP_OFFERS.find(offer=>offer.id==='hint.single').coins;
        assert.ok((await page.evaluate(()=>f.b().dialogs.content.find('SinglePurchase').getComponentInChildren(f.cc.Label).string)).includes(String(singlePrice)));
        await tap(page,'BuySingleHint');await page.waitForFunction(()=>f.b().dialogs.kind==='none');
        const bought=await page.evaluate(()=>f.b().app.snapshot());
        assert.equal(bought.wallet.coins,500-singlePrice);assert.equal(bought.inventory.hint,1);
        assert.deepEqual(bought.activeRun.board,beforePurchase.board);
        assert.deepEqual(errors, []);
        fs.writeFileSync(directory + 'report.json', JSON.stringify({ status: 'passed', cases, viewports: 3, battleSingleHint:true, errors }, null, 2) + '\n');
        console.log('Four triple combinations, three visible goals, combined bridge/plant progress, touch input, reload and three viewports passed.');
    } catch (error) {
        console.error('Browser state', await page.evaluate(() => ({ scene: f?.cc.director.getScene()?.name,
            status: f?.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.status?.string,
            launchBusy: f?.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.busy,
            battleBusy: f?.b()?.busy, keys: Object.keys(localStorage) })).catch(() => null), errors);
        await page.screenshot({ path: directory + 'failure.png' }).catch(() => {}); throw error;
    }
    finally { await session.close(); }
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
