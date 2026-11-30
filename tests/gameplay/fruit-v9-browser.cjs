const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture } = require('./browser-helpers.cjs');
const output = 'temp/gameplay-checks/fruit-v9/browser/'; fs.mkdirSync(output, { recursive: true });
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    let page;
    const errors = [], migratedGardens = [];
    const install = () => page.evaluate(async () => {
        const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(),
            b: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller };
    });
    const begin = async () => {
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => !!f.b()?.board && !f.b().busy);
        if (await page.evaluate(() => f.b().dialogs.kind === 'intro')) {
            const point = await page.evaluate(() => {
                const node = f.b().dialogs.actionNode('StartLevel'), position = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3());
                const bounds = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
                return { x: bounds.x + position.x / size.width * bounds.width, y: bounds.y + (1 - position.y / size.height) * bounds.height };
            });
            await page.touchscreen.tap(point.x, point.y);
            await page.waitForFunction(() => !f.b().busy && f.b().dialogs.kind === 'none');
        }
    };
    const inspect = () => page.evaluate(() => {
        const controller = f.b(), profile = controller.app.snapshot(), board = profile.activeRun.board;
        return { board, palette: controller.level.piecePalette, profile,
            frames: Object.values(controller.theme.pieces).map(piece => piece.normal.uuid),
            matching: board.cells.filter(cell => cell.piece).every(cell => controller.board.nodes.get(cell.id)?.getChildByName('PieceVisual')
                ?.getComponent(f.cc.Sprite)?.spriteFrame?.uuid === controller.theme.pieces[cell.piece.kind].normal.uuid),
            raw: f.cc.sys.localStorage.getItem('guolianmeng.playtest.v1'), production: f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1') };
    });
    try {
        for (const garden of ['forest', 'ocean']) {
            const context = await session.browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
            page = await context.newPage(); page.setDefaultTimeout(60000);
            page.on('pageerror', error => errors.push(error.stack || error.message));
            await page.goto(url + '?gardenTest=' + garden, { waitUntil: 'networkidle' }); await install(); await begin();
            const previous = await inspect(); assert.equal(previous.profile.fruitCampaign, undefined);
            await page.goto(url + '?orchardTest=seven', { waitUntil: 'networkidle' }); await install(); await begin();
            const migrated = await inspect(); assert.equal(migrated.board.kinds.length, 7);
            assert.deepEqual(migrated.profile.wallet, previous.profile.wallet);
            assert.deepEqual(migrated.profile.inventory, previous.profile.inventory);
            assert.equal(migrated.production, previous.production); migratedGardens.push(garden);
            if (garden === 'forest') await context.close();
        }
        const opening = await inspect(); assert.equal(opening.board.kinds.length, 7); assert.equal(new Set(opening.frames).size, 7); assert.ok(opening.matching);
        const cache = await page.evaluate(async () => {
            const controller = f.b(), palette = controller.level.piecePalette, first = await controller.assets.theme('fruit', palette);
            const different = await controller.assets.theme('fruit', { ...palette, blue: 'watermelon' });
            return { different: first.pieces.blue.normal.uuid !== different.pieces.blue.normal.uuid,
                stable: first.pieces.red.normal.uuid === different.pieces.red.normal.uuid };
        });
        assert.ok(cache.different && cache.stable);
        for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 768, height: 1024 }]) {
            await page.setViewportSize(viewport); await page.waitForTimeout(150);
            assert.ok((await inspect()).matching); await page.screenshot({ path: output + `seven-${viewport.width}.png` });
        }
        await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(150);
        const path = await page.evaluate(() => f.b().app.hint()); await gesture(page, path);
        await page.waitForFunction(() => !f.b().busy && f.b().app.snapshot().activeRun.board.turn === 1);
        const after = await inspect(); assert.ok(after.matching); assert.equal(after.production, opening.production);
        await page.reload({ waitUntil: 'networkidle' }); await install(); await begin();
        const restored = await inspect(); assert.deepEqual(restored.board, after.board); assert.deepEqual(restored.palette, after.palette);
        assert.equal(restored.raw, after.raw); assert.ok(restored.matching);
        await page.goto(url + '?orchardTest=normal', { waitUntil: 'networkidle' }); await install(); await begin();
        const plant = await inspect(); assert.equal(plant.board.kinds.length, 6); assert.equal(plant.board.mechanic.feeding, 'per-move');
        assert.ok(plant.matching); assert.equal(plant.production, opening.production); assert.deepEqual(errors, []);
        fs.writeFileSync(output + 'report.json', JSON.stringify({ status: 'passed', sevenUniqueFrames: true, paletteCache: cache,
            migratedGardens, realGesture: true, exactReload: true, plantFeeding: true, productionIsolation: true, viewports: 3, errors }, null, 2) + '\n');
        console.log('Forest/ocean archive migration, seven-fruit art, palette cache, touch input, reload, plant mode and isolated archive passed.');
    } catch (error) {
        await page?.screenshot({ path: output + 'failure.png' }).catch(() => {}); throw error;
    } finally { await session.close(); }
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
