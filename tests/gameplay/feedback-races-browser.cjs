const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { inspect, ready, tap, gesture } = require('./browser-helpers.cjs');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_LEVELS, LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const output = path.resolve(process.env.FEEDBACK_OUTPUT_DIR || 'temp/gameplay-checks/feedback-races');
fs.mkdirSync(output, { recursive: true });

function bestPath(board) {
    const goals = board.objectives.filter(goal => goal.remaining > 0).map(goal => goal.kind);
    for (const kind of [...goals, ...board.kinds]) {
        const cells = board.cells.filter(cell => cell.active && cell.piece?.kind === kind);
        const walk = (trail, count) => {
            if (trail.length === count) return trail.map(cell => cell.id);
            for (const cell of cells) {
                const last = trail[trail.length - 1];
                if (!trail.includes(cell) && Math.abs(cell.row - last.row) <= 1 && Math.abs(cell.col - last.col) <= 1) {
                    const found = walk([...trail, cell], count); if (found) return found;
                }
            }
        };
        for (let count = 8; count >= 3; count--) for (const cell of cells) {
            const found = walk([cell], count); if (found) return found;
        }
    }
    throw new Error('No legal connection');
}

function openingFifthLevel() {
    let raw;
    const app = new LocalPlaySession({ getItem: () => raw ?? null, setItem: (_, value) => { raw = value; } }, LOCAL_CAMPAIGN);
    for (const level of LOCAL_LEVELS.slice(0, 4)) {
        app.start(level.id);
        while (app.snapshot().activeRun.board.status === 'ready') app.submit(bestPath(app.snapshot().activeRun.board));
        assert.equal(app.settlement().outcome, 'won');
    }
    app.start('fruit.intro.005'); return app.snapshot();
}

async function feedbackCase(page, kind) {
    return page.evaluate(async kind => {
        const cc = await window.System.import('cc');
        const screen = cc.director.getScene().getComponentInChildren('GameplayScreen')?.controller;
        const board = screen.board, feedback = board.feedback;
        board.stopGuide(); board.cancel();
        const node = [...board.nodes.values()][0], animation = node.getComponent(cc.Animation);
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        let completed = false, landingWasPlaying = false, landingSurvivedArrival = false;
        if (kind === 'arrival') {
            const target = node.position.clone();
            feedback.fall(node, target.clone().add(new cc.Vec3(0, 300)), target).then(() => { completed = true; });
            // Wait for engine frames, rather than assuming a wall-clock instant matches the landing phase.
            for (let frame = 0; frame < 160 && !animation.getState(feedback.assets.landing.name).isPlaying; frame++) await wait(16);
            landingWasPlaying = animation.getState(feedback.assets.landing.name).isPlaying;
            feedback.decorateSpecial(node, 'horizontal');
            landingSurvivedArrival = animation.getState(feedback.assets.landing.name).isPlaying;
        } else {
            feedback.play(node, feedback.assets.landing.name).then(() => { completed = true; });
            await wait(40);
            if (kind === 'stop') animation.stop();
            if (kind === 'destroy') node.destroy();
            if (kind === 'pause') {
                cc.game.pause(); await wait(500);
                const resolvedWhilePaused = completed; cc.game.resume();
                if (resolvedWhilePaused) throw new Error('Paused clip advanced using wall time');
            }
        }
        await wait(1000);
        const result = { completed, landingWasPlaying, landingSurvivedArrival, jobs: feedback.jobs.size,
            idlePlaying: cc.isValid(node, true) && !!animation.getState(feedback.assets.special.idle.name)?.isPlaying };
        await board.render(screen.app.snapshot().activeRun.board, screen.theme); return result;
    }, kind);
}

