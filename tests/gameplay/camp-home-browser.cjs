const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture, inspect, tap: battleTap, ready: battleReady } = require('./browser-helpers.cjs');
const { mechanicConnection } = require('./helpers/garden-mechanics-autoplay.cjs');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const output = process.env.CAMP_HOME_OUTPUT || 'output/camp-spirit-home-2026-11-25';
fs.mkdirSync(output, { recursive: true });

function storage(profile) {
    const values = new Map(profile ? [[LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile)]] : []);
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
function win(app, id) {
    app.start(id); let turns = 0;
    while (app.snapshot().activeRun.board.status === 'ready') {
        const board = app.snapshot().activeRun.board, path = mechanicConnection(board, areAdjacent);
        assert.ok(path, 'Playable opening ' + id); assert.equal(app.submit(path).accepted, true);
        assert.ok(++turns < 40);
    }
    assert.equal(app.settlement().outcome, 'won', 'Fixture must really win ' + id);
}
function firstVictory() {
    const app = new LocalPlaySession(storage(), LOCAL_CAMPAIGN); win(app, 'fruit.intro.001'); return app.snapshot();
}
// Later dwelling visuals use an explicit archive fixture. Actual victory/unlock/build
// integration is exercised above; construction accounting is covered by camp-home.test.
function laterHomeFixture(profile) {
    const fixture = structuredClone(profile);
    for (let n = 3; n <= 8; n++) fixture.levels['fruit.intro.' + String(n).padStart(3, '0')] = {
        clears: 1, bestScore: 1000, bestStars: 1,
    };
    return new LocalPlaySession(storage(fixture), LOCAL_CAMPAIGN).snapshot();
}

