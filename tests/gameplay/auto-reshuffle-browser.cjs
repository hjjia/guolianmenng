const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture, tap } = require('./browser-helpers.cjs');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const output = process.env.RESHUFFLE_OUTPUT || 'output/auto-reshuffle-soft-2026-11-25';
fs.mkdirSync(output, { recursive: true });

function opening(theme = 'pet') {
    const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
    const initial = new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot();
    initial.character.experience = 1000000;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(initial));
    const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN); app.start(theme + '.intro.001');
    return { profile: app.snapshot(), storage };
}

function fixture() {
    const { profile, storage } = opening(), board = profile.activeRun.board, path = ['r1c0', 'r1c1', 'r1c2'];
    // An isolated five-color layout with one legal connection; refill really triggers ensurePlayable.
    for (const cell of board.cells) if (cell.piece) {
        cell.piece.kind = board.kinds[(cell.row + 2 * cell.col) % board.kinds.length]; delete cell.piece.effect;
    }
    for (const id of path) board.cells.find(cell => cell.id === id).piece.kind = 'red';
    board.randomState = 1;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    const restored = new LocalPlaySession(storage, LOCAL_CAMPAIGN), result = restored.submit(path);
    assert.equal(result.accepted, true); assert.equal(result.reshuffled, true);
    return { profile, path, expected: restored.snapshot() };
}

