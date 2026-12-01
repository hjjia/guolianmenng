#!/usr/bin/env node
/** Native composition for the simplified camp; no runtime factories or visual overrides. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { edit } = require('./lib/unified-ui-authoring.cjs');
const { mountPrefab } = require('./lib/unified-prefab-composition.cjs');
const { ref, script, frame, color } = require('./lib/cocos-ui-authoring.cjs');
const base = 'art-handoff/camp-simplify-review-2026-12-01';
const file = key => 'assets/bundles/growth-ui/camp-simplify-review/' + key + '.webp';
const paper = 'assets/bundles/growth-ui/shop-detail-review/dialog-secondary-v3.webp';
if (fs.existsSync(base + '/native-migration.json')) throw Error('已迁移，请保留原生编辑。');
const progressFile = base + '/native-progress.json';
const completed = fs.existsSync(progressFile) ? JSON.parse(fs.readFileSync(progressFile)) : [];
function skin(a, node, path, sliced = false, cover = false) {
    const slot = a.component(node, script('GrowthImageSlot'));
    if (!slot) throw Error('缺少图片槽：' + a.d[node]._name);
    Object.assign(slot, { sliced, fitSlicedCorners: sliced, tiled: false, vertical: false, cover });
    Object.assign(a.d[slot.artwork.__id__], { _spriteFrame: frame(path), _customMaterial: null, _type: sliced ? 1 : 0, _color: color('#FFFFFF') });
}
function image(a, name, parent, path, x, y, w, h, sliced = false) {
    const node = a.p.node(name, parent, x, y, w, h), art = a.p.u.image('Artwork', node, path, w, h, w / 2, -h / 2, '#FFFFFF', sliced);
    a.p.widget(art.n, 18); a.p.u.comp(node, script('GrowthImageSlot'), { artwork: ref(art.c), sliced, fitSlicedCorners: sliced }); return node;
}
function finish(a) {
    const length = a.d.length, id = (type, i) => crypto.createHash('sha256').update('camp-simple-v5:' + a.file + ':' + type + ':' + i).digest('hex').slice(0, 22);
    for (let i = 1; i < length; i++) {
        const row = a.d[i];
        if (row.__type__ === 'cc.Node' && !row._prefab) row._prefab = ref(a.p.u.add({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId: id('node', i), instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }));
        else if (row.node && !row.__prefab) row.__prefab = ref(a.p.u.add({ __type__: 'cc.CompPrefabInfo', fileId: id('component', i) }));
    }
    fs.writeFileSync(a.file, JSON.stringify(a.d, null, 2) + '\n');
}
function plot(a, view) {
    const { d, child, pose, label, component, widget } = a, root = view.node.__id__;
    for (const flower of view.flowers) pose(flower.__id__, 37, 9, 138, 134);
    for (const index of [3, 4]) pose(child(view.stages[index].__id__, 'Plant'), 46, 36, 120, 112);
    const harvest = view.harvestBadge.__id__; pose(harvest, 14, -16, 184, 60);
    const caption = child(harvest, 'HarvestCaption'); pose(caption, 25, 13, 130, 37); label(caption, 33, 1, '#AE4523');
    const locked = view.stages[0].__id__, price = child(locked, 'OpenPrice'); pose(price, 46, 112, 120, 38);
    const background = image(a, 'PricePaper', price, paper, 0, 0, 120, 38, true);
    d[price]._children = [ref(background), ...d[price]._children.filter(r => r.__id__ !== background)];
    const value = a.p.node('PriceValue', price, 20, 1, 80, 36); widget(value, 18, { _alignMode: 1 });
    a.p.u.comp(value, 'cc.Layout', { _layoutType: 1, _resizeMode: 1, _spacingX: 5, _spacingY: 0, _paddingLeft: 0, _paddingRight: 0, _paddingTop: 0, _paddingBottom: 0, _horizontalDirection: 0, _verticalDirection: 1, _affectedByScale: false });
    const coin = child(price, 'PriceCoin'), amount = d[view.openPrice.__id__].node.__id__;
    a.reparent(coin, value); pose(coin, 0, 5, 25, 25); widget(coin, 2, { _alignMode: 1 });
    a.reparent(amount, value); pose(amount, 30, 0, 50, 36); label(amount, 25);
    Object.assign(component(amount, 'cc.Label'), { _overflow: 0, _enableWrapText: false }); widget(amount, 2, { _alignMode: 1 });
}
function garden(a, view) {
    const { d, child, pose, component, label } = a, root = view.node.__id__;
    const sign = child(root, 'GardenSign'); pose(sign, -6, 6, 156, 112);
    const title = child(sign, 'GardenName'); pose(title, 12, 24, 132, 45); label(title, 35); component(title, 'cc.Label')._string = '花圃';
    const stock = child(root, 'StockPaper'); pose(stock, 146, 37, 294, 50);
    const claim = d[view.seeds.__id__].node.__id__; a.reparent(claim, stock); pose(claim, 1, 0, 42, 50);
    component(claim, script('GrowthButtonState')).grayscaleWhenDisabled = false;
    for (const name of ['Face', 'Caption']) d[child(claim, name)]._active = false;
    const seedIcon = child(stock, 'SeedStockIcon'); a.reparent(seedIcon, claim); pose(seedIcon, 4, 9, 29, 34);
    const badge = image(a, 'SeedClaimBadge', claim, 'assets/bundles/map-features/icons/gifts.webp', 23, -2, 24, 24);
    view.seedClaimBadge = ref(badge); d[badge]._active = false;
    pose(d[view.stock.__id__].node.__id__, 37, 0, 30, 50); label(d[view.stock.__id__].node.__id__, 24, 0);
    for (const [icon, count, x] of [['FlowerStockIcon', view.flowerStock, 70], ['FertilizerStockIcon', view.fertilizerStock, 135], ['OpenedStockIcon', view.openedStock, 199]]) {
        pose(child(stock, icon), x, 10, icon === 'OpenedStockIcon' ? 33 : 27, 31);
        const node = d[count.__id__].node.__id__; pose(node, x + 31, 0, icon === 'OpenedStockIcon' ? 62 : 29, 50); label(node, icon === 'OpenedStockIcon' ? 22 : 24, 0);
    }
    const choose = d[view.chooseSeeds.__id__].node.__id__; d[choose]._active = false; delete view.chooseSeeds;
    const rail = image(a, 'GardenEntryFence', root, file('camp-double-fence-v5'), 442, 9, 238, 110);
    for (const [node, icon, x] of [[d[view.order.__id__].node.__id__, 'camp-order-bucket-v5', 0], [d[view.shop.__id__].node.__id__, 'camp-seed-bag-v5', 119]]) {
        a.reparent(node, rail); pose(node, x, 0, 119, 110); d[child(node, 'Face')]._active = false;
        const art = child(node, 'Icon'); d[art]._active = true; pose(art, 29, -8, 61, 65); skin(a, art, file(icon));
        const caption = child(node, 'Caption'); pose(caption, 13, 60, 94, 33); label(caption, 23);
    }
    const field = child(root, 'FieldViewport'); a.widget(field, 45, { _top: 118, _bottom: 8, _left: 12, _right: 12 });
    const content = child(field, 'Content'), grid = component(content, 'cc.Layout'); grid._paddingTop = 28;
}
for (const name of ['CampGardenPlot', 'CampGarden', 'CampHomePage']) {
    if (completed.includes(name)) continue;
    const a = edit(name), { d, find, child, component, pose, widget, label } = a;
    for (const view of d.filter(row => row.__type__ === script('CampGardenPlotView'))) plot(a, view);
    const gardenView = d.find(row => row.__type__ === script('CampGardenView')); if (gardenView) garden(a, gardenView);
    if (name === 'CampHomePage') {
        const home = component(1, script('CampHomeView')), legacy = find('HomeHeader'); d[legacy]._active = false; d[legacy]._name = 'RetiredHomeHeader';
        const header = mountPrefab(a, 1, 'UnifiedPageHeader', 'HomeHeader'); home.pageHeader = ref(header);
        const source = edit('UnifiedPageHeader'), shared = source.component(1, script('SharedPageHeaderView'));
        const sourceInfo = source.d[source.d[shared.title.__id__].__prefab.__id__], target = a.p.u.add({ __type__: 'cc.TargetInfo', localID: [sourceInfo.fileId] });
        const info = d[d[header]._prefab.__id__], instance = d[info.instance.__id__];
        instance.propertyOverrides.push(ref(a.p.u.add({ __type__: 'CCPropertyOverrideInfo', targetInfo: ref(target), propertyPath: ['_string'], value: '小狐的家' })));
        const overlay = find('SeedPickerOverlay');
        d[1]._children = [...d[1]._children.filter(r => r.__id__ !== header && r.__id__ !== overlay), ref(header), ref(overlay)];
        const keep = home.controlKeys.map((key, i) => ({ key, control: home.controls[i] })).filter(row => !['back', 'stamina'].includes(row.key));
        home.controls = keep.map(row => row.control); home.controlKeys = keep.map(row => row.key);
        for (const key of ['coins', 'stamina', 'backCaption', 'foxSpeech', 'houseDragHint']) delete home[key];
        d[find('FoxSpeech')]._active = false; d[find('HouseDragHint')]._active = false;
        a.remove(find('WorldArtwork'), script('CampHousePlacementView'));
        const goal = find('CampGoal'); pose(goal, 20, 144, 680, 156); widget(goal, 41, { _top: 144, _left: 20, _right: 20 });
        skin(a, child(goal, 'Card'), file('camp-wish-paper-v5'), true);
        const tag = find('WishPlaque'); pose(tag, 15, -15, 182, 45); skin(a, tag, file('camp-wish-tag-v5'));
        const tagText = child(tag, 'WishCaption'); pose(tagText, 27, 8, 129, 32); label(tagText, 25);
        pose(find('CampGoalText'), 30, 43, 456, 87);
        const title = d[home.title.__id__].node.__id__, note = d[home.note.__id__].node.__id__;
        pose(title, 0, 0, 456, 38); label(title, 32, 0);
        pose(note, 0, 54, 456, 30); label(note, 21, 0, '#876143');
        a.resizeButton(find('CampPrimary'), 514, 65, 142, 62, 31, true);
        const progress = find('CampGoalProgress'), bar = child(progress, 'ProgressBar'); pose(progress, 30, 97, 438, 30); pose(bar, 0, 0, 438, 30);
        const track = child(bar, 'Track'); pose(track, 0, 0, 438, 30); skin(a, track, file('camp-progress-track-v5'), true);
        d[component(track, script('GrowthImageSlot')).artwork.__id__]._color = color('#DBCAA9');
        const fill = child(bar, 'Fill'); pose(fill, 2, 2, 434, 26); Object.assign(component(fill, 'cc.Sprite'), { _spriteFrame: frame(file('camp-progress-track-v5')), _customMaterial: null, _color: color('#BACD81') });
        const number = d[home.progress.__id__].node.__id__; pose(number, 0, 0, 438, 30); label(number, 26); component(number, 'cc.Label')._lineHeight = 28;
        widget(find('CampGarden'), 45, { _top: .45, _isAbsTop: false, _bottom: 184 }); widget(find('CampWorldViewport'), 45, { _top: 310 });
        component(find('CampWorld'), 'cc.UITransform')._contentSize.height = 280; pose(find('WorldArtwork'), -360, -140, 720, 280);
        d[find('CampDwelling')]._lpos.y = -276; d[find('CampFox')]._lpos.y = -153; d[find('CampFox')]._lscale = { __type__: 'cc.Vec3', x: 1.5, y: 1.5, z: 1 };
        for (const [i, key] of ['camp-nest-rest-v5', 'camp-nest-rest-v5', 'camp-nest-shelter-v5', 'camp-nest-home-v5'].entries()) {
            const stage = home.dwellings[i].__id__, meta = JSON.parse(fs.readFileSync(file(key) + '.meta')).subMetas.f9941.userData;
            const scale = Math.min((i === 0 ? 270 : 350) / meta.width, 260 / meta.height), width = meta.width * scale, height = meta.height * scale;
            pose(stage, -width / 2, -height, width, height);
            const visual = child(stage, 'Visual');
            if (visual !== undefined) d[visual]._active = false;
            a.remove(stage, 'cc.Sprite'); image(a, 'FixedHomeArtwork', stage, file(key), 0, 0, width, height);
        }
        const footer = find('HomeFooter'); widget(footer, 37, { _top: 0, _bottom: 0, _right: 8, _alignMode: 1 }); component(footer, 'cc.UITransform')._contentSize.width = 74;
        component(footer, 'cc.Layout')._enabled = false;
        const facilities = find('CampFacilities'); widget(facilities, 18, { _alignMode: 1 }); a.p.u.comp(footer, script('CampSceneFit'), { content: ref(facilities) });
    }
    finish(a);
    completed.push(name); fs.writeFileSync(progressFile, JSON.stringify(completed, null, 2) + '\n');
}
{
    const a = edit('CampUI'); skin(a, a.find('CampLivingBackdrop'), file('camp-clean-backdrop-v5'), false, true);
    a.component(1, script('GrowthEditorView')).layoutRevision = 6; finish(a);
}
fs.writeFileSync(base + '/native-migration.json', JSON.stringify({ sharedHeader: 'UnifiedPageHeader.prefab', headerOverrides: ['root name', 'title string'], fixedDwelling: true, savedPlacementDataPreserved: true, seedPickerEntry: 'empty plot', claimEntry: 'seed stock icon', playerRulesChanged: false }, null, 2) + '\n');
console.log('Saved shared header, restrained wish card, fixed homes and combined fence entrances.');
