const { managedBrowser } = require('./helpers/managed-browser.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const tag = process.argv[2] || 'after', out = path.resolve('temp/gameplay-checks/garden-scroll');
if (!/^[a-z0-9_-]+$/i.test(tag)) throw Error('Invalid report tag');
fs.mkdirSync(out, { recursive: true });
(async () => {
    const session = await managedBrowser({ headless: true,
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [];
    page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
    if (process.env.COCOS_WECHAT_CODE) await page.route('**/assets/main/index.js', route => route.fulfill({
        path: process.env.COCOS_WECHAT_CODE, contentType: 'application/javascript',
    }));
    const cdp = await page.context().newCDPSession(page);
    try {
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => { window.f = { cc: await System.import('cc') }; });
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('MapPageController')?.ready);
        await page.evaluate(() => f.cc.director.getScene().getComponentInChildren('MapPageController').enterGarden('chapter.fruit.intro'));
        await page.waitForFunction(() => { const g = f.cc.director.getScene()?.getComponentInChildren('GardenMapController'); return g?.model && !g.busy; });
        await page.waitForTimeout(800);
        await page.evaluate(() => {
            const g = f.cc.director.getScene().getComponentInChildren('GardenMapController'); f.g = () => g;
            f.stats = {}; f.cost = {}; f.frames = []; f.active = false;
            const nativeQuery = () => { if (f.active) f.stats.windowQueries = (f.stats.windowQueries || 0) + 1; };
            window.wx = { getWindowInfo() { nativeQuery(); return { windowWidth: innerWidth, windowHeight: innerHeight }; },
                getMenuButtonBoundingClientRect() { nativeQuery(); return { bottom: 64, height: 32 }; } };
            const wrap = (owner, key, label = key) => {
                const fn = owner[key]; owner[key] = function (...args) {
                    if (!f.active) return fn.apply(this, args);
                    const t = performance.now(); f.stats[label] = (f.stats[label] || 0) + 1;
                    try { return fn.apply(this, args); } finally { f.cost[label] = (f.cost[label] || 0) + performance.now() - t; }
                };
            };
            const m = g.mapView;
            wrap(m, 'bindWindow'); wrap(m.background, 'update', 'backgroundUpdate');
            wrap(g.marker, 'showLevel', 'markerRefresh');
            wrap(m.frontier.getComponent('GardenFrontierView'), 'applyTheme', 'fogApply');
            for (const s of m.segments) {
                wrap(s, 'render', 'segmentRender');
                for (const a of s.anchors) {
                    const p = a.getComponentInChildren('GardenLevelPointView'); wrap(p, 'render', 'pointRender');
                    if (p.effect) wrap(p.effect, 'paint', 'effectPaint');
                }
            }
            const proto = f.cc.Node.prototype, destroy = proto.destroy, sibling = proto.setSiblingIndex, position = proto.setPosition;
            const backgrounds = new Set(m.background.nodes.map(n => n.uuid));
            proto.destroy = function (...args) { if (f.active) f.stats.destroy = (f.stats.destroy || 0) + 1; return destroy.apply(this, args); };
            proto.setSiblingIndex = function (...args) {
                const before = this.getSiblingIndex(), result = sibling.apply(this, args);
                if (f.active && before !== this.getSiblingIndex()) f.stats.orderChanges = (f.stats.orderChanges || 0) + 1;
                return result;
            };
            proto.setPosition = function (...args) {
                if (f.active && backgrounds.has(this.uuid)) f.stats.backgroundPositionWrites = (f.stats.backgroundPositionWrites || 0) + 1;
                return position.apply(this, args);
            };
            let previous = 0;
            const frame = now => { if (f.active && previous) f.frames.push(now - previous); previous = f.active ? now : 0; requestAnimationFrame(frame); };
            requestAnimationFrame(frame);
            f.ids = () => ({ segments: m.segments.map(s => s.node.uuid), backgrounds: m.background.nodes.map(n => n.uuid) });
            f.measure = () => { f.stats = {}; f.cost = {}; f.frames = []; f.active = true; };
            f.result = () => {
                f.active = false; const frames = [...f.frames].sort((a, b) => a - b);
                return { counts: f.stats, milliseconds: Object.fromEntries(Object.entries(f.cost).map(([k, v]) => [k, +v.toFixed(2)])),
                    frames: frames.length, frameMedian: frames[Math.floor(frames.length / 2)], frameP95: frames[Math.floor(frames.length * .95)] };
            };
        });
        const cases = [];
        for (const cleared of [12, 1001]) {
            await page.evaluate(cleared => {
                const g = f.g(), p = g.app.snapshot(); p.activeRun = null; p.levels = {};
                for (let n = 1; n <= cleared; n++) p.levels['fruit.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
                f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p));
                g.reloadProgress(); g.mapView.focus(cleared + 1);
            }, cleared);
            await page.waitForTimeout(300);
            const identity = await page.evaluate(() => f.ids()), archive = await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
            await page.evaluate(() => f.measure()); await page.waitForTimeout(500);
            const idle = await page.evaluate(() => f.result());
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SCROLL_CPU || 4) });
            await page.evaluate(() => {
                const m = f.g().mapView, scroll = m.getComponent(f.cc.ScrollView); scroll.stopAutoScroll();
                const y = scroll.getScrollOffset().y, max = scroll.getMaxScrollOffset().y;
                f.startOffset = y; f.endOffset = Math.min(max, y + 4000);
                f.measure(); scroll.scrollToOffset(new f.cc.Vec2(0, f.endOffset), 1.2, false);
            });
            await page.waitForTimeout(1450);
            await page.evaluate(() => f.g().mapView.getComponent(f.cc.ScrollView).scrollToOffset(new f.cc.Vec2(0, f.startOffset), 1.2, false));
            await page.waitForTimeout(1450);
            const scrolling = await page.evaluate(() => f.result());
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
            assert.deepEqual(await page.evaluate(() => f.ids()), identity, 'scrolling must retain both node pools');
            assert.equal(scrolling.counts.destroy || 0, 0);
            assert.equal(await page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1')), archive);
            if (tag !== 'before') {
                assert.ok((scrolling.counts.segmentRender || 0) < (scrolling.counts.bindWindow || 1), 'rebind only when crossing a pooled segment boundary');
                assert.equal(idle.counts.backgroundPositionWrites || 0, 0, 'stationary scenery must not be dirtied every frame');
                assert.equal(scrolling.counts.windowQueries || 0, 0, 'scrolling must not repeatedly query the synchronous WeChat window APIs');
            }
            cases.push({ cleared, identity, idle, scrolling });
        }
        // Real touch input, inertia, level clicks after recycling, and resize still use the same pool.
        await page.evaluate(() => f.g().mapView.focus(1002));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 350 }] });
        for (let i = 1; i <= 14; i++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: 350 + i * 20 }] });
            await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(500);
        const labels = await page.evaluate(() => {
            const m = f.g().mapView, samples = [];
            for (const n of [1, 8, 9, 16, 17, 900, 1002]) { m.focus(n); samples.push(m.levelAnchor(n)?.getComponentInChildren('GardenLevelPointView').numberLabel.string); }
            return samples;
        });
        assert.deepEqual(labels, ['1', '8', '9', '16', '17', '900', '1002']);
        if (tag !== 'before') {
            await page.setViewportSize({ width: 720, height: 1280 }); await page.waitForTimeout(300);
            await page.evaluate(() => { f.previousHud = f.g().mapView.hudViewport; });
            await page.setViewportSize({ width: 360, height: 640 }); await page.waitForTimeout(300);
            assert.ok(await page.evaluate(() => f.g().mapView.hudViewport !== f.previousHud),
                'same-aspect physical resize must invalidate the native safe-area cache');
            await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
        }
        await page.screenshot({ path: path.join(out, tag + '.png') });
        assert.deepEqual(errors, []);
        const report = { tag, simulatedCpuThrottle: Number(process.env.SCROLL_CPU || 4), physicalPhone: false, cases, touchAndRecycling: true, errors };
        fs.writeFileSync(path.join(out, tag + '.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify(report));
    } finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
