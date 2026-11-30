const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';
const out = 'temp/gameplay-checks/stamina-empty/'; fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], cases = [];
    const passed = label => { cases.push(label); console.log(label); };
    page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.stack || e.message));
    if (process.env.COCOS_WECHAT_CODE) await page.route('**/assets/main/index.js', route => route.fulfill({
        path: process.env.COCOS_WECHAT_CODE, contentType: 'application/javascript',
    }));
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Ignored attempt to cancel')
        || m.type() === 'warning' && m.text().startsWith('internal error:')) errors.push(m.text()); });
    const ready = (scene, kind) => page.waitForFunction(({ scene, kind }) => {
        if (f.scene()?.name !== scene) return false;
        const c = scene === 'Battle' ? f.b() : scene === 'GardenMap' ? f.g() : f.m();
        const loaded = scene === 'Battle' ? c?.board : scene === 'GardenMap' ? c?.model : c?.ready;
        return loaded && !c.busy && (kind === undefined || (c.dialogs?.kind || 'none') === kind)
            && (!c.dialogs?.panel || Math.abs(c.dialogs.panel.scale.x - 1) < .003);
    }, { scene, kind });
    const raw = () => page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
    const tap = async name => {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const p = await page.evaluate(name => {
            const c = f.b() || f.g() || f.m(), walk = n => {
                if (!n.activeInHierarchy) return null; if (n.name === name) return n;
                for (const child of n.children) { const found = walk(child); if (found) return found; } return null;
            };
            const n = c.dialogs.actionNode(name) || walk(f.scene()); if (!n?.activeInHierarchy) throw Error('Missing visible action ' + name);
            const at = n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), r = document.querySelector('canvas').getBoundingClientRect(), s = f.cc.view.getVisibleSize();
            return { x: r.x + at.x / s.width * r.width, y: r.y + (1 - at.y / s.height) * r.height };
        }, name); await page.touchscreen.tap(p.x, p.y);
    };
    const setup = async ({ lost = true, lives = 1, clears = 8 } = {}) => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(),
                b: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
                g: () => cc.director.getScene()?.getComponentInChildren('GardenMapController'),
                m: () => cc.director.getScene()?.getComponentInChildren('MapPageController') };
        }); await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(({ lost, lives, clears }) => {
            const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = System.get('chunks:///_virtual/LocalPlaySession.ts');
            const { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
            const old = new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN); old.resetProgress(); const p = old.snapshot(), now = Date.now();
            for (let n = 1; n <= clears; n++) p.levels['fruit.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
            p.character.experience = clears * 30; p.fruitCampaign = { version: 1, learned: clears ? 1 : 0, recipes: {} };
            p.stamina = { version: 1, lives: lives || 1, recoveryAt: now, lastAt: now };
            // A fixed real board loses under the legal short-connection policy below.
            // Reset preserves attempt IDs; later cases must not accidentally pick a winning seed.
            if(lost)p.nextRunSequence=3;
            f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
            const app = new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN), id = 'fruit.intro.' + String(clears + 1).padStart(3, '0'); app.start(id);
            if (lost) {
                let turns = 0;
                while (app.snapshot().activeRun.board.status === 'ready') {
                    if (turns++ >= 30) throw Error('Loss fixture exceeded its legal move budget');
                    const b = app.snapshot().activeRun.board, goals = new Set(b.objectives.map(g => g.kind));
                    const { areAdjacent } = System.get('chunks:///_virtual/BoardTopology.ts');
                    const cells = b.cells.filter(c => c.piece && !c.piece.effect && !goals.has(c.piece.kind)); let path;
                    for (const a of cells) { for (const z of cells) {
                        if (z === a || z.piece.kind !== a.piece.kind || !areAdjacent(b, a.id, z.id)) continue;
                        const y = cells.find(y => y !== a && y !== z && y.piece.kind === a.piece.kind && areAdjacent(b, z.id, y.id));
                        if (y) { path = [a.id, z.id, y.id]; break; }
                    } if (path) break; }
                    app.submit(path || app.hint().slice(0, 3));
                }
                if (app.snapshot().activeRun.board.status !== 'lost') throw Error('Expected a genuine legal defeat'); app.finalizeLoss();
            } else if (!lives) {
                const saved = app.snapshot(); saved.stamina.lives = 0; f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(saved));
            }
            // Deliberately omit the old map-origin marker: the warning must still return to the level map.
            f.cc.sys.localStorage.removeItem('guolianmeng.garden.map.battle.v1');
            const prefs = JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1') || '{}');
            prefs.location = 'game'; prefs.introRunId = ''; prefs.guideSeen = true; f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify(prefs));
        }, { lost, lives, clears });
        await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin()); await ready('Battle', lost ? 'result' : 'intro');
    };
    const installAd = (result = 'completed', defer = false) => page.evaluate(({ result, defer }) => {
        window.energyAd = { result, defer, calls: 0, available: true, failSave: false };
        System.get('chunks:///_virtual/PlatformAds.ts').installRewardedAdProvider({ platform: 'test', available: () => energyAd.available,
            show: async () => {
                energyAd.calls++;
                if (energyAd.failSave) {
                    const c = f.b() || f.g() || f.m(); energyAd.app = c.app; energyAd.storage = c.app.repository.storage;
                    c.app.repository.storage = { getItem: k => energyAd.storage.getItem(k), setItem: () => { throw Error('expected reward-save failure'); } };
                    energyAd.available = false;
                }
                return energyAd.defer ? new Promise(resolve => energyAd.finish = resolve) : energyAd.result;
            } });
    }, { result, defer });
    const receipt = scene => page.waitForFunction(scene => {
        const c = scene === 'Battle' ? f.b() : scene === 'GardenMap' ? f.g() : f.m();
        return c?.dialogs?.kind === 'stamina' && c.dialogs.current?.frame.titleLabel.string === '体力已恢复' && !c.busy;
    }, scene);
    try {
        await setup(); const exhausted = await raw();
        // Cold-template failure must still provide an actionable modal, with no resource-dependent dead end.
        await page.evaluate(() => { const a = f.b().assets; f.editorUI = a.editorUI; a.editorUI = function(scope, names) {
            return names?.includes('Restore') ? Promise.reject(Error('expected notice-template failure')) : f.editorUI.call(this, scope, names);
        }; });
        await tap('RetryLevel'); await ready('Battle', 'stamina');
        assert.equal(await page.evaluate(() => !!f.b().dialogs.current), false); assert.equal(await raw(), exhausted);
        await page.screenshot({ path: out + 'fallback.png' }); await tap('StaminaReturnMap'); await ready('GardenMap', 'none');
        assert.equal(await page.evaluate(() => f.g().gardenId), 'chapter.fruit.intro'); assert.equal(await raw(), exhausted);
        await page.evaluate(() => { const a = System.get('chunks:///_virtual/SceneNavigation.ts').adventureAssets; a.editorUI = f.editorUI; });
        passed('zero-life retry has a usable fallback and returns to the current garden without an origin marker');

        // Starting from the level map must also show clear feedback, without creating a new run.
        await page.evaluate(() => f.g().continueAdventure()); await ready('GardenMap', 'stamina');
        assert.equal(await page.evaluate(() => f.g().dialogs.current.frame.titleLabel.string), '体力不足');
        assert.match(await page.evaluate(() => f.g().dialogs.content.find('SwitchNote').getComponent(f.cc.Label).string), /看完广告/);
        assert.equal(await raw(), exhausted);
        await page.screenshot({ path: out + 'level-map-notice.png' }); await tap('DialogClose'); await ready('GardenMap', 'none');
        assert.equal(await raw(), exhausted); passed('level-map start shows a notice, and dismissing it stays on the map');

        await page.evaluate(() => f.g().returnToMap()); await ready('AtlasMap', 'none');
        await page.evaluate(() => f.m().continueAdventure()); await ready('AtlasMap', 'stamina');
        await tap('StaminaReturnMap'); await ready('GardenMap', 'none'); assert.equal(await raw(), exhausted);
        passed('world-map start returns to the attempted garden after the notice');

        await setup(); await page.evaluate(() => f.b().showIntro()); await ready('Battle', 'intro');
        const stale = await raw(); await tap('StartLevel'); await ready('Battle', 'stamina');
        assert.equal(await raw(), stale); await tap('DialogClose'); await ready('GardenMap', 'none');
        passed('a stale start dialog cannot reopen an exhausted, settled run');

        await setup({ lost: false }); await tap('StartLevel'); await ready('Battle', 'none');
        await page.evaluate(async () => { const c = f.b(); c.app.submit(c.app.hint().slice(0, 3)); await c.start(); c.confirmRestart(); });
        await ready('Battle', 'restart'); const before = JSON.parse(await raw());
        await tap('ConfirmRestart'); await ready('Battle', 'stamina'); const after = JSON.parse(await raw());
        assert.equal(after.stamina.lives, 0); assert.equal(after.activeRun.lossFinalized, true);
        assert.equal(after.activeRun.context.runId, before.activeRun.context.runId); assert.equal(after.nextRunSequence, before.nextRunSequence);
        assert.deepEqual(after.wallet, before.wallet); assert.deepEqual(after.inventory, before.inventory);
        for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 768, height: 1024 }]) {
            await page.setViewportSize(size); await page.waitForTimeout(250);
            const bounds = await page.evaluate(() => { const c = f.b(), p = c.dialogs.panel, t = p.getComponent(f.cc.UITransform), at = t.convertToWorldSpaceAR(new f.cc.Vec3());
                return { left: at.x - t.width * p.worldScale.x / 2, right: at.x + t.width * p.worldScale.x / 2,
                    bottom: at.y - t.height * p.worldScale.y / 2, top: at.y + t.height * p.worldScale.y / 2, screen: f.cc.view.getVisibleSize() }; });
            assert.ok(bounds.left >= 0 && bounds.right <= bounds.screen.width && bounds.bottom >= 0 && bounds.top <= bounds.screen.height);
            await page.screenshot({ path: out + `notice-${size.width}.png` });
        }
        await page.setViewportSize({ width: 390, height: 844 }); await tap('StaminaReturnMap'); await ready('GardenMap', 'none');
        assert.equal(JSON.parse(await raw()).stamina.lives, 0); passed('abandoning with one life charges once, shows the notice and fits phone/tablet layouts');

        // Zero lives must not block an already resumable board or the existing beginner exemption.
        for (const clears of [8, 0]) {
            await setup({ lost: false, lives: 0, clears }); const saved = await raw();
            await tap('StartLevel'); await ready('Battle', 'none'); assert.equal(await raw(), saved);
            assert.equal(await page.evaluate(() => f.b().app.snapshot().activeRun.board.status), 'ready');
        }
        passed('existing resumable boards and protected beginner runs remain playable with zero lives');

        await setup(); await installAd('completed', true); const beforeAd = JSON.parse(await raw());
        await tap('RetryLevel'); await ready('Battle', 'stamina'); await tap('StaminaWatchAd');
        assert.equal(await page.evaluate(() => energyAd.calls), 1);
        await tap('DialogClose'); assert.equal(await page.evaluate(() => f.scene().name), 'Battle');
        await page.evaluate(() => f.b().dialogs.actionNode('StaminaWatchAd').emit(f.cc.Button.EventType.CLICK));
        assert.equal(await page.evaluate(() => energyAd.calls), 1);
        await page.evaluate(() => energyAd.finish('completed')); await receipt('Battle');
        const earned = JSON.parse(await raw());
        assert.equal(earned.stamina.lives, 1); assert.equal(earned.adRewards.staminaClaims, 1);
        assert.equal(earned.activeRun.context.runId, beforeAd.activeRun.context.runId); assert.equal(earned.nextRunSequence, beforeAd.nextRunSequence);
        assert.deepEqual(earned.wallet, beforeAd.wallet); assert.deepEqual(earned.inventory, beforeAd.inventory);
        await page.screenshot({ path: out + 'battle-energy-restored.png' });
        await tap('StaminaContinueGame'); await ready('Battle', 'none');
        assert.equal(await page.evaluate(() => f.b().level.id), 'fruit.intro.009');
        assert.equal(JSON.parse(await raw()).nextRunSequence, beforeAd.nextRunSequence + 1);
        passed('battle refill grants once, blocks repeat actions and waits for Continue game before retrying the same level');

        await setup(); await installAd(); await page.evaluate(() => f.b().returnToLevelMap()); await ready('GardenMap', 'none');
        await page.evaluate(() => f.g().mapView.focus(7));
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const point = await page.evaluate(() => {
            const n = f.g().mapView.levelAnchor(7), at = n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), r = document.querySelector('canvas').getBoundingClientRect(), s = f.cc.view.getVisibleSize();
            return { x: r.x + at.x / s.width * r.width, y: r.y + (1 - at.y / s.height) * r.height };
        });
        await page.touchscreen.tap(point.x, point.y); await ready('GardenMap', 'stamina');
        for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 768, height: 1024 }]) {
            await page.setViewportSize(size); await page.waitForTimeout(200); await page.screenshot({ path: out + `ad-offer-${size.width}.png` });
        }
        await page.setViewportSize({ width: 390, height: 844 }); await tap('StaminaWatchAd'); await receipt('GardenMap');
        await page.screenshot({ path: out + 'level-map-energy-restored.png' }); await tap('StaminaContinueGame'); await ready('Battle', 'none');
        assert.equal(await page.evaluate(() => f.b().level.id), 'fruit.intro.007');
        assert.equal(await page.evaluate(() => energyAd.calls), 1);
        passed('a past level point keeps its exact target through ad refill and the success receipt');

        await setup(); await installAd(); await page.evaluate(() => f.b().returnToLevelMap()); await ready('GardenMap', 'none');
        await page.evaluate(() => f.g().continueAdventure()); await ready('GardenMap', 'stamina');
        await tap('StaminaWatchAd'); await receipt('GardenMap'); await tap('StaminaContinueGame'); await ready('Battle', 'none');
        assert.equal(await page.evaluate(() => f.b().level.id), 'fruit.intro.009');
        passed('the level-map start button offers an ad and resumes its original level after acknowledgment');

        await setup(); await installAd('cancelled'); await tap('RetryLevel'); await ready('Battle', 'stamina');
        await tap('StaminaWatchAd'); await page.waitForFunction(() => f.b()?.dialogs.current?.body && /完整观看/.test(f.b().dialogs.content.find('SwitchNote').getComponent(f.cc.Label).string));
        assert.equal(JSON.parse(await raw()).stamina.lives, 0); assert.equal(JSON.parse(await raw()).adRewards.staminaClaims, 0);
        await page.waitForTimeout(1200); assert.match(await page.evaluate(() => f.b().dialogs.content.find('SwitchNote').getComponent(f.cc.Label).string), /完整观看/);
        await tap('StaminaReturnMap'); await ready('GardenMap', 'none');
        await page.evaluate(() => energyAd.available = false); await page.evaluate(() => f.g().continueAdventure()); await ready('GardenMap', 'stamina');
        assert.equal(await page.evaluate(() => f.g().dialogs.content.find('Enter').getComponent(f.cc.Button).interactable), false);
        assert.match(await page.evaluate(() => f.g().dialogs.content.find('Enter').getComponentInChildren(f.cc.Label).string), /暂不可用/);
        passed('cancelled and unavailable ads remain explicit in the modal and grant no energy');

        await setup(); await installAd(); await page.evaluate(() => energyAd.failSave = true);
        await tap('RetryLevel'); await ready('Battle', 'stamina'); await tap('StaminaWatchAd');
        await page.waitForFunction(() => /重试领取/.test(f.b()?.dialogs.content.find('Enter').getComponentInChildren(f.cc.Label).string));
        assert.equal(JSON.parse(await raw()).stamina.lives, 0); assert.equal(await page.evaluate(() => energyAd.calls), 1);
        await page.evaluate(() => energyAd.app.repository.storage = energyAd.storage); await tap('StaminaWatchAd'); await receipt('Battle');
        assert.equal(await page.evaluate(() => energyAd.calls), 1); assert.equal(JSON.parse(await raw()).stamina.lives, 1);
        assert.equal(JSON.parse(await raw()).adRewards.staminaClaims, 1);
        passed('a completed video with a failed save retries its reward without another video or duplicate credit');
        assert.deepEqual(errors, []); fs.writeFileSync(out + 'report.json', JSON.stringify({ cases, errors }, null, 2) + '\n');
        console.log('Stamina exhaustion, return navigation, fallback, single debit and resume/protection checks passed.');
    } catch (error) { await page.screenshot({ path: out + 'failure.png' }).catch(() => {}); console.error(errors); throw error; }
    finally { await session.close(); }
// All assertions and browser cleanup finish above; do not retain the remote transport's idle handles.
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
