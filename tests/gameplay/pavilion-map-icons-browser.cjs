/** Verify the artwork bound to the controls players actually see on the garden map. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');

const shortcuts = [
    ['ShopEntry', 'ShopEntryIcon', 'map-hud-ui/art/shop'],
    ['CampEntry', 'CampEntryIcon', 'map-hud-ui/art/map-album'],
    ['BackpackEntry', 'BackpackEntryIcon', 'map-features/icons/backpack'],
    ['WorldEntry', 'WorldEntryIcon', 'world-map-ui/ui/nav_gardens_v2'],
    ['DailyEntry', 'ShortcutIcon', 'map-features/icons/signin'],
    ['EventsEntry', 'ShortcutIcon', 'growth-ui/art/IC-07-green'],
];
const frames = {
    'Settings/Gear': 'map-hud-ui/art/map-settings',
    'Continue/ContinueFace': 'map-hud-ui/art/continue-frame',
};
for (const [button, icon, art] of shortcuts) {
    frames[button + '/' + icon] = art;
    frames[button + '/ShortcutCloud'] = 'map-hud-ui/art/map-cloud';
}
const expected = Object.fromEntries(Object.entries(frames).map(([key, file]) => [
    key, JSON.parse(fs.readFileSync('assets/bundles/' + file + '.webp.meta')).uuid + '@f9941',
]));

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    let page;
    try {
        page = await session.browser.newPage({ viewport: { width: 390, height: 844 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await useLaunchConfiguration(page, { account: { enabled: false }, developmentAccount: { enabled: false }, showAccountEntry: false });
        await page.goto(process.env.GAMEPLAY_PREVIEW_URL || 'http://127.0.0.1:8767/');
        await page.waitForFunction(() => window.System);
        await page.evaluate(async () => { window.cc = await System.import('cc'); });
        await page.waitForFunction(() => cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => cc.director.getScene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => cc.director.getScene()?.getComponentInChildren('GardenMapController')?.model);
        const actual = await page.evaluate(paths => {
            const scene = cc.director.getScene();
            const map = scene.getComponentInChildren('GardenMapController');
            map.refreshView();
            const visit = node => [node, ...node.children.flatMap(visit)];
            const nodes = visit(scene);
            return Object.fromEntries(paths.map(path => {
                const [owner, part] = path.split('/');
                const parent = nodes.find(node => node.name === owner && node.activeInHierarchy);
                const art = parent?.getChildByName(part);
                return [path, art?.activeInHierarchy ? art.getComponent(cc.Sprite)?.spriteFrame?.uuid : null];
            }));
        }, Object.keys(frames));
        assert.deepEqual(actual, expected);
        const cloudOwners = await page.evaluate(frame => cc.director.getScene().getComponentsInChildren(cc.Sprite)
            .filter(sprite => sprite.enabledInHierarchy && sprite.spriteFrame?.uuid === frame)
            .map(sprite => sprite.node.parent.name).sort(), expected['ShopEntry/ShortcutCloud']);
        assert.deepEqual(cloudOwners, shortcuts.map(([button]) => button).sort());
        const captions = await page.evaluate(() => {
            const scene = cc.director.getScene(), side = scene.getComponentInChildren('MapFeaturesController').side;
            const buttons = [side.dailyButton, side.eventsButton, side.shopButton, side.campButton, side.backpackButton, side.worldButton];
            const visibleLabels = buttons.flatMap(button => button.node.getComponentsInChildren(cc.Label).filter(label => label.enabledInHierarchy));
            const start = scene.getComponentInChildren('GardenMapController').footer.caption;
            return { side: visibleLabels.map(label => label.string), start: start.enabledInHierarchy && start.string };
        });
        assert.deepEqual(captions, { side: ['换园'], start: '开始第1关' });
        const retained = await page.evaluate(() => {
            const scene = cc.director.getScene(), map = scene.getComponentInChildren('GardenMapController');
            const album = scene.getComponentInChildren('MapFeaturesController').side.campButton.node;
            const inset = album.getComponent(cc.Widget), originalLeft = inset.left;
            const point = map.mapView.levelAnchor(map.model.currentNumber).getComponentInChildren('GardenLevelPointView');
            const caption = scene.getComponentInChildren('MapFeaturesController').side.gardenCaption;
            const originalCaptionSize = caption.fontSize;
            caption.fontSize += 3;
            const originalSize = point.currentNumberLabel.fontSize;
            inset.left = originalLeft + 8;
            inset.updateAlignment();
            const adjustedX = album.position.x;
            point.currentNumberLabel.fontSize = originalSize + 2;
            map.refreshView();
            const preserved = album.position.x === adjustedX && inset.left === originalLeft + 8
                && point.currentNumberLabel.fontSize === originalSize + 2 && !map.header.placeLabel.node.activeInHierarchy;
            const captionRetained = caption.fontSize === originalCaptionSize + 3;
            caption.fontSize = originalCaptionSize;
            inset.left = originalLeft;
            inset.updateAlignment();
            point.currentNumberLabel.fontSize = originalSize;
            return preserved && captionRetained;
        });
        assert.ok(retained, 'A map refresh must preserve authored shortcut spacing and level typography');
        assert.deepEqual(errors, []);
        const out = 'output/map-cloud-trial';
        fs.mkdirSync(out, { recursive: true });
        await page.screenshot({ path: out + '/map-shared-icons.png' });
        console.log('Verified garden shortcut, settings, continue and level artwork after a map refresh.');
    } finally {
        await page?.unrouteAll({ behavior: 'wait' });
        await session.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
