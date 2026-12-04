// Run against Creator preview, or set BATTLE_PREVIEW_URL to the built game.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { inspect, ready, tap, gesture } = require('./browser-helpers.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const output = path.resolve(process.env.BATTLE_BOOSTER_OUTPUT || 'temp/gameplay-checks/battle-boosters');
fs.mkdirSync(output, { recursive: true });

(async () => {
    const browser = await chromium.launch({ headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, hasTouch: true });
    const errors = [], checks = [];
    page.on('pageerror', error => errors.push(error.message));
    const state = () => page.evaluate(() => {
        const s = cc.director.getScene().getComponentInChildren('GameplayScreen').controller;
        const tray = s.hud.root.getChildByName('BoosterTray'), hammer = tray.getChildByName('HammerTool');
        const icon = hammer.getChildByName('ToolIcon'), glow = hammer.getChildByName('SelectionGlow');
        return { armed: s.armedHammer, boardArmed: s.board.hammerMode,
            cancelVisible: !!s.hud.root.getChildByName('CancelHammer')?.activeInHierarchy,
            glow: glow.activeInHierarchy, opacity: glow.getComponent(cc.UIOpacity).opacity,
            position: { x: icon.position.x, y: icon.position.y }, scale: icon.scale.x, angle: icon.angle,
            badges: tray.children.filter(tool=>tool.getChildByName('StockBadge')).map(tool => { const badge = tool.getChildByName('StockBadge');
                return { name: tool.name, background: !!badge.getComponent(cc.Graphics),
                    count: badge.getComponentInChildren(cc.Label).string,
                    outline: !!badge.getComponentInChildren(cc.LabelOutline) }; }) };
    });
    const footerShot = async name => {
        const box = await page.locator('#GameCanvas').boundingBox();
        await page.screenshot({ path: path.join(output, name + '.png'),
            clip: { x: box.x, y: box.y + box.height * .84, width: box.width, height: box.height * .16 } });
    };
    try {
        await page.goto(process.env.BATTLE_PREVIEW_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => window.cc = await System.import('cc'));
        await page.waitForFunction(() => !!cc.director.getScene(), null, { timeout: 30000 });
        await page.evaluate(async () => {
            if (cc.director.getScene().name !== 'Battle')
                await new Promise((resolve, reject) => cc.director.loadScene('Battle', error => error ? reject(error) : resolve()));
        });
        const entered = await ready(page);
        if (entered.dialog === 'intro') await tap(page, 'StartLevel');
        await ready(page, 'none');
        const baseline = await state(), profile = (await inspect(page)).profile;
        assert(baseline.badges.every(badge => badge.background && badge.outline));
        assert.deepEqual(baseline.badges.map(badge => badge.count), ['1', '3', '3']);
        assert.equal(baseline.cancelVisible, false);
        await footerShot('badges'); checks.push('all three quantities have a background and readable outline');

        await tap(page, 'HammerTool'); await page.waitForTimeout(300);
        const selected = await state();
        assert.equal(selected.armed, true); assert.equal(selected.boardArmed, true);
        assert.equal(selected.glow, true); assert.equal(selected.cancelVisible, false);
        assert(selected.position.y > baseline.position.y + 4); assert(selected.scale > baseline.scale);
        assert.deepEqual((await inspect(page)).profile, profile);
        await footerShot('hammer-selected'); await page.waitForTimeout(350);
        const animated = await state();
        assert(Math.abs(animated.angle - selected.angle) > .5, JSON.stringify({selected, animated}));
        assert(Math.abs(animated.opacity - selected.opacity) > 5, JSON.stringify({selected, animated}));
        await tap(page, 'HammerTool');
        const cancelled = await state();
        assert.equal(cancelled.armed, false); assert.equal(cancelled.boardArmed, false); assert.equal(cancelled.glow, false);
        assert.deepEqual(cancelled.position, baseline.position); assert.equal(cancelled.scale, baseline.scale);
        assert.deepEqual((await inspect(page)).profile, profile);
        await page.waitForTimeout(800);
        const settled = await state(); assert.deepEqual(settled.position, baseline.position); assert.equal(settled.angle, baseline.angle);
        checks.push('hammer breathes and sways; a second tap cancels without spending inventory or moves and stops its animation');

        for (let index = 0; index < 6; index++) await tap(page, 'HammerTool');
        assert.equal((await state()).glow, false); assert.deepEqual((await inspect(page)).profile, profile);
        await tap(page, 'HammerTool'); await tap(page, 'PauseButton'); await ready(page, 'pause');
        assert.equal((await state()).armed, false); assert.equal((await state()).cancelVisible, false);
        await tap(page, 'ResumeGame'); await ready(page, 'none');
        assert.equal(await page.evaluate(() => cc.director.getScene().getComponentInChildren('GameplayScreen')
            .controller.hud.root.getChildByPath('BoosterTray/SwapTool').activeInHierarchy), false);
        checks.push('rapid toggles and pause clear the hammer, and the glove waits for three main clears');

        await tap(page, 'HammerTool'); await tap(page, 'ShuffleTool'); await ready(page, 'none');
        assert.equal((await state()).armed, false); assert.equal((await state()).glow, false);
        assert.equal((await inspect(page)).profile.inventory.hammer, 3);
        assert.equal((await inspect(page)).profile.inventory.shuffle, 2);
        await tap(page, 'HammerTool');
        const beforeHammer = (await inspect(page)).profile;
        const target = beforeHammer.activeRun.board.cells.find(cell => cell.active && cell.piece.kind !== 'red').id;
        await gesture(page, [target], true);
        assert.equal((await inspect(page)).profile.inventory.hammer, 3); assert.equal((await state()).armed, true);
        await gesture(page, [target]); await ready(page, 'none');
        const used = (await inspect(page)).profile;
        assert.equal(used.inventory.hammer, 2); assert.equal(used.activeRun.boostersUsed.hammer, 1);
        assert.equal(used.activeRun.board.steps, beforeHammer.activeRun.board.steps);
        assert.equal((await state()).armed, false); assert.equal((await state()).glow, false);
        assert.equal((await state()).cancelVisible, false);
        assert.deepEqual((await state()).position, baseline.position);
        checks.push('shuffle cancels selection; cancelled board touch spends nothing; a confirmed hammer hit spends exactly one and resets feedback');

        const prefabBindings = await page.evaluate(async () => {
            const prefab = await new Promise((resolve, reject) => cc.assetManager.getBundle('gameplay-ui').load('layouts/BattleHUD', cc.Prefab, (error, value) => error ? reject(error) : resolve(value)));
            const root = cc.instantiate(prefab), tray = root.getChildByName('BoosterTray');
            const views = tray.children.filter(node=>node.name.endsWith('Tool')).map(node => { const view = node.getComponent('BattleBoosterView');
                return { name: node.name, bound: !!(view?.icon && view.badgeRoot && view.stockLabel && view.selectionGlow) }; });
            root.destroy(); return views;
        });
        assert(prefabBindings.every(view => view.bound));
        checks.push('the prefab contains all three view bindings; no manual scene bindings or bitmap dependencies are needed');
        assert.deepEqual(errors, []);
        const report = { status: 'passed', checks, baseline, selected, cancelled, prefabBindings, errors };
        fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify({ status: report.status, checks, errors }));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
