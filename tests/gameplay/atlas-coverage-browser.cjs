/** Real Cocos coverage regression: locked/open realms, joins, resize, flicks and stale offsets. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = 'temp/gameplay-checks/atlas-v3/';
(async () => {
    fs.mkdirSync(out, { recursive: true });
    const browser = await chromium.launch({ headless: true,
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, hasTouch: true });
    const errors = [], reports = [];
    page.on('pageerror', e => errors.push(e.stack || e.message));
    try {
        await page.goto(process.env.PARK_MAP_PREVIEW_URL || 'http://127.0.0.1:8767/maps/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => typeof System !== 'undefined' && !!System.get('chunks:///_virtual/WorldCatalog.ts')?.GARDEN_PLAYTEST, null, { timeout: 60000 });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            System.get('chunks:///_virtual/WorldCatalog.ts').GARDEN_PLAYTEST.unlockAll = false;
            window.f = { cc, a: () => cc.director.getScene()?.getComponentInChildren('AtlasMapView'),
                m: () => cc.director.getScene()?.getComponentInChildren('MapPageController'),
                bounds: n => {
                    const t = n.getComponent(cc.UITransform);
                    const p = t.convertToWorldSpaceAR(new cc.Vec3(-t.width * t.anchorX, -t.height * t.anchorY));
                    const q = t.convertToWorldSpaceAR(new cc.Vec3(t.width * (1 - t.anchorX), t.height * (1 - t.anchorY)));
                    return { left: p.x, right: q.x, bottom: p.y, top: q.y };
                } };
        });
        await page.waitForFunction(() => f.m()?.ready && f.a()?.ready, null, { timeout: 60000 });
        await page.evaluate(() => { f.m().reloadProgress(); window.fresh = f.m().app.snapshot(); });
        const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const coverage = () => page.evaluate(() => {
            const a = f.a(), viewport = f.bounds(a.scroll.content.parent), terrain = f.bounds(a.scroll.content);
            const scenery = a.scroll.content.getChildByName('ScrollScenery');
            const art = scenery.children.map(n => {
                const b = f.bounds(n), sprite = n.getComponent(f.cc.Sprite);
                if (n.name.startsWith('RealmTransition')) { b.top -= 112; b.bottom += 112; }
                return { name: n.name, ...b, active: n.activeInHierarchy, loaded: !!sprite?.spriteFrame?.texture };
            });
            return { viewport, terrain, art, x: a.scroll.content.position.x, offset: a.scroll.getScrollOffset().y,
                max: a.scroll.getMaxScrollOffset().y, title: a.title.string,
                active: a.entries.map(e => e.activeInHierarchy), clouds: a.clouds.filter(Boolean).map(n => n.activeInHierarchy) };
        });
        function check(c) {
            const v = c.viewport, t = c.terrain;
            assert.ok(t.left <= v.left + .5 && t.right >= v.right - .5 && t.bottom <= v.bottom + .5 && t.top >= v.top - .5,
                'content must cover the entire viewport: ' + JSON.stringify(c));
            assert.ok(Math.abs(c.x) < .5, 'vertical map must not drift sideways');
            assert.ok(c.art.every(a => a.active && a.loaded), 'every illustrated layer must be loaded');
            let bottom = v.bottom;
            for (const a of c.art.slice().sort((a, b) => a.bottom - b.bottom)) {
                if (a.top < bottom) continue;
                assert.ok(a.bottom <= bottom + .5, 'opaque terrain/transition coverage cannot have a vertical gap');
                assert.ok(a.left <= v.left + .5 && a.right >= v.right - .5, 'scenery must cover the viewport width');
                bottom = Math.max(bottom, a.top);
                if (bottom >= v.top - .5) break;
            }
            assert.ok(bottom >= v.top - .5, 'scenery must reach the viewport top');
        }
        for (const state of ['fresh', 'forest-open', 'all-open']) {
            await page.evaluate(state => {
                const p = JSON.parse(JSON.stringify(window.fresh));
                p.activeRun = null;
                const clear = t => { for (let n = 1; n <= 6; n++) p.levels[t + '.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 3 }; };
                if (state !== 'fresh') { clear('fruit'); p.character.experience = 30 * 26 * 25; }
                if (state === 'all-open') {
                    clear('pet');
                    p.character.experience = 30 * 76 * 75;
                }
                f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p)); f.m().reloadProgress();
            }, state);
            for (const size of [{ width: 720, height: 1280 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 768, height: 1024 }]) {
                await page.setViewportSize(size); await page.waitForTimeout(220);
                const max = await page.evaluate(() => f.a().scroll.getMaxScrollOffset().y), samples = [];
                for (let y = 0; y <= max + 599; y += 600) {
                    await page.evaluate(y => f.a().scroll.scrollToOffset(new f.cc.Vec2(0, y), 0), Math.min(y, max));
                    await frames(); const c = await coverage(); check(c); samples.push(c.offset);
                }
                const c = await coverage();
                assert.deepEqual(c.clouds, state === 'fresh' ? [true, true] : state === 'forest-open' ? [false, true] : [false, false]);
                assert.equal(c.active.filter(Boolean).length, state === 'fresh' ? 3 : state === 'forest-open' ? 6 : 9);
                reports.push({ state, size, samples, max });
            }
        }
        // Inject an obsolete 2D pan offset, then resize while parked at the far boundary.
        const corrections = await page.evaluate(() => f.a().coverageCorrections);
        await page.evaluate(() => f.a().scroll.content.setPosition(900, 15000, 0));
        await frames(); check(await coverage());
        assert.ok(await page.evaluate(() => f.a().coverageCorrections) > corrections);
        await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(220); check(await coverage());
        // Repeated diagonal finger flicks at both ends must neither reveal blank space nor move x.
        const cdp = await page.context().newCDPSession(page);
        for (const down of [true, true, false, false]) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: down ? 260 : 700 }] });
            for (let i = 1; i <= 15; i++) {
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190 + i * 4, y: down ? 260 + i * 30 : 700 - i * 30 }] });
                await page.waitForTimeout(12);
            }
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForTimeout(350); check(await coverage());
        }
        await page.setViewportSize({ width: 720, height: 1280 }); await page.waitForTimeout(220);
        const ui = await page.evaluate(() => {
            const header = f.m().header.node, dock = f.m().footer.node, b = f.m().footer.button.node;
            const face = b.getChildByName('ContinueFace'), text = f.m().header.coinsLabel;
            return { noHeaderSurface: !header.getChildByName('HeaderSurface').active, noDockSurface: !dock.getChildByName('DockSurface').active,
                coinGap: f.bounds(text.node).left - f.bounds(header.getChildByName('Coin')).right, coinAlign: text.horizontalAlign,
                scaleX: face.scale.x, scaleY: face.scale.y, sourceHeight: face.getComponent(f.cc.UITransform).height, artHeight: face.getComponent(f.cc.Sprite).spriteFrame.originalSize.height,
                rimCount: f.cc.director.getScene().getComponentsInChildren(f.cc.Sprite).filter(s => s.node.name.endsWith('Rim')).length,
                xpIcon: header.getChildByPath('CompactExperience/ExperienceIcon').activeInHierarchy, verticalOnly: !f.a().scroll.horizontal && f.a().scroll.vertical, elastic: f.a().scroll.elastic };
        });
        assert.ok(ui.noHeaderSurface && ui.noDockSurface && ui.xpIcon && ui.verticalOnly); assert.equal(ui.elastic, false);
        assert.equal(ui.coinAlign, 0); assert.ok(ui.coinGap >= 4 && ui.coinGap <= 8);
        assert.equal(ui.scaleX, ui.scaleY); assert.equal(ui.sourceHeight, ui.artHeight); assert.equal(ui.rimCount, 3);
        // Capture the two realm joins and each bottom-dock background, using the actual game renderer.
        for (const [name, y] of [['fruit', 720], ['fruit-forest', 2400], ['forest', 3360], ['forest-ocean', 5040], ['ocean', 5980]]) {
            await page.evaluate(y => {
                const a = f.a(), h = a.scroll.content.parent.getComponent(f.cc.UITransform).height;
                a.scroll.scrollToOffset(new f.cc.Vec2(0, 7440 - y - h / 2), 0);
                a.scroll.node.emit(f.cc.ScrollView.EventType.SCROLLING);
            }, y);
            await frames(); check(await coverage()); await page.screenshot({ path: out + name + '-coverage.png' });
        }
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + 'coverage-report.json', JSON.stringify({ status: 'passed', states: 3, sizes: 4, ui, reports, errors }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', states: 3, sizes: 4, samples: reports.reduce((n, r) => n + r.samples.length, 0), staleOffsetRepaired: true, noBlankEdges: true, ui, errors }));
    } catch (e) {
        await page.screenshot({ path: out + 'coverage-failure.png' }).catch(() => {}); throw e;
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
