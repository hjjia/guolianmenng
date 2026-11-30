// Watch real rendered frames while cold assets and board preparation are held back.
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { ready, tap, inspect, gesture } = require('./browser-helpers.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');

(async () => {
    const session = await managedBrowser({ headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const browser = session.browser;
    const errors = [], checks = [];
    try {
        const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, hasTouch: true });
        page.setDefaultTimeout(20000);
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => { window.cc = await System.import('cc'); });
        await page.waitForFunction(() => cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => cc.director.getScene()?.getComponentInChildren('MapPageController')?.ready);
        await page.evaluate(() => {
            const map = cc.director.getScene().getComponentInChildren('MapPageController');
            cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ battleGuideSeen: true }));
            map.app.start('fruit.intro.001');
            window.loadingTest = {
                controller: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
                hud: () => cc.director.getScene()?.getChildByName('Canvas')?.getChildByName('GameplayHUD'),
                before: cc.sys.localStorage.getItem('guolianmeng.local.play.v1'),
                expectedMoves: String(map.app.snapshot().activeRun.board.steps),
                expectedGoals: map.app.snapshot().activeRun.board.objectives.map(goal => ({ kind: goal.kind, remaining: String(goal.remaining) })),
                frames: 0, visible: [], invalid: [], phase: 'cold'
            };
            const test = window.loadingTest;
            test.watch = () => {
                if (cc.director.getScene()?.name !== 'Battle') return;
                test.frames++;
                const c = test.controller(), root = test.hud();
                if (!root?.activeInHierarchy) return;
                const label = path => root.getChildByPath(path)?.getComponent(cc.Label)?.string;
                const frame = { phase: test.phase, busy: c?.busy, loading: c?.loading?.node.active,
                    title: label('Header/LevelSign/ParkTitle'), coins: label('Header/CoinWallet/CoinValue'),
                    moves: label('GoalCard/MovesCard/MoveValue'), score: label('GoalCard/ScoreShelf/ScoreValue'),
                    previews: ['GoalCard/GoalItems', 'GoalCard/ScoreStars'].flatMap(path => root.getChildByPath(path)?.children || []).filter(n => n.activeInHierarchy && n.name.startsWith('Preview')).length,
                    goals: (root.getChildByPath('GoalCard/GoalItems')?.children || []).filter(n => n.activeInHierarchy && n.name.startsWith('Goal_')).map(n => ({ kind: n.name.slice(5), remaining: n.getChildByPath('RemainingBadge/Remaining')?.getComponent(cc.Label)?.string })),
                    emptyStars: (root.getChildByPath('GoalCard/ScoreStars')?.children || []).filter(n => n.activeInHierarchy && n.getChildByName('SoftStar')?.getComponent(cc.Sprite)?.spriteFrame === c?.art?.starEmpty).length,
                    boardVisible: !!c?.board?.root.activeInHierarchy };
                test.visible.push(frame);
                if (!c?.hud || !c?.board || frame.busy || frame.loading || !frame.boardVisible || frame.previews) test.invalid.push(frame);
            };
            cc.director.on(cc.Director.EVENT_AFTER_DRAW, test.watch);
            const loadBundle = cc.assetManager.loadBundle;
            cc.assetManager.loadBundle = function (name, ...args) {
                if (name !== 'gameplay-effects') return loadBundle.call(this, name, ...args);
                cc.assetManager.loadBundle = loadBundle;
                const callback = args.pop();
                return loadBundle.call(this, name, ...args, (error, bundle) => {
                    test.assetHeld = true;
                    test.releaseAssets = () => callback(error, bundle);
                });
            };
        });
        await page.evaluate(() => new Promise((resolve, reject) => cc.director.loadScene('Battle', error => error ? reject(error) : resolve())));
        await page.waitForFunction(() => loadingTest.assetHeld);
        const hold = async phase => {
            await page.evaluate(async phase => {
                loadingTest.phase = phase;
                for (let i = 0; i < 8; i++) await new Promise(r => cc.director.once(cc.Director.EVENT_AFTER_DRAW, r));
            }, phase);
            return page.evaluate(() => ({ hidden: !loadingTest.hud().activeInHierarchy,
                loading: loadingTest.controller().loading.node.active,
                boardHidden: !loadingTest.controller().board?.root.activeInHierarchy,
                archiveUnchanged: cc.sys.localStorage.getItem('guolianmeng.local.play.v1') === loadingTest.before }));
        };
        const cold = await hold('cold');
        assert.deepEqual(cold, { hidden: true, loading: true, boardHidden: true, archiveUnchanged: true });
        await page.evaluate(() => loadingTest.releaseAssets());
        await ready(page, 'intro');
        await tap(page, 'StartLevel'); await ready(page, 'none');
        checks.push('Cold asset loading keeps all authored preview values hidden without changing the saved run');

        // Delay after the board has been rendered to expose a partially constructed HUD.
        await page.evaluate(() => {
            const test = loadingTest, c = test.controller(), prototype = Object.getPrototypeOf(c.board), render = prototype.render;
            test.phase = 'board';
            prototype.render = async function (...args) {
                prototype.render = render;
                await render.apply(this, args);
                test.boardHeld = true;
                await new Promise(resolve => { test.releaseBoard = resolve; });
            };
            test.restart = c.start();
        });
        await page.waitForFunction(() => loadingTest.boardHeld);
        const partial = await hold('board');
        assert.deepEqual(partial, { hidden: true, loading: true, boardHidden: true, archiveUnchanged: true });
        await page.evaluate(async () => { loadingTest.releaseBoard(); await loadingTest.restart; });
        await ready(page, 'none');
        checks.push('HUD and board stay hidden through board preparation, then appear together with real level data');

        await page.evaluate(async () => {
            const test = loadingTest, c = test.controller(), load = c.assets.loadCommon;
            test.phase = 'retry';
            test.editorUI = c.assets.editorUI;
            c.assets.editorUI = () => new Promise(() => {});
            c.assets.loadCommon = async function () {
                c.assets.loadCommon = load;
                throw Error('expected initialization failure');
            };
            await c.start();
        });
        const failed = await page.evaluate(() => ({ hidden: !loadingTest.hud().activeInHierarchy,
            boardHidden: !loadingTest.controller().board.root.activeInHierarchy,
            dialog: loadingTest.controller().dialogs.kind,
            archiveUnchanged: cc.sys.localStorage.getItem('guolianmeng.local.play.v1') === loadingTest.before }));
        assert.deepEqual(failed, { hidden: true, boardHidden: true, dialog: 'error', archiveUnchanged: true });
        await page.evaluate(() => {
            const c = loadingTest.controller();
            c.assets.editorUI = loadingTest.editorUI;
            const node = c.dialogs.actionNode('RetryLoad');
            if (!c.dialogs.actionNode('DialogClose')) throw Error('Missing recovery path back to the map');
            node.emit(node.getComponent(cc.Button) ? cc.Button.EventType.CLICK : cc.Node.EventType.TOUCH_END);
        });
        await ready(page, 'none');
        checks.push('A failed reload keeps stale HUD values hidden; the actual retry button restores the same playable run');

        const observed = await page.evaluate(async () => {
            await new Promise(r => cc.director.once(cc.Director.EVENT_AFTER_DRAW, r));
            cc.director.off(cc.Director.EVENT_AFTER_DRAW, loadingTest.watch);
            return { frames: loadingTest.frames, firstVisible: loadingTest.visible[0], invalid: loadingTest.invalid,
                visiblePhases: [...new Set(loadingTest.visible.map(frame => frame.phase))], expectedGoals: loadingTest.expectedGoals,
                expectedMoves: loadingTest.expectedMoves };
        });
        assert(observed.frames >= 24); assert(observed.firstVisible);
        assert.match(observed.firstVisible.title, /1/); assert.equal(observed.firstVisible.coins, '0');
        assert.equal(observed.firstVisible.moves, observed.expectedMoves); assert.equal(observed.firstVisible.score, '0');
        assert.deepEqual(observed.firstVisible.goals, observed.expectedGoals); assert.equal(observed.firstVisible.emptyStars, 3);
        assert.deepEqual(observed.invalid, []);
        await page.evaluate(()=>{
            const c=loadingTest.controller();c.board.stopGuide();
            loadingTest.piecesBefore=new Map([...c.board.nodes.values()].map(node=>[node.name,node.uuid]));
            loadingTest.tilesBefore=c.board.tileLayer.children.map(node=>node.uuid);
        });
        await gesture(page, await inspect(page, 'findPath', 3)); await ready(page, 'none');
        assert.equal((await inspect(page)).profile.activeRun.board.turn, 1);
        checks.push('Every visible frame uses real level 1 data, and the board accepts a real clearing gesture after retry');
        const refill=await page.evaluate(()=>{
            const c=loadingTest.controller(),state=c.app.snapshot().activeRun.board;
            return {reused:[...c.board.nodes.values()].filter(node=>loadingTest.piecesBefore.get(node.name)===node.uuid).length,
                tilesReused:JSON.stringify(c.board.tileLayer.children.map(node=>node.uuid))===JSON.stringify(loadingTest.tilesBefore),
                correct:state.cells.filter(cell=>cell.active&&cell.piece).every(cell=>{
                    const node=c.board.nodes.get(cell.id),point=c.board.position(cell);
                    return node?.name==='Piece_'+cell.piece.id&&node.activeInHierarchy&&node.position.equals(point,.01);
                }),nodeCount:c.board.pieces.children.length,modelCount:state.cells.filter(cell=>cell.piece).length};
        });
        assert(refill.reused>0);assert(refill.tilesReused);assert(refill.correct);assert.equal(refill.nodeCount,refill.modelCount);
        checks.push('Refill reuses surviving pieces and tiles, removes cleared nodes, and lands every piece at its saved cell');

        await page.evaluate(()=>{
            const c=loadingTest.controller(),load=c.assets.editorUI;
            c.assets.editorUI=function(...args){
                c.assets.editorUI=load;
                return load.apply(this,args).then(()=>new Promise(resolve=>{loadingTest.releaseDialog=resolve;}));
            };
            c.openPause();
        });
        await page.waitForFunction(()=>!!loadingTest.releaseDialog);
        assert.equal(await page.evaluate(()=>loadingTest.controller().busy),true);
        await page.evaluate(()=>{loadingTest.controller().closeDialog();loadingTest.releaseDialog();});
        await ready(page,'none');
        await tap(page,'PauseButton');await ready(page,'pause');
        const beforeDialog=await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
        await page.evaluate(()=>{
            const c=loadingTest.controller(),load=c.assets.editorUI;
            c.assets.editorUI=function(){c.assets.editorUI=load;return Promise.reject(Error('expected dialog download failure'));};
            c.showProfile(()=>c.openPause());
        });
        await ready(page,'pause');
        await tap(page,'JourneyProfile');await ready(page,'profile');
        assert.equal(await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),beforeDialog);
        await page.evaluate(()=>loadingTest.controller().closeDialog());await ready(page,'none');
        checks.push('Cancelling a first dialog load releases input; a failed download retries without changing the saved run');
        const beforeExit=await page.evaluate(async()=>{
            const c=loadingTest.controller(),load=c.assets.loadCommon;
            c.assets.loadCommon=async()=>{throw Error('expected repeated asset failure');};
            try { await c.start(); } finally { c.assets.loadCommon=load; }
            const saved=cc.sys.localStorage.getItem('guolianmeng.local.play.v1');
            c.dialogs.actionNode('DialogClose').emit(cc.Node.EventType.TOUCH_END);
            return saved;
        });
        await page.waitForFunction(()=>cc.director.getScene()?.getComponentInChildren('MapPageController')?.ready);
        assert.equal(await page.evaluate(()=>cc.sys.localStorage.getItem('guolianmeng.local.play.v1')),beforeExit);
        checks.push('Closing a repeated battle load failure returns to the map with the entire attempt intact');
        assert.deepEqual(errors, []);
        fs.mkdirSync('temp/gameplay-checks', { recursive: true });
        const report = { status: 'passed', checks, cold, partial, failed, observed, refill, errors };
        fs.writeFileSync('temp/gameplay-checks/battle-loading.json', JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', checks, frames: observed.frames, errors }));
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
