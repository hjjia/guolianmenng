const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const out = process.env.SAFE_AREA_OUTPUT || 'temp/gameplay-checks/safe-area/';
const hubs = ['Shop', 'Camp', 'Backpack'];

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], cases = [];
    page.setDefaultTimeout(60000); page.on('pageerror', error => errors.push(error.stack || error.message));
    const settle = () => page.waitForTimeout(400);
    const tap = async getter => {
        const point = await page.evaluate(source => {
            const node = eval('(' + source + ')')(), box = node.getComponent(f.cc.UITransform);
            const center = new f.cc.Vec3((.5 - box.anchorX) * box.width, (.5 - box.anchorY) * box.height);
            const position = box.convertToWorldSpaceAR(center);
            const rect = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: rect.x + position.x / size.width * rect.width, y: rect.y + (1 - position.y / size.height) * rect.height };
        }, getter.toString());
        await page.touchscreen.tap(point.x, point.y);
    };
    try {
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.f = { cc, scene: () => cc.director.getScene(), component: name => cc.director.getScene()?.getComponentInChildren(name) };
            f.insets = { top: 47, bottom: 34, capsule: 76 };
            cc.sys.getSafeAreaRect = () => {
                const size = cc.view.getVisibleSize(), ratio = size.height / innerHeight;
                return new cc.Rect(0, f.insets.bottom * ratio, size.width, size.height - (f.insets.top + f.insets.bottom) * ratio);
            };
            window.wx = { getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight }),
                getMenuButtonBoundingClientRect: () => ({ bottom: f.insets.capsule, height: f.insets.capsule ? 32 : 0 }) };
            f.bounds = node => {
                const box = node.getComponent(cc.UITransform), lo = box.convertToWorldSpaceAR(new cc.Vec3(-box.width * box.anchorX, -box.height * box.anchorY)), hi = box.convertToWorldSpaceAR(new cc.Vec3(box.width * (1 - box.anchorX), box.height * (1 - box.anchorY)));
                return { name: node.name, left: lo.x, right: hi.x, bottom: lo.y, top: hi.y };
            };
        });
        await page.waitForFunction(() => f.component('LaunchScreen')?.ready);
        await page.evaluate(() => { f.nav = System.get('chunks:///_virtual/SceneNavigation.ts'); });
        for (const scene of [...hubs, 'Launch', 'AtlasMap', 'GardenMap', 'Battle']) {
            const hub = hubs.includes(scene);
            await page.evaluate(async scene => {
                if (scene === 'GardenMap') f.nav.selectGardenMap('chapter.fruit.intro');
                if (f.scene().name !== scene) await f.nav.loadAdventureScene(scene);
            }, scene);
            await page.waitForFunction(scene => {
                if (scene === 'Launch') return f.component('LaunchScreen')?.ready;
                if (scene === 'AtlasMap') return f.component('MapPageController')?.ready;
                if (scene === 'GardenMap') return !!f.component('GardenMapController')?.model && !f.component('GardenMapController').busy;
                if (['Shop', 'Camp', 'Backpack'].includes(scene)) return f.component(scene + 'Controller')?.ready;
                return !!f.component('GameplayScreen')?.controller.board && !f.component('GameplayScreen').controller.busy;
            }, scene);
            if (scene === 'Battle') {
                await settle();
                const dialog = () => page.evaluate(() => f.component('GameplayScreen').controller.dialogs.kind);
                if (await dialog() === 'guide') {
                    await tap(() => f.component('GameplayScreen').controller.dialogs.actionNode('DialogClose'));
                    await settle();
                }
                if (await dialog() === 'intro') await tap(() => f.component('GameplayScreen').controller.dialogs.actionNode('StartLevel'));
                await page.waitForFunction(() => f.component('GameplayScreen').controller.dialogs.kind === 'none');
            }
            const raw = await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
            for (const scenario of [
                { name: 'iphone', width: 390, height: 844, top: 47, bottom: 34, capsule: 76 },
                { name: 'short-phone', width: 375, height: 667, top: 20, bottom: 0, capsule: 60 },
                { name: 'tablet', width: 768, height: 1024, top: 0, bottom: 0, capsule: 0 },
                { name: 'iphone-return', width: 390, height: 844, top: 47, bottom: 34, capsule: 76 },
            ]) {
                await page.evaluate(scenario => { f.insets = scenario; }, scenario);
                await page.setViewportSize({ width: scenario.width, height: scenario.height });
                await settle();
                await page.evaluate(() => { f.cc.view.emit('canvas-resize'); f.cc.game.emit(f.cc.Game.EVENT_SHOW); });
                await settle();
                const geometry = await page.evaluate(({ scene, hub }) => {
                    const size = f.cc.view.getVisibleSize(), ratio = size.height / innerHeight;
                    const modalSafe = { left: 0, right: size.width, top: size.height - Math.max(f.insets.top, f.insets.capsule ? f.insets.capsule + 2 : 0) * ratio, bottom: f.insets.bottom * ratio };
                    const safe = scene === 'Launch' || hub ? modalSafe : { left: 0, right: size.width, top: size.height - f.insets.top * ratio, bottom: Math.min(f.insets.bottom, 12) * ratio };
                    const capsule = f.insets.capsule ? { left: (innerWidth - 98) * ratio, right: (innerWidth - 10) * ratio, bottom: size.height - f.insets.capsule * ratio, top: size.height - (f.insets.capsule - 32) * ratio } : null;
                    const capsuleControls = [], avoidCapsule = node => { if (node?.activeInHierarchy) capsuleControls.push(f.bounds(node)); };
                    const controls = [], add = node => { if (node?.activeInHierarchy) controls.push(f.bounds(node)); };
                    let background = null, board = null, backdropSlot = null;
                    if (scene === 'Launch') {
                        const c = f.component('LaunchScreen'); [c.logo, c.startButton.node, c.accountButton.node, c.notice.node].forEach(add); background = f.bounds(c.background.node);
                    } else if (scene === 'AtlasMap' || scene === 'GardenMap') {
                        const c = f.component(scene === 'AtlasMap' ? 'MapPageController' : 'GardenMapController'), side = f.component('MapFeaturesController').side;
                        [c.header.profileButton.node, c.header.settingsButton.node, c.header.coinsLabel.node, c.footer.button.node, side.shopButton.node, side.campButton.node, side.staminaButton.node].forEach(add);
                        [c.header.settingsButton.node.getChildByName('Gear'), c.header.coinIcon.node, c.header.coinsLabel.node].forEach(avoidCapsule);
                        for (const button of [side.shopButton, side.campButton, side.backpackButton]) for (const child of button.node.children) if (child.name.endsWith('Caption')) add(child);
                        if (scene === 'AtlasMap') { add(c.atlas.title.node); add(c.atlas.locateButton.node); background = f.bounds(c.atlas.scroll.node); }
                        else { add(c.navigation.titleLabel.node); add(c.navigation.worldButton.node); background = f.bounds(c.mapView.currentContent.parent); }
                    } else if (hub) {
                        const c = f.component(scene + 'Controller'), header = c.bindings.find(c.root, 'Header');
                        for (const name of ['Return', 'Stamina', 'WalletFace', 'BackpackShortcut', 'TitlePlaque']) {
                            const node = c.bindings.find(header, name);
                            add(node); avoidCapsule(node);
                        }
                        for (const nav of ['ShopNavigation', 'GlobalNavigation']) add(c.root.getChildByPath('Screen/' + nav));
                        const backdrop = c.bindings.find(c.root, 'GardenBackdrop');
                        backdropSlot = f.bounds(backdrop);
                        background = f.bounds(backdrop.getComponent('GrowthImageSlot').artwork.node);
                    } else {
                        const c = f.component('GameplayScreen').controller, hud = c.hud;
                        [hud.header, hud.objectives, hud.boosters].forEach(add); background = f.bounds(hud.background.node); board = f.bounds(c.board.root);
                        avoidCapsule(hud.header.getChildByPath('PauseButton/SettingsGear'));
                        const frame = f.bounds(hud.frame), tray = f.bounds(hud.boosters);
                        board.space = { top: frame.bottom - 24, bottom: tray.top + 24 };
                    }
                    return { size: { width: size.width, height: size.height }, safe, modalSafe, capsule, capsuleControls, controls, background, board, backdropSlot };
                }, { scene, hub });
                for (const box of geometry.controls) {
                    assert.ok(box.left >= geometry.safe.left - 1 && box.right <= geometry.safe.right + 1 && box.top <= geometry.safe.top + 1 && box.bottom >= geometry.safe.bottom - 1, `${scene}/${scenario.name} unsafe control: ${JSON.stringify({ box, safe: geometry.safe })}`);
                }
                if (geometry.capsule) for (const box of geometry.capsuleControls) {
                    const capsule = geometry.capsule;
                    assert.ok(box.right <= capsule.left || box.left >= capsule.right || box.top <= capsule.bottom || box.bottom >= capsule.top, `${scene}/${scenario.name}: ${box.name} overlaps the WeChat capsule`);
                }
                const bg = geometry.background;
                assert.ok(bg.left <= 1 && bg.right >= geometry.size.width - 1 && bg.bottom <= 1 && bg.top >= geometry.size.height - 1, `${scene}: background must cover the screen`);
                if (geometry.board) assert.ok(geometry.board.top <= geometry.board.space.top + 1 && geometry.board.bottom >= geometry.board.space.bottom - 1, 'board must fit between header and tools');
                if (geometry.backdropSlot) {
                    const slot = geometry.backdropSlot;
                    assert.ok(Math.abs(slot.left) < 1 && Math.abs(slot.right - geometry.size.width) < 1
                        && Math.abs(slot.bottom) < 1 && Math.abs(slot.top - geometry.size.height) < 1,
                        `${scene}/${scenario.name}: backdrop must be anchored to the full canvas, got ${JSON.stringify(slot)}`);
                }
                assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), raw, 'layout changes must preserve the exact archive');
                await page.screenshot({ path: out + scene + '-' + scenario.name + '.png' });
                if (scenario.name === 'iphone' && ['AtlasMap', 'GardenMap', 'Battle'].includes(scene)) {
                    await page.evaluate(() => { f.owner = f.component('MapPageController') || f.component('GardenMapController') || f.component('GameplayScreen').controller; });
                    await tap(() => f.owner.header?.settingsButton.node || f.owner.hud.header.getChildByName('PauseButton'));
                    await page.waitForFunction(() => f.owner.dialogs?.kind === 'pause'); await settle();
                    const panel = await page.evaluate(() => f.bounds(f.owner.dialogs.panel));
                    assert.ok(panel.top <= geometry.modalSafe.top + 1 && panel.bottom >= geometry.modalSafe.bottom - 1, 'settings modal must fit the safe area');
                    await tap(() => f.owner.dialogs.current.frame.closeRoot);
                    await page.waitForFunction(() => f.owner.dialogs.kind === 'none');
                    assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), raw);
                    if (scene !== 'Battle') {
                        await tap(() => f.component('MapFeaturesController').side.staminaButton.node);
                        await page.waitForFunction(() => f.owner.dialogs?.kind === 'stamina' && !f.owner.busy);
                        await settle();
                        const stamina = await page.evaluate(() => f.bounds(f.owner.dialogs.panel));
                        assert.ok(stamina.top <= geometry.modalSafe.top + 1 && stamina.bottom >= geometry.modalSafe.bottom - 1, 'stamina modal must retain full safe-area clearance');
                        await tap(() => f.owner.dialogs.current.frame.closeRoot);
                        await page.waitForFunction(() => f.owner.dialogs.kind === 'none');
                        assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), raw);
                    }
                }
                if (scenario.name === 'iphone' && hub) {
                    await page.evaluate(scene => { f.owner = f.component(scene + 'Controller'); }, scene);
                    await tap(() => f.owner.bindings.find(f.owner.root, 'Stamina'));
                    await page.waitForFunction(() => f.owner.modal?.activeInHierarchy);
                    await settle();
                    const { dim, panel } = await page.evaluate(() => ({
                        dim: f.bounds(f.owner.modal.getChildByName('Dim')),
                        panel: f.bounds(f.owner.modal.getChildByName('ModalPanel')),
                    }));
                    assert.ok(dim.left <= 1 && dim.bottom <= 1 && dim.right >= geometry.size.width - 1 && dim.top >= geometry.size.height - 1,
                        `${scene}: modal dim must extend over the backdrop`);
                    assert.ok(panel.top <= geometry.modalSafe.top + 1 && panel.bottom >= geometry.modalSafe.bottom - 1,
                        `${scene}: modal panel must stay inside the safe area`);
                    await tap(() => f.owner.bindings.find(f.owner.modal, 'CloseModal'));
                    await page.waitForFunction(() => !f.owner.modal);
                    assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), raw);
                }
                cases.push({ scene, scenario: scenario.name, ...geometry });
            }
        }
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + 'report.json', JSON.stringify({ status: 'passed', cases, errors }, null, 2) + '\n');
        console.log(`Safe areas passed for ${cases.length} scene/viewport combinations, with exact archive preservation`);
    } catch (error) { await page.screenshot({ path: out + 'failure.png' }).catch(() => {}); console.error(errors); throw error; }
    finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
