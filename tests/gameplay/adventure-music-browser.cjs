const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = 'temp/gameplay-checks/adventure-music/'; fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true,
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], checks = [];
    page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
    if (process.env.COCOS_WECHAT_CODE) await page.route('**/assets/main/index.js', route => route.fulfill({ path: process.env.COCOS_WECHAT_CODE, contentType: 'application/javascript' }));
    await page.addInitScript(() => {
        window.audioFocus = { begin: new Set(), end: new Set() };
        window.wx = { onAudioInterruptionBegin: fn => audioFocus.begin.add(fn), offAudioInterruptionBegin: fn => audioFocus.begin.delete(fn),
            onAudioInterruptionEnd: fn => audioFocus.end.add(fn), offAudioInterruptionEnd: fn => audioFocus.end.delete(fn) };
    });
    const playing = () => page.waitForFunction(() => f.music().source.playing, null, { timeout: 10000 });
    const quiet = async milliseconds => { await page.waitForTimeout(100); assert.equal(await page.evaluate(() => f.music().source.playing), false); await page.waitForTimeout(milliseconds); assert.equal(await page.evaluate(() => f.music().source.playing), false); };
    const passed = text => { checks.push(text); console.log(text); };
    try {
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'); window.f = { cc,
                music: () => System.get('chunks:///_virtual/AdventureMusic.ts').AdventureMusic.instance,
                Music: () => System.get('chunks:///_virtual/AdventureMusic.ts').AdventureMusic,
                scene: () => cc.director.getScene() };
        });
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready && f.music()?.source.clip);
        await page.touchscreen.tap(10, 450); await playing();
        await page.evaluate(() => {
            f.id = f.music().node.uuid; f.source = f.music().source; f.calls = 0;
            const play = f.source.play; f.source.play = function () { f.calls++; return play.call(this); };
        });
        const initialTime = await page.evaluate(() => f.source.currentTime);
        await page.waitForTimeout(1200);
        assert.ok(await page.evaluate(t => f.source.currentTime > t + .5, initialTime));
        assert.equal(await page.evaluate(() => f.calls), 0, 'healthy playback is not restarted by the watchdog');
        passed('a real AudioSource advances and the health check never restarts healthy music');

        for (const method of ['pause', 'stop']) {
            const calls = await page.evaluate(method => { const n = f.calls; f.source[method](); return n; }, method);
            await page.waitForFunction(n => f.calls > n && f.source.playing, calls);
            assert.equal(await page.evaluate(() => f.calls), calls + 1);
        }
        passed('unexpected pause and stop both recover without switching scenes or changing preferences');
        // The source track is ~30 seconds. Verify the real loop across its end boundary.
        await page.evaluate(() => { f.source.currentTime = f.source.duration - .35; }); await page.waitForTimeout(1000);
        assert.equal(await page.evaluate(() => f.source.loop && f.source.playing && f.source.currentTime < 3), true);
        passed('the actual 30-second track loops across its end boundary');

        const focusCalls = await page.evaluate(() => { audioFocus.begin.forEach(fn => fn()); return f.calls; });
        await quiet(1200); assert.equal(await page.evaluate(() => f.calls), focusCalls);
        await page.evaluate(() => audioFocus.end.forEach(fn => fn())); await playing();
        await page.evaluate(() => f.cc.game.emit(f.cc.Game.EVENT_HIDE)); await quiet(1200);
        await page.evaluate(() => f.cc.game.emit(f.cc.Game.EVENT_SHOW)); await playing();
        const shownCalls = await page.evaluate(() => f.calls);
        await page.evaluate(() => f.cc.game.emit(f.cc.Game.EVENT_SHOW)); await page.waitForTimeout(300);
        assert.equal(await page.evaluate(() => f.calls), shownCalls);
        passed('audio interruption and backgrounding stay paused until focus returns; repeated show does not replay');

        for (const outcome of ['completed', 'cancelled', 'failed', 'throw']) {
            await page.evaluate(async outcome => {
                const ads = System.get('chunks:///_virtual/PlatformAds.ts');
                ads.installRewardedAdProvider({ platform: 'audio-test', available: () => true,
                    show: () => new Promise((resolve, reject) => { f.closeAd = () => outcome === 'throw' ? reject(Error('test display failure')) : resolve(outcome); }) });
                f.ad = (await ads.platformAds()).provider.show('stamina').catch(() => 'thrown');
            }, outcome);
            await page.evaluate(() => { audioFocus.end.forEach(fn => fn()); f.cc.game.emit(f.cc.Game.EVENT_SHOW); });
            await quiet(1100);
            await page.evaluate(() => f.closeAd()); await playing();
            assert.equal(await page.evaluate(() => f.ad), outcome === 'throw' ? 'thrown' : outcome);
        }
        await page.evaluate(() => { f.releaseA = f.Music().suspendForAd(); f.releaseB = f.Music().suspendForAd(); f.releaseA(); f.releaseA(); });
        await quiet(1100); await page.evaluate(() => f.releaseB()); await playing();
        passed('ads retain audio focus through completion, cancel and failures; duplicate releases cannot resume overlapping ads early');

        await page.evaluate(() => {
            const prefs = System.get('chunks:///_virtual/AdventurePreferences.ts'), p = prefs.loadPreferences(f.cc.sys.localStorage);
            p.sound = false; prefs.savePreferences(f.cc.sys.localStorage, p); f.Music().configure(false);
            audioFocus.begin.forEach(fn => fn()); audioFocus.end.forEach(fn => fn()); f.cc.game.emit(f.cc.Game.EVENT_SHOW);
        });
        await quiet(1100);
        await page.evaluate(() => {
            const prefs = System.get('chunks:///_virtual/AdventurePreferences.ts'), p = prefs.loadPreferences(f.cc.sys.localStorage);
            p.sound = true; prefs.savePreferences(f.cc.sys.localStorage, p); f.Music().configure(true);
        }); await playing();
        passed('mute survives focus recovery and foregrounding; explicitly enabling sound resumes playback');

        const ready = scene => page.waitForFunction(scene => {
            if (f.scene()?.name !== scene) return false;
            const names = { AtlasMap: 'MapPageController', GardenMap: 'GardenMapController', Battle: 'GameplayScreen', Shop: 'ShopController', Backpack: 'BackpackController' };
            const c = f.scene().getComponentInChildren(names[scene]); return scene === 'Battle' ? c?.controller?.board && !c.controller.busy : c && !c.busy && (scene === 'GardenMap' ? c.model : c.ready);
        }, scene);
        const calls = await page.evaluate(() => f.calls);
        await page.evaluate(() => f.scene().getComponentInChildren('LaunchScreen').begin()); await ready('AtlasMap');
        await page.evaluate(() => f.scene().getComponentInChildren('MapPageController').enterGarden('chapter.fruit.intro')); await ready('GardenMap');
        await page.evaluate(() => f.scene().getComponentInChildren('GardenMapController').continueAdventure()); await ready('Battle');
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openShop({ scene: 'GardenMap', theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 })); await ready('Shop');
        await page.evaluate(() => System.get('chunks:///_virtual/SceneNavigation.ts').openBackpack({ scene: 'GardenMap', theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 })); await ready('Backpack');
        assert.equal(await page.evaluate(() => f.music().node.uuid), await page.evaluate(() => f.id));
        assert.equal(await page.evaluate(() => f.music().source === f.source && f.source.playing), true);
        assert.equal(await page.evaluate(() => f.calls), calls, 'scene changes must not restart the persistent music source');
        assert.deepEqual(await page.evaluate(() => [audioFocus.begin.size, audioFocus.end.size]), [1, 1]);
        passed('all six scenes retain one playing music source and one pair of native interruption listeners');
        assert.deepEqual(errors, []);
        const report = { status: 'passed', realCocosAudioSource: true, nativeSdkSimulation: true, checks, errors };
        fs.writeFileSync(out + 'report.json', JSON.stringify(report, null, 2) + '\n');
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