(async () => {
    const data = fixture(), errors = [], checks = [];
    const session = await managedBrowser({ headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    let page;
    async function preparePage(profile, width = 390, height = 844) {
        page = await session.browser.newPage({ viewport: { width, height }, hasTouch: true });
        page.setDefaultTimeout(60000);
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
        await page.addInitScript(profile => {
            if (sessionStorage.getItem('reshuffleFixture')) return;
            localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(profile));
            localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ language: 'zh', sound: false,
                vibration: false, location: 'game', guideSeen: true, battleGuideSeen: true,
                introRunId: profile.activeRun.context.runId, worldExperienceInviteSeen: true }));
            sessionStorage.setItem('reshuffleFixture', '1');
        }, profile);
    }
    async function enter() {
        await page.goto(process.env.RESHUFFLE_URL || 'http://127.0.0.1:18770/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.System);
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.r = { cc, get: name => cc.director.getScene()?.getComponentInChildren(name) };
            r.b = () => r.get('GameplayScreen')?.controller;
        });
        await page.waitForFunction(() => r.get('LaunchScreen')?.ready);
        await page.evaluate(async () => {
            await r.get('LaunchScreen').begin();
            if (!r.b()) await new Promise((resolve, reject) => r.cc.director.loadScene('Battle', e => e ? reject(e) : resolve()));
        });
        await page.waitForFunction(() => r.b()?.board && !r.b().busy && r.b().dialogs.kind === 'none');
        await page.evaluate(() => r.b().board.stopGuide());
    }
    async function observe() {
        await page.evaluate(() => {
            const b = r.b(), board = b.board, notice = board.autoReshuffleNotice;
            r.events = []; r.event = kind => r.events.push({ kind, time: performance.now() });
            const render = board.render.bind(board), show = notice.show.bind(notice), clear = board.feedback.clear.bind(board.feedback);
            board.render = async (...args) => { if (args[2]) r.event('rearrange'); return render(...args); };
            notice.show = async (...args) => { r.event('notice'); try { await show(...args); } finally { r.event('notice-end'); } };
            board.feedback.clear = async (...args) => { await clear(...args); r.event('clear-end'); };
        });
    }
    try {
        await preparePage(data.profile); await enter(); await observe();
        await gesture(page, data.path);
        await page.waitForFunction(() => r.b().board.autoReshuffleNotice.node.activeInHierarchy &&
            r.b().board.autoReshuffleNotice.node.getComponent(r.cc.UIOpacity).opacity > 200);
        await page.screenshot({ path: output + '/before-reshuffle.png' });
        const during = await page.evaluate(path => {
            const b = r.b(), before = b.app.snapshot();
            b.submit(path); b.useBooster('shuffle'); b.useBooster('hammer', path[0]);
            return { busy: b.busy, input: b.board.enabled, tools: b.hud.toolsEnabled,
                message: b.board.autoReshuffleNotice.message.string,
                unchanged: JSON.stringify(before) === JSON.stringify(b.app.snapshot()), events: r.events };
        }, data.path);
        assert.equal(during.busy, true); assert.equal(during.input, false); assert.equal(during.tools, false);
        assert.equal(during.unchanged, true); assert.equal(during.message, '暂无可连，自动重排中…');
        assert.equal(during.events.some(e => e.kind === 'rearrange'), false);
        await page.waitForFunction(() => !r.b().busy);
        const after = await page.evaluate(() => ({ profile: r.b().app.snapshot(), events: r.events,
            visible: r.b().board.autoReshuffleNotice.node.active, input: r.b().board.enabled, tools: r.b().hud.toolsEnabled }));
        assert.deepEqual(after.profile.activeRun.board, data.expected.activeRun.board);
        assert.deepEqual(after.profile.inventory, data.profile.inventory);
        assert.equal(after.profile.activeRun.board.steps, data.profile.activeRun.board.steps - 1);
        assert.equal(after.visible, false); assert.equal(after.input, true); assert.equal(after.tools, true);
        assert.deepEqual(after.events.map(e => e.kind), ['clear-end', 'notice', 'notice-end', 'rearrange']);
        assert.ok(after.events[2].time - after.events[1].time >= 1100, JSON.stringify(after.events));
        checks.push('Real deadlock: clear → authored notice → rearrange; input locked; exactly one move and no booster spent.');
        await page.screenshot({ path: output + '/after-reshuffle.png' });
        await page.evaluate(() => { r.events = []; });
        await tap(page, 'ShuffleTool'); await page.waitForFunction(() => !r.b().busy);
        const manual = await page.evaluate(() => ({ events: r.events, profile: r.b().app.snapshot() }));
        assert.deepEqual(manual.events.map(e => e.kind), ['rearrange']);
        assert.equal(manual.profile.inventory.shuffle, after.profile.inventory.shuffle - 1);
        assert.equal(manual.profile.activeRun.board.steps, after.profile.activeRun.board.steps);
        checks.push('Manual shuffle responds directly and spends exactly one shuffle tool.');
        const editor = await page.evaluate(async () => {
            const b = r.b(), notice = b.board.autoReshuffleNotice, cc = r.cc;
            notice.message.fontSize = 26;
            const size = notice.message.node.getComponent(cc.UITransform); size.width = 378;
            notice.node.setPosition(0, 45, 0); notice.animation.defaultClip.speed = 2;
            b.preferences.language = 'en';
            await b.board.render(b.app.snapshot().activeRun.board, b.theme);
            const start = performance.now(); await notice.show(b.board.feedback, 'en');
            await b.board.render(b.app.snapshot().activeRun.board, b.theme);
            const duration = performance.now() - start;
            await notice.show(b.board.feedback, 'zh');
            return { font: notice.message.fontSize, width: size.width, y: notice.node.position.y,
                speed: notice.animation.defaultClip.speed, duration, hidden: !notice.node.active,
                message: notice.message.string, jobs: b.board.feedback.jobs.size };
        });
        assert.equal(editor.font, 26); assert.equal(editor.width, 378); assert.equal(editor.y, 45);
        assert.equal(editor.speed, 2); assert.ok(editor.duration > 500 && editor.duration < 1100, JSON.stringify(editor));
        assert.equal(editor.hidden, true); assert.equal(editor.message, '暂无可连，自动重排中…'); assert.equal(editor.jobs, 0);
        checks.push('Native typography, bounds, position and clip speed survive redraw, locale changes and notice reuse.');
        await enter();
        assert.deepEqual(await page.evaluate(() => r.b().app.snapshot().activeRun.board), manual.profile.activeRun.board);
        assert.equal(await page.evaluate(() => r.b().board.autoReshuffleNotice.node.active), false);
        checks.push('Reload restores the saved board without replaying the notice or spending another move.');
        const cancelled = await page.evaluate(async () => {
            const b = r.b(), board = b.board, saved = JSON.stringify(b.app.snapshot());
            let resolved = false, renders = 0;
            const render = board.render.bind(board); board.render = async (...args) => { renders++; return render(...args); };
            const result = { accepted: true, cleared: [], activated: [], moves: [], reshuffled: true, score: 0 };
            const task = board.resolve(result, b.app.snapshot().activeRun.board, b.theme).then(() => { resolved = true; });
            await new Promise(resolve => setTimeout(resolve, 180)); board.dispose(); await task;
            return { resolved, renders, unchanged: saved === JSON.stringify(b.app.snapshot()), jobs: board.feedback.jobs.size };
        });
        assert.equal(cancelled.resolved, true); assert.equal(cancelled.renders, 0);
        assert.equal(cancelled.unchanged, true); assert.equal(cancelled.jobs, 0);
        checks.push('Disposing the board during the notice releases its waiter and prevents a stale rearrange.');
        await page.close();
        const themes = [];
        for (const theme of ['fruit', 'pet', 'ocean']) {
            await preparePage(opening(theme).profile, theme === 'fruit' ? 360 : 430, theme === 'fruit' ? 640 : 932);
            await enter();
            await page.evaluate(() => { r.noticeTask = r.b().board.autoReshuffleNotice.show(r.b().board.feedback, 'zh'); });
            await page.waitForFunction(() => r.b().board.autoReshuffleNotice.node.getComponent(r.cc.UIOpacity).opacity > 240);
            await page.screenshot({ path: output + '/' + theme + '-notice.png' });
            const visual = await page.evaluate(() => {
                const n = r.b().board.autoReshuffleNotice, t = n.node.getComponent(r.cc.UITransform);
                const sprite = n.node.getComponentInChildren(r.cc.Sprite), color = sprite.color;
                const canvas = document.querySelector('canvas').getBoundingClientRect(), visible = r.cc.view.getVisibleSize();
                return { theme: r.b().theme.definition.id, width: t.width, height: t.height,
                    color: [color.r, color.g, color.b, color.a], font: n.message.fontSize,
                    textColor: [n.message.color.r, n.message.color.g, n.message.color.b, n.message.color.a],
                    labels: n.node.getComponentsInChildren(r.cc.Label).length,
                    fits: t.width <= visible.width && t.height <= visible.height,
                    viewport: [canvas.width, canvas.height] };
            });
            assert.equal(visual.theme, theme); assert.equal(visual.width, 410); assert.equal(visual.height, 58);
            assert.deepEqual(visual.color, [255, 247, 232, 240]); assert.equal(visual.font, 25);
            assert.deepEqual(visual.textColor, [117, 86, 59, 255]);
            assert.equal(visual.labels, 1); assert.equal(visual.fits, true); themes.push(visual);
            await page.evaluate(() => r.noticeTask); await page.close();
        }
        checks.push('Neutral single-line toast verified on real fruit, forest and ocean boards at narrow and tall viewports.');
        assert.deepEqual(errors, []);
        fs.writeFileSync(output + '/report.json', JSON.stringify({ status: 'passed', checks, timing: after.events, editor, cancelled, themes, errors }, null, 2));
        console.log(JSON.stringify({ status: 'passed', checks }));
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exit(1); });
