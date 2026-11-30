const fs = require('node:fs'), assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const out = process.env.WORLD_UNLOCK_OUTPUT_DIR || 'output/world-unlock-keys/browser';
const protectedCode = process.env.COCOS_WECHAT_CODE ? fs.readFileSync(process.env.COCOS_WECHAT_CODE, 'utf8') : null;
fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [], checks = [];
    page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(45000);
    if (protectedCode) await page.route('**/assets/main/index.js', route => route.fulfill({ contentType: 'application/javascript', body: '(function(){\n' + protectedCode + '\n}).call(globalThis);' }));
    const install = async () => {
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8791/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'), get = name => cc.director.getScene()?.getComponentInChildren(name);
            window.f = { cc, key: 'guolianmeng.local.play.v1', get,
                launch: () => get('LaunchScreen'), map: () => get('MapPageController'),
                atlas: () => get('AtlasMapView'), garden: () => get('GardenMapController'),
                battle: () => get('GameplayScreen')?.controller };
        });
        await page.waitForFunction(() => f.launch()?.ready);
        await page.evaluate(() => {
            f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ location: 'map', sound: false,
                guideSeen: true, battleGuideSeen: true, seenBattleLessons: [] }));
            return f.launch().begin();
        });
        await page.waitForFunction(() => f.map()?.ready && !f.map().busy);
    };
    const tap = async alias => {
        const point = await page.evaluate(alias => {
            const node = f.map().dialogs.actionNode(alias), cc = f.cc;
            if (!node?.activeInHierarchy) throw Error('Missing active action: ' + alias);
            const p = node.getComponent(cc.UITransform).convertToWorldSpaceAR(new cc.Vec3());
            const canvas = document.querySelector('canvas').getBoundingClientRect(), visible = cc.view.getVisibleSize();
            return { x: canvas.x + p.x / visible.width * canvas.width, y: canvas.y + (1 - p.y / visible.height) * canvas.height };
        }, alias);
        await page.touchscreen.tap(point.x, point.y);
    };
    const reset = async (coins, xp = 0, legacy = false) => page.evaluate(({ coins, xp, legacy }) => {
        f.map().closeDialog();
        const { LocalPlaySession } = System.get('chunks:///_virtual/LocalPlaySession.ts');
        const { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
        const profile = LocalPlaySession.browse({ getItem: () => null, setItem() {} }, LOCAL_CAMPAIGN).snapshot();
        profile.wallet.coins = coins; profile.character.experience = xp;
        if (legacy) profile.discoveries.known.push('world.pet', 'world.ocean');
        f.cc.sys.localStorage.setItem(f.key, JSON.stringify(profile)); f.map().reloadProgress();
        return f.cc.sys.localStorage.getItem(f.key);
    }, { coins, xp, legacy });
    const open = async world => {
        const point = await page.evaluate(world => {
            const atlas = f.atlas(), cc = f.cc;
            atlas.focus(world, 0);
            const node = atlas.entry(world).getComponentInChildren(cc.Button).node;
            const p = node.getComponent(cc.UITransform).convertToWorldSpaceAR(new cc.Vec3());
            const canvas = document.querySelector('canvas').getBoundingClientRect(), visible = cc.view.getVisibleSize();
            return { x: canvas.x + p.x / visible.width * canvas.width, y: canvas.y + (1 - p.y / visible.height) * canvas.height };
        }, world);
        await page.touchscreen.tap(point.x, point.y);
        await page.waitForFunction(() => f.map()?.dialogs?.kind === 'locked' && f.map().dialogs.root.active && !f.map().busy);
    };
    const summary = () => page.evaluate(() => {
        const ui = f.map().dialogs.content, button = ui.find('PurchaseKey');
        const entrance = ui.find('LockedScenery').children.filter(n => n.activeInHierarchy);
        const world = entrance[0]?.name === 'OceanEntrance' ? 'world.ocean'
            : entrance[0]?.name === 'FruitEntrance' ? 'world.fruit' : 'world.pet';
        const entry = f.atlas().entry(world);
        const mapIcon = (entry.getChildByPath('IconRoot/LockedState/Icon')
            || entry.getChildByPath('IconRoot/UnlockedState/Icon')).getComponent(f.cc.Sprite);
        return { text: Object.fromEntries(['Condition', 'ProgressValue', 'KeyPrice', 'CoinBalance', 'UnlockNote'].map(name => [name, ui.find(name).getComponent(f.cc.Label).string])),
            entrances: entrance.map(n => n.name), matchesMap: entrance[0]?.getComponent(f.cc.Sprite).spriteFrame.uuid === mapIcon.spriteFrame.uuid,
            matchesMapMaterial: entrance[0]?.getComponent(f.cc.Sprite).customMaterial?.uuid === mapIcon.customMaterial?.uuid,
            enabled: button.getComponent(f.cc.Button).interactable, grayscale: ui.find('PurchaseKeyFace').getComponent(f.cc.Sprite).grayscale };
    });
    try {
        await install();
        await reset(0);
        const authoredEntry = await page.evaluate(() => {
            const atlas = f.atlas(), entry = atlas.entry('world.pet'), name = entry.getChildByName('NameGroup');
            entry.setPosition(13, -7); entry.setScale(.94, 1.03, 1);
            name.setPosition(5, name.position.y, 0);
            f.entryEdits = { position: [entry.position.x, entry.position.y], scale: [entry.scale.x, entry.scale.y], nameX: name.position.x };
            const motion = atlas.entryFeedback[1];
            // A slower Inspector speed makes the order and duplicate-click check observable.
            motion.getState(motion.defaultClip.name).speed = .5;
            f.entryEvents = []; f.entryScales = [];
            motion.on(f.cc.Animation.EventType.PLAY, () => f.entryEvents.push('play'));
            motion.once(f.cc.Animation.EventType.PLAY, () => entry.getComponentInChildren(f.cc.Button).node.emit(f.cc.Button.EventType.CLICK));
            atlas.node.on('park-garden-click', id => f.entryEvents.push(id));
            f.recordEntry = () => { if (motion.getState(motion.defaultClip.name).isPlaying) f.entryScales.push(motion.node.scale.x); };
            f.cc.director.on(f.cc.Director.EVENT_AFTER_UPDATE, f.recordEntry);
            for (const language of ['en', 'zh']) atlas.render(f.map().app.snapshot(), language, 'chapter.fruit.intro');
            return f.entryEdits;
        });
        await open('world.pet');
        const feedback = await page.evaluate(() => {
            const atlas = f.atlas(), entry = atlas.entry('world.pet');
            f.cc.director.off(f.cc.Director.EVENT_AFTER_UPDATE, f.recordEntry);
            return { events: f.entryEvents, scales: f.entryScales,
                rest: atlas.entryFeedback[1].node.scale.x,
                edits: { position: [entry.position.x, entry.position.y], scale: [entry.scale.x, entry.scale.y], nameX: entry.getChildByName('NameGroup').position.x },
                captionsVisible: atlas.entries.some(n => n.getChildByPath('IconRoot/LockedState/StatusText')?.activeInHierarchy) };
        });
        assert.deepEqual(feedback.events, ['play', 'world.pet']);
        assert.ok(Math.min(...feedback.scales) < .99 && Math.max(...feedback.scales) > 1.01);
        assert.equal(feedback.rest, 1); assert.equal(feedback.captionsVisible, false);
        assert.deepEqual(feedback.edits, authoredEntry);
        await page.screenshot({ path: out + '/entry-conditions.png' });
        await page.evaluate(() => { f.map().closeDialog(); f.atlas().focus('world.ocean', 0); });
        await page.screenshot({ path: out + '/atlas-without-captions.png' });
        checks.push('real icon tap plays press/rebound before opening conditions; hidden captions and authored entry transforms survive rendering');
        const reused = await page.evaluate(() => {
            const atlas = f.atlas(), entry = atlas.entry('world.pet'), motion = atlas.entryFeedback[1];
            entry.getComponentInChildren(f.cc.Button).node.emit(f.cc.Button.EventType.CLICK);
            const state = motion.getState(motion.defaultClip.name); state.time = state.duration / 3; state.sample();
            atlas.enabled = false; atlas.enabled = true; f.map().refreshView();
            return { rest: motion.node.scale.x, edits: { position: [entry.position.x, entry.position.y],
                scale: [entry.scale.x, entry.scale.y], nameX: entry.getChildByName('NameGroup').position.x } };
        });
        assert.equal(reused.rest, 1); assert.deepEqual(reused.edits, authoredEntry);
        checks.push('duplicate taps dispatch once; disabling mid-animation restores the authored resting pose and permits reuse');
        await reset(0); await open('world.pet');
        let state = await summary(); assert.match(state.text.Condition, /10.*免费/); assert.match(state.text.KeyPrice, /8888/);
        assert.deepEqual(state.entrances, ['ForestEntrance']); assert.equal(state.matchesMap, true);
        assert.equal(state.matchesMapMaterial, true);
        assert.match(state.text.CoinBalance, /0/); assert.equal(state.enabled, false); assert.equal(state.grayscale, true);
        assert.match(state.text.UnlockNote, /还差 8888/);
        const before = await page.evaluate(() => f.cc.sys.localStorage.getItem(f.key)); await tap('PurchaseWorldKey');
        assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem(f.key)), before);
        await page.screenshot({ path: out + '/forest-insufficient.png' }); checks.push('native insufficient state, exact shortfall, disabled purchase and no write');

        // Editable visual parameters survive state rendering and responsive layout.
        const authored = await page.evaluate(() => {
            const ui = f.map().dialogs.content, button = ui.find('PurchaseKey'), label = ui.find('PurchaseKeyCaption').getComponent(f.cc.Label);
            button.setPosition(17, button.position.y); button.getComponent(f.cc.UITransform).width = 422; label.fontSize = 27;
            const icon = ui.find('ForestEntrance'), box = icon.getComponent(f.cc.UITransform);
            icon.setPosition(9, icon.position.y + 5); icon.setScale(.97, 1.02, 1); box.width += 8;
            const iconState = () => ({ x: icon.position.x, y: icon.position.y, width: box.width,
                scale: [icon.scale.x, icon.scale.y], frame: icon.getComponent(f.cc.Sprite).spriteFrame.uuid });
            const before = iconState();
            f.iconBaseline = before; f.iconState = iconState;
            ui.prepare({ alternate: false }); ui.prepare({ alternate: true }); f.map().refreshView();
            f.iconPreserved = JSON.stringify(before) === JSON.stringify(iconState());
            return { x: button.position.x, width: button.getComponent(f.cc.UITransform).width, font: label.fontSize };
        });
        assert.deepEqual(authored, { x: 17, width: 422, font: 27 });
        assert.equal(await page.evaluate(() => f.iconPreserved), true);
        for (const size of [{ width: 360, height: 640 }, { width: 430, height: 932 }]) {
            await page.setViewportSize(size);
            assert.equal(await page.evaluate(() => JSON.stringify(f.iconBaseline) === JSON.stringify(f.iconState())), true);
            assert.deepEqual(await page.evaluate(() => {
                const ui = f.map().dialogs.content, n = ui.find('PurchaseKey');
                return { x: n.position.x, width: n.getComponent(f.cc.UITransform).width, font: ui.find('PurchaseKeyCaption').getComponent(f.cc.Label).fontSize };
            }), authored);
            await page.screenshot({ path: out + '/native-layout-' + size.width + '.png' });
        }
        checks.push('native button and entrance position, size, scale and artwork survive state changes and viewport resizing');
        await page.setViewportSize({ width: 390, height: 844 });

        for (const [world, prefix, price] of [['world.pet', 'pet', 8888], ['world.ocean', 'ocean', 18888]]) {
            await reset(price); await open(world); state = await summary(); assert.equal(state.enabled, true);
            assert.deepEqual(state.entrances, [world === 'world.pet' ? 'ForestEntrance' : 'OceanEntrance']);
            assert.equal(state.matchesMap, true);
            assert.equal(state.matchesMapMaterial, true);
            assert.match(state.text.KeyPrice, new RegExp(String(price))); assert.match(state.text.CoinBalance, new RegExp(String(price)));
            await page.screenshot({ path: out + '/' + prefix + '-purchase.png' });
            const archived = await page.evaluate(() => {
                const app = f.map().app; f.savedStorage = app.repository.storage;
                app.repository.storage = { getItem: key => f.savedStorage.getItem(key), setItem: () => { throw Error('QA quota'); } };
                return f.cc.sys.localStorage.getItem(f.key);
            });
            await tap('PurchaseWorldKey');
            assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem(f.key)), archived);
            assert.match((await summary()).text.UnlockNote, /保存失败/);
            assert.equal((await summary()).matchesMap, true);
            await page.evaluate(() => { f.map().app.repository.storage = f.savedStorage; });
            await tap('PurchaseWorldKey');
            await page.waitForFunction(world => !f.map().dialogs.root.active && f.map().app.worldUnlockStatus(world).open, world);
            const paid = await page.evaluate(() => f.map().app.snapshot());
            assert.equal(paid.wallet.coins, 0); assert.deepEqual(paid.worldUnlocks.opened, [world]);
            assert.deepEqual(paid.discoveries.pending, [world, `chapter.${prefix}.intro`]);
            assert.equal(await page.evaluate(world => f.atlas().entry(world).getChildByPath('IconRoot/UnlockedState').active, world), true);
            await page.evaluate(() => {
                const notice = f.get('DiscoveryNoticeView');
                if (notice?.overlay.active) notice.dismiss();
                else f.map().app.acknowledgeDiscoveries(f.map().app.snapshot().discoveries.pending);
            });
            await page.evaluate(world => f.map().enterGarden(world), world);
            await page.waitForFunction(() => f.garden()?.model && !f.garden().busy);
            assert.equal(await page.evaluate(() => f.garden().model.continueId), prefix + '.intro.001');
            await page.evaluate(() => f.garden().continueAdventure());
            await page.waitForFunction(() => f.battle()?.board && !f.battle().busy);
            assert.equal(await page.evaluate(() => f.battle().app.snapshot().activeRun.context.worldId), world);
            assert.equal(await page.evaluate(() => f.battle().app.snapshot().wallet.coins), 0);
            await page.evaluate(() => f.battle().returnToMap(null)); await page.waitForFunction(() => f.map()?.ready);
            await install();
            assert.equal(await page.evaluate(world => f.map().app.worldUnlockStatus(world).open, world), true);
            assert.equal(await page.evaluate(() => f.map().app.snapshot().wallet.coins), 0);
            checks.push(world + ': failed write preserved archive; one purchase, discovery receipt, native unlocked icon, actual battle entry and cold relaunch passed');
        }
        for (const [level, expected] of [[10, [true, true, false]], [18, [true, true, true]]]) {
            await reset(0, 30 * level * (level - 1));
            assert.deepEqual(await page.evaluate(() => f.atlas().entries.map(n => n.getChildByPath('IconRoot/UnlockedState').active)), expected);
            assert.equal(await page.evaluate(() => f.map().app.snapshot().wallet.coins), 0);
        }
        await reset(0, 0, true);
        assert.deepEqual(await page.evaluate(() => f.atlas().entries.map(n => n.getChildByPath('IconRoot/UnlockedState').active)), [true, true, true]);
        checks.push('exact free thresholds and low-XP legacy discovery access without coin charges');
        await reset(0); await open('world.pet');
        await page.evaluate(() => { f.map().closeDialog(); f.map().locked.show('fruit.intro.002'); });
        state = await summary(); assert.deepEqual(state.entrances, ['FruitEntrance']); assert.equal(state.matchesMap, true);
        await page.screenshot({ path: out + '/fruit-conditions.png' });
        await tap('CloseLockedGarden');
        assert.equal(await page.evaluate(() => f.map().dialogs.root.active), false);
        checks.push('all three dialog entrances match their atlas artwork; native variants persist through purchase refresh and prerequisite dialogs');
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + '/report.json', JSON.stringify({ status: 'passed', checks, errors, deviceTestingPerformed: false }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', checks, errors }));
    } catch (error) {
        await page.screenshot({ path: out + '/failure.png' }).catch(() => {});
        console.error({ errors }); throw error;
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
