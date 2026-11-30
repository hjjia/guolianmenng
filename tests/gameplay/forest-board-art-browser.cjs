/** Native forest roads/nets/rocks, real hits, restoration and editor-owned visual properties. */
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const output = 'output/forest-ui-native-2026-11-24';
const cases = [
    { stage: 1, key: 'basic' }, { stage: 21, key: 'mushroom' }, { stage: 30, key: 'mushroom-gap' }, { stage: 41, key: 'gates' },
    { stage: 71, key: 'log' }, { stage: 111, key: 'treasure' }, { stage: 133, key: 'mixed' }, { stage: 209, key: 'dense' },
];
(async () => {
    fs.mkdirSync(output, { recursive: true });
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const browser = session.browser;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(45000);
    const errors = [], failed = [], checks = [], scenarios = [], shapeExamples = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('favicon.ico')) failed.push(response.url()); });
    await page.addInitScript(() => {
        if (localStorage.getItem('forest-board-native-seeded')) return;
        localStorage.setItem('forest-board-native-seeded', '1');
        localStorage.setItem('guolianmeng.local.play.v1', 'production sentinel');
        localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ battleGuideSeen: true, guideSeen: true, sound: false,
            seenBattleLessons: ['pet.basics', 'pet.bridge', 'pet.mushroom', 'pet.gates', 'pet.log', 'pet.treasure', 'ocean.basics'] }));
    });
    const frame = () => page.evaluate(() => new Promise(resolve => q.cc.director.once(q.cc.Director.EVENT_AFTER_DRAW, resolve)));
    const ready = () => page.waitForFunction(() => q.battle()?.board && !q.battle().busy && q.battle().dialogs.kind === 'none');
    const install = async () => {
        await page.goto((process.env.GARDEN_ROUTE_PREVIEW_URL || 'http://127.0.0.1:18767/maps/') + '?atlasTest=all', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.System);
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            const get = name => cc.director.getScene()?.getComponentInChildren(name);
            window.q = { cc, get, map: () => get('MapPageController'), battle: () => get('GameplayScreen')?.controller };
        });
        await page.waitForFunction(() => q.map()?.ready);
        await page.evaluate(() => q.nav = System.get('chunks:///_virtual/SceneNavigation.ts'));
    };
    const start = async (stage, theme = 'pet') => {
        await page.evaluate(async ({ stage, theme }) => {
            const app = q.battle()?.app || q.map().app, id = theme + '.intro.' + String(stage).padStart(3, '0');
            await Promise.all([q.nav.preloadAdventureScene('Battle'), q.nav.prepareBattle(id, app.previewLevel(id))]);
            app.start(id); await q.nav.loadAdventureScene('Battle');
        }, { stage, theme });
        await ready(); await page.evaluate(() => q.battle().board.stopGuide()); await frame(); await frame();
    };
    const netState = () => page.evaluate(() => {
        const c = q.battle(), board = c.app.snapshot().activeRun.board, cell = board.cells.find(cell => cell.id === q.cell);
        const cover = c.board.obstacleNodes.get(q.cell), visual = cover?.getChildByName('Visual');
        const box = visual?.getComponent(q.cc.UITransform), sprite = visual?.getComponent(q.cc.Sprite);
        const open = System.get('chunks:///_virtual/ForestTrailGraph.ts').forestTrailOpen(board.mechanic, cell);
        return { hp: cell.cover?.hp || 0, frame: sprite?.spriteFrame.uuid || null,
            size: box ? [box.width, box.height] : null,
            position: visual ? [visual.position.x, visual.position.y] : null,
            color: sprite ? [sprite.color.r, sprite.color.g, sprite.color.b] : null,
            selectableAnimal: c.board.nodes.has(q.cell), open, board, run: c.app.snapshot().activeRun.context.runId };
    });
    const hit = async () => {
        const point = await page.evaluate(() => {
            const c = q.battle(), cell = c.app.snapshot().activeRun.board.cells.find(cell => cell.id === q.cell);
            q.revision = c.app.snapshot().activeRun.boardRevision;
            c.armHammer(); if (!c.armedHammer) throw Error('Hammer did not arm.');
            const p = c.board.root.getComponent(q.cc.UITransform).convertToWorldSpaceAR(c.board.position(cell));
            const rect = document.querySelector('canvas').getBoundingClientRect(), size = q.cc.view.getVisibleSize();
            return { x: rect.x + p.x / size.width * rect.width, y: rect.y + (1 - p.y / size.height) * rect.height };
        });
        await page.touchscreen.tap(point.x, point.y);
        await page.waitForFunction(() => !q.battle().busy && !q.battle().armedHammer && q.battle().app.snapshot().activeRun.boardRevision !== q.revision);
        await frame(); await frame();
    };
    try {
        await install();
        const doubleStage = await page.evaluate(() => {
            const app = q.map().app;
            for (let n = 200; n <= 900; n++) if (app.previewLevel('pet.intro.' + String(n).padStart(3, '0')).board.covers?.some(c => c.hp === 2)) return n;
            throw Error('No two-layer net in the current qualified forest.');
        });
        cases.find(item => item.key === 'dense').stage = doubleStage;
        for (const item of cases) {
            await start(item.stage);
            const state = await page.evaluate(async () => {
                const c = q.battle(), before = JSON.stringify(c.app.snapshot());
                await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.board.stopGuide();
                return { before, after: JSON.stringify(c.app.snapshot()) };
            });
            assert.equal(state.before, state.after);
            await frame(); await frame();
            const visual = await page.evaluate(() => {
                const c = q.battle(), b = c.app.snapshot().activeRun.board, art = c.art.forestBoardArt.data.getComponent('ForestBoardArtView');
                for (const animation of c.board.root.getComponentsInChildren(q.cc.Animation))
                    if (animation.defaultClip?.name !== 'ForestCampIdle') animation.pause();
                const nets = b.cells.filter(cell => cell.cover?.kind === 'bramble').map(cell => {
                    const n = c.board.obstacleNodes.get(cell.id), s = n.getChildByName('Visual').getComponent(q.cc.Sprite);
                    const expected = (cell.cover.hp === 2 ? art.doubleNet : art.singleNet).getChildByName('Visual').getComponent(q.cc.Sprite).spriteFrame.uuid;
                    return { cell: cell.id, hp: cell.cover.hp, correct: s.spriteFrame.uuid === expected, animal: c.board.nodes.has(cell.id), graphics: n.getComponentsInChildren(q.cc.Graphics).length };
                });
                const gateButton = b.mechanic.devices?.gates?.button;
                const button = gateButton ? c.board.tileLayer.getChildByName('Tile_' + gateButton).getChildByName('Visual').getComponent(q.cc.Sprite).spriteFrame === c.art.forestSwitchTile : true;
                const tiles = b.cells.filter(cell => cell.active).map(cell => c.board.tileLayer.getChildByName('Tile_' + cell.id)?.getComponent(q.cc.UITransform).width);
                const sizes = Array.from(c.board.nodes.entries()).map(([id, node]) => ({
                    width: node.getChildByName('PieceVisual').getComponent(q.cc.UITransform).width, onRoad: b.mechanic.trails.includes(id),
                }));
                const rect = document.querySelector('canvas').getBoundingClientRect();
                const cellPixels = 100 * c.board.root.worldScale.x * rect.width / q.cc.view.getVisibleSize().width;
                const rocks = b.cells.filter(cell => cell.obstacle?.kind === 'rock').map(cell => {
                    const n = c.board.obstacleNodes.get(cell.id), s = n.getChildByName('Visual').getComponent(q.cc.Sprite);
                    const template = cell.obstacle.hp === 2 ? art.intactRock : art.crackedRock;
                    return { cell: cell.id, hp: cell.obstacle.hp, animal: c.board.nodes.has(cell.id),
                        correct: s.spriteFrame.uuid === template.getChildByName('Visual').getComponent(q.cc.Sprite).spriteFrame.uuid,
                        open: System.get('chunks:///_virtual/ForestTrailGraph.ts').forestTrailOpen(b.mechanic, cell) };
                });
                const camp = c.board.mechanicNodes.get('camp').getChildByName('camp');
                return { nets, rocks, button, tiles, sizes, cellPixels, expectedSize: art.animalSize.width, roadAnimalScale: art.roadAnimalScale,
                    campWidth: camp.getChildByName('Visual').getComponent(q.cc.UITransform).width,
                    campAnimated: camp.getComponent(q.cc.Animation).getState('ForestCampIdle')?.isPlaying,
                    rows: b.rows, cols: b.cols, pinNets: b.pinNets,
                    flow: c.board.routeGuidance.node.active, overlayAboveAnimals: c.board.obstacleLayer.getSiblingIndex() > c.board.pieces.getSiblingIndex(),
                    background: !!c.board.root.getChildByName('ForestBoardBackground'), devices: Object.keys(b.mechanic.devices || {}) };
            });
            assert.ok(visual.nets.every(net => net.correct && net.animal && net.graphics === 0));
            assert.ok(visual.rocks.length && visual.rocks.every(rock => rock.correct && !rock.animal && !rock.open));
            assert.ok(visual.tiles.every(width => width === 100));
            assert.ok(visual.button && visual.overlayAboveAnimals && !visual.background && !visual.flow && visual.pinNets);
            assert.ok(visual.sizes.every(size => Math.abs(size.width - visual.expectedSize * (size.onRoad ? visual.roadAnimalScale : 1)) < .01));
            assert.ok(visual.campWidth > 100 && visual.campAnimated);
            await page.screenshot({ path: output + '/' + item.key + '.png' });
            await page.screenshot({ path: output + '/' + item.key + '.jpg', type: 'jpeg', quality: 82 });
            scenarios.push({ ...item, rows: visual.rows, cols: visual.cols, pieceSize: visual.expectedSize,
                roadPieceSize: visual.expectedSize * visual.roadAnimalScale, campWidth: visual.campWidth,
                cellPixels: visual.cellPixels, devices: visual.devices,
                netLayers: visual.nets.map(net => net.hp), rocks: visual.rocks, sameGameplay: true });
            if (item.key === 'mushroom-gap') {
                assert.ok(Math.abs(visual.cellPixels - scenarios[0].cellPixels) < .01,
                    'a nine-row forest board should use the same cell size as the seven-row board when portrait space is available');
                const gap = await page.evaluate(() => {
                    const c = q.battle(), b = c.app.snapshot().activeRun.board, m = b.mechanic.devices.mushroom;
                    const takeoff = b.cells.find(cell => cell.id === m.cell), landing = b.cells.find(cell => cell.id === m.landing);
                    const cell = b.cells.find(cell => !cell.active && cell.col === takeoff.col
                        && cell.row > Math.min(takeoff.row, landing.row) && cell.row < Math.max(takeoff.row, landing.row));
                    q.gapCell = cell.id; q.gapSnapshot = JSON.stringify(c.app.snapshot());
                    const art = c.art.forestBoardArt.data.getComponent('ForestBoardArtView');
                    const frame = node => node.getChildByName('Visual').getComponent(q.cc.Sprite).spriteFrame.uuid;
                    const rules = System.get('chunks:///_virtual/ForestDevices.ts');
                    return { cell: cell.id, active: cell.active, animal: c.board.nodes.has(cell.id),
                        gapFrame: frame(c.board.tileLayer.getChildByName('ForestGap_' + cell.id)), expected: frame(art.waterGap),
                        approaches: [m.cell, m.landing].map(id => frame(c.board.tileLayer.getChildByName('Tile_' + id)) === frame(art.straight)),
                        oldGround: !!c.board.mechanicNodes.get(m.id).getChildByName('DeviceGround'),
                        jumpReady: rules.forestNeighbors(b.mechanic, takeoff).includes(m.landing), charge: b.mechanic.deviceProgress.charge };
                });
                assert.equal(gap.gapFrame, gap.expected); assert.ok(gap.approaches.every(Boolean));
                assert.equal(gap.active, false); assert.equal(gap.animal, false); assert.equal(gap.oldGround, false);
                assert.equal(gap.charge, 0); assert.equal(gap.jumpReady, false);
                await page.evaluate(() => {
                    const c = q.battle(), v = c.art.forestBoardArt.data.getComponent('ForestBoardArtView').waterGap.getChildByName('Visual');
                    q.gapStyle = { size: v.getComponent(q.cc.UITransform).contentSize.clone(), position: v.position.clone(), color: v.getComponent(q.cc.Sprite).color.clone() };
                    v.getComponent(q.cc.UITransform).setContentSize(104, 108); v.setPosition(1, -2);
                    v.getComponent(q.cc.Sprite).color = new q.cc.Color(220, 230, 240); c.art.forestBoardArt.compileCreateFunction();
                });
                for (const [width, height] of [[360, 640], [430, 932], [390, 844]]) {
                    await page.setViewportSize({ width, height });
                    await page.evaluate(async () => {
                        const c = q.battle(); await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.board.stopGuide();
                    });
                    await frame(); await frame();
                    assert.equal(await page.evaluate(() => {
                        const c = q.battle(), b = c.app.snapshot().activeRun.board;
                        const root = c.hud.root.getComponent(q.cc.UITransform), scale = c.board.root.scale.x;
                        const bounds = node => {
                            const box = node.getComponent(q.cc.UITransform);
                            const low = root.convertToNodeSpaceAR(box.convertToWorldSpaceAR(new q.cc.Vec3(-box.width / 2, -box.height / 2)));
                            const high = root.convertToNodeSpaceAR(box.convertToWorldSpaceAR(new q.cc.Vec3(box.width / 2, box.height / 2)));
                            return { low, high };
                        };
                        const header = bounds(c.hud.root.getChildByName('BattleFrame'));
                        const tray = bounds(c.hud.root.getChildByName('BoosterTray'));
                        const padding = System.get('chunks:///_virtual/BoardLayout.ts').BOARD_EDGE_PADDING;
                        const halfHeight = (b.rows * 50 + padding) * scale, halfWidth = (b.cols * 50 + padding) * scale;
                        return c.board.root.position.y + halfHeight <= header.low.y - 24 + .01
                            && c.board.root.position.y - halfHeight >= tray.high.y + 24 - .01
                            && Math.abs(c.board.root.position.x) + halfWidth <= root.width / 2 - 24 + .01;
                    }), true, 'the expanded board and selected-art padding must stay clear of the header, tools and screen edges');
                    const style = await page.evaluate(() => {
                        const v = q.battle().board.tileLayer.getChildByName('ForestGap_' + q.gapCell).getChildByName('Visual');
                        const box = v.getComponent(q.cc.UITransform), color = v.getComponent(q.cc.Sprite).color;
                        return { size: [box.width, box.height], position: [v.position.x, v.position.y], color: [color.r, color.g, color.b] };
                    });
                    assert.deepEqual(style, { size: [104, 108], position: [1, -2], color: [220, 230, 240] });
                }
                await page.evaluate(async () => {
                    const c = q.battle(), v = c.art.forestBoardArt.data.getComponent('ForestBoardArtView').waterGap.getChildByName('Visual');
                    v.getComponent(q.cc.UITransform).setContentSize(q.gapStyle.size); v.setPosition(q.gapStyle.position);
                    v.getComponent(q.cc.Sprite).color = q.gapStyle.color; c.art.forestBoardArt.compileCreateFunction();
                    await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.board.stopGuide(); c.showIntro();
                });
                await page.waitForFunction(() => q.battle().dialogs.kind === 'intro');
                assert.equal(await page.evaluate(() => {
                    const c = q.battle(), root = c.dialogs.content.find('ChapterIllustration');
                    const sprite = root.getChildByPath('TerrainDiorama/Gap_' + q.gapCell + '/Visual')?.getComponent(q.cc.Sprite);
                    return sprite?.spriteFrame.uuid === c.art.forestWaterGap.uuid;
                }), true);
                await page.screenshot({ path: output + '/mushroom-gap-intro.jpg', type: 'jpeg', quality: 82 });
                await page.evaluate(() => q.battle().closeDialog()); await ready();
                assert.equal(await page.evaluate(() => JSON.stringify(q.battle().app.snapshot())), await page.evaluate(() => q.gapSnapshot));
                checks.push('stage 30 roads reach both creek banks, the miniature shows the same native gap, and editing creek styling survives rerenders and viewports without changing jump rules or saved state');
                checks.push('the nine-row forest board matches seven-row cell sizes in a tall viewport and remains within header/tool/screen bounds at three phone sizes');
            }
            if (item.key === 'basic') {
                await page.evaluate(async () => {
                    const c = q.battle(), art = c.art.forestBoardArt.data.getComponent('ForestBoardArtView'), source = art.animalSize;
                    q.roadScaleBefore = art.roadAnimalScale; art.roadAnimalScale = 1.12;
                    q.animalSizeBefore = source.contentSize.clone(); source.setContentSize(140, 132);
                    await c.board.render(c.app.snapshot().activeRun.board, c.theme);
                });
                await page.evaluate(() => q.battle().showIntro());
                await page.waitForFunction(() => q.battle().dialogs.kind === 'intro');
                const miniatureNets = await page.evaluate(() => {
                    const c = q.battle(), ids = [c.art.forestGrassOne.uuid, c.art.forestGrassTwo.uuid];
                    return c.dialogs.panel.getComponentsInChildren(q.cc.Sprite).filter(sprite => ids.includes(sprite.spriteFrame?.uuid)).length;
                });
                assert.ok(miniatureNets > 0);
                await page.screenshot({ path: output + '/intro.png' });
                await page.evaluate(() => q.battle().closeDialog()); await ready();
                const candidate = await page.evaluate(() => q.battle().level.companion.recipe.candidate);
                const actions = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rock-candidates-2026-11-24.json')).candidates
                    .find(row => row.candidate.id === candidate).reference.actions;
                let clearedNet = false;
                for (const path of actions) {
                    if (!path) break;
                    const changed = await page.evaluate(async path => {
                        const c = q.battle(), before = c.app.snapshot().activeRun.board;
                        await c.submit(path);
                        const after = c.app.snapshot().activeRun.board;
                        const layers = board => board.cells.reduce((count, cell) => count + (cell.cover?.hp || 0), 0);
                        return { moved: after.turn === before.turn + 1, clearedNet: layers(after) < layers(before) };
                    }, path);
                    await page.waitForFunction(() => !q.battle().busy);
                    assert.ok(changed.moved); if (changed.clearedNet) { clearedNet = true; break; }
                }
                assert.ok(clearedNet, 'a legal link must still clear a net after occupying rocks are introduced');
                await page.waitForFunction(() => !q.battle().busy); await frame(); await frame();
                assert.equal(await page.evaluate(() => Array.from(q.battle().board.nodes.entries()).every(([id, node]) => {
                    const c = q.battle(), b = c.app.snapshot().activeRun.board;
                    const scale = b.mechanic.trails.includes(id) ? 1.12 : 1;
                    const box = node.getChildByName('PieceVisual').getComponent(q.cc.UITransform);
                    return Math.abs(box.width - 140 * scale) < .01 && Math.abs(box.height - 132 * scale) < .01;
                })), true);
                await page.evaluate(async () => {
                    const c = q.battle(); c.art.forestBoardArt.data.getComponent('ForestBoardArtView').animalSize.setContentSize(q.animalSizeBefore);
                    c.art.forestBoardArt.data.getComponent('ForestBoardArtView').roadAnimalScale = q.roadScaleBefore;
                    await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.board.stopGuide();
                });
                await page.screenshot({ path: output + '/after-connection.png' });
            }
        }
        checks.push('eight real forest stages render full-size road cells, correctly layered nets and preserved device artwork without mutating gameplay');
        checks.push('forest board has no backing/frame or route glow; road animals receive the authored optical compensation over the shared base size');
        checks.push('editing the shared native animal size and road compensation survives matching and repeated rendering');
        checks.push('an existing legal connection still selects netted animals and clears a net layer');
        checks.push('the level introduction reuses the native road and net assets');

        const campBefore = await page.evaluate(() => {
            const c = q.battle(), art = c.art.forestBoardArt.data.getComponent('ForestBoardArtView');
            const visual = art.camp.getChildByName('Visual'), box = visual.getComponent(q.cc.UITransform);
            q.campStyle = { size: box.contentSize.clone(), position: visual.position.clone(), color: visual.getComponent(q.cc.Sprite).color.clone() };
            box.setContentSize(122, 118); visual.setPosition(2, 5); visual.getComponent(q.cc.Sprite).color = new q.cc.Color(240, 230, 220);
            c.art.forestBoardArt.compileCreateFunction();
            return JSON.stringify(c.app.snapshot());
        });
        const campState = () => page.evaluate(() => {
            const c = q.battle(), camp = c.board.mechanicNodes.get('camp').getChildByName('camp');
            const visual = camp.getChildByName('Visual'), box = visual.getComponent(q.cc.UITransform), color = visual.getComponent(q.cc.Sprite).color;
            const motion = camp.getChildByPath('Ember0/Motion');
            return { size: [box.width, box.height], position: [visual.position.x, visual.position.y], color: [color.r, color.g, color.b],
                time: camp.getComponent(q.cc.Animation).getState('ForestCampIdle').time,
                opacity: camp.getChildByName('WarmGlow').getComponent(q.cc.UIOpacity).opacity,
                flameFrame: camp.getChildByName('Flame').getComponent(q.cc.Sprite).spriteFrame.uuid,
                portal: !!camp.getChildByName('EntranceHalo') || !!camp.getChildByName('GroundHalo'),
                motion: [motion.position.x, motion.position.y], animations: c.board.root.getComponentsInChildren(q.cc.Animation).filter(a => a.defaultClip?.name === 'ForestCampIdle').length };
        });
        for (const [width, height] of [[360, 640], [430, 932], [390, 844]]) {
            await page.setViewportSize({ width, height });
            await page.evaluate(async () => { const c = q.battle(); await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.board.stopGuide(); });
            await frame(); await frame();
            const before = await campState();
            assert.deepEqual(before.size, [122, 118]); assert.deepEqual(before.position, [2, 5]); assert.deepEqual(before.color, [240, 230, 220]);
            assert.equal(before.animations, 1);
            assert.equal(before.portal, false);
            await page.waitForTimeout(350); const after = await campState();
            assert.notEqual(after.time, before.time); assert.notDeepEqual(after.motion, before.motion); assert.notEqual(after.opacity, before.opacity);
            assert.notEqual(after.flameFrame, before.flameFrame, 'the campfire must change flame silhouettes, rather than only pulsing a light');
        }
        await page.evaluate(async () => {
            const c = q.battle(), visual = c.art.forestBoardArt.data.getComponent('ForestBoardArtView').camp.getChildByName('Visual');
            visual.getComponent(q.cc.UITransform).setContentSize(q.campStyle.size); visual.setPosition(q.campStyle.position);
            visual.getComponent(q.cc.Sprite).color = q.campStyle.color; c.art.forestBoardArt.compileCreateFunction();
            await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.board.stopGuide();
        });
        assert.equal(await page.evaluate(() => JSON.stringify(q.battle().app.snapshot())), campBefore);
        checks.push('the camp burns with changing flame frames, rising embers and ground firelight without a portal ring; authored styling survives rerenders and three phone sizes without changing gameplay or accumulating animations');

        const expected = await page.evaluate(() => {
            const c = q.battle(), b = c.app.snapshot().activeRun.board, art = c.art.forestBoardArt.data.getComponent('ForestBoardArtView');
            q.cell = b.cells.find(cell => cell.cover?.hp === 2).id;
            q.authoredNet = art.singleNet.getChildByName('Visual');
            const box = q.authoredNet.getComponent(q.cc.UITransform), sprite = q.authoredNet.getComponent(q.cc.Sprite);
            q.restoreStyle = { size: box.contentSize.clone(), position: q.authoredNet.position.clone(), color: sprite.color.clone() };
            box.setContentSize(124, 116); q.authoredNet.setPosition(3, -2); sprite.color = new q.cc.Color(200, 220, 230);
            c.art.forestBoardArt.compileCreateFunction();
            return { single: sprite.spriteFrame.uuid, double: art.doubleNet.getChildByName('Visual').getComponent(q.cc.Sprite).spriteFrame.uuid };
        });
        const double = await netState();
        assert.equal(double.hp, 2); assert.equal(double.frame, expected.double); assert.equal(double.open, false); assert.equal(double.selectableAnimal, true);
        await hit(); const single = await netState();
        assert.equal(single.hp, 1); assert.equal(single.frame, expected.single); assert.equal(single.open, false);
        assert.deepEqual(single.size, [124, 116]); assert.deepEqual(single.position, [3, -2]); assert.deepEqual(single.color, [200, 220, 230]);
        await page.evaluate(async () => { const c = q.battle(); await c.board.render(c.app.snapshot().activeRun.board, c.theme); c.board.stopGuide(); });
        await frame(); await frame();
        assert.deepEqual(await netState(), single);
        for (const [width, height] of [[360, 640], [430, 932], [390, 844]]) {
            await page.setViewportSize({ width, height }); await frame(); await frame();
            assert.deepEqual(await netState(), single);
        }
        checks.push('a real hit switches two-layer net to single-layer net; native size, offset and tint survive repeated rendering and viewport changes');
        await page.evaluate(() => {
            const n = q.authoredNet, s = q.restoreStyle;
            n.getComponent(q.cc.UITransform).setContentSize(s.size); n.setPosition(s.position); n.getComponent(q.cc.Sprite).color = s.color;
            q.battle().art.forestBoardArt.compileCreateFunction();
        });
        const cell = await page.evaluate(() => q.cell);
        await install(); await page.evaluate(() => q.map().continueAdventure()); await ready();
        await page.evaluate(cell => q.cell = cell, cell); await frame(); await frame();
        const restored = await netState();
        assert.equal(restored.hp, 1); assert.equal(restored.frame, expected.single); assert.deepEqual(restored.board, single.board); assert.equal(restored.run, single.run);
        await page.screenshot({ path: output + '/single-restored.png' });
        await hit(); const clear = await netState();
        assert.equal(clear.hp, 0); assert.equal(clear.frame, null); assert.equal(clear.open, true); assert.equal(clear.selectableAnimal, true);
        await page.screenshot({ path: output + '/net-cleared.png' });
        checks.push('save restoration preserves the single layer; a second real hit removes the net and makes that trail cell walkable');
        for (const theme of ['ocean', 'fruit']) {
            await start(1, theme);
            assert.equal(await page.evaluate(() => {
                const c = q.battle();
                return !c.art.forestBoardArt && !c.board.root.getChildByName('ForestBoardBackground')
                    && c.board.nodes.size > 0;
            }), true);
            const cellPixels = await page.evaluate(() => {
                const c = q.battle(), rect = document.querySelector('canvas').getBoundingClientRect();
                return 100 * c.board.root.worldScale.x * rect.width / q.cc.view.getVisibleSize().width;
            });
            assert.ok(Math.abs(cellPixels - scenarios.find(item => item.key === 'mushroom-gap').cellPixels) < .01,
                'forest portrait cells and the seven-column ocean/orchard cells must share a visible size');
        }
        checks.push('ocean and orchard keep their own board assets and the shared fallback rendering path');
        const shapes = await page.evaluate(() => {
            const app = q.battle().app, found = new Map();
            const { companionCandidate } = System.get('chunks:///_virtual/CompanionCandidates.ts');
            for (let stage = 1; stage <= 600 && found.size < 6; stage++) {
                const level = app.previewLevel('pet.intro.' + String(stage).padStart(3, '0'));
                const shape = companionCandidate(level.companion.recipe.candidate).forestShape;
                if (!found.has(shape)) found.set(shape, { shape, stage, rows: level.board.rows, cols: level.board.cols });
            }
            return Array.from(found.values()).sort((a, b) => a.shape - b.shape);
        });
        assert.equal(shapes.length, 6);
        for (const example of shapes) {
            await start(example.stage);
            await page.screenshot({ path: output + '/shape-' + example.shape + '.jpg', type: 'jpeg', quality: 82 });
            shapeExamples.push(example);
        }
        checks.push('six different geometry-first board sizes/outlines are reachable from real stage selection');

        const rockStage = await page.evaluate(() => {
            const app = q.battle().app;
            for (let stage = 12; stage < 600; stage++) {
                const l = app.previewLevel('pet.intro.' + String(stage).padStart(3, '0'));
                if (l.board.obstacles?.some(o => o.kind === 'rock' && o.hp === 2) && !l.board.mechanic.devices)
                    return { stage, candidate: l.companion.recipe.candidate };
            }
            throw Error('No two-hit rock sample in the current stage selection.');
        });
        await start(rockStage.stage);
        const bridgeBefore = await page.evaluate(() => {
            const c = q.battle(), b = c.app.snapshot().activeRun.board;
            return b.bridge.cells.map(id => ({ id, active: b.cells.find(cell => cell.id === id).active,
                onRoute: b.mechanic.trails.includes(id), preview: !!c.board.tileLayer.getChildByName('BridgePreview_' + id) }));
        });
        assert.ok(bridgeBefore.length && bridgeBefore.every(cell => !cell.active && cell.onRoute && cell.preview));
        await page.screenshot({ path: output + '/bridge-waiting.jpg', type: 'jpeg', quality: 82 });
        const reference = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rock-candidates-2026-11-24.json')).candidates
            .find(row => row.candidate.id === rockStage.candidate).reference.actions;
        const rockState = () => page.evaluate(() => {
            const c = q.battle(), board = c.app.snapshot().activeRun.board, cell = board.cells.find(cell => cell.id === q.cell);
            const n = c.board.obstacleNodes.get(q.cell), visual = n?.getChildByName('Visual'), box = visual?.getComponent(q.cc.UITransform), sprite = visual?.getComponent(q.cc.Sprite);
            return { hp: cell.obstacle?.hp || 0, animal: c.board.nodes.has(q.cell), frame: sprite?.spriteFrame.uuid || null,
                size: box ? [box.width, box.height] : null, position: visual ? [visual.position.x, visual.position.y] : null,
                color: sprite ? [sprite.color.r, sprite.color.g, sprite.color.b] : null,
                open: System.get('chunks:///_virtual/ForestTrailGraph.ts').forestTrailOpen(board.mechanic, cell), board };
        });
        let struck = false;
        for (const path of reference) {
            if (!path) break;
            const target = await page.evaluate(path => {
                const c = q.battle(), b = c.app.snapshot().activeRun.board;
                return b.cells.find(rock => rock.obstacle?.kind === 'rock' && rock.obstacle.hp === 2 && path.some(id => {
                    const p = b.cells.find(cell => cell.id === id); return Math.abs(p.row - rock.row) + Math.abs(p.col - rock.col) === 1;
                }))?.id;
            }, path);
            if (target) {
                await page.evaluate(id => {
                    q.cell = id;
                    const c = q.battle(), art = c.art.forestBoardArt.data.getComponent('ForestBoardArtView');
                    q.rockStyle = art.crackedRock.getChildByName('Visual');
                    q.rockStyleBefore = { size: q.rockStyle.getComponent(q.cc.UITransform).contentSize.clone(), position: q.rockStyle.position.clone(), color: q.rockStyle.getComponent(q.cc.Sprite).color.clone() };
                    q.rockStyle.getComponent(q.cc.UITransform).setContentSize(108, 112); q.rockStyle.setPosition(2, -1);
                    q.rockStyle.getComponent(q.cc.Sprite).color = new q.cc.Color(220, 230, 240); c.art.forestBoardArt.compileCreateFunction();
                }, target);
                assert.equal((await rockState()).hp, 2); await page.screenshot({ path: output + '/rock-intact.jpg', type: 'jpeg', quality: 82 });
                const input = await page.evaluate(path => {
                    const c = q.battle(), board = c.app.snapshot().activeRun.board, box = c.board.root.getComponent(q.cc.UITransform);
                    const rect = document.querySelector('canvas').getBoundingClientRect(), size = q.cc.view.getVisibleSize();
                    return { revision: c.app.snapshot().activeRun.boardRevision, points: path.map(id => {
                        const p = box.convertToWorldSpaceAR(c.board.position(board.cells.find(cell => cell.id === id)));
                        return { x: rect.x + p.x / size.width * rect.width, y: rect.y + (1 - p.y / size.height) * rect.height };
                    }) };
                }, path);
                await page.mouse.move(input.points[0].x, input.points[0].y); await page.mouse.down();
                for (const p of input.points) await page.mouse.move(p.x, p.y, { steps: 2 });
                await page.mouse.up();
                await page.waitForFunction(revision => !q.battle().busy && q.battle().app.snapshot().activeRun.boardRevision !== revision, input.revision);
                await frame(); await frame();
                struck = true; break;
            }
            await page.evaluate(async path => { await q.battle().submit(path); }, path); await ready();
        }
        assert.ok(struck, 'a real pointer link beside the rock should hit it');
        const cracked = await rockState(); assert.equal(cracked.hp, 1); assert.equal(cracked.animal, false); assert.equal(cracked.open, false);
        assert.deepEqual(cracked.size, [108, 112]); assert.deepEqual(cracked.position, [2, -1]); assert.deepEqual(cracked.color, [220, 230, 240]);
        for (const [width, height] of [[360, 640], [430, 932], [390, 844]]) {
            await page.setViewportSize({ width, height });
            await page.evaluate(async () => { const c = q.battle(); await c.board.render(c.app.snapshot().activeRun.board, c.theme); });
            await frame(); await frame(); assert.deepEqual(await rockState(), cracked);
        }
        await page.evaluate(() => {
            q.rockStyle.getComponent(q.cc.UITransform).setContentSize(q.rockStyleBefore.size); q.rockStyle.setPosition(q.rockStyleBefore.position);
            q.rockStyle.getComponent(q.cc.Sprite).color = q.rockStyleBefore.color; q.battle().art.forestBoardArt.compileCreateFunction();
        });
        const rockCell = await page.evaluate(() => q.cell);
        await install(); await page.evaluate(() => q.map().continueAdventure()); await ready();
        await page.evaluate(id => q.cell = id, rockCell); await frame(); await frame();
        const savedRock = await rockState(); assert.equal(savedRock.hp, 1); assert.deepEqual(savedRock.board, cracked.board);
        await page.screenshot({ path: output + '/rock-cracked.jpg', type: 'jpeg', quality: 82 });
        const bridgeAfter = await page.evaluate(() => {
            const c = q.battle(), b = c.app.snapshot().activeRun.board, art = c.art.forestBoardArt.data.getComponent('ForestBoardArtView');
            const roadFrames = [art.straight, art.corner, art.end, art.junction, art.cross]
                .map(n => n.getChildByName('Visual').getComponent(q.cc.Sprite).spriteFrame.uuid);
            return b.bridge.cells.map(id => ({ id, active: b.cells.find(cell => cell.id === id).active,
                road: roadFrames.includes(c.board.tileLayer.getChildByName('Tile_' + id)?.getChildByName('Visual').getComponent(q.cc.Sprite).spriteFrame.uuid),
                preview: !!c.board.tileLayer.getChildByName('BridgePreview_' + id) }));
        });
        assert.ok(bridgeAfter.every(cell => cell.active && cell.road && !cell.preview));
        await page.screenshot({ path: output + '/bridge-road.jpg', type: 'jpeg', quality: 82 });
        const beforeIntro = await page.evaluate(() => JSON.stringify(q.battle().app.snapshot()));
        await page.evaluate(() => q.battle().showIntro()); await page.waitForFunction(() => q.battle().dialogs.kind === 'intro');
        assert.equal(await page.evaluate(() => {
            const c = q.battle(), b = c.app.snapshot().activeRun.board, root = c.dialogs.content.find('ChapterIllustration');
            const road = c.art.forestPath.uuid;
            return b.bridge.cells.every(id => root.getChildByPath('TerrainDiorama/Ground_' + id + '/Visual')?.getComponent(q.cc.Sprite).spriteFrame.uuid === road);
        }), true);
        await page.evaluate(() => q.battle().closeDialog()); await ready();
        assert.equal(await page.evaluate(() => JSON.stringify(q.battle().app.snapshot())), beforeIntro);
        checks.push('real bridge growth changes the closed preview into a road on the rescue route, and the level miniature uses the same road without mutating gameplay');
        await hit(); const clearedRock = await rockState();
        assert.equal(clearedRock.hp, 0); assert.equal(clearedRock.frame, null); assert.equal(clearedRock.animal, true); assert.equal(clearedRock.open, true);
        await page.screenshot({ path: output + '/rock-cleared.jpg', type: 'jpeg', quality: 82 });
        checks.push('occupying rocks render without animals; a real adjacent link cracks the rock once, restoration preserves it, and a final hit restores pieces and rescue passage');
        checks.push('native rock size, offset and tint survive durability changes, repeated rendering and small/large viewports');
        assert.equal(await page.evaluate(() => localStorage.getItem('guolianmeng.local.play.v1')), 'production sentinel');
        assert.deepEqual(errors, []); assert.deepEqual(failed, []);
        const report = { status: 'passed', checks, scenarios, shapeExamples, rockStage, bridgeBefore, bridgeAfter, errors, failed };
        fs.writeFileSync(output + '/report.json', JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify(report));
    } catch (error) {
        await page.screenshot({ path: output + '/failure.png' }).catch(() => {});
        console.error({ errors, failed }); throw error;
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
