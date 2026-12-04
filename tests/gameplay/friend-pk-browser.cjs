const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bestConnection } = require('./helpers/garden-autoplay.cjs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const api = process.env.LOCAL_API_URL,
    url = process.env.COCOS_GAMEPLAY_URL;
if (!api || !url) throw Error('Use the isolated friend-pk-browser backend and built Cocos preview');
(async () => {
    const session = await managedBrowser({
        headless: true,
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl']
    });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const output = 'output/friend-pk-browser';
    fs.mkdirSync(output, { recursive: true });
    const errors = [];
    page.setDefaultTimeout(35000);
    page.on('pageerror', (e) => errors.push(e.message));
    await useLaunchConfiguration(page, {
        account: { enabled: false },
        developmentAccount: {
            enabled: true,
            environment: 'development',
            baseUrl: api,
            gameCode: 'guolianmeng',
            identity: 'cloudtest'
        },
        showAccountEntry: false
    });
    const init = async (address = url) => {
        await page.goto(address, { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.pkTest = {
                cc,
                get: (name) => cc.director.getScene()?.getComponentInChildren(name),
                panel: () => cc.director.getScene()?.getComponentInChildren('FriendPkPanel'),
                battle: () => {
                    const component = cc.director.getScene()?.getComponentInChildren('FriendPkBattle');
                    return component?.node.activeInHierarchy ? component : null;
                },
                click: (b) => b.node.emit(cc.Button.EventType.CLICK)
            };
        });
        await page.waitForFunction(() => pkTest.get('LaunchScreen')?.ready || pkTest.panel());
        await page.evaluate(async () => {
            pkTest.runtime = await System.import('chunks:///_virtual/GameAccountRuntime.ts');
            await pkTest.runtime.authenticateGameAccount();
        });
    };
    const waitPanel = () => page.waitForFunction(() => pkTest.panel()?.entry && !pkTest.panel().busy || pkTest.battle()?.board && !pkTest.battle().busy);
    const waitMap = () => page.waitForFunction(() => pkTest.get('MapFeaturesController')?.isPageReady());
    const waitResult = () => page.waitForFunction(() => pkTest.get('GameplayScreen')?.controller?.dialogs?.actionNode('FriendPk'));
    const waitBattle = () => page.waitForFunction(() => pkTest.battle()?.board && !pkTest.battle().busy);
    // Drafts started by older clients still support paid moves and interrupted settlements.
    async function resumeExistingDraft() {
        await page.evaluate(async () => {
            const panel = pkTest.panel();
            const { createPk } = System.get('chunks:///_virtual/FriendPkData.ts');
            const draft = await createPk({ level: 'fruit.intro.001' }, 'draft-' + crypto.randomUUID(), panel.owner);
            await panel.lobby();
            const row = panel.items[panel.history.findIndex(record => record.id === draft.id)];
            if (!row) throw Error('Draft missing from challenge history');
            pkTest.click(row);
        });
        await waitBattle();
    }
    async function settleCampaign() {
        await page.addScriptTag({ content: 'window.pkBestConnection = ' + bestConnection.toString() });
        await page.evaluate(async () => {
            const s = pkTest.get('GameplayScreen').controller,
                app = s.app;
            for (let i = 0; i < 45 && app.snapshot().activeRun.board.status === 'ready'; i++)
                await app.transact(() => app.submit(pkBestConnection(app.snapshot().activeRun.board, System.get('chunks:///_virtual/BoardTopology.ts').areAdjacent) || app.hint()));
            if (app.snapshot().activeRun.board.status === 'lost') await app.transact(() => app.finalizeLoss());
            await pkTest.runtime.authenticateGameAccount();
            await s.assets.editorUI('battle', [app.settlement().outcome === 'won' ? 'Win' : 'Loss']);
            s.showResult();
        });
        for (let i = 0; i < 8; i++) {
            if (!await page.evaluate(() => pkTest.get('DiscoveryCelebrationView')?.node.activeInHierarchy)) break;
            await page.touchscreen.tap(195, 420);
        }
        await page.waitForFunction(() => pkTest.get('GameplayScreen').controller.rewards.rewardNodes.size === 0);
    }
    async function tapAction(kind) {
        // Scene activation precedes layout and the first painted frame.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const point = await page.evaluate((kind) => {
            const { cc } = pkTest;
            const node = kind === 'result' ? pkTest.get('GameplayScreen').controller.dialogs.actionNode('FriendPk')
                : kind === 'mapPk' ? pkTest.get('MapSideActionsView').friendPkButton.node
                : kind === 'skipGardenHint' ? pkTest.get('MapSideActionsView').gardenHintSkip.node
                : pkTest.panel().invitation.primary.node;
            let ancestor = node;
            while (ancestor && !ancestor.getComponent(cc.Canvas)) ancestor = ancestor.parent;
            const canvas = ancestor.getComponent(cc.Canvas);
            const projected = canvas.cameraComponent.worldToScreen(node.worldPosition);
            const surface = cc.game.canvas, box = surface.getBoundingClientRect();
            return {
                x: box.left + projected.x * box.width / surface.width,
                y: box.bottom - projected.y * box.height / surface.height
            };
        }, kind);
        await page.touchscreen.tap(point.x, point.y);
    }
    const capture = async (name) => {
        await page.waitForTimeout(120);
        await page.screenshot({ path: output + '/' + name + '.png' });
    };
    try {
        await init();
        await page.evaluate(() => pkTest.click(pkTest.get('LaunchScreen').startButton));
        await page.waitForFunction(() => pkTest.get('MapFeaturesController')?.isPageReady());
        const main = () =>
            page.evaluate(() => {
                const s = pkTest.get('MapFeaturesController').app.snapshot();
                return {
                    levels: s.levels,
                    stamina: s.stamina?.lives,
                    coins: s.wallet.coins,
                    inventory: s.inventory,
                    next: s.nextRunSequence
                };
            });
        const before = await main();
        const shortcutLayout = () => page.evaluate(() => {
            const side = pkTest.get('MapSideActionsView'), pk = side.friendPkButton.node;
            const reserved = pk.parent.getChildByName('ArenaEntrySlot');
            const bounds = node => node.getComponent(pkTest.cc.UITransform).getBoundingBoxToWorld();
            const button = bounds(pk), world = bounds(side.worldButton.node);
            const captionsHaveNoPlate = [side.worldButton.node, pk].every(node => {
                const plate = node.getChildByName('CaptionPlate');
                return plate && !plate.activeInHierarchy;
            });
            return captionsHaveNoPlate && pk.activeInHierarchy && side.friendPkButton.interactable && button.yMax < world.yMin &&
                button.xMin > 0 && button.xMax <= pkTest.cc.view.getVisibleSize().width && !reserved.active &&
                !reserved.getComponent(pkTest.cc.Button);
        });
        for (const viewport of [{width:360,height:640}, {width:390,height:844}]) {
            await page.setViewportSize(viewport);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            assert.ok(await shortcutLayout(), 'PK shortcut stays below the garden switch and inside the screen');
        }
        await capture('map-pk-entry');
        async function activities() {
            await page.evaluate(() => pkTest.click(pkTest.get('MapSideActionsView').eventsButton));
            await page.evaluate(() =>
                pkTest.click(pkTest.get('MapActivitiesView').entries.find((b) => b.node.name === 'friendPk'))
            );
            await waitPanel();
        }
        // A client can still return to the map while the old backend has no PK endpoints.
        await page.route(
            api + '/**/friend-pk/history/*',
            (route) => route.fulfill({ status: 404, json: { error: { code: 'not_found' } } }),
            { times: 1 }
        );
        await tapAction('mapPk');
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().intro.string), '对战记录');
        assert.equal(await page.evaluate(() => pkTest.panel().notice.string), '挑战暂未开放或邀请已失效');
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        await waitMap();
        assert.deepEqual(await main(), before);
        await activities();
        assert.equal(await page.evaluate(() => pkTest.panel().notice.string), '暂无挑战记录');
        await resumeExistingDraft();
        await capture('board');
        const id = await page.evaluate(() => pkTest.battle().match.id);
        // A paid shuffle reaches the server, then the response is lost. Retry after leaving the panel.
        let cut = true;
        await page.route(api + '/**/actions', async (route) => {
            if (!cut) return route.continue();
            cut = false;
            const r = await route.fetch();
            assert.equal(r.status(), 200);
            await route.abort();
        });
        await page.evaluate(() => pkTest.battle().hud.actions.shuffle());
        await page.waitForFunction(() => pkTest.battle()?.journal.pending && !pkTest.battle().busy);
        await page.evaluate(() => pkTest.click(pkTest.battle().buttons[1]));
        await page.waitForFunction(() => pkTest.panel()?.historyScreen && pkTest.panel()?.buttons[1].node.active && !pkTest.panel().busy);
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[1]));
        await page.waitForFunction(() => pkTest.battle()?.journal?.pending && !pkTest.battle().busy);
        await page.evaluate(() => pkTest.click(pkTest.battle().buttons[0]));
        await page.waitForFunction(() => pkTest.battle()?.journal?.moves.length === 1 && !pkTest.battle().busy);
        async function playUntilTerminal() {
            for (let i = 0; i < 30; i++) {
                const more = await page.evaluate(() => {
                    const p = pkTest.battle(),
                        j = p?.journal;
                    if (!j || j.game.snapshot().status !== 'ready') return false;
                    if (j.game.canFinishExploration()) p.hud.actions.finish();
                    else p.board.callbacks.submit(j.game.hint());
                    return true;
                });
                if (!more) break;
                await waitPanel();
            }
        }
        await playUntilTerminal();
        assert.equal(await page.evaluate(() => pkTest.battle().journal.game.snapshot().status), 'lost');
        await page.evaluate(() => {
            const ads = System.get('chunks:///_virtual/PlatformAds.ts');
            window.extraOutcome = 'cancelled';
            ads.installRewardedAdProvider({
                platform: 'wechat',
                available: () => true,
                show: async () => window.extraOutcome
            });
            pkTest.click(pkTest.battle().buttons[0]);
        });
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.battle().journal.game.snapshot().adSteps || 0), 0);
        await page.evaluate(() => {
            window.extraOutcome = 'completed';
            pkTest.click(pkTest.battle().buttons[0]);
        });
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.battle().journal.game.snapshot().adSteps), 3);
        await page.route(
            api + '/**/finish',
            async (route) => {
                const response = await route.fetch();
                assert.equal(response.status(), 200);
                await route.abort();
            },
            { times: 1 }
        );
        await playUntilTerminal();
        if (!(await page.evaluate(() => pkTest.battle().journal.finishing))) {
            await page.evaluate(() => pkTest.click(pkTest.battle().buttons[0]));
            await waitPanel();
        }
        assert.ok(await page.evaluate(() => pkTest.battle().journal.finishing));
        await page.evaluate(() => pkTest.click(pkTest.battle().buttons[0]));
        await waitPanel();
        await page.waitForFunction(() => pkTest.panel()?.match?.status === 'open' && !pkTest.panel().busy);
        const report = await page.evaluate(() => pkTest.panel().match.hostResult);
        assert.equal(report.tools.shuffle, 1);
        assert.equal(report.extra, 3);
        assert.ok(report.extraUsed > 0 && report.extraUsed <= 3);
        assert.ok(report.steps > 0);
        assert.equal(report.won, true);
        // The unsupported-browser path previews the card locally, without touching the clipboard.
        await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }));
        await page.evaluate(() => pkTest.click(pkTest.panel().invitation.primary));
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().invitation.heading.string), '邀请预览');
        await page.evaluate(() => {
            Object.defineProperty(navigator, 'share', { configurable: true, value: async (data) => {
                window.browserShare = { ...data, activated: navigator.userActivation.isActive };
            } });
            pkTest.click(pkTest.panel().invitation.primary);
        });
        await waitPanel();
        await capture('settlement');
        await tapAction('send');
        await waitPanel();
        const link = await page.evaluate(() => window.browserShare.url);
        assert.equal(await page.evaluate(() => window.browserShare.activated), true);
        assert.equal(new URL(link).searchParams.get('friendPk'), id);
        await page.evaluate(() => {
            Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('', 'AbortError')) });
            pkTest.click(pkTest.panel().invitation.primary);
        });
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().invitation.note.string), '好友可在 24 小时内接招');
        console.log('Browser invitation: ' + link);
        await page.addInitScript(() => {
            window.wx = { ...window.wx, shareAppMessage: card => { window.receivedCard = card; } };
        });
        await init(link);
        await page.waitForFunction(() => pkTest.panel()?.invitation.card.active && !pkTest.panel().busy);
        assert.equal(await page.evaluate(() => pkTest.panel().match.id), id);
        await tapAction('send');
        await page.waitForFunction(() => !!window.receivedCard);
        assert.equal(await page.evaluate(() => receivedCard.query), 'friendPk=' + id);
        assert.equal(await page.evaluate(() => receivedCard.imageUrlId), undefined);
        const picture = await page.evaluate(() => receivedCard.imageUrl);
        assert.ok(picture.startsWith('data:image/png;base64,'));
        const png = Buffer.from(picture.split(',')[1], 'base64');
        assert.ok(Math.abs(png.readUInt32BE(16) / png.readUInt32BE(20) - 1.25) < .015);
        fs.writeFileSync(output + '/share-card.png', png);
        // The isolated development provider has one account. Exercise the real empty list first,
        // then supply two opponent reports to check row navigation in the built Cocos panel.
        const clickButton = async (i) => {
            await page.evaluate((n) => pkTest.click(pkTest.panel().buttons[n]), i);
            await waitPanel();
        };
        await page.evaluate(() => pkTest.click(pkTest.panel().invitation.secondary));
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().notice.string), '还没有好友接招');
        await clickButton(0);
        const shared = await page.evaluate(() => pkTest.panel().match);
        const opponents = ['小林', '小陈'].map((name, index) => ({
            ...shared, id: 'duel_ui_' + index, inviteId: id, guest: { name, avatar: '' },
            status: index ? 'playing' : 'finished', playUntil: shared.now + 1800000,
            ...(index ? {} : { guestResult: report, winner: 'draw' })
        }));
        opponents.push({ ...opponents[0], id: 'duel_ui_2', guest: { name: '小雨', avatar: '' },
            guestResult: { ...report, won: false, score: report.score + 500 }, winner: 'host' });
        await page.route(api + '/**/friend-pk/' + id + '/challengers/0',
            route => route.fulfill({ json: { data: { records: opponents, hasMore: false } } }));
        await page.route(api + '/**/friend-pk/duel_ui_*', route =>
            route.fulfill({ json: { data: opponents.find(m => route.request().url().endsWith(m.id)) } }));
        await page.evaluate(() => pkTest.click(pkTest.panel().invitation.secondary));
        await waitPanel();
        assert.deepEqual(await page.evaluate(() => pkTest.panel().historyNicknames.slice(0, 2).map(l => l.string)),
            ['小林', '小陈']);
        assert.deepEqual(await page.evaluate(() => pkTest.panel().rowOutcomes.slice(0,2).map(l => l.string)), ['平局','挑战中']);
        assert.equal(await page.evaluate(() => pkTest.panel().rowScores[2].string), report.score + '  /  失败');
        await capture('records');
        await page.evaluate(() => pkTest.click(pkTest.panel().items[0]));
        await waitPanel();
        assert.ok(await page.evaluate(() => {
            const p = pkTest.panel();
            return p.recordDialog.active && p.duelReport.parent === p.detailHome && p.nicknames[1].string === '小林';
        }));
        await capture('record-detail');
        await page.evaluate(() => pkTest.click(pkTest.panel().recordBack));
        await page.evaluate(() => pkTest.click(pkTest.panel().items[1]));
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().match.id), opponents[1].id);
        await clickButton(2);
        await clickButton(0);
        assert.equal(await page.evaluate(() => pkTest.panel().match.id), id);
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        await waitMap();
        const after = await main();
        assert.deepEqual(after, { ...before, inventory: { ...before.inventory, shuffle: before.inventory.shuffle - 1 } });
        await tapAction('mapPk');
        await waitPanel();
        assert.ok(await page.evaluate(invite => pkTest.panel().history.some(match => match.id === invite), id),
            'the map shortcut lists the invitation created earlier');
        await capture('map-pk-history');
        await resumeExistingDraft();
        await playUntilTerminal();
        await page.evaluate(() => {
            System.get('chunks:///_virtual/PlatformAds.ts').installRewardedAdProvider({
                platform: 'wechat', available: () => true, show: async () => 'completed'
            });
            pkTest.click(pkTest.battle().buttons[0]);
        });
        await waitBattle();
        // Spend the remaining extra moves on legal links unrelated to the goal.
        // The server receives the failed replay without a second settlement tap.
        for (let i = 0; i < 3; i++) {
            await page.evaluate(() => {
                const battle = pkTest.battle(), state = battle.journal.game.snapshot();
                const targets = state.objectives.filter(o => o.remaining > 0).map(o => o.kind);
                const cells = state.cells.map(c => targets.includes(c.piece?.kind) ? { ...c, piece: null } : c);
                const topology = System.get('chunks:///_virtual/BoardTopology.ts');
                battle.board.callbacks.submit(topology.findConnection({ ...state, cells }) || battle.journal.game.hint());
            });
            await waitPanel();
        }
        await page.waitForFunction(() => pkTest.panel()?.match?.status === 'uncleared' && !pkTest.panel().busy);
        assert.equal(await page.evaluate(() => pkTest.panel().title.string), '挑战失败');
        assert.equal(await page.evaluate(() => pkTest.panel().match.status), 'uncleared');
        assert.equal(await page.evaluate(() => pkTest.panel().invitation.node.active), false);
        await capture('pk-loss');
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        await waitMap();
        // A real cloud-confirmed main result opens the same challenge on repeated taps.
        await tapAction('mapPk');
        await waitPanel();
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[0]));
        await page.waitForFunction(() => pkTest.get('GameplayScreen')?.controller?.board);
        assert.equal(await page.evaluate(() => pkTest.get('GameplayScreen').controller.app.snapshot().activeRun.context.levelId), 'fruit.intro.001');
        await settleCampaign();
        const openResult = async () => {
            await waitResult();
            await tapAction('result');
            await waitPanel();
            await page.waitForFunction(() => pkTest.panel()?.match?.status === 'open');
            return page.evaluate(() => pkTest.panel().match.id);
        };
        const resultButtons = await page.evaluate(() => {
            const ui = pkTest.get('GameplayScreen').controller.dialogs.content;
            return ['FriendPk', 'NextLevel'].map(action => {
                const node = ui.actionNode(action);
                const box = node.getComponent(pkTest.cc.UITransform).getBoundingBox();
                return { row: node.parent.uuid, left: box.xMin, right: box.xMax, centerY: box.center.y, height: box.height };
            });
        });
        const [inviteButton, nextButton] = resultButtons;
        assert.equal(inviteButton.row, nextButton.row);
        assert.ok(inviteButton.right < nextButton.left, 'separate victory button hit areas');
        assert.ok(Math.abs(inviteButton.centerY - nextButton.centerY) < 2);
        assert.ok(Math.abs(inviteButton.height - nextButton.height) < 3);
        const solo = await page.evaluate(async () => {
            const ui = pkTest.get('GameplayScreen').controller.dialogs.content;
            const next = ui.actionNode('NextLevel'), face = ui.find('NextFace');
            ui.visible('FriendPk', false);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const bounds = next.getComponent(pkTest.cc.UITransform).getBoundingBox();
            const faceWidth = face.getComponent(pkTest.cc.UITransform).width * face.scale.x;
            ui.visible('FriendPk', true);
            return { center: bounds.center.x, width: bounds.width, faceWidth };
        });
        assert.ok(Math.abs(solo.center) < 1 && solo.width > nextButton.right - nextButton.left);
        assert.ok(Math.abs(solo.width - solo.faceWidth) < 2, 'single continuation button stretches with its hit area');
        await capture('main-result');
        // An older backend can still display the real board and return the player to their result.
        await page.route(api + '/**/friend-pk', route => route.fulfill({ status: 404, json: { error: { code: 'not_found' } } }), { times: 1 });
        await page.evaluate(() => pkTest.get('GameplayScreen').controller.dialogs.actionNode('FriendPk').emit(pkTest.cc.Button.EventType.CLICK));
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().invitation.note.string), '当前服务尚未开放好友 PK');
        assert.ok(await page.evaluate(() => pkTest.panel().invitation.card.active && !pkTest.panel().shareImage));
        await page.evaluate(() => pkTest.click(pkTest.panel().invitation.primary));
        await page.waitForFunction(() => !pkTest.panel());
        const original = await openResult();
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        assert.equal(await openResult(), original);
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        await waitResult();
        await page.evaluate(() => pkTest.get('GameplayScreen').controller.dialogs.actionNode('ReplayLevel').emit(pkTest.cc.Button.EventType.CLICK));
        await page.waitForFunction(() => pkTest.get('GameplayScreen')?.controller?.app.snapshot().activeRun?.board.turn === 0);
        await page.evaluate(async () => {
            const s = pkTest.get('GameplayScreen').controller, app = s.app;
            while (app.snapshot().activeRun.board.status === 'ready') await app.transact(() => app.submit(app.hint()));
            if (app.snapshot().activeRun.board.status !== 'lost') throw Error('Expected a main campaign loss');
            await app.transact(() => app.finalizeLoss());
            await s.assets.editorUI('battle', ['Loss']);
            s.showResult();
        });
        assert.equal(await page.evaluate(() => pkTest.get('GameplayScreen').controller.dialogs.actionNode('FriendPk')), null);
        await capture('main-loss');
        await page.addInitScript((id) => {
            window.wx = {
                ...window.wx,
                getLaunchOptionsSync: () => ({ query: { friendPk: new URL(location.href).searchParams.get('friendPk') || id } }),
                onShow: (fn) => {
                    window.simulateWxShow = fn;
                }
            };
        }, id);
        await init();
        await page.waitForFunction(() => pkTest.panel()?.match?.status === 'open' && !pkTest.panel().busy);
        assert.equal(await page.evaluate(() => pkTest.panel().match.id), id);
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        await page.evaluate((other) => window.simulateWxShow({ query: { friendPk: other } }), original);
        await page.waitForFunction((m) => pkTest.panel()?.match?.id === m && !pkTest.panel().busy, original);
        // The development login has one identity. Simulate only the opponent's HTTP responses;
        // Launch, consent, Cocos scene switches, board input, settlement and card capture stay real.
        const visitorId = 'pk_visitor_preview';
        const duelId = 'duel_visitor_test';
        const lockedOpening = await page.evaluate(() => JSON.parse(
            System.get('chunks:///_virtual/FriendPkRules.ts').evaluateJSON(JSON.stringify({ mode: 'opening', level: 'ocean.intro.004' }))
        ));
        const visitor = { ...shared, id: visitorId, level: lockedOpening.level, preview: lockedOpening, role: 'visitor', host: { name: '小满', avatar: '' },
            hostResult: undefined, now: Date.now(), inviteUntil: Date.now()+86400000 };
        let accepts = 0;
        await page.route(api + '/**/friend-pk/'+visitorId, r => r.fulfill({json:{data:visitor}}));
        const challenger = { ...visitor, id:duelId, inviteId:visitorId, role:'guest', status:'playing',
            guest:{name:'小青',avatar:''}, opening:lockedOpening, playUntil:Date.now()+1800000,
            balance:{coins:125, inventory:{hammer:1,hint:1,shuffle:1}} };
        await page.route(api + '/**/friend-pk/'+visitorId+'/accept', r => {
            accepts++; return r.fulfill({json:{data:challenger}});
        });
        const result = { ...challenger, opening:undefined, status:'finished', winner:'host',
            hostResult:report, guestResult:{...report,score:report.score-150} };
        await page.route(api + '/**/friend-pk/'+duelId+'/finish',r=>r.fulfill({json:{data:result}}));
        const visitorLink = new URL(url);
        visitorLink.searchParams.set('friendPk', visitorId);
        await init(visitorLink.href);
        const waitLetter = () => page.waitForFunction(() =>
            pkTest.get('MapFeaturesController')?.isPageReady() && pkTest.panel()?.match?.role === 'visitor' &&
            pkTest.panel().invitation.primary.node.activeInHierarchy && !pkTest.panel().busy);
        await waitLetter();
        assert.equal(accepts, 0);
        const untouched = await main();
        assert.equal(await page.evaluate(level => pkTest.get('MapFeaturesController').app.canEnter(level), lockedOpening.level), false);
        assert.ok(await page.evaluate(() => {
            const panel = pkTest.panel();
            window.letterMap = pkTest.cc.director.getScene();
            return letterMap.name.startsWith('GardenMap') && panel.mapShade.activeInHierarchy
                && !panel.backdropArt.node.activeInHierarchy;
        }), 'a cold share opens the envelope directly over the level map');
        await page.evaluate(() => pkTest.click(pkTest.panel().invitation.close));
        await page.waitForFunction(() => !pkTest.panel());
        assert.equal(await page.evaluate(() => pkTest.cc.director.getScene() === letterMap), true);
        assert.deepEqual(await main(), untouched);
        const expiredId = 'pk_expired_preview';
        await page.route(api + '/**/friend-pk/' + expiredId, route => route.fulfill({
            json: { data: { ...visitor, id: expiredId, status: 'expired', inviteUntil: Date.now() - 1000 } }
        }));
        await page.evaluate(id => window.simulateWxShow({ query: { friendPk: id } }), expiredId);
        await waitLetter();
        assert.equal(await page.evaluate(() => pkTest.panel().invitation.note.string), '这封邀请已结束');
        await tapAction('send');
        await page.waitForFunction(() => !pkTest.panel());
        assert.equal(await page.evaluate(() => pkTest.cc.director.getScene() === letterMap), true);
        await page.route(api + '/**/friend-pk/' + visitorId, route => route.fulfill({
            status: 503, json: { error: { code: 'temporarily_unavailable' } }
        }), { times: 1 });
        await page.evaluate(id => {
            window.simulateWxShow({ query: { friendPk: id } });
            window.simulateWxShow({ query: { friendPk: id } });
        }, visitorId);
        await page.waitForFunction(() => {
            const panel = pkTest.panel();
            return panel?.invitation.primary.node.activeInHierarchy && !panel.busy &&
                panel.invitation.primary.node.getComponentInChildren(pkTest.cc.Label).string === '重试';
        });
        assert.equal(accepts, 0);
        await tapAction('send');
        await waitLetter();
        assert.ok(await page.evaluate(() => pkTest.cc.director.getScene() === letterMap &&
            letterMap.getComponentsInChildren('FriendPkPanel').length === 1),
            'a warm share mounts a single envelope on the existing map');
        assert.equal(accepts,0);
        assert.ok(await page.evaluate(() => pkTest.panel().invitation.heading.string.includes('小满')));
        assert.equal(await page.evaluate(() => pkTest.panel().invitation.board.enabled),false);
        await capture('visitor-envelope');
        await tapAction('send');
        await waitBattle();
        assert.equal(accepts,1);
        assert.ok(await page.evaluate(() => pkTest.cc.director.getScene().name==='Battle' && !!pkTest.battle().hud
            && !pkTest.get('GameplayScreen').controller && !pkTest.panel()));
        await capture('guest-battle');
        await playUntilTerminal();
        if (await page.evaluate(()=>!!pkTest.battle()))
            await page.evaluate(()=>pkTest.click(pkTest.battle().buttons[1]));
        await page.waitForFunction(()=>pkTest.panel()?.match?.status==='finished' && !pkTest.panel().busy);
        assert.equal(await page.evaluate(()=>pkTest.panel().title.string),'好友胜出');
        await capture('guest-result');
        await page.evaluate(()=>{window.receivedCard=null;pkTest.click(pkTest.panel().buttons[1]);});
        await page.waitForFunction(()=>!!window.receivedCard);
        assert.equal(await page.evaluate(()=>receivedCard.query),'friendPk='+visitorId);
        fs.writeFileSync(output+'/result-card.png',Buffer.from(await page.evaluate(()=>receivedCard.imageUrl.split(',')[1]),'base64'));
        for (const viewport of [{width:375,height:667},{width:390,height:844}]) {
            await page.setViewportSize(viewport);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const bounds = await page.evaluate(() => {
                const p=pkTest.panel(), box=node=>node.getComponent(pkTest.cc.UITransform).getBoundingBoxToWorld();
                return { cardBottom:box(p.scorecard).yMin, statsTop:box(p.resultStats[0].node).yMax,
                    statsBottom:box(p.resultStats[0].node).yMin, actionsTop:box(p.buttons[0].node).yMax };
            });
            assert.ok(bounds.cardBottom >= bounds.statsTop && bounds.statsBottom >= bounds.actionsTop, 'score, tool usage and actions occupy separate rows');
        }
        for (const [status, winner, title, garden, gardenName] of [
            ['finished', 'guest', '你赢了', 'ocean', '珊瑚幻海'],
            ['finished', 'draw', '平局', 'pet', '绒绒森境'],
            ['forfeit', 'host', '挑战失败', 'fruit', '晴风果乡']
        ]) {
            const state = await page.evaluate(async ([status, winner, garden]) => {
                const panel = pkTest.panel(), current = panel.match;
                const guestResult = status === 'forfeit' ? undefined :
                    { ...current.hostResult, score: current.hostResult.score + (winner === 'draw' ? 0 : 25) };
                await panel.present({ ...current, status, winner, guestResult, level: garden + '.001' });
                return {
                    title: panel.title.string, level: panel.resultLevel.string,
                    sides: panel.sides.map((side, i) => ({
                        y: panel.portraits[i].node.worldPosition.y, scale: panel.portraits[i].node.worldScale.x,
                        crown: side.crown.activeInHierarchy, gray: side.portraitSurfaces.map(s => s.grayscale)
                    }))
                };
            }, [status, winner, garden]);
            assert.equal(state.title, title);
            assert.equal(state.level, gardenName + ' · 第 1 关');
            const [host, guest] = state.sides;
            const direction = winner === 'draw' ? 0 : winner === 'host' ? 1 : -1;
            assert.equal(Math.sign(host.y - guest.y), direction);
            assert.equal(Math.sign(host.scale - guest.scale), direction);
            for (const [player, side] of [['host', host], ['guest', guest]]) {
                assert.equal(side.crown, winner === player);
                assert.ok(side.gray.every(value => value === (winner !== 'draw' && winner !== player)));
            }
            await capture('result-' + winner);
        }
        const failure = await page.evaluate(async () => {
            const panel = pkTest.panel(), current = panel.match;
            await panel.present({
                ...current, status: 'finished', winner: 'host',
                guestResult: { ...current.hostResult, won: false, score: current.hostResult.score + 800,
                    extra: 0, extraUsed: 0, tools: { hammer: 0, shuffle: 0, hint: 0 } }
            });
            const [host, guest] = panel.resultStats;
            return {
                title: panel.title.string, total: panel.totals[1].string, margin: panel.reason.node.parent.active, guestBadge: guest.extra.node.parent.active,
                guestTools: guest.toolRow.active, hostExtra: host.extra.string, hostShuffle: host.shuffle.string,
                hostIcon: !!host.shuffle.node.parent.getComponentInChildren(pkTest.cc.Sprite)?.spriteFrame
            };
        });
        assert.deepEqual(failure, { title: '挑战失败', total: '失败', margin: false, guestBadge: false, guestTools: false,
            hostExtra: report.extraUsed === report.extra ? '含加步 ' + report.extra : '加步 ' + report.extraUsed + '/' + report.extra, hostShuffle: '×1', hostIcon: true });
        await capture('result-uncleared');
        const allTools = await page.evaluate(async () => {
            const panel = pkTest.panel(), current = panel.match;
            await panel.present({ ...current, guestResult: { ...current.guestResult, won: true, score: current.hostResult.score - 150,
                extra: 3, extraUsed: 1, tools: { hammer: 2, shuffle: 1, hint: 3 } } });
            const usage = panel.resultStats[1];
            return [usage.extra.string, ...[usage.hammer, usage.shuffle, usage.hint]
                .filter(label => label.node.parent.activeInHierarchy).map(label => label.string)];
        });
        assert.deepEqual(allTools, ['加步 1/3', '×2', '×1', '×3']);
        await capture('result-usage');
        assert.ok(await page.evaluate(async () => {
            const panel = pkTest.panel(), winner = panel.sides[0].winningSlot;
            const initial = winner.position.clone(), adjusted = initial.clone();
            adjusted.y += 13;
            winner.setPosition(adjusted);
            try {
                await panel.present(panel.match);
                return panel.sides[0].content.parent === winner && winner.position.y === adjusted.y;
            } finally {
                winner.setPosition(initial);
            }
        }), 'the authored winner position survives a second binding');
        await page.evaluate(match => pkTest.panel().present(match), result);
        const afterGuest = await page.evaluate(() => {
            const { LocalPlaySession } = System.get('chunks:///_virtual/LocalPlaySession.ts');
            const { activeCampaign } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
            const snapshot = LocalPlaySession.browse(pkTest.runtime.gameStorage(), activeCampaign()).snapshot();
            return { levels: snapshot.levels, next: snapshot.nextRunSequence };
        });
        assert.deepEqual(afterGuest, { levels: untouched.levels, next: untouched.next }, 'guest challenges leave main levels untouched');
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[0]));
        await page.waitForFunction(() => pkTest.get('GameplayScreen')?.controller?.board);
        const currentLevel = 'fruit.intro.002';
        assert.equal(await page.evaluate(() => pkTest.get('GameplayScreen').controller.app.snapshot().activeRun.context.levelId), currentLevel,
            'rematch opens the next uncleared level of the player’s garden');
        await settleCampaign();
        await openResult();
        assert.equal(await page.evaluate(() => pkTest.panel().match.level), currentLevel);
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await waitResult();
        await page.evaluate(() => pkTest.get('GameplayScreen').controller.dialogs.actionNode('ResultMap').emit(pkTest.cc.Button.EventType.CLICK));
        await waitMap();
        assert.equal((await main()).levels[currentLevel].clears, 1);
        assert.equal(await page.evaluate(() => System.get('chunks:///_virtual/WorldRoutes.ts')
            .worldRouteFrontier('chapter.fruit.intro', pkTest.get('MapFeaturesController').app.snapshot())), 3);
        await page.evaluate(id => window.simulateWxShow({query:{friendPk:id}}),original);
        await page.waitForFunction(id=>pkTest.panel()?.match?.id===id && !pkTest.panel().busy,original);
        for (const garden of ['chapter.pet.intro', 'chapter.ocean.intro']) {
            await page.evaluate(async garden => {
                const navigation = System.get('chunks:///_virtual/SceneNavigation.ts');
                navigation.selectGardenMap(garden);
                await navigation.loadAdventureScene('GardenMap');
            }, garden);
            await waitMap();
            if (await page.evaluate(() => pkTest.get('MapSideActionsView').gardenHint.activeInHierarchy)) {
                await tapAction('skipGardenHint');
                await page.waitForFunction(() => !pkTest.get('MapSideActionsView').gardenHint.activeInHierarchy);
            }
            assert.ok(await shortcutLayout());
            await tapAction('mapPk');
            await waitPanel();
            assert.equal(await page.evaluate(() => pkTest.panel().intro.string), '对战记录');
            await page.evaluate(() => pkTest.click(pkTest.panel().close));
            await waitMap();
            assert.equal(await page.evaluate(() => pkTest.get('GardenMapController').gardenId), garden);
        }
        assert.deepEqual(errors, []);
        console.log(
            'Cocos map and result entry, durable spend retry, both WeChat entry callbacks and main archive isolation passed'
        );
    } catch (e) {
        console.error(
            await page
                .evaluate(() => {
                    const p = window.pkTest?.panel();
                    return {
                        scene: window.pkTest?.cc.director.getScene()?.name,
                        panel: p?.title?.string,
                        notice: p?.notice?.string,
                        busy: p?.busy,
                        battle: pkTest.battle()?.question.string,
                        errors: window.__errors
                    };
                })
                .catch(() => null)
        );
        await capture('failure').catch(() => {});
        throw e;
    } finally {
        await session.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
