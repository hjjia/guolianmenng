const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { bestConnection } = require('./helpers/garden-autoplay.cjs');

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    try {
        const capture = async name => {
            if (!process.env.GARDEN_ATLAS_SCREENSHOTS) return;
            fs.mkdirSync(process.env.GARDEN_ATLAS_SCREENSHOTS, { recursive: true });
            await page.screenshot({ path: path.join(process.env.GARDEN_ATLAS_SCREENSHOTS, name + '.png') });
        };
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        if (process.env.COCOS_WECHAT_CODE) {
            const code = fs.readFileSync(process.env.COCOS_WECHAT_CODE, 'utf8');
            await page.route('**/assets/main/index.js', route => route.fulfill({
                contentType: 'application/javascript', body: '(function(){\n' + code + '\n}).call(globalThis);',
            }));
        }
        await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: false }, showAccountEntry: false });
        async function launch() {
            await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/');
            await page.waitForFunction(() => window.System);
            await page.evaluate(async () => {
                const cc = await System.import('cc');
                window.fixture = { cc, get: className => cc.director.getScene()?.getComponentInChildren(className) };
            });
            await page.waitForFunction(() => fixture.get('LaunchScreen')?.ready);
            await page.evaluate(() => fixture.get('LaunchScreen').begin());
        }
        const waitForGarden = id => page.waitForFunction(id => {
            const map = fixture.get('GardenMapController');
            return map?.gardenId === id && map.model && !map.busy && fixture.get('MapFeaturesController')?.side?.worldButton.interactable;
        }, id);
        async function tap(control) {
            const point = await page.evaluate(control => {
                const { cc, get } = fixture, hub = get('CampController'), map = get('GardenMapController');
                let node;
                if (control === 'lastAlbumCard') {
                    const grid = hub.bindings.find(hub.base, 'Collections');
                    node = hub.bindings.find(grid.children[grid.children.length - 1], 'Open');
                } else if (control === 'closeAlbumDetail') node = hub.bindings.find(hub.modal, 'DetailPrimary');
                else node = control === 'play' ? map.footer.button.node : get('MapFeaturesController').side[control]?.node || map.dialogs.actionNode(control);
                const box = node.getComponent(cc.UITransform);
                const at = box.convertToWorldSpaceAR(new cc.Vec3((0.5-box.anchorX)*box.width, (0.5-box.anchorY)*box.height));
                const canvas = document.querySelector('canvas').getBoundingClientRect(), screen = cc.view.getVisibleSize();
                return { x: canvas.left + at.x * canvas.width / screen.width, y: canvas.top + (1-at.y/screen.height)*canvas.height };
            }, control);
            await page.touchscreen.tap(point.x, point.y);
        }
        async function openChoices(current) {
            await tap('worldButton');
            await page.waitForFunction(() => fixture.get('GardenMapController')?.dialogs?.kind === 'garden-atlas');
            const shown = await page.evaluate(async () => {
                const { cc, get } = fixture, map = get('GardenMapController'), ui = map.dialogs.content;
                let scale = map.dialogs.panel.scale.x;
                for (let stillFrames = 0; stillFrames < 3;) {
                    await new Promise(done => cc.director.once(cc.Director.EVENT_AFTER_DRAW, done));
                    const next = map.dialogs.panel.scale.x;
                    stillFrames = next === scale ? stillFrames + 1 : 0;
                    scale = next;
                }
                const screen = cc.view.getVisibleSize();
                function preservesArtwork(node) {
                    const sprite = node.getComponent(cc.Sprite), box = node.getComponent(cc.UITransform);
                    const source = sprite.spriteFrame.originalSize;
                    return sprite.type === cc.Sprite.Type.SIMPLE && Math.abs(
                        box.width * node.worldScale.x / (box.height * node.worldScale.y) - source.width / source.height
                    ) < .001;
                }
                return {
                    title: ui.frame.titleLabel.string,
                    controls: ['fruit','pet','ocean'].map(key => {
                        const node = map.dialogs.actionNode(key + 'Landmark');
                        const box = node.getComponent(cc.UITransform).getBoundingBoxToWorld();
                        const badge = ui.find(key + 'Here');
                        return { key, here: badge.activeInHierarchy,
                            proportions: preservesArtwork(node.getChildByName('Sign')) && (!badge.activeInHierarchy || preservesArtwork(badge)),
                            visible: node.activeInHierarchy && box.xMin >= 0 && box.xMax <= screen.width
                                && box.yMin >= 0 && box.yMax <= screen.height };
                    }),
                    playEnabled: map.footer.button.interactable,
                };
            });
            assert.equal(shown.title, '世界地图');
            assert.ok(shown.controls.every(control => control.visible));
            assert.ok(shown.controls.every(control => control.proportions));
            assert.deepEqual(shown.controls.filter(control => control.here).map(control => control.key), [current]);
            assert.equal(shown.playEnabled, false);
        }
        async function enterFromMap(level) {
            await tap('play');
            await page.waitForFunction(id => {
                const c = fixture.get('GameplayScreen')?.controller;
                return c?.board && !c.busy && c.level.id === id;
            },level);
            return page.evaluate(() => fixture.get('GameplayScreen').controller.app.snapshot().activeRun);
        }
        const backFromBattle = () => page.evaluate(() => fixture.get('GameplayScreen').controller.returnToLevelMap());
        const hintVisible = () => page.evaluate(() => fixture.get('MapFeaturesController').side.gardenHint.activeInHierarchy);
        const hintSeen = () => page.evaluate(() => JSON.parse(fixture.cc.sys.localStorage
            .getItem('guolianmeng.ui.preferences.v1') || '{}').gardenMapHintSeen === true);
        await launch(); await waitForGarden('chapter.fruit.intro');
        assert.equal(await hintVisible(), false);
        await capture('换园入口');
        await tap('campButton');
        await page.waitForFunction(() => fixture.get('CampController')?.renderedState?.page === 'collection');
        const fruitAlbum = await page.evaluate(async () => {
            const { cc, get } = fixture, hub = get('CampController');
            const grid = hub.base.getComponentsInChildren('GrowthList').find(list => list.node.name === 'Collections').node;
            const scroll = grid.parent.parent.getComponent(cc.ScrollView);
            await new Promise(done => cc.director.once(cc.Director.EVENT_AFTER_DRAW, done));
            scroll.scrollToBottom(0);
            await new Promise(done => cc.director.once(cc.Director.EVENT_AFTER_DRAW, done));
            const last = grid.children[grid.children.length - 1].getComponent(cc.UITransform).getBoundingBoxToWorld();
            const viewport = scroll.node.getComponent(cc.UITransform).getBoundingBoxToWorld();
            const rail = scroll.node.parent.getChildByName('CollectionTabs');
            const railBox = rail.getComponent(cc.UITransform).getBoundingBoxToWorld();
            return { slots: grid.children.length, lastVisible: last.yMin >= viewport.yMin - 1 && last.yMax <= viewport.yMax + 1,
                categoriesBesideCards: railBox.xMax <= viewport.xMin, hasPortraitRim: grid.children.some(n => n.getChildByName('PortraitRim')?.activeInHierarchy),
                labels: hub.base.getComponentsInChildren(cc.Label).map(label => label.string) };
        });
        assert.equal(fruitAlbum.slots,32); assert.ok(fruitAlbum.lastVisible);
        assert.ok(fruitAlbum.categoriesBesideCards); assert.equal(fruitAlbum.hasPortraitRim,false);
        assert.ok(fruitAlbum.labels.includes('已点亮 0 / 32')); assert.ok(!fruitAlbum.labels.includes('番石榴'));
        await tap('lastAlbumCard');
        await page.waitForFunction(() => fixture.get('CampController')?.modal?.activeInHierarchy);
        await page.evaluate(() => fixture.cc.game.emit(fixture.cc.Game.EVENT_SHOW));
        await page.waitForTimeout(3200);
        const entry = await page.evaluate(() => fixture.get('CampController').modal?.getComponentsInChildren(fixture.cc.Label)
            .filter(label => label.node.activeInHierarchy).map(label => label.string));
        assert.ok(entry?.includes('点亮前面的收藏后开始收集'));
        assert.ok(entry.includes('关闭'));
        await tap('closeAlbumDetail');
        await page.waitForFunction(() => !fixture.get('CampController').modal);
        assert.equal(await page.evaluate(() => fixture.get('CampController').renderedState.page), 'collection');
        await page.evaluate(() => fixture.get('CampController').act('back'));
        await waitForGarden('chapter.fruit.intro');
        const beforeAtlas = await page.evaluate(() => {
            const map = fixture.get('GardenMapController');
            const scroll = map.mapView.getComponent(fixture.cc.ScrollView);
            scroll.scrollToOffset(new fixture.cc.Vec2(0, 480), 0);
            return scroll.getScrollOffset().y;
        });
        await openChoices('fruit');
        await capture('世界地图');
        await tap('fruitLandmark');
        await page.waitForFunction(() => fixture.get('GardenMapController').footer.button.interactable);
        assert.equal(await page.evaluate(() => fixture.get('GardenMapController').mapView
            .getComponent(fixture.cc.ScrollView).getScrollOffset().y), beforeAtlas);
        await page.setViewportSize({ width: 375, height: 667 });
        await openChoices('fruit');
        await capture('短屏世界地图');
        await tap('petLandmark'); await waitForGarden('chapter.pet.intro');
        // A selection persists even before the first battle in that garden.
        await launch(); await waitForGarden('chapter.pet.intro');
        const forestRun = await enterFromMap('pet.intro.001');
        await backFromBattle(); await waitForGarden('chapter.pet.intro');
        await openChoices('pet');
        await tap('DialogClose'); await page.waitForFunction(() => fixture.get('GardenMapController').footer.button.interactable);
        assert.equal(await page.evaluate(() => fixture.get('GardenMapController').footer.caption.string),'继续本局');
        await openChoices('pet');
        await tap('oceanLandmark'); await waitForGarden('chapter.ocean.intro');
        await enterFromMap('ocean.intro.001');
        await backFromBattle(); await waitForGarden('chapter.ocean.intro');
        // Simulate an upgraded installation with an old main run and no local garden choice.
        await page.evaluate(() => fixture.cc.sys.localStorage.removeItem('guolianmeng.ui.preferences.v1'));
        await launch(); await waitForGarden('chapter.ocean.intro'); await tap('campButton');
        await page.waitForFunction(() => fixture.get('CampController')?.renderedState?.page === 'collection');
        const album = await page.evaluate(() => {
            const hub = fixture.get('CampController');
            return { world: hub.state.world, back: hub.backCaption, labels: hub.base.getComponentsInChildren(fixture.cc.Label).map(label => label.string) };
        });
        assert.equal(album.world,'world.ocean'); assert.equal(album.back,'‹ 返回地图');
        assert.ok(album.labels.includes('已点亮 0 / 32')); assert.ok(!album.labels.includes('海豚'));
        await page.evaluate(() => fixture.get('CampController').act('back'));
        await waitForGarden('chapter.ocean.intro');
        await openChoices('ocean');
        await tap('fruitLandmark'); await waitForGarden('chapter.fruit.intro');
        await openChoices('fruit');
        await tap('petLandmark'); await waitForGarden('chapter.pet.intro');
        assert.equal(await page.evaluate(() => fixture.get('GardenMapController').footer.caption.string),'继续本局');
        assert.deepEqual(await enterFromMap('pet.intro.001'),forestRun);
        // Opening the atlas voluntarily counts, including before a player's first clear.
        await backFromBattle(); await waitForGarden('chapter.pet.intro');
        await page.evaluate(() => {
            const storage = fixture.cc.sys.localStorage, key = 'guolianmeng.local.play.v1';
            const archive = JSON.parse(storage.getItem(key));
            archive.levels['pet.intro.001'] = { clears: 1, bestScore: 1500, bestStars: 2 };
            storage.setItem(key, JSON.stringify(archive));
        });
        await launch(); await waitForGarden('chapter.pet.intro');
        assert.equal(await hintVisible(), false);
        await page.evaluate(() => fixture.cc.sys.localStorage.removeItem('guolianmeng.ui.preferences.v1'));
        await launch(); await waitForGarden('chapter.pet.intro');
        assert.equal(await hintVisible(), true);
        assert.equal(await hintSeen(), false);
        const guideLayout = await page.evaluate(async () => {
            const { cc, get } = fixture, map = get('GardenMapController'), side = get('MapFeaturesController').side;
            const hint = side.gardenHint, original = hint.position.clone(), edited = original.clone();
            edited.x += 12;
            hint.setPosition(edited);
            map.refreshView();
            const hand = hint.getChildByPath('TapIndicator/Hand');
            const positions = new Set();
            for (let i = 0; i < 90 && positions.size < 2; ++i) {
                await new Promise(done => cc.director.once(cc.Director.EVENT_AFTER_DRAW, done));
                positions.add(hand.position.y);
            }
            const keepsOffset = hint.position.equals(edited);
            hint.setPosition(original);
            const screen = cc.view.getVisibleSize(), bounds = n => n.getComponent(cc.UITransform).getBoundingBoxToWorld();
            const shade = bounds(side.gardenHintBackdrop.node);
            return { keepsOffset, animates: positions.size > 1,
                covers: shade.xMin <= 1 && shade.yMin <= 1 && shade.xMax >= screen.width - 1 && shade.yMax >= screen.height - 1,
                controlsVisible: [side.worldButton.node, side.gardenHintSkip.node].every(n => {
                    const b = bounds(n); return b.xMin >= 0 && b.xMax <= screen.width && b.yMin >= 0 && b.yMax <= screen.height;
                }) };
        });
        assert.deepEqual(guideLayout, { keepsOffset: true, animates: true, covers: true, controlsVisible: true });
        await capture('森林换园引导');
        const offset = () => page.evaluate(() => fixture.get('GardenMapController').mapView.getComponent(fixture.cc.ScrollView).getScrollOffset().y);
        const beforeGuideDrag = await offset();
        await tap('play'); await tap('campButton'); await tap('eventsButton');
        await page.mouse.move(170, 390); await page.mouse.down();
        await page.mouse.move(170, 250, { steps: 8 }); await page.mouse.up();
        await page.waitForTimeout(7500);
        assert.equal(await hintVisible(), true);
        assert.equal(await hintSeen(), false);
        assert.equal(await offset(), beforeGuideDrag);
        assert.equal(await page.evaluate(() => fixture.get('MapFeaturesController').side.activities.node.active), false);
        // Leaving before acting keeps the tutorial pending. Skip persists without changing gardens.
        await page.evaluate(() => {
            const storage = fixture.cc.sys.localStorage, key = 'guolianmeng.ui.preferences.v1';
            storage.setItem(key, JSON.stringify({ ...JSON.parse(storage.getItem(key) || '{}'), language: 'en' }));
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await launch(); await waitForGarden('chapter.pet.intro');
        assert.equal(await hintVisible(), true);
        assert.equal(await page.evaluate(() => fixture.get('MapFeaturesController').side.gardenHintSkipText.string), 'Skip');
        await capture('长屏换园引导');
        await tap('gardenHintSkip');
        assert.equal(await hintVisible(), false);
        assert.equal(await hintSeen(), true);
        assert.ok(await page.evaluate(() => !fixture.get('GardenMapController').dialogs?.root.active));
        await launch(); await waitForGarden('chapter.pet.intro');
        assert.equal(await hintVisible(), false);
        // A failed atlas open should leave the prompt actionable, including when setup fails after the dialog opens.
        await page.evaluate(() => fixture.cc.sys.localStorage.removeItem('guolianmeng.ui.preferences.v1'));
        await launch(); await waitForGarden('chapter.pet.intro');
        await page.evaluate(() => {
            const map = fixture.get('GardenMapController'), open = map.openDialog;
            map.openDialog = function (...args) {
                this.openDialog = open;
                open.apply(this, args);
                throw new Error('atlas setup failure fixture');
            };
        });
        await tap('worldButton');
        await page.waitForFunction(() => {
            const map = fixture.get('GardenMapController');
            return map.dialogs && !map.busy && !map.dialogs.root.active;
        });
        assert.equal(await hintVisible(), true);
        assert.equal(await hintSeen(), false);
        await openChoices('pet');
        assert.equal(await hintSeen(), true);
        assert.equal(await hintVisible(), false);
        await tap('DialogClose');
        await launch(); await waitForGarden('chapter.pet.intro');
        assert.equal(await hintVisible(), false);
        // Play a fresh orchard level and return through the battle's normal map route.
        await page.evaluate(() => {
            fixture.cc.sys.localStorage.removeItem('guolianmeng.local.play.v1');
            fixture.cc.sys.localStorage.removeItem('guolianmeng.ui.preferences.v1');
        });
        await launch(); await waitForGarden('chapter.fruit.intro');
        assert.equal(await hintVisible(), false);
        await enterFromMap('fruit.intro.001');
        const outcome = await page.evaluate(async source => {
            const battle = fixture.get('GameplayScreen').controller;
            const { areAdjacent } = System.get('chunks:///_virtual/BoardTopology.ts');
            const choose = eval('(' + source + ')');
            for (let move = 0; move < 50; move++) {
                const board = battle.app.snapshot().activeRun.board;
                if (board.status !== 'ready') break;
                const path = choose(board, areAdjacent) || battle.app.hint();
                if (!path || !battle.app.submit(path).accepted) throw new Error('Invalid orchard fixture move');
            }
            const board = battle.app.snapshot().activeRun.board;
            await battle.board.render(board, battle.theme);
            battle.refreshView(); battle.showResult();
            return board.status;
        }, bestConnection.toString());
        assert.equal(outcome, 'won');
        await page.waitForFunction(() => fixture.get('GameplayScreen')?.controller.dialogs.kind === 'result');
        await backFromBattle(); await waitForGarden('chapter.fruit.intro');
        assert.equal(await hintVisible(), true);
        await capture('首次换园提示');
        await openChoices('fruit');
        await tap('DialogClose');
        await page.waitForFunction(() => fixture.get('GardenMapController').footer.button.interactable);
        assert.equal(await page.evaluate(() => fixture.get('GardenMapController').model.currentNumber), 2);
        assert.deepEqual(errors, []);
        console.log('三园入口、跨园续局、图鉴返回及换园强引导的拦截、重试、跳过和重开均通过。');
    } finally {
        await page.unrouteAll({ behavior: 'wait' });
        await session.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
