const assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture, tap } = require('./browser-helpers.cjs');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { expandChallengeCandidate, varyChallengeColors } = require('../../temp/gameplay-tests/gameplay/levels/ChallengeCandidates.js');
const archive = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json'));
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8789/';
const out = 'temp/gameplay-checks/challenge-campaign/browser/'; fs.mkdirSync(out, { recursive: true });
const protectedCode = process.env.COCOS_WECHAT_CODE ? fs.readFileSync(process.env.COCOS_WECHAT_CODE, 'utf8') : undefined;
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const context = await session.browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await context.newPage(), errors = [], cases = [];
    if (protectedCode) await page.route('**/assets/main/index.js', route => route.fulfill({ contentType: 'application/javascript', body: '(function () {\n' + protectedCode + '\n}).call(globalThis);\n' }));
    page.setDefaultTimeout(60000); page.on('pageerror', error => errors.push(error.message));
    const inspect = () => page.evaluate(() => {
        const c = f.b(), p = c.app.snapshot(), icons = c.hud.root.getChildByPath('GoalCard/GoalItems');
        const frame = icons.getComponent(f.cc.UITransform).getBoundingBoxToWorld();
        const inside = icons.children.filter(n => n.activeInHierarchy).every(n => {
            const b = n.getComponent(f.cc.UITransform).getBoundingBoxToWorld(); return b.xMin >= frame.xMin - 2 && b.xMax <= frame.xMax + 2;
        });
        const active = p.activeRun, ref = p.fruitCampaign?.recipes[active.context.levelId] || p.otherGardens?.recipes[active.context.levelId];
        const live = c.dialogs.kind === 'intro' ? (() => { try { return c.dialogs.content.find('LiveGoals').children.length; } catch { return 0; } })() : 0;
        return { board: active.board, definition: c.level.board, candidate: ref.candidate, inside, dialog: c.dialogs.kind, live,
            icons: icons.children.filter(n => n.activeInHierarchy).length, initial: p.initialBoard,
            production: f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1') };
    });
    async function begin(query) {
        await page.goto(url + '?' + query, { waitUntil: 'networkidle' });
        await page.evaluate(async () => { window.f = { cc: await System.import('cc'), b: () => f.cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller }; });
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => !!f.b()?.board && !f.b().busy);
        if (await page.evaluate(() => f.b().dialogs.kind === 'guide')) {
            await tap(page, 'DismissBattleGuide'); await page.waitForFunction(() => !f.b().busy && f.b().dialogs.kind !== 'guide');
        }
    }
    async function enter() {
        if (await page.evaluate(() => f.b().dialogs.kind === 'intro')) { await tap(page, 'StartLevel'); await page.waitForFunction(() => !f.b().busy && f.b().dialogs.kind === 'none'); }
    }
    try {
        for (const query of protectedCode ? [] : ['orchardTest=normal', 'orchardTest=triple-hard', 'orchardTest=frozen', 'gardenTest=forest-normal', 'gardenTest=forest-trial', 'gardenTest=ocean-normal', 'gardenTest=ocean-trial']) {
            await begin(query); const before = await inspect(); assert.ok(before.candidate); assert.ok(before.inside);
            if (query.includes('triple-hard')) { assert.equal(before.live, 5); await page.screenshot({ path: out + 'five-goal-intro.png' }); }
            await enter();
            for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
                await page.setViewportSize(viewport); await page.waitForTimeout(180); assert.ok((await inspect()).inside);
                await page.screenshot({ path: out + query.replace('=', '-') + '-' + viewport.width + '.png' });
            }
            if (query.includes('frozen')) {
                const ice = before.board.cells.find(c => c.cover?.kind === 'ice' && c.cover.hp === 2); assert.ok(ice);
                const graphic = await page.evaluate(id => !!f.b().board.obstacleNodes.get(id)?.getComponent(f.cc.Graphics), ice.id); assert.ok(graphic);
                await gesture(page, [ice.id]); assert.equal((await inspect()).board.turn, 0);
                await tap(page, 'HammerTool'); await gesture(page, [ice.id]);
                await page.waitForFunction(() => !f.b().busy && f.b().app.snapshot().activeRun.boardRevision === 1);
                const after = await inspect(), cell = after.board.cells.find(c => c.id === ice.id);
                assert.equal(cell.cover.hp, 1); assert.equal(cell.piece.id, ice.piece.id); assert.equal(after.board.steps, before.board.steps);
                assert.deepEqual(after.board.objectives, before.board.objectives);
            } else {
                const row = archive.candidates.find(row => row.candidate.id === before.candidate); assert.ok(row);
                await gesture(page, row.reference.actions[0]); await page.waitForFunction(() => !f.b().busy && f.b().app.snapshot().activeRun.board.turn === 1);
            }
            const after = await inspect(); assert.equal(after.production, before.production);
            await begin(query); await enter(); assert.deepEqual((await inspect()).board, after.board);
            cases.push({ query, candidate: before.candidate, goals: before.board.objectives.length, dialogGoals: before.live, restored: true });
            console.log('Touch, layout and reload passed: ' + query);
        }
        if (protectedCode) {
            await page.goto(url, { waitUntil: 'networkidle' });
            await page.evaluate(async () => { window.f = { cc: await System.import('cc') }; });
            await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        }
        const inputs = archive.candidates.map((row, i) => ({ c: row.candidate, actions: row.reference.actions, colorSeed: i * 7919 }));
        const actual = await page.evaluate(async inputs => {
            const load = name => System.get('chunks:///_virtual/' + name + '.ts');
            const { LevelSession } = load('LevelSession'), { expandChallengeCandidate, varyChallengeColors } = load('ChallengeCandidates'), { generateGardenLevel } = load('InfiniteGardenLevels');
            const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value))))).map(n => n.toString(16).padStart(2, '0')).join('');
            const rows = [];
            for (const { c, actions, colorSeed } of inputs) {
                const level = expandChallengeCandidate(generateGardenLevel('chapter.' + c.world + '.intro', 200), c);
                level.board = varyChallengeColors(level.board, colorSeed); const game = new LevelSession(level.board, c.seed);
                const before = await digest(game.snapshot()), move = actions[0] ? game.submit(actions[0]) : game.finishExploration();
                const after = await digest(game.snapshot());
                for (const action of actions.slice(1)) if (!(action ? game.submit(action) : game.finishExploration()).accepted) throw Error('Cocos reference action failed: ' + c.id);
                if (game.snapshot().status !== 'won') throw Error('Cocos reference did not win: ' + c.id);
                const bonus = game.finishVictory();
                rows.push({ id: c.id, definition: await digest({ ...level.board, id: 'canonical' }), before, move: await digest(move), after,
                    final: await digest(game.snapshot()), bonus: await digest(bonus) });
            }
            return rows;
        }, inputs);
        for (const [i, { c, actions, colorSeed }] of inputs.entries()) {
            const level = expandChallengeCandidate(generateGardenLevel('chapter.' + c.world + '.intro', 200), c);
            level.board = varyChallengeColors(level.board, colorSeed); const game = new LevelSession(level.board, c.seed);
            const before = hash(game.snapshot()), move = actions[0] ? game.submit(actions[0]) : game.finishExploration(), after = hash(game.snapshot());
            for (const action of actions.slice(1)) assert.equal((action ? game.submit(action) : game.finishExploration()).accepted, true);
            const bonus = game.finishVictory();
            assert.deepEqual(actual[i], { id: c.id, definition: hash({ ...level.board, id: 'canonical' }), before, move: hash(move), after,
                final: hash(game.snapshot()), bonus: hash(bonus) }, c.id);
        }
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + (protectedCode ? 'official-report.json' : 'report.json'), JSON.stringify({ status: 'passed', protected: !!protectedCode,
            ...(protectedCode ? { businessSha256: crypto.createHash('sha256').update(protectedCode).digest('hex') } : {}),
            cases, parityCandidates: inputs.length, parityMoves: 'full-reference-plus-victory', errors }, null, 2) + '\n');
        console.log('Node/Cocos full reference and victory parity passed for ' + inputs.length + ' qualified candidates.');
    } catch (error) {
        await page.screenshot({ path: out + 'failure.png' }).catch(() => {}); console.error(errors); throw error;
    } finally { await session.close(); }
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
