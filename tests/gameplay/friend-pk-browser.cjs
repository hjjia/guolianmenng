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
                click: (b) => b.node.emit(cc.Button.EventType.CLICK)
            };
        });
        await page.waitForFunction(() => pkTest.get('LaunchScreen')?.ready);
        await page.evaluate(async () => {
            pkTest.runtime = await System.import('chunks:///_virtual/GameAccountRuntime.ts');
            await pkTest.runtime.authenticateGameAccount();
        });
    };
    const waitPanel = () => page.waitForFunction(() => pkTest.panel() && !pkTest.panel().busy);
    async function tapAction(kind) {
        const point = await page.evaluate((kind) => {
            const { cc } = pkTest;
            const node = kind === 'result' ? pkTest.get('GameplayScreen').controller.dialogs.actionNode('FriendPk')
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
        await activities();
        assert.equal(await page.evaluate(() => pkTest.panel().notice.string), '挑战暂未开放或邀请已失效');
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        assert.deepEqual(await main(), before);
        await activities();
        assert.equal(await page.evaluate(() => pkTest.panel().notice.string), '暂无挑战记录');
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[0]));
        await page.waitForFunction(() => pkTest.panel()?.board && !pkTest.panel().busy);
        await capture('board');
        const id = await page.evaluate(() => pkTest.panel().match.id);
        // A paid shuffle reaches the server, then the response is lost. Retry after leaving the panel.
        let cut = true;
        await page.route(api + '/**/actions', async (route) => {
            if (!cut) return route.continue();
            cut = false;
            const r = await route.fetch();
            assert.equal(r.status(), 200);
            await route.abort();
        });
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[1]));
        await page.waitForFunction(() => pkTest.panel()?.journal.pending && !pkTest.panel().busy);
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        await activities();
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[1]));
        await page.waitForFunction(() => pkTest.panel()?.journal?.pending && !pkTest.panel().busy);
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[0]));
        await page.waitForFunction(() => pkTest.panel()?.journal?.moves.length === 1 && !pkTest.panel().busy);
        async function playUntilTerminal() {
            for (let i = 0; i < 30; i++) {
                const more = await page.evaluate(() => {
                    const p = pkTest.panel(),
                        j = p.journal;
                    if (!j || j.game.snapshot().status !== 'ready') return false;
                    if (j.game.canFinishExploration()) pkTest.click(p.buttons[3]);
                    else p.board.callbacks.submit(j.game.hint());
                    return true;
                });
                if (!more) break;
                await waitPanel();
            }
        }
        await playUntilTerminal();
        assert.equal(await page.evaluate(() => pkTest.panel().journal.game.snapshot().status), 'lost');
        await page.evaluate(() => {
            const ads = System.get('chunks:///_virtual/PlatformAds.ts');
            window.extraOutcome = 'cancelled';
            ads.installRewardedAdProvider({
                platform: 'wechat',
                available: () => true,
                show: async () => window.extraOutcome
            });
            pkTest.click(pkTest.panel().buttons[1]);
        });
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().journal.game.snapshot().adSteps || 0), 0);
        await page.evaluate(() => {
            window.extraOutcome = 'completed';
            pkTest.click(pkTest.panel().buttons[1]);
        });
        await waitPanel();
        assert.equal(await page.evaluate(() => pkTest.panel().journal.game.snapshot().adSteps), 3);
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
        if (!(await page.evaluate(() => pkTest.panel().journal.finishing))) {
            await page.evaluate(() => pkTest.click(pkTest.panel().buttons[0]));
            await waitPanel();
        }
        assert.ok(await page.evaluate(() => pkTest.panel().journal.finishing));
        await page.evaluate(() => pkTest.click(pkTest.panel().buttons[0]));
        await waitPanel();
        await page.waitForFunction(() => pkTest.panel()?.match.status === 'open');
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
        await page.route(api + '/**/friend-pk/' + id + '/challengers/0',
            route => route.fulfill({ json: { data: { records: opponents, hasMore: false } } }));
        await page.route(api + '/**/friend-pk/duel_ui_*', route =>
            route.fulfill({ json: { data: opponents.find(m => route.request().url().endsWith(m.id)) } }));
        await page.evaluate(() => pkTest.click(pkTest.panel().invitation.secondary));
        await waitPanel();
        assert.deepEqual(await page.evaluate(() => pkTest.panel().historyNicknames.slice(0, 2).map(l => l.string)),
            ['小林  已完成', '小陈  挑战中']);
        for (let i = 0; i < opponents.length; i++) {
            await page.evaluate((n) => pkTest.click(pkTest.panel().items[n]), i);
            await waitPanel();
            assert.equal(await page.evaluate(() => pkTest.panel().match.id), opponents[i].id);
            assert.equal(await page.evaluate(() => pkTest.panel().nicknames[1].string), '接招 · ' + opponents[i].guest.name);
            await clickButton(2);
        }
        await clickButton(0);
        assert.equal(await page.evaluate(() => pkTest.panel().match.id), id);
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        await page.evaluate(async () => {
            await pkTest.runtime.authenticateGameAccount();
            pkTest.runtime.reconcileIdleMapProgress();
        });
        await page.evaluate(() => pkTest.click(pkTest.get('LaunchScreen').startButton));
        await page.waitForFunction(() => pkTest.get('MapFeaturesController')?.isPageReady());
        const after = await main();
        assert.deepEqual(after, { ...before, inventory: { ...before.inventory, shuffle: before.inventory.shuffle - 1 } });
        await activities();
        await clickButton(0);
        await playUntilTerminal();
        await clickButton(0);
        assert.equal(await page.evaluate(() => pkTest.panel().match.status), 'uncleared');
        assert.equal(await page.evaluate(() => pkTest.panel().invitation.node.active), false);
        await capture('pk-loss');
        await page.evaluate(() => pkTest.click(pkTest.panel().close));
        await page.waitForFunction(() => !pkTest.panel());
        // A real cloud-confirmed main result opens the same challenge on repeated taps.
        await page.evaluate(async () => {
            const f = pkTest,
                features = f.get('MapFeaturesController'),
                app = features.app;
            const runtime = System.get('chunks:///_virtual/BattleEntry.ts'),
                prefs = System.get('chunks:///_virtual/AdventurePreferences.ts').loadPreferences(f.cc.sys.localStorage);
            await runtime.enterBattle(app, prefs, 'fruit.intro.001', true, () => true);
        });
        await page.waitForFunction(() => pkTest.get('GameplayScreen')?.controller?.board);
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
        const openResult = async () => {
            await tapAction('result');
            await waitPanel();
            await page.waitForFunction(() => pkTest.panel()?.match?.status === 'open');
            return page.evaluate(() => pkTest.panel().match.id);
        };
        for (let i = 0; i < 8; i++) {
            if (!await page.evaluate(() => pkTest.get('DiscoveryCelebrationView')?.node.activeInHierarchy)) break;
            await page.touchscreen.tap(195, 420);
        }
        await page.waitForFunction(() => pkTest.get('GameplayScreen').controller.rewards.rewardNodes.size === 0);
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
                getLaunchOptionsSync: () => ({ query: { friendPk: id } }),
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
