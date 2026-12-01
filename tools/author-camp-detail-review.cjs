#!/usr/bin/env node
/** One-time native migration for the annotated camp review; never called by the game. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { edit } = require('./lib/unified-ui-authoring.cjs');
const { ref, script, frame, color, vec } = require('./lib/cocos-ui-authoring.cjs');
const base = 'art-handoff/camp-detail-review-2026-12-01';
const artFile = key => 'assets/bundles/growth-ui/camp-detail-review/' + key + '.webp';
const paper = 'assets/bundles/growth-ui/shop-detail-review/dialog-secondary-v3.webp';
const coin = 'assets/bundles/growth-ui/unified/coin.webp';
if (fs.existsSync(base + '/native-migration.json')) throw Error('已迁移；后续布局请保留原生编辑。');

function artwork(a, name, parent, file, x, y, width, height, sliced = false) {
    const node = a.p.node(name, parent, x, y, width, height);
    const sprite = a.p.u.image('Artwork', node, file, width, height, width / 2, -height / 2, '#FFFFFF', sliced);
    a.p.widget(sprite.n, 18);
    a.p.u.comp(node, script('GrowthImageSlot'), { artwork: ref(sprite.c), sliced, fitSlicedCorners: sliced, vertical: false, tiled: false, cover: false });
    return node;
}
function skin(a, node, file, sliced = false, cover = false) {
    const slot = a.component(node, script('GrowthImageSlot'));
    if (!slot) throw Error('缺少原生图片槽：' + a.d[node]._name);
    Object.assign(slot, { sliced, fitSlicedCorners: sliced, vertical: false, tiled: false, cover });
    Object.assign(a.d[slot.artwork.__id__], { _spriteFrame: frame(file), _customMaterial: null, _type: sliced ? 1 : 0 });
}
function finish(a) {
    // Keep every existing native identity; initialize metadata only for appended objects.
    const length = a.d.length, id = (type, i) => crypto.createHash('sha256').update('camp-detail-v4:' + a.file + ':' + type + ':' + i).digest('hex').slice(0, 22);
    for (let i = 1; i < length; i++) {
        const row = a.d[i];
        if (row.__type__ === 'cc.Node' && !row._prefab) row._prefab = ref(a.p.u.add({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId: id('node', i), instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }));
        else if (row.node && !row.__prefab) row.__prefab = ref(a.p.u.add({ __type__: 'cc.CompPrefabInfo', fileId: id('component', i) }));
    }
    fs.writeFileSync(a.file, JSON.stringify(a.d, null, 2) + '\n');
}
function plot(a, view) {
    const { d, child, component, pose, label, text } = a, root = view.node.__id__;
    const size = component(root, 'cc.UITransform')._contentSize; size.width = 212; size.height = 170;
    pose(child(root, 'StoneSoil'), 0, 24, 212, 146);
    const locked = view.stages[0].__id__, empty = view.stages[1].__id__;
    pose(child(locked, 'Uncultivated'), 0, 24, 212, 146);
    pose(child(locked, 'Lock'), 86, 65, 40, 45);
    for (const stage of view.stages) pose(stage.__id__, 0, 0, 212, 170);
    const mark = child(empty, 'EmptyPlantMark'); pose(mark, 0, 48, 212, 54); label(mark, 50, 1, '#FFF5DD');
    for (const index of [2, 3, 4]) {
        const plant = child(view.stages[index].__id__, 'Plant');
        pose(plant, index === 2 ? 76 : 46, index === 2 ? 59 : 47, index === 2 ? 60 : 120, index === 2 ? 64 : 112);
    }
    for (const flower of view.flowers) pose(flower.__id__, 37, 25, 140, 136);
    const action = d[view.control.__id__].node.__id__; pose(action, 0, 0, 212, 170);
    d[child(root, 'ActionPlate')]._active = false;
    const caption = d[view.caption.__id__].node.__id__; pose(caption, 0, 101, 212, 38); label(caption, 29, 1, '#FFF5DD');
    if (!component(caption, 'cc.LabelOutline')) a.p.u.comp(caption, 'cc.LabelOutline', { _color: color('#80542F'), _width: 1.2 });
    const crop = d[view.cropCaption.__id__].node.__id__; pose(crop, 8, 144, 128, 22); label(crop, 17); d[crop]._active = false;
    const fertilizer = d[view.fertilizer.__id__].node.__id__; a.resizeButton(fertilizer, 146, 126, 62, 34, 18, true);
    const price = a.p.node('OpenPrice', locked, 55, 114, 102, 30);
    artwork(a, 'PriceCoin', price, coin, 0, 3, 25, 25);
    const cost = text('PriceAmount', price, '100', 31, 0, 71, 30, 26, 0);
    const harvest = artwork(a, 'HarvestBadge', root, artFile('camp-harvest-badge-v4'), 34, 0, 146, 46);
    text('HarvestCaption', harvest, '可收获', 22, 10, 100, 28, 25, 1, '#AE4523');
    const timer = artwork(a, 'TimerBadge', root, paper, 44, 2, 124, 36, true);
    artwork(a, 'TimerClock', timer, artFile('camp-clock-v4'), 8, 6, 24, 24);
    const time = text('TimerValue', timer, '23分', 36, 2, 80, 32, 23);
    Object.assign(view, { harvestBadge: ref(harvest), timerBadge: ref(timer), timer: a.reference(time, 'cc.Label'), openPrice: a.reference(cost, 'cc.Label'), showCropName: false });
    d[harvest]._active = false; d[timer]._active = false;
}
function garden(a, view) {
    const { d, child, component, pose, label, text, widget, reparent } = a, root = view.node.__id__;
    const sign = child(root, 'GardenSign'); pose(sign, 0, 0, 136, 100); skin(a, sign, artFile('camp-garden-sign-v4'));
    const title = child(sign, 'GardenName'); pose(title, 12, 25, 112, 39); label(title, 29); component(title, 'cc.Label')._string = '花园';
    const stock = child(root, 'StockPaper'); pose(stock, 140, 10, 316, 40); skin(a, stock, paper, true);
    const seedCount = d[view.stock.__id__].node.__id__; reparent(seedCount, stock); pose(seedCount, 29, 0, 41, 40); label(seedCount, 23, 0);
    artwork(a, 'SeedStockIcon', stock, 'assets/bundles/growth-ui/unified/seed.webp', 3, 5, 24, 30);
    artwork(a, 'FlowerStockIcon', stock, 'assets/bundles/growth-ui/camp-garden/bloom.webp', 74, 4, 28, 30);
    const flowers = text('FlowerStock', stock, '0', 105, 0, 35, 40, 23, 0);
    artwork(a, 'FertilizerStockIcon', stock, 'assets/bundles/growth-ui/camp-garden/seeds.webp', 145, 5, 26, 30);
    const fertilizer = text('FertilizerStock', stock, '0', 174, 0, 33, 40, 23, 0);
    artwork(a, 'OpenedStockIcon', stock, 'assets/bundles/growth-ui/unified/soil.webp', 212, 7, 35, 27);
    const opened = text('OpenedStock', stock, '3/18', 250, 0, 64, 40, 21, 0);
    Object.assign(view, { flowerStock: a.reference(flowers, 'cc.Label'), fertilizerStock: a.reference(fertilizer, 'cc.Label'), openedStock: a.reference(opened, 'cc.Label') });
    const claim = d[view.seeds.__id__].node.__id__, choose = d[view.chooseSeeds.__id__].node.__id__;
    a.resizeButton(claim, 141, 56, 174, 44, 21, true);
    a.resizeButton(choose, 325, 56, 129, 44, 23); skin(a, child(choose, 'Face'), paper, true);
    const order = d[view.order.__id__].node.__id__, shop = d[view.shop.__id__].node.__id__;
    for (const [node, file, x, caption] of [[order, 'camp-orders-fence-v4', 468, '花束订单'], [shop, 'camp-shop-fence-v4', 575, '花种商店']]) {
        pose(node, x, 0, 102, 108);
        const face = child(node, 'Face'); a.remove(face, 'cc.Widget'); pose(face, 0, 0, 102, 108); skin(a, face, artFile(file));
        const icon = child(node, 'Icon'); if (icon !== undefined) d[icon]._active = false;
        const title = child(node, 'Caption'); a.remove(title, 'cc.Widget'); pose(title, 9, 64, 84, 25); label(title, 20); component(title, 'cc.Label')._string = caption;
    }
    const orderDot = artwork(a, 'GardenOrdersDot', order, 'assets/bundles/map-features/icons/dot.png', 83, 3, 18, 18);
    view.orderDot = ref(orderDot); d[orderDot]._active = false;
    d[child(root, 'GardenScrollHint')]._active = false;
    const field = child(root, 'FieldViewport'); widget(field, 45, { _top: 110, _bottom: 8, _left: 12, _right: 12 });
    const content = child(field, 'Content'); pose(content, 0, 0, 656, 1074);
    if (!component(content, 'cc.Layout')) a.p.u.comp(content, 'cc.Layout', {
        _layoutType: 3, _resizeMode: 1, _cellSize: { __type__: 'cc.Size', width: 212, height: 170 },
        _startAxis: 0, _paddingLeft: 0, _paddingRight: 0, _paddingTop: 12, _paddingBottom: 12,
        _spacingX: 10, _spacingY: 6, _verticalDirection: 1, _horizontalDirection: 0, _constraint: 2, _constraintNum: 3,
        _affectedByScale: false, _isAlign: false, _layoutSize: { __type__: 'cc.Size', width: 656, height: 1074 },
    });
    view.plots.forEach((item, i) => { const node = d[item.__id__].node.__id__; pose(node, i % 3 * 222, 12 + Math.floor(i / 3) * 176, 212, 170); });
}

for (const name of ['CampGardenPlot', 'CampGarden', 'CampHomePage']) {
    const a = edit(name), { d, find, child, component, pose, label, widget } = a;
    for (const view of d.filter(row => row.__type__ === script('CampGardenPlotView'))) plot(a, view);
    const gardenView = d.find(row => row.__type__ === script('CampGardenView')); if (gardenView) garden(a, gardenView);
    if (name === 'CampHomePage') {
        const home = component(1, script('CampHomeView')), goal = find('CampGoal');
        pose(goal, 20, 128, 680, 112); widget(goal, 41, { _left: 20, _right: 20, _top: 128 });
        skin(a, child(goal, 'Card'), artFile('camp-wish-card-v4'), true);
        const ribbon = find('WishPlaque'); pose(ribbon, 10, -14, 168, 48); skin(a, ribbon, artFile('camp-wish-ribbon-v4'));
        const wish = child(ribbon, 'WishCaption'); pose(wish, 26, 8, 120, 31); label(wish, 23);
        pose(find('CampGoalText'), 25, 31, 448, 65);
        const title = d[home.title.__id__].node.__id__, note = d[home.note.__id__].node.__id__;
        pose(title, 0, 0, 448, 35); label(title, 26, 0);
        pose(note, 0, 41, 448, 24); label(note, 20, 0, '#876143'); d[note]._active = false;
        a.resizeButton(find('CampPrimary'), 510, 32, 144, 60, 28, true);
        const progress = find('CampGoalProgress'); pose(progress, 25, 75, 436, 22);
        for (const key of ['Track', 'Fill']) { const node = child(progress, key); if (node !== undefined) { const box = component(node, 'cc.UITransform'); box._contentSize.height = key === 'Track' ? 22 : 16; } }
        const progressText = d[home.progress.__id__].node.__id__; pose(progressText, 0, 0, 436, 22); label(progressText, 21);
        const field = find('CampGarden'); widget(field, 45, { _left: 20, _right: 20, _top: .43, _isAbsTop: false, _bottom: 184 });
        const viewport = find('CampWorldViewport'); widget(viewport, 45, { _top: 244 });
        const house = find('CampDwelling'); d[house]._lpos = vec(214, -326);
        const fox = find('CampFox'); d[fox]._lpos = vec(490, -190); d[fox]._lscale = vec(1.6, 1.6, 1);
        const speech = find('FoxSpeech'); pose(speech, 316, -18, 178, 80); home.foxSpeech = ref(speech);
        const greeting = child(speech, 'FoxGreeting'); pose(greeting, 10, 4, 158, 50); label(greeting, 25);
        const footer = find('HomeFooter'); a.reparent(footer, viewport); pose(footer, 640, 0, 70, 208); widget(footer, 34, { _right: 10, _verticalCenter: 0 });
        pose(find('CampFacilities'), 0, 0, 70, 208);
        for (const [i, name] of ['CampWorkshop', 'Camp_tasks', 'Camp_services'].entries()) {
            const node = find(name); pose(node, 3, i * 72, 64, 64);
            for (const key of ['Card', 'Face', 'NamePlate', 'Caption']) { const n = child(node, key); if (n !== undefined) d[n]._active = false; }
            pose(child(node, 'Icon'), 3, 3, 58, 58);
            const dot = child(node, 'DailyDot'); if (dot !== undefined) pose(dot, 48, 0, 16, 16);
        }
    }
    finish(a);
}
{
    const a = edit('CampUI'), backdrop = a.find('CampLivingBackdrop');
    skin(a, backdrop, artFile('camp-backdrop-v4'), false, true);
    a.component(1, script('GrowthEditorView')).layoutRevision = 5; finish(a);
}
fs.writeFileSync(base + '/native-migration.json', JSON.stringify({ prefabs: ['CampUI', 'CampHomePage', 'CampGarden', 'CampGardenPlot'], playerRulesChanged: false, sharedControlsRetained: true, originalIdsRetained: true }, null, 2) + '\n');
console.log('Camp native wish, scene, fence entries, resource counts, plots and side facilities updated.');
