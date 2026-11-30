const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { gesture } = require('./browser-helpers.cjs');
const { mechanicConnection } = require('./helpers/garden-mechanics-autoplay.cjs');
const { areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = 'temp/gameplay-checks/ocean-economy/'; fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [];
    page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
    const tap = async name => { const at = await page.evaluate(name => {
        const find = n => { if (!n.activeInHierarchy) return null; if (n.name === name) return n; for (const c of n.children) { const r = find(c); if (r) return r; } return null; };
        const n = f.b()?.dialogs.actionNode(name) || find(f.scene()); if (!n) throw Error('Missing ' + name);
        const p = n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), r = document.querySelector('canvas').getBoundingClientRect(), s = f.cc.view.getVisibleSize();
        return { x: r.x + p.x / s.width * r.width, y: r.y + (1 - p.y / s.height) * r.height };
    }, name); await page.touchscreen.tap(at.x, at.y); };
    const profile = () => page.evaluate(() => (f.shop() || f.bag() || f.b()).app.snapshot());
    const ready = kind => page.waitForFunction(kind => kind === 'shop' ? f.shop()?.ready && !f.shop().busy : kind === 'bag' ? f.bag()?.ready && !f.bag().busy : f.b()?.board && !f.b().busy && f.b().dialogs.kind === kind, kind);
    const receipt = async (title, amount) => { await page.waitForFunction(title => f.shop()?.popup?.dialogFrame.titleLabel.string === title && !f.shop().busy, title);
        assert.equal(await page.evaluate(() => f.shop().popup.fields.find(l => l.node.name === 'RewardCount0').string), '×' + amount); await tap('Close'); };
    try {
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8879/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => { const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(), b: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller,
            shop: () => cc.director.getScene()?.getComponentInChildren('ShopController'), bag: () => cc.director.getScene()?.getComponentInChildren('BackpackController') }; });
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => { const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = System.get('chunks:///_virtual/LocalPlaySession.ts'), { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts');
            const p = new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN).snapshot(); p.character.experience = 200000; p.materials = { fruitDew: 33, forestEmblem: 17, tidalCrystal: 260 };
            for (let n = 1; n <= 20; n++) p.levels['ocean.intro.' + String(n).padStart(3,'0')] = { clears: 1, bestScore: 1000, bestStars: 1 };
            delete p.levels['ocean.intro.001']; p.levels['ocean.intro.021']={clears:1,bestScore:1000,bestStars:1};
            p.otherGardens = { version: 1, recipes: {}, forestBridgeLearned: true, forestBridgePracticed: true }; p.tutorial = { firstConnectionComplete: true };
            const worlds = System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_WORLDS;
            p.discoveries = { known: worlds.flatMap(w => [w.id, ...w.districts.map(d => d.id)]), pending: [] };
            f.cc.sys.localStorage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN).start('ocean.intro.001');
            f.cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1', JSON.stringify({ location: 'game', language: 'zh', guideSeen: true }));
            f.scene().getComponentInChildren('LaunchScreen').begin(); });
        await ready('intro'); await tap('StartLevel'); await ready('none');
        while ((await profile()).activeRun.board.status === 'ready') { await gesture(page, mechanicConnection((await profile()).activeRun.board, areAdjacent)); await page.waitForFunction(() => !f.b().busy); }
        await ready('result'); console.log('Ocean victory settled'); const won = await profile(); assert.equal(won.activeRun.board.status, 'won'); assert.ok(won.activeRun.context.oceanReward); assert.equal(won.materials.tidalCrystal, 260 + won.activeRun.settlement.tidalCrystal); assert.ok(won.activeRun.settlement.tidalCrystal > 0);
        assert.equal(await page.evaluate(() => f.b().dialogs.content.find('DewIcon').getComponent(f.cc.Sprite).spriteFrame.uuid === f.b().art.tidalCrystal.uuid), true);
        assert.equal(await page.evaluate(() => f.b().dialogs.content.find('DewValue').parent.position.y), -58);
        assert.equal(await page.evaluate(()=>f.b().dialogs.content.find('ScoreValue').getComponent(f.cc.Label).string), String(won.activeRun.settlement.score));
        const columns=await page.evaluate(()=>{const u=f.b().dialogs.content,c=f.cc;return ['CoinValue','DewValue','ExperienceValue'].map(name=>{const n=u.find(name),label=n.getComponent(c.Label);return{y:n.parent.position.y,x:n.position.x,size:label.fontSize,ink:[label.color.r,label.color.g,label.color.b],worldY:n.worldPosition.y};});});
        assert.ok(columns.every(c=>c.y===-58&&c.x===0&&c.size>=40&&c.ink[0]<150));assert.ok(Math.max(...columns.map(c=>c.worldY))-Math.min(...columns.map(c=>c.worldY))<.01);
        await page.screenshot({ path: out + 'pearl-reward.png' });
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openBackpack({ scene: 'GardenMap', theme: 'ocean', gardenId: 'chapter.ocean.intro', offset: 0 }));
        await ready('bag'); await tap('Tab_materials'); await tap('material.tidalCrystal');
        assert.equal(await page.evaluate(() => f.bag().view.fields.find(l => l.node.name === 'DetailActionText').string), '前往海洋工坊');
        await page.screenshot({ path: out + 'ocean-material-backpack.png' }); await tap('DetailAction'); await ready('shop'); console.log('Ocean workshop ready');
        assert.equal(await page.evaluate(() => f.shop().view.fields.find(l => l.node.name === 'ShopTitle').string), '海洋工坊');
        assert.equal(await page.evaluate(() => f.shop().view.part('Products').getChildByName('CraftRecipe').getComponent('FeaturePanelView').fields.find(l => l.node.name === 'Title').string), '海潮合成');
        for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }]) { await page.setViewportSize(size); await page.waitForTimeout(180); await page.screenshot({ path: out + 'workshop-' + size.width + '.png' }); }
        await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(180); await tap('CraftFive');
        await page.waitForFunction(() => f.shop()?.popup && !f.shop().busy); const before = await profile();
        await page.evaluate(() => { const a = f.shop().app; f.storage = a.repository.storage; a.repository.storage = { getItem: k => f.storage.getItem(k), setItem: () => { throw Error('quota'); } }; });
        await tap('Confirm'); await page.waitForTimeout(100); assert.deepEqual(await profile(), before);
        await page.evaluate(() => f.shop().app.repository.storage = f.storage); await tap('Confirm'); await receipt('合成成功', 6);
        assert.equal((await profile()).materials.tideBadge, 6); assert.equal((await profile()).materials.fruitDew, 33); assert.equal((await profile()).materials.forestEmblem, 17);
        await tap('Offer_ocean.ocean-warden-boy'); await page.waitForFunction(() => f.shop()?.popup && !f.shop().busy); await tap('Confirm'); await receipt('兑换成功', 1);
        assert.equal(await page.evaluate(() => System.get('chunks:///_virtual/AdventurePreferences.ts').loadPreferences(f.cc.sys.localStorage).avatar), 'boy');
        assert.equal((await profile()).materials.tideBadge, 0); assert.deepEqual((await profile()).workshop.ownedAvatars, ['ocean-warden-boy']);
        await tap('Back'); await ready('bag'); await tap('Tab_avatars'); await tap('avatar.ocean-warden-boy'); await tap('DetailAction');
        assert.equal(await page.evaluate(() => f.bag().preferences.avatar), 'ocean-warden-boy');
        assert.match(await page.evaluate(() => f.bag().view.fields.find(l => l.node.name === 'DetailOwnership').string), /海洋限定/);
        const saved = await profile(); assert.deepEqual(await page.evaluate(() => { const { LocalPlaySession } = System.get('chunks:///_virtual/LocalPlaySession.ts'), { LOCAL_CAMPAIGN } = System.get('chunks:///_virtual/LocalLevelCatalog.ts'); return new LocalPlaySession(f.cc.sys.localStorage, LOCAL_CAMPAIGN).snapshot(); }), saved);
        await page.screenshot({ path: out + 'ocean-avatar-equipped.png' }); assert.deepEqual(errors, []);
        await tap('Tab_materials'); await tap('material.tidalCrystal'); await tap('DetailAction'); await ready('shop'); await tap('CraftFive');
        await page.waitForFunction(() => f.shop()?.popup && !f.shop().busy); assert.equal(await page.evaluate(() => f.shop().popup.fields.find(l=>l.node.name==='Earn').string), '去送珠'); await tap('Earn');
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('GardenMapController')?.model && !f.scene().getComponentInChildren('GardenMapController').busy);
        assert.equal(await page.evaluate(() => f.scene().getComponentInChildren('GardenMapController').model.gardenId), 'chapter.ocean.intro');
        const after = await page.evaluate(() => f.scene().getComponentInChildren('GardenMapController').app.snapshot());
        for (const key of ['wallet', 'materials', 'inventory', 'workshop', 'activeRun']) assert.deepEqual(after[key], saved[key]);
        await page.screenshot({ path: out + 'ocean-earning-route.png' });
        fs.writeFileSync(out + 'report.json', JSON.stringify({ status: 'passed', tidalCrystalReward: won.activeRun.settlement.tidalCrystal, quotaRollback: true, craftAndExchange: true, avatarEquipped: true, exactRestore: true, earningRoute: true, errors }, null, 2));
        console.log('Ocean rewards, backpack, workshop, failed-save rollback, receipts and permanent avatar passed');
    } catch (e) { await page.screenshot({ path: out + 'failure.png' }).catch(() => {}); throw e; } finally { await session.close(); }
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