(async () => {
    const browser = await chromium.launch({ headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const cases = [], errors = [], expectedErrors = [];
    try {
        const context = await browser.newContext({ viewport: { width: 720, height: 1280 }, hasTouch: true, locale: 'zh-CN' });
        await context.addInitScript(profile => {
            if (sessionStorage.getItem('feedbackFixture')) return;
            localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(profile));
            localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ language: 'zh', sound: false,
                location: 'game', guideSeen: true, introRunId: profile.activeRun.context.runId }));
            sessionStorage.setItem('feedbackFixture', '1');
        }, openingFifthLevel());
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {
            if (message.type() !== 'error') return;
            if (message.text().includes('injected-feedback-failure')) expectedErrors.push(message.text());
            else errors.push(message.text());
        });
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => { window.feedbackCc = await System.import('cc'); });
        await page.waitForFunction(() => {
            const scene = feedbackCc.director.getScene();
            return scene?.getComponentInChildren('LaunchScreen')?.ready || scene?.getComponentInChildren('MapPageController') || scene?.getComponentInChildren('GameplayScreen');
        });
        await page.evaluate(async () => { const cc = window.feedbackCc;
            const launch = cc.director.getScene()?.getComponentInChildren('LaunchScreen'); if (launch) await launch.begin();
            if (cc.director.getScene()?.getComponentInChildren('MapPageController'))
                await new Promise((resolve, reject) => cc.director.loadScene('Battle', error => error ? reject(error) : resolve()));
        });
        await ready(page, 'none');
        const arrival = await feedbackCase(page, 'arrival');
        console.log('Landing race:', JSON.stringify(arrival));
        assert.equal(arrival.landingWasPlaying, true); assert.equal(arrival.landingSurvivedArrival, true);
        assert.equal(arrival.completed, true); assert.equal(arrival.idlePlaying, true); assert.equal(arrival.jobs, 0);
        cases.push('special arrival during landing adds the marker without interrupting landing or hanging its waiter');
        for (const kind of ['stop', 'destroy', 'pause']) {
            const result = await feedbackCase(page, kind);
            assert.equal(result.completed, true); assert.equal(result.jobs, 0);
            cases.push(kind === 'pause' ? 'paused authored animation waits for resume without a wall-clock shortcut'
                : kind + ' releases the exact awaited clip and clears listeners/jobs');
        }
        let moves = 0;
        while ((await inspect(page)).profile.activeRun.board.status === 'ready') {
            const before = (await inspect(page)).profile;
            await gesture(page, await inspect(page, 'findPath', 8)); await ready(page);
            const after = (await inspect(page)).profile; assert.equal(after.activeRun.board.turn, before.activeRun.board.turn + 1);
            const counts = await page.evaluate(async () => {
                const cc = await window.System.import('cc'), s = cc.director.getScene().getComponentInChildren('GameplayScreen')?.controller;
                return s.hud.objectiveIcons.children.filter(node => node.activeInHierarchy&&node.name.startsWith('Goal_')).map(node => node.getChildByName('RemainingBadge').getComponentInChildren(cc.Label).string);
            });
            assert.deepEqual(counts, after.activeRun.board.objectives.map(goal => goal.remaining ? String(goal.remaining) : '✓'));
            if (++moves > 20) throw new Error('Fifth-level touch run did not settle');
        }
        const won = await ready(page, 'result'); assert.equal(won.profile.activeRun.settlement.outcome, 'won');
        await page.screenshot({ path: path.join(output, 'fifth-level-result.png') });
        cases.push('real touch play clears level five, updates visible target counts and completes the original harvest');
        await tap(page, 'NextLevel'); await ready(page, 'intro'); await tap(page, 'StartLevel'); await ready(page, 'none');
        assert.equal((await inspect(page)).profile.activeRun.context.levelId, 'fruit.intro.006');
        await tap(page, 'PauseButton'); await ready(page, 'pause'); await tap(page, 'ResumeGame'); await ready(page, 'none');
        cases.push('level six starts normally after level five and settings remain clickable');
        await page.evaluate(async () => {
            const cc = await window.System.import('cc'), s = cc.director.getScene().getComponentInChildren('GameplayScreen')?.controller;
            s.board.resolve = async () => { throw new Error('injected-feedback-failure: resolve'); };
            s.board.render = async () => { throw new Error('injected-feedback-failure: restore'); };
        });
        await gesture(page, await inspect(page, 'findPath', 3)); const failed = await ready(page, 'error');
        const saved = failed.profile; assert.equal(failed.busy, false);
        await tap(page, 'ReloadSavedGame'); const recovered = await ready(page, 'none');
        assert.deepEqual(recovered.profile, saved);
        await tap(page, 'PauseButton'); await ready(page, 'pause');
        assert.equal(expectedErrors.length, 2);
        cases.push('even a failed presentation recovery releases input into a saved-game reload action without replaying the move');
        assert.deepEqual(errors, []);
        const report = { date: '2026-11-06', status: 'passed', cases, errors, injectedFailures: expectedErrors.length,
            fixture: 'First four stages solved by actual application commands; fifth and sixth played via native touch; isolated test archive' };
        fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
