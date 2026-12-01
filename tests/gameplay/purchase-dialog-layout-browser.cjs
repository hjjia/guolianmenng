/** Raised shared chrome, insufficient funds and a constrained native modal viewport. */
const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const out = process.env.PURCHASE_LAYOUT_OUTPUT || 'output/dialog-layout-review-2026-12-01/purchase-layout';
(async () => {
    fs.mkdirSync(out, { recursive: true });
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [];
    page.setDefaultTimeout(45000); page.on('pageerror', error => errors.push(error.message));
    const saved = () => page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
    try {
        await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: false }, showAccountEntry: false });
        await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:18841/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            const cc = await System.import('cc'); window.f = { cc, get: name => cc.director.getScene()?.getComponentInChildren(name) };
            f.h = () => f.get('ShopController'); f.nodes = node => [node, ...node.children.flatMap(f.nodes)];
            f.find = name => f.nodes(cc.director.getScene()).find(node => node.name === name && node.activeInHierarchy);
        });
        await page.waitForFunction(() => f.get('LaunchScreen')?.ready); await page.evaluate(() => f.get('LaunchScreen').begin());
        await page.waitForFunction(() => f.get('MapFeaturesController')?.side && !f.get('MapFeaturesController').busy);
        await page.evaluate(() => f.get('MapFeaturesController').open('shop'));
        await page.waitForFunction(() => f.h()?.ready && !f.h().loadingPageArt);
        assert.equal(await page.evaluate(() => f.h().app.snapshot().wallet.coins), 0);
        const before = await saved();
        await page.evaluate(() => f.h().act('shop-product', 'hint.single'));
        await page.waitForFunction(() => !!f.find('ConfirmPurchase')); await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => f.find('ConfirmPurchase').getComponent(f.cc.Button).interactable), false);
        assert.match(await page.evaluate(() => f.find('PurchaseBalance').getComponent(f.cc.Label).string), /金币不足/);
        assert.equal(await saved(), before);
        const authors = await page.evaluate(() => {
            const shell = f.h().modal.getComponent('GrowthDialogShell'), frame = shell.frame, widget = frame.titleArea.getComponent(f.cc.Widget);
            const font = frame.titleLabel.fontSize, top = widget.top;
            frame.titleLabel.fontSize = font + 2; widget.top = top - 3;
            for (let i = 0; i < 3; i++) { frame.rebuild(); shell.refresh(); }
            const retained = frame.titleLabel.fontSize === font + 2 && widget.top === top - 3;
            frame.titleLabel.fontSize = font; widget.top = top; frame.rebuild(); shell.refresh(); return retained;
        });
        assert.equal(authors, true); await page.screenshot({ path: out + '/purchase-insufficient.png' });
        await page.setViewportSize({ width: 320, height: 420 });
        await page.evaluate(() => {
            globalThis.wx = { getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight }), getMenuButtonBoundingClientRect: () => ({ bottom: 76, height: 32 }) };
            f.cc.sys.getSafeAreaRect = () => { const s = f.cc.view.getVisibleSize(), bottom = 34 * s.height / innerHeight; return new f.cc.Rect(0, bottom, s.width, s.height - bottom); };
            f.h().editorView.fit(); f.h().editorView.flush();
        });
        await page.waitForTimeout(200);
        await page.evaluate(() => f.find('ModalScroll').getComponent(f.cc.ScrollView).scrollToBottom(0));
        await page.waitForTimeout(100);
        const layout = await page.evaluate(() => {
            const box = node => { const t = node.getComponent(f.cc.UITransform), points = [[0, 0], [1, 1]].map(([x, y]) => t.convertToWorldSpaceAR(new f.cc.Vec3((x - t.anchorX) * t.width, (y - t.anchorY) * t.height))); return { low: points[0].y, high: points[1].y }; };
            const shell = f.h().modal.getComponent('GrowthDialogShell'), scroll = f.find('ModalScroll').getComponent(f.cc.ScrollView), size = f.cc.view.getVisibleSize();
            return { title: box(shell.frame.titleArea), close: box(shell.closeNode), viewport: box(scroll.node), controls: ['CancelPurchase', 'ConfirmPurchase'].map(name => box(f.find(name))), offset: scroll.getScrollOffset().y, maximum: scroll.getMaxScrollOffset().y, bottom: 34 * size.height / innerHeight, top: size.height - 76 * size.height / innerHeight };
        });
        assert.ok(layout.maximum > 0, 'The constrained screen must exercise a genuinely scrollable dialog body.');
        assert.ok([layout.title, layout.close, ...layout.controls].every(box => box.low >= layout.bottom - 1 && box.high <= layout.top + 1), JSON.stringify(layout));
        assert.ok(layout.controls.every(box => box.low >= layout.viewport.low - 1 && box.high <= layout.viewport.high + 1), JSON.stringify(layout));
        await page.screenshot({ path: out + '/purchase-insufficient-320x420-wechat.png' });
        await page.evaluate(() => f.find('CancelPurchase').emit(f.cc.Button.EventType.CLICK));
        await page.waitForFunction(() => !f.h().modal); assert.equal(await saved(), before); assert.deepEqual(errors, []);
        fs.writeFileSync(out + '/report.json', JSON.stringify({ status: 'passed', checks: ['Insufficient funds stays disabled and spends nothing.', 'Native shared title edits survive repeated refreshes.', 'A constrained safe-area dialog scrolls both actions fully into view.'], layout, errors, realWechatDeviceVerified: false }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', checks: 3, errors }));
    } catch (error) { await page.screenshot({ path: out + '/failure.png' }).catch(() => {}); throw error; }
    finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
