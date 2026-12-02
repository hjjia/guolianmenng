const assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    try {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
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
                const { cc, get } = fixture, side = get('MapFeaturesController').side;
                const map = get('GardenMapController');
                const node = control === 'play' ? map.footer.button.node : side[control]?.node || map.dialogs.actionNode(control);
                const box = node.getComponent(cc.UITransform), at = box.convertToWorldSpaceAR(new cc.Vec3());
                const canvas = document.querySelector('canvas').getBoundingClientRect(), screen = cc.view.getVisibleSize();
                return { x: canvas.left + at.x * canvas.width / screen.width, y: canvas.top + (1-at.y/screen.height)*canvas.height };
            }, control);
            await page.touchscreen.tap(point.x, point.y);
        }
        async function openChoices(current, destinations) {
            await tap('worldButton');
            await page.waitForFunction(() => fixture.get('GardenMapController')?.dialogs?.kind === 'experience-invite');
            const shown = await page.evaluate(async () => {
                const { cc, get } = fixture, map = get('GardenMapController'), ui = map.dialogs.content;
                let scale = map.dialogs.panel.scale.x;
                for (let stillFrames = 0; stillFrames < 3;) {
                    await new Promise(done => cc.director.once(cc.Director.EVENT_AFTER_DRAW, done));
                    const next = map.dialogs.panel.scale.x;
                    stillFrames = next === scale ? stillFrames + 1 : 0;
                    scale = next;
                }
                const cards = ui.find('WorldChoices').children.filter(node => node.activeInHierarchy);
                return {
                    title: ui.frame.titleLabel.string,
                    current: ui.find('InviteIntro').getComponent(cc.Label).string,
                    cards: cards.map(node => {
                        const key = node.name.replace(/Card$/, ''), action = map.dialogs.actionNode('Visit' + key);
                        return [key, ui.find(key + 'Name').getComponent(cc.Label).string,
                            ui.find(key + 'Scenery').getComponent(cc.Sprite).spriteFrame.name,
                            action?.parent === node ? action.getComponentInChildren(cc.Label).string : null];
                    }),
                    extra: ui.find('ContinueAdventure').activeInHierarchy, playEnabled: map.footer.button.interactable,
                };
            });
            assert.deepEqual(shown, { title: '选择乐园', current: '当前所在 · ' + current, cards: destinations, extra: false, playEnabled: false });
        }
        const orchard = ['Orchard','晴风果乡','fruit-entrance','进入游玩'];
        const forest = ['Forest','绒绒森境','forest-entrance','进入游玩'];
        const ocean = ['Ocean','珊瑚幻海','ocean-entrance','进入游玩'];
        async function enterFromMap(level) {
            await tap('play');
            await page.waitForFunction(id => {
                const c = fixture.get('GameplayScreen')?.controller;
                return c?.board && !c.busy && c.level.id === id;
            },level);
            return page.evaluate(() => fixture.get('GameplayScreen').controller.app.snapshot().activeRun);
        }
        const backFromBattle = () => page.evaluate(() => fixture.get('GameplayScreen').controller.returnToLevelMap());
        await launch(); await waitForGarden('chapter.fruit.intro'); await tap('campButton');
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
        await page.evaluate(() => fixture.get('CampController').act('back'));
        await waitForGarden('chapter.fruit.intro');
        await openChoices('晴风果乡',[forest,ocean]);
        await tap('VisitForest'); await waitForGarden('chapter.pet.intro');
        const forestRun = await enterFromMap('pet.intro.001');
        await backFromBattle(); await waitForGarden('chapter.pet.intro');
        await openChoices('绒绒森境',[orchard,ocean]);
        await tap('DialogClose'); await page.waitForFunction(() => fixture.get('GardenMapController').footer.button.interactable);
        assert.equal(await page.evaluate(() => fixture.get('GardenMapController').footer.caption.string),'继续本局');
        await openChoices('绒绒森境',[orchard,ocean]);
        await tap('VisitOcean'); await waitForGarden('chapter.ocean.intro');
        await enterFromMap('ocean.intro.001');
        await backFromBattle(); await waitForGarden('chapter.ocean.intro');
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
        await openChoices('珊瑚幻海',[orchard,forest]);
        await tap('VisitOrchard'); await waitForGarden('chapter.fruit.intro');
        await openChoices('晴风果乡',[forest,ocean]);
        await tap('VisitForest'); await waitForGarden('chapter.pet.intro');
        assert.equal(await page.evaluate(() => fixture.get('GardenMapController').footer.caption.string),'继续本局');
        assert.deepEqual(await enterFromMap('pet.intro.001'),forestRun);
        assert.deepEqual(errors, []);
        console.log('三园入口、上次游玩的园、跨园续局和图鉴返回均通过。');
    } finally {
        await page.unrouteAll({ behavior: 'wait' });
        await session.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
