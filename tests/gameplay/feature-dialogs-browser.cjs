const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = process.env.FEATURE_DIALOGS_OUT || 'temp/gameplay-checks/feature-dialogs/'; fs.mkdirSync(out, { recursive: true });
const selectedReviews = new Set((process.env.FEATURE_DIALOGS_REVIEW || '').split(',').filter(Boolean));
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] }), browser = session.browser;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], reviews = [];
    page.setDefaultTimeout(60000);
    if (process.env.COCOS_WECHAT_CODE) {
        const code=fs.readFileSync(process.env.COCOS_WECHAT_CODE,'utf8');
        await page.route('**/assets/main/index.js',route=>route.fulfill({contentType:'application/javascript',body:'(function () {\n'+code+'\n}).call(globalThis);\n'}));
    }
    page.on('pageerror', error => errors.push(error.stack || error.message));
    page.on('console', message => { if ((message.type() === 'error' && !message.text().includes('Ignored attempt to cancel')) || message.type() === 'warning' && message.text().startsWith('internal error:')) errors.push(message.text()); });
    const install = () => page.evaluate(async () => {
        const cc = await System.import('cc');
        window.f = { cc, scene: () => cc.director.getScene(), features: () => cc.director.getScene()?.getComponentInChildren('MapFeaturesController'), map: () => cc.director.getScene()?.getComponentInChildren('MapPageController'), shop: () => cc.director.getScene()?.getComponentInChildren('ShopController') };
        f.modal = () => f.shop()?.popup || f.features()?.popup || f.features()?.panel;
    });
    const tap = async name => {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const p = await page.evaluate(name => {
            const walk = n => { if (!n.activeInHierarchy) return null; if (n.name === name) return n; for (const c of n.children) { const hit = walk(c); if (hit) return hit; } return null; };
            const n = name === 'DialogClose' ? f.modal().dialogFrame.closeRoot : walk(f.scene()); if (!n) throw Error('Missing visible ' + name);
            const at = n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), r = document.querySelector('canvas').getBoundingClientRect(), s = f.cc.view.getVisibleSize();
            return { x: r.x + at.x / s.width * r.width, y: r.y + (1 - at.y / s.height) * r.height };
        }, name); await page.touchscreen.tap(p.x, p.y);
    };
    const open = async id => { await page.evaluate(id => f.features().open(id), id); await page.waitForFunction(id => f.features()?.panelId === id && !f.features().busy && f.features().panel?.node.activeInHierarchy, id); };
    const closed = () => page.waitForFunction(() => !f.features()?.panel && !f.features()?.popup);
    const profile = () => page.evaluate(() => (f.shop() || f.map()).app.snapshot());
    const review = async name => {
        if (selectedReviews.size && !selectedReviews.has(name)) return;
        for (const [skinIndex, skin] of ['fruit', 'forest', 'ocean'].entries()) {
            await page.evaluate(skin => f.modal().configureDialog(skin), skin);
            for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 768, height: 1024 }]) {
                await page.setViewportSize(size); await page.waitForTimeout(130);
                const geometry = await page.evaluate(() => {
                    const v = f.modal(), frame = v.dialogFrame, cc = f.cc, s = cc.view.getVisibleSize();
                    const bounds = n => { const b = n.getComponent(cc.UITransform), p = b.convertToWorldSpaceAR(new cc.Vec3()); return { name: n.name, left: p.x - b.width * n.worldScale.x / 2, right: p.x + b.width * n.worldScale.x / 2, bottom: p.y - b.height * n.worldScale.y / 2, top: p.y + b.height * n.worldScale.y / 2 }; };
                    return { screen: s, skin: frame.skin, correctArt: frame.frame.spriteFrame.uuid === frame.frames[frame.skin].uuid, title: frame.titleLabel.string,
                        legacyTitleHidden: !v.fields.find(l => l.node.name === 'Title').node.activeInHierarchy,
                        shells: v.node.getComponentsInChildren('DialogSkinFrame').length,
                        scrim: bounds(frame.backdrop), boxes: [frame.node, frame.closeRoot, ...v.actions.filter(b => b.node.activeInHierarchy).map(b => b.node)].map(bounds),
                        buttonScales: [...frame.primaryButtons, ...frame.secondaryButtons].filter(s => s.node.activeInHierarchy).map(s => [s.node.scale.x, s.node.scale.y]) };
                });
                assert.equal(geometry.skin, skinIndex + 1); assert.equal(geometry.correctArt, true); assert.equal(geometry.shells, 1); assert.equal(geometry.legacyTitleHidden, true); assert.ok(geometry.title);
                for (const b of geometry.boxes) assert.ok(b.left >= -1 && b.right <= geometry.screen.width + 1 && b.bottom >= -1 && b.top <= geometry.screen.height + 1, JSON.stringify({ name, skin, size, ...b }));
                assert.ok(Math.abs(geometry.scrim.top - geometry.screen.height) < 1 && Math.abs(geometry.scrim.bottom) < 1);
                for (const [x, y] of geometry.buttonScales) assert.ok(Math.abs(x - y) < .001);
                await page.screenshot({ path: out + `${name}-${skin}-${size.width}.png` }); reviews.push({ name, skin, size, title: geometry.title });
            }
        }
        await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
    };
    try {
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' }); await install();
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => {
            const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = System.get('chunks:///_virtual/LocalPlaySession.ts'), { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
            const app = new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN), p = app.snapshot();
            for (let n = 1; n <= 70; n++) p.levels['fruit.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 10000, bestStars: 3 };
            p.fruitCampaign = { version: 1, learned: 127, recipes: {} }; p.wallet.coins = 1000; p.materials = { fruitDew: 200 }; p.character.experience = 300;
            f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); app.start('fruit.intro.071'); const q = app.snapshot(); q.stamina.lives = 4; f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(q));
            const prefs = JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1') || '{}'); prefs.location = 'map'; prefs.guideSeen = true; f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify(prefs));
        });
        await tap('StartAdventure'); await page.waitForFunction(() => f.map()?.ready && !f.map().busy);
        for (const id of ['stamina', 'orchard', 'signin', 'spin', 'gifts', 'quests']) { await open(id); await review(id); await tap('DialogClose'); await closed(); }
        await open('signin'); const signedBefore = (await profile()).features.signIn.claimed; await tap('Sign');
        await page.waitForFunction(() => f.features().popup?.node.activeInHierarchy); assert.equal(await page.evaluate(() => f.features().panel.node.activeInHierarchy), false);
        assert.equal((await profile()).features.signIn.claimed, signedBefore + 1); await review('reward'); await tap('DialogClose');
        await page.waitForFunction(() => !f.features().popup && f.features().panel.node.activeInHierarchy);
        await tap('Sign'); assert.equal((await profile()).features.signIn.claimed, signedBefore + 1); await tap('DialogClose'); await closed();
        await open('spin'); const spinBefore = (await profile()).features.spin.sequence; await tap('Spin'); await page.waitForFunction(() => f.features().popup?.node.activeInHierarchy);
        assert.equal((await profile()).features.spin.sequence, spinBefore + 1); await tap('Close'); await page.waitForFunction(() => !f.features().popup && f.features().panel.node.activeInHierarchy); await tap('DialogClose'); await closed();
        await open('gifts'); await tap('Welcome'); await page.waitForFunction(() => f.features().popup?.node.activeInHierarchy); assert.equal((await profile()).features.gifts.filter(id => id === 'welcome').length, 1);
        await tap('DialogClose'); await page.waitForFunction(() => !f.features().popup && f.features().panel.node.activeInHierarchy); await tap('DialogClose'); await closed();
        await page.evaluate(() => f.features().open('shop')); await page.waitForFunction(() => f.shop()?.ready && !f.shop().busy); await tap('TabTools'); await tap('Offer_hint.single');
        await page.waitForFunction(() => f.shop().popup?.node.activeInHierarchy && !f.shop().busy); const purchaseBefore = await profile(); await review('purchase');
        await tap('DialogClose'); assert.deepEqual(await profile(), purchaseBefore); await tap('Offer_hint.single'); await page.waitForFunction(() => f.shop().popup?.node.activeInHierarchy && !f.shop().busy);
        await page.evaluate(() => { f.staleConfirm = f.shop().popup.handler; f.original = f.shop().app.repository.storage; f.shop().app.repository.storage = { getItem: k => f.original.getItem(k), setItem: () => { throw Error('test quota'); } }; });
        await tap('Confirm'); assert.deepEqual(await profile(), purchaseBefore); await page.evaluate(() => f.shop().app.repository.storage = f.original); await tap('Confirm'); await page.waitForFunction(() => f.shop().popup?.dialogFrame.titleLabel.string === '购买成功' && !f.shop().busy);
        const offer = await page.evaluate(() => System.get('chunks:///_virtual/FeatureEconomy.ts').SHOP_OFFERS.find(o => o.id === 'hint.single')), purchased = await profile();
        await page.evaluate(() => f.staleConfirm('Confirm')); assert.deepEqual(await profile(), purchased);
        assert.equal(purchased.wallet.coins, purchaseBefore.wallet.coins - offer.coins); assert.equal(purchased.inventory.hint, purchaseBefore.inventory.hint + offer.reward.hint);
        assert.equal(await page.evaluate(() => f.shop().popup.fields.find(l => l.node.name === 'RewardCount0').string), '×1');
        assert.equal(await page.evaluate(() => f.shop().popup.part('RewardSlot1').active), false);
        await review('purchase-result'); await tap('DialogClose'); assert.deepEqual(await profile(), purchased);
        await page.evaluate(() => { const p = f.shop().app.snapshot(); p.wallet.coins = 15000; f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p)); f.shop().render(); });
        await tap('TabPacks'); await tap('Offer_explorer.pack'); await page.waitForFunction(() => f.shop().popup?.node.activeInHierarchy && !f.shop().busy);
        const packBefore = await profile(); await tap('Confirm'); await page.waitForFunction(() => f.shop().popup?.dialogFrame.titleLabel.string === '购买成功' && !f.shop().busy);
        const packAfter = await profile(); assert.equal(packAfter.wallet.coins, packBefore.wallet.coins - require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js').SHOP_OFFERS.find(o => o.id === 'explorer.pack').coins);
        assert.equal(packAfter.inventory.hammer, packBefore.inventory.hammer + 3); assert.equal(packAfter.inventory.shuffle, packBefore.inventory.shuffle + 5);
        assert.deepEqual(await page.evaluate(() => [0,1].map(i => f.shop().popup.fields.find(l => l.node.name === 'RewardCount' + i).string)), ['×3','×5']);
        await review('pack-result'); await tap('Close'); assert.deepEqual(await profile(), packAfter);

        await page.evaluate(() => { const p = f.shop().app.snapshot(); p.materials.fruitDew = 0; f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p)); }); await tap('TabMaterials');
        await page.waitForFunction(() => f.shop()?.category === 'materials' && !f.shop().loadingCategory); await tap('CraftOne');
        await page.waitForFunction(() => f.shop().popup?.node.activeInHierarchy && !f.shop().busy);
        assert.equal(await page.evaluate(() => f.shop().popup.images.find(s => s.node.name === 'PriceCoin').spriteFrame.uuid === f.shop().materialArt.fruitDew.uuid), true);
        const separated = await page.evaluate(() => { const v = f.shop().popup, a = v.part('Earn'), b = v.part('Cancel'); return a.position.x + a.getComponent(f.cc.UITransform).width / 2 < b.position.x - b.getComponent(f.cc.UITransform).width / 2; }); assert.equal(separated, true);
        await page.screenshot({ path: out + 'material-shortage.png' }); await tap('DialogClose');
        assert.deepEqual(errors, []); fs.writeFileSync(out + 'report.json', JSON.stringify({ status: 'passed', dialogs: 8, skins: 3, viewports: 3, visualCases: reviews.length, reviews, rewardDismissRestoresParent: true, singleRewardClaim: true, spinAndWelcome: true, purchaseRollback: true, purchaseReceipt: true, receiptDismissDoesNotAwardAgain: true, staleConfirmDoesNotChargeAgain: true, twoItemReceipt: true, materialCurrency: true, shortageActionsSeparated: true, errors }, null, 2) + '\n');
        console.log('Eight shared-shell dialogs passed three skins/sizes, rewards, purchase rollback and material currency checks');
    } catch (error) { await page.screenshot({ path: out + 'failure.png' }).catch(() => {}); console.error(errors); console.error(await page.evaluate(() => ({ scene: f?.scene()?.name, panel: f?.features()?.panelId, shop: !!f?.shop(), modal: f?.modal()?.node.name })).catch(() => null)); console.error(error); throw error; }
    finally { await session.close(); }
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