(async () => {
    const session = await managedBrowser({ headless: true,
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    page.setDefaultTimeout(60000); const errors = [], checks = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.addInitScript(profile => {
        if (sessionStorage.getItem('campHomeFixture')) return;
        localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(profile));
        localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ language: 'zh', sound: false,
            vibration: false, guideSeen: true, battleGuideSeen: true, location: 'game',
            introRunId: profile.activeRun.context.runId, worldExperienceInviteSeen: true }));
        sessionStorage.setItem('campHomeFixture', '1');
    }, firstVictory());
    const frames = () => page.evaluate(() => new Promise(resolve => c.cc.director.once(c.cc.Director.EVENT_AFTER_DRAW,
        () => c.cc.director.once(c.cc.Director.EVENT_AFTER_DRAW, resolve))));
    const readyCamp = async () => { await page.waitForFunction(() => c.h()?.ready && !c.h().busy && c.h().state.page === 'camp'); await frames(); };
    async function tap(name) {
        const point = await page.evaluate(name => {
            const find = node => {
                if (!node.activeInHierarchy) return null;
                if (node.name === name) return node;
                for (const child of node.children) { const result = find(child); if (result) return result; }
                return null;
            };
            const node = find(c.cc.director.getScene()); if (!node) throw Error('Missing active control ' + name);
            for (let parent = node.parent; parent; parent = parent.parent) {
                const scroll = parent.getComponent(c.cc.ScrollView);
                if (!scroll) continue;
                const box = node.getComponent(c.cc.UITransform), v = box.convertToWorldSpaceAR(new c.cc.Vec3((.5 - box.anchorX) * box.width, (.5 - box.anchorY) * box.height));
                const view = parent.getComponent(c.cc.UITransform), mid = view.convertToWorldSpaceAR(new c.cc.Vec3((.5 - view.anchorX) * view.width, (.5 - view.anchorY) * view.height));
                scroll.scrollToOffset(new c.cc.Vec2(0, Math.max(0, Math.min(scroll.getMaxScrollOffset().y, scroll.getScrollOffset().y + mid.y - v.y))), 0); break;
            }
            const box = node.getComponent(c.cc.UITransform), v = box.convertToWorldSpaceAR(new c.cc.Vec3((.5 - box.anchorX) * box.width, (.5 - box.anchorY) * box.height));
            const size = c.cc.view.getVisibleSize(), canvas = document.querySelector('canvas').getBoundingClientRect();
            return { x: canvas.x + v.x / size.width * canvas.width, y: canvas.y + (1 - v.y / size.height) * canvas.height };
        }, name);
        assert.ok(point.x >= 0 && point.x <= page.viewportSize().width && point.y >= 0 && point.y <= page.viewportSize().height, name + ' must be visible');
        await page.touchscreen.tap(point.x, point.y); await frames();
    }
    async function campState() {
        return page.evaluate(() => {
            const h = c.h(), home = h.editorView.pages[h.editorView.pageKeys.indexOf('camp')].getComponent('CampHomeView');
            return { profile: h.app.snapshot(), status: h.app.campHomeStatus(), title: home.title.string, note: home.note.string,
                actor: home.actor.active, dwellings: home.dwellings.map(node => node.active), scene: c.cc.director.getScene().name,
                page: h.state.page, message: home.primaryCaption.string };
        });
    }
    async function open(showResult = true) {
        await page.goto(process.env.CAMP_HOME_URL || 'http://127.0.0.1:18770/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.System);
        await page.evaluate(async () => {
            const cc = await System.import('cc'); window.c = { cc, get: name => cc.director.getScene()?.getComponentInChildren(name) };
            c.b = () => c.get('GameplayScreen')?.controller; c.h = () => c.get('CampController');
        });
        await page.waitForFunction(() => c.get('LaunchScreen')?.ready);
        if (!showResult) return;
        await page.evaluate(async () => {
            await c.get('LaunchScreen').begin();
            if (!c.b()) await new Promise((resolve, reject) => c.cc.director.loadScene('Battle', error => error ? reject(error) : resolve()));
        });
        await battleReady(page, 'result');
    }
    try {
        await open();
        assert.equal(await page.evaluate(() => !!c.b().dialogs.actionNode('FirstCamp')), true);
        await battleTap(page, 'FirstCamp'); await readyCamp();
        const empty = await campState(); assert.equal(empty.actor, false); assert.equal(empty.status.invited, false);
        await page.screenshot({ path: output + '/01-empty.png' });
        await tap('CampPrimary'); await readyCamp();
        const invited = await campState(); assert.equal(invited.actor, true); assert.equal(invited.status.invited, true);
        assert.deepEqual(invited.profile.wallet, empty.profile.wallet); assert.deepEqual(invited.profile.inventory, empty.profile.inventory);
        await page.screenshot({ path: output + '/02-invited.png' });
        checks.push('Real first-level victory links to camp; free invitation reveals the clean-forehead spirit fox and preserves assets.');
        await tap('Camp_services');
        await page.waitForFunction(() => c.h().state.page === 'services' && !c.h().busy);
        await tap('SignIn'); await page.waitForFunction(() => !c.h().busy);
        assert.equal(await page.evaluate(() => c.h().app.featureStatus().signIn.signed), true);
        await tap('Return'); await readyCamp();
        await tap('CampWorkshop'); await page.waitForFunction(() => c.h().state.page === 'workshop' && !c.h().busy);
        await tap('Return'); await readyCamp();
        await tap('CampCollection'); await page.waitForFunction(() => c.h().state.page === 'collection' && !c.h().busy);
        await tap('Return'); await readyCamp();
        checks.push('Existing sign-in, workshop and collection remain reachable and return to the living camp.');
        await tap('CampPrimary'); await page.waitForFunction(() => c.b()?.board && !c.b().busy);
        if (await page.evaluate(() => c.b().dialogs.kind === 'intro')) { await battleReady(page, 'intro'); await battleTap(page, 'StartLevel'); }
        await battleReady(page, 'none');
        assert.equal((await inspect(page)).profile.activeRun.context.levelId, 'fruit.intro.002');
        let moves = 0;
        while ((await inspect(page)).profile.activeRun.board.status === 'ready') {
            const board = (await inspect(page)).profile.activeRun.board, path = mechanicConnection(board, areAdjacent);
            await gesture(page, path); await battleReady(page); assert.ok(++moves < 25);
        }
        assert.equal((await inspect(page)).profile.activeRun.settlement.outcome, 'won');
        await battleTap(page, 'BuildCamp'); await readyCamp();
        assert.equal((await campState()).status.ready, true);
        await tap('CampPrimary'); await readyCamp();
        const nest = await campState(); assert.equal(nest.status.level, 1); assert.equal(nest.dwellings[1], true);
        await page.screenshot({ path: output + '/03-grass-nest.png' });
        checks.push('Native go-play action resumes stage two; a real touch victory enables the first home upgrade.');
        const advanced = laterHomeFixture(nest.profile);
        await page.evaluate(profile => {
            localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(profile)); c.h().app.refresh(); c.h().render();
        }, advanced); await readyCamp();
        await tap('CampPrimary'); await readyCamp();
        assert.equal((await campState()).status.level, 2);
        await page.screenshot({ path: output + '/04-leaf-shelter.png' });
        await tap('CampPrimary'); await readyCamp();
        const home = await campState(); assert.equal(home.status.level, 3); assert.equal(home.status.completed, true);
        await page.screenshot({ path: output + '/05-wood-home.png' });
        checks.push('A validated later-progress archive fixture displays and builds the leaf shelter and wooden home.');
        const editor = await page.evaluate(() => {
            const h = c.h(), v = h.editorView.pages[0].getComponent('CampHomeView');
            v.title.fontSize = 35; v.title.color = new c.cc.Color(90, 70, 45, 255);
            v.actor.setPosition(v.actor.position.x + 17, v.actor.position.y + 9, 0);
            const original = { x: v.actor.position.x, y: v.actor.position.y };
            h.render(); h.render();
            return { font: v.title.fontSize, color: [v.title.color.r, v.title.color.g, v.title.color.b],
                x: v.actor.position.x, y: v.actor.position.y, original };
        });
        assert.equal(editor.font, 35); assert.deepEqual(editor.color, [90, 70, 45]);
        assert.equal(editor.x, editor.original.x); assert.equal(editor.y, editor.original.y);
        for (const size of [{ width: 360, height: 640 }, { width: 430, height: 932 }]) {
            await page.setViewportSize(size); await frames();
            const bounds = await page.evaluate(() => {
                const v = c.h().editorView.pages[0].getComponent('CampHomeView'), box = v.controls[v.controlKeys.indexOf('primary')].node.getComponent(c.cc.UITransform);
                const center = box.convertToWorldSpaceAR(new c.cc.Vec3((.5 - box.anchorX) * box.width, (.5 - box.anchorY) * box.height)), visible = c.cc.view.getVisibleSize();
                return { x: center.x, y: center.y, w: visible.width, h: visible.height };
            });
            assert.ok(bounds.x > 0 && bounds.x < bounds.w && bounds.y > 0 && bounds.y < bounds.h);
            await page.screenshot({ path: output + '/home-' + size.width + '.png' });
        }
        checks.push('Authored font, color and actor position survive repeated binding; primary action remains visible at short and tall phone sizes.');
        const saved = await page.evaluate(() => c.h().app.snapshot());
        await open(false);
        await page.evaluate(async () => {
            const navigation = System.get('chunks:///_virtual/SceneNavigation.ts');
            await navigation.openCamp({ scene: 'GardenMap', theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 });
        }); await readyCamp();
        assert.deepEqual((await campState()).profile.campHome, saved.campHome);
        checks.push('Reload restores the invited companion and completed dwelling without additional charges or construction.');
        assert.deepEqual(errors, []);
        fs.writeFileSync(output + '/report.json', JSON.stringify({ status: 'passed', checks, errors, editor, moves }, null, 2));
        console.log(JSON.stringify({ status: 'passed', checks, errors }));
    } catch (error) {
        await page.screenshot({ path: output + '/failure.png' }).catch(() => {});
        console.error(await page.evaluate(() => ({ scene: c.cc.director.getScene()?.name, camp: c.h()?.state,
            battle: c.b()?.dialogs.kind, errors: [] })).catch(() => null)); throw error;
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exit(1); });
