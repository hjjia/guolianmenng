const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { bestConnection } = require('./helpers/garden-autoplay.cjs');

(async () => {
    const browser = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await browser.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    async function capture(name) {
        if (!process.env.ORCHARD_OPENING_SCREENSHOTS) return;
        fs.mkdirSync(process.env.ORCHARD_OPENING_SCREENSHOTS, { recursive: true });
        await page.screenshot({ path: path.join(process.env.ORCHARD_OPENING_SCREENSHOTS, name + '.png') });
    }
    const ready = id => page.waitForFunction(id => {
        const c = f.get('GameplayScreen')?.controller;
        return c?.level.id === id && c.board && !c.busy && c.dialogs.kind === 'none';
    }, id);
    async function drag(cells) {
        const points = await page.evaluate(ids => {
            const c = f.get('GameplayScreen').controller, b = c.app.snapshot().activeRun.board;
            return ids.map(id => f.point(c.board.root, c.board.position(b.cells.find(cell => cell.id === id))));
        }, cells);
        const input = await page.context().newCDPSession(page);
        try {
            for (const [i, point] of points.entries()) {
                await input.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ ...point, id: 0 }] });
                await page.waitForTimeout(60);
            }
            await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } finally { await input.detach(); }
    }
    async function tapAction(alias) {
        const point = await page.evaluate(name => f.point(f.get('GameplayScreen').controller.dialogs.actionNode(name)), alias);
        await page.touchscreen.tap(point.x, point.y);
    }
    async function finishBoard() {
        for (;;) {
            const move = await page.evaluate(source => {
                const c = f.get('GameplayScreen').controller;
                const board = c.app.snapshot().activeRun.board;
                if (board.status !== 'ready') return null;
                const adjacent = System.get('chunks:///_virtual/BoardTopology.ts').areAdjacent;
                return { turn: board.turn, cells: eval('(' + source + ')')(board, adjacent) || c.app.hint() };
            }, bestConnection.toString());
            if (!move) break;
            assert.ok(move.cells?.length >= 3, '应当有可用的连线');
            await drag(move.cells);
            await page.waitForFunction(turn => {
                const c = f.get('GameplayScreen').controller;
                return !c.busy && c.app.snapshot().activeRun.board.turn > turn;
            }, move.turn);
        }
        await page.waitForFunction(() => f.get('GameplayScreen').controller.dialogs.kind === 'result');
        assert.equal(await page.evaluate(() => f.get('GameplayScreen').controller.app.settlement()?.outcome), 'won');
    }
    async function nextLevel(id) {
        const celebration = () => page.evaluate(() => {
            const overlay = f.get('GameplayScreen').controller.dialogs.current?.root.getComponentInChildren('DiscoveryCelebrationView');
            return overlay?.node.activeInHierarchy ? { point: f.point(overlay.node), title: overlay.heading.string, hint: overlay.dismissHint.string } : null;
        });
        if (id === 'fruit.intro.002') {
            for (const [title, hint] of [['获得图鉴碎片', '轻触继续'], ['图鉴点亮', '轻触关闭']]) {
                const card = await celebration();
                assert.equal(card?.title, title);
                assert.equal(card.hint, hint);
                // Leave each page on screen longer than the former 2.2-second timer.
                await page.waitForTimeout(3200);
                assert.equal((await celebration())?.title, title);
                // The overlay consumes this tap above the underlying Next Level button.
                await tapAction('NextLevel');
                assert.equal(await page.evaluate(() => f.get('GameplayScreen').controller.level.id), 'fruit.intro.001');
            }
            assert.equal(await celebration(), null);
        }
        for (let i = 0; i < 5; i++) {
            const card = await celebration();
            if (!card) break;
            await page.touchscreen.tap(card.point.x, card.point.y);
            await page.waitForTimeout(100);
        }
        assert.equal(await celebration(), null, '图鉴点亮提示应当可以关闭');
        await tapAction('NextLevel');
        await page.waitForFunction(id => {
            const c = f.get('GameplayScreen')?.controller;
            return c?.level.id === id || !!c?.dialogs.actionNode('ContinueAdventure')?.activeInHierarchy;
        }, id);
        if (await page.evaluate(id => f.get('GameplayScreen').controller.level.id !== id, id)) {
            await tapAction('ContinueAdventure');
        }
    }
    try {
        await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: false }, showAccountEntry: false });
        if (process.env.COCOS_WECHAT_CODE) {
            const code = fs.readFileSync(process.env.COCOS_WECHAT_CODE, 'utf8');
            await page.route('**/assets/main/index.js', route => route.fulfill({ contentType: 'application/javascript',
                body: '(function(){\n' + code + '\n}).call(globalThis);' }));
        }
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:18764/');
        await page.waitForFunction(() => window.System);
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.f = { cc, events: [], get: name => cc.director.getScene()?.getComponentInChildren(name),
                point: (node, local = new cc.Vec3()) => {
                    const v = node.getComponent(cc.UITransform).convertToWorldSpaceAR(local), s=cc.view.getVisibleSize();
                    const canvas = document.querySelector('canvas').getBoundingClientRect();
                    return { x: canvas.left + v.x / s.width * canvas.width, y: canvas.top + (1-v.y/s.height)*canvas.height };
                } };
            window.wx = { ...window.wx, reportEvent: (name, data) => f.events.push({ name, ...data }) };
        });
        await page.waitForFunction(() => f.get('LaunchScreen')?.ready);
        await page.evaluate(() => f.get('LaunchScreen').begin());
        await page.waitForFunction(() => f.get('GardenMapController')?.footer?.button.interactable);
        await page.waitForTimeout(250);
        await capture('晨光果园');
        if (process.env.ORCHARD_OPENING_SCREENSHOTS) {
            for (const [stage, name] of [[15, '溪边木桥'], [21, '衔接花溪']]) {
                await page.evaluate(n => f.get('GardenMapController').mapView.focus(n), stage);
                await page.waitForTimeout(350); await capture(name);
            }
            await page.evaluate(() => f.get('GardenMapController').mapView.focus(1));
        }
        const start = await page.evaluate(() => f.point(f.get('GardenMapController').footer.button.node));
        await page.touchscreen.tap(start.x, start.y); await ready('fruit.intro.001');
        const title = () => page.evaluate(() => f.get('GameplayScreen').controller.hud.root.getChildByPath('GoalCard/BridgeDevice/CollectionGuide/OpeningGoal').getComponent(f.cc.Label).string);
        assert.equal(await title(), '收集 12 个苹果');
        const firstGuide = await page.evaluate(() => {
            const c = f.get('GameplayScreen').controller, b = c.board;
            b.advanceIdle(6);
            return { hand: b.guide.active, idle: b.idlePath.length > 0, glove: c.hud.root.getChildByPath('BoosterTray/SwapTool').activeInHierarchy };
        });
        assert.deepEqual(firstGuide, { hand:true, idle:false, glove:false });
        await capture('首关目标');
        await drag(['r0c1','r0c2','r1c2']);
        await page.waitForFunction(() => f.get('GameplayScreen').controller.app.snapshot().activeRun.validConnections === 1);
        await ready('fruit.intro.001'); assert.equal(await title(), '还差 9 个苹果');
        await capture('首连之后');
        const idleBaseline = await page.evaluate(() => f.get('GameplayScreen').controller.app.snapshot().activeRun);
        await page.waitForFunction(() => {
            const board = f.get('GameplayScreen').controller.board;
            return !board.guide.active && board.hintPath.length === 3;
        });
        const suggested = await page.evaluate(() => {
            const c = f.get('GameplayScreen').controller;
            return { path:c.board.hintPath.slice(), run:c.app.snapshot().activeRun };
        });
        assert.deepEqual(suggested.run, idleBaseline);
        await capture('等待五秒的连线提示');
        const held = await page.evaluate(() => {
            const b = f.get('GameplayScreen').controller.board;
            return [2, 10, 60].map(dt => {
                b.advanceIdle(dt);
                return { path: b.hintPath.slice(), segments: b.feedback.connections.size };
            });
        });
        for (const frame of held) assert.deepEqual(frame, { path: suggested.path, segments: 2 });
        const touch = await page.context().newCDPSession(page);
        try {
            const point = await page.evaluate(id => {
                const b = f.get('GameplayScreen').controller.board;
                return f.point(b.root, b.position(b.state.cells.find(cell => cell.id === id)));
            }, suggested.path[0]);
            await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, id: 0 }] });
            assert.deepEqual(await page.evaluate(() => {
                const b = f.get('GameplayScreen').controller.board;
                b.advanceIdle(20);
                return [b.hintPath.length, b.feedback.connections.size, b.selected.length];
            }), [0, 0, 1]);
            await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } finally { await touch.detach(); }
        const resumed = await page.evaluate(() => {
            const c = f.get('GameplayScreen').controller, b = c.board;
            b.advanceIdle(3);
            const waiting = !b.hintPath.length;
            b.advanceIdle(2); b.advanceIdle(1);
            return { waiting, length: b.hintPath.length, run: c.app.snapshot().activeRun };
        });
        assert.deepEqual(resumed, { waiting: true, length: 3, run: idleBaseline });
        await page.evaluate(() => {
            const c = f.get('GameplayScreen').controller, original = c.board.rating.show.bind(c.board.rating);
            f.ratings = [];
            c.board.rating.show = (score, play) => {
                const strongest = original(score, play);
                f.ratings.push({score, label:c.board.rating.tiers.find(n=>n.activeInHierarchy)?.name});
                return strongest;
            };
        });
        const turning = ['r4c4','r4c5','r5c5','r5c6','r6c6','r6c5'];
        await drag(turning);
        await page.waitForFunction(() => f.get('GameplayScreen').controller.app.snapshot().activeRun.validConnections === 2);
        await ready('fruit.intro.001');
        assert.equal(await title(), '还差 3 个苹果');
        const firstSpecial = await page.evaluate(() => {
            const c = f.get('GameplayScreen').controller;
            const cell = c.app.snapshot().activeRun.board.cells.find(cell => cell.piece?.effect);
            return {
                markerVisible: !!cell && !!c.board.nodes.get(cell.id)?.getChildByName('SpecialMarker')?.activeInHierarchy,
                messageVisible: c.hud.root.getChildByName('TransientMessage').activeInHierarchy,
            };
        });
        assert.deepEqual(firstSpecial, { markerVisible: true, messageVisible: false });
        const ratings = await page.evaluate(() => f.ratings);
        assert.equal(ratings.length, 1);
        assert.equal(ratings[0].label, ratings[0].score >= 1000 ? 'Great' : 'Good');
        await finishBoard();
        await nextLevel('fruit.intro.002');
        await ready('fruit.intro.002');
        const measured = await page.evaluate(() => f.events.filter(e=>e.name==='orchard_opening').map(e=>e.step));
        assert.deepEqual(measured.filter(step => step !== 'special_used'),['map','start','ready','link_1','link_2','first_six','win','level_2']);
        await finishBoard();
        await nextLevel('fruit.intro.003');
        await page.waitForFunction(() => f.get('GameplayScreen')?.controller.dialogs.kind === 'intro');
        await tapAction('StartLevel');
        await ready('fruit.intro.003');
        const crates = () => page.evaluate(() => f.get('GameplayScreen').controller.app.snapshot().activeRun.board.crateObjective.remaining);
        assert.equal(await crates(), 1);
        await capture('第三关木箱');
        await drag(['r2c1','r2c2','r2c3']);
        await page.waitForFunction(() => f.get('GameplayScreen').controller.app.snapshot().activeRun.board.turn === 1);
        assert.equal(await crates(), 0);
        await ready('fruit.intro.003'); await finishBoard(); await nextLevel('fruit.intro.004');
        if (await page.evaluate(() => f.get('GameplayScreen').controller.dialogs.kind === 'intro')) await tapAction('StartLevel');
        await ready('fruit.intro.004');
        const glove = await page.evaluate(() => {
            const c = f.get('GameplayScreen').controller, profile = c.app.snapshot(), b = profile.activeRun.board;
            const tool = c.hud.root.getChildByPath('BoosterTray/SwapTool');
            const pair = b.cells.flatMap(a => b.cells.filter(z => z.piece && a.piece && a.piece.kind !== z.piece.kind
                && Math.abs(a.row-z.row)+Math.abs(a.col-z.col) === 1 && !a.cover && !z.cover).map(z => [a,z]))[0];
            return { tool: f.point(tool), visible: tool.activeInHierarchy, stock:profile.inventory.hint, board:b,
                ids:pair.map(c=>c.id), points:pair.map(cell=>f.point(c.board.root, c.board.position(cell))) };
        });
        assert.ok(glove.visible); assert.equal(glove.stock, 1);
        const tapPoint = p => page.touchscreen.tap(p.x,p.y);
        await tapPoint(glove.tool); await tapPoint(glove.points[0]); await tapPoint(glove.tool);
        assert.equal(await page.evaluate(()=>f.get('GameplayScreen').controller.app.snapshot().inventory.hint),glove.stock);
        await tapPoint(glove.tool); await tapPoint(glove.points[0]); await capture('换位手套选中第一颗');
        await tapPoint(glove.points[1]);
        await page.waitForFunction(()=>f.get('GameplayScreen').controller.app.snapshot().activeRun.hintSequence===1);
        await ready('fruit.intro.004');
        const swapped=await page.evaluate(()=>f.get('GameplayScreen').controller.app.snapshot());
        assert.equal(swapped.inventory.hint,glove.stock-1);
        const a=glove.board.cells.find(c=>c.id===glove.ids[0]), b=glove.board.cells.find(c=>c.id===glove.ids[1]);
        [a.piece,b.piece]=[b.piece,a.piece];
        assert.deepEqual(swapped.activeRun.board,glove.board);
        // Use the same cross to try a mixed-colour drag, then a legal drag that triggers off-colour blasts.
        const specialPaths = await page.evaluate(async () => {
            const c=f.get('GameplayScreen').controller, profile=c.app.snapshot(), run=profile.activeRun, b=run.board;
            const adjacent=System.get('chunks:///_virtual/BoardTopology.ts').areAdjacent;
            const ordinary=b.cells.filter(cell=>cell.active && cell.piece && !cell.cover && !cell.fixture);
            const center=ordinary.find(cell=>ordinary.filter(other=>adjacent(b,cell.id,other.id)).length>=4);
            const neighbors=ordinary.filter(other=>adjacent(b,center.id,other.id));
            const [left,wrong,right]=neighbors;
            left.piece.kind=center.piece.kind=right.piece.kind=b.kinds[0]; wrong.piece.kind=b.kinds[1];
            for (const cell of [left,wrong,right]) delete cell.piece.effect;
            center.piece.effect='cross';
            const bursts=ordinary.filter(c=>![left,wrong,right,center].includes(c) && (c.row===center.row || c.col===center.col)).slice(0,3);
            if (bursts.length!==3) throw Error('Fixture needs three off-path blast targets');
            for (const cell of bursts) { cell.piece.kind=b.kinds[1]; cell.piece.effect='burst'; }
            c.app.repository.storage.setItem(c.app.repository.key, JSON.stringify(profile));
            await c.board.render(c.app.snapshot().activeRun.board,c.theme); c.refreshView();
            f.highRatings=[]; const show=c.board.rating.show.bind(c.board.rating);
            c.board.rating.show=(score,play)=>{
                const peak=show(score,play);
                f.highRatings.push({score,peak,label:c.board.rating.tiers.find(n=>n.activeInHierarchy)?.name,
                    clips:c.board.rating.stingers.map(clip=>clip.getDuration())});
                return peak;
            };
            return {wrong:[left.id,center.id,wrong.id], valid:[left.id,center.id,right.id],
                revision:run.boardRevision, score:b.score, steps:b.steps, connections:run.validConnections};
        });
        await drag(specialPaths.wrong);
        const rejected=await page.evaluate(()=>{
            const run=f.get('GameplayScreen').controller.app.snapshot().activeRun;
            return [run.boardRevision,run.board.score,run.board.steps,run.validConnections,f.highRatings.length];
        });
        assert.deepEqual(rejected,[specialPaths.revision,specialPaths.score,specialPaths.steps,specialPaths.connections,0]);
        await drag(specialPaths.valid);
        await page.waitForFunction(()=>f.highRatings.length===1);
        if (process.env.ORCHARD_OPENING_SCREENSHOTS) {
            await page.waitForFunction(() => f.get('GameplayScreen').controller.board.rating.node.getComponent(f.cc.UIOpacity).opacity > 245);
            await capture('同色十字引爆异色特效棋');
        }
        const [peak]=await page.evaluate(()=>f.highRatings);
        assert.ok(peak.score>=4000); assert.equal(peak.peak,true); assert.equal(peak.label,'Unbelievable');
        assert.ok(peak.clips.length===4 && peak.clips.every(seconds=>seconds>0), JSON.stringify(peak));
        assert.deepEqual(errors, []);
        console.log('首关手势教学、自动提示、单步评级、微信漏斗、第四关手套、拒绝十字跨色连线、同色消除引爆异色特效棋和最高档连锁评级均通过。');
    } catch (error) {
        console.error(await page.evaluate(() => ({scene: f.cc.director.getScene()?.name,
            launch: f.get('LaunchScreen')?.statusLabel?.string, map: f.get('GardenMapController')?.statusLabel?.string,
            level: f.get('GameplayScreen')?.controller?.level?.id,
            dialog: f.get('GameplayScreen')?.controller?.dialogs?.kind, events: f.events})).catch(()=>null), errors);
        throw error;
    } finally { await page.unrouteAll({behavior:'wait'}); await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
