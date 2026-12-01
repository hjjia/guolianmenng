#!/usr/bin/env node
/** One-time migration. Subsequent visual editing belongs to the saved Creator assets. */
const { Pavilion, ref, script, vec, color, fs, folder, frame } = require('./lib/pavilion-visual-authoring.cjs');
const { edit, save } = require('./lib/unified-ui-authoring.cjs');
const archive = 'art-handoff/unified-ui-implementation-2026-11-30';
const marker = archive + '/native-camp.json';
const read = file => JSON.parse(fs.readFileSync(file));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
if (fs.existsSync(marker) || read(folder + '/prefabs/CampHomePage.prefab').some(row => row.__type__ === script('CampGardenView') && row.seedPicker))
    throw Error('新版营地已制作；请在 Creator 调整资产，避免重置作者编辑。');
const ink = '#583014', muted = '#876143';
const imageFile = key => folder + '/unified/' + key + '.webp';

function plots(a) {
    const { p, d, child, component, pose, label, picture, skin } = a;
    for (const v of d.filter(row => row.__type__ === script('CampGardenPlotView'))) {
        const root = v.node.__id__, base = picture('StoneSoil', root, 'soil', 0, 14, 212, 150);
        d[root]._children = [ref(base), ...d[root]._children.filter(r => r.__id__ !== base)];
        const wild = child(v.stages[0].__id__, 'Uncultivated'); pose(wild, 0, 14, 212, 150); skin(wild, 'fallow');
        d[child(v.stages[0].__id__, 'WildLand')]._active = false;
        picture('Lock', v.stages[0].__id__, 'lock', 84, 55, 44, 51);
        const plus = child(v.stages[1].__id__, 'EmptyPlantMark'); pose(plus, 0, 48, 212, 56); label(plus, 52, 1, '#FFF5DD');
        for (const state of v.stages) component(state.__id__, 'cc.UITransform')._contentSize.width = 212;
        for (const index of [2, 3, 4]) { const plant = child(v.stages[index].__id__, 'Plant'); pose(plant, index === 2 ? 75 : 45, index === 2 ? 58 : 20, index === 2 ? 62 : 122, index === 2 ? 66 : 125); }
        for (const flower of v.flowers) pose(flower.__id__, 38, -1, 142, 141);
        const plate = child(root, 'ActionPlate'); pose(plate, 14, 137, 188, 36); skin(plate, 'secondary', true);
        const caption = d[v.caption.__id__].node.__id__; pose(caption, 14, 137, 188, 36); label(caption, 25);
        const crop = d[v.cropCaption.__id__].node.__id__; pose(crop, 6, 110, 135, 26); label(crop, 22);
        const fertilizer = d[v.fertilizer.__id__].node.__id__; a.resizeButton(fertilizer, 139, 99, 72, 38, 24, true);
        const hit = d[v.control.__id__].node.__id__; pose(hit, 0, 0, 212, 184);
        Object.assign(component(root, 'cc.UITransform')._contentSize, { width: 212, height: 184 });
    }
}

function garden(a, root, overlayParent) {
    const { p, d, child, component, reference, pose, widget, label, picture, skin, text, button, resizeButton, reparent, remove } = a;
    const v = component(root, script('CampGardenView'));
    for (const name of ['GardenPanel', 'GardenHeader', 'GardenSectionTitle', 'FlowerSelectionHint']) { const n = child(root, name); if (n !== undefined) d[n]._active = false; }
    const sign = picture('GardenSign', root, 'garden-sign', 0, 0, 142, 97);
    text('GardenName', sign, '花圃', 12, 6, 118, 56, 34);
    const stockFace = picture('StockPaper', root, 'secondary', 142, 15, 300, 45, true);
    const stock = d[v.stock.__id__].node.__id__; pose(stock, 149, 15, 286, 45); label(stock, 23, 1);
    const task = d[v.task.__id__].node.__id__; d[task]._active = false;
    const claim = d[v.seeds.__id__].node.__id__; resizeButton(claim, 145, 65, 160, 43, 22, true);
    const orders = d[v.order.__id__].node.__id__, shop = d[v.shop.__id__].node.__id__;
    for (const [n, key, x, caption] of [[orders, 'orders', 446, '花束订单'], [shop, 'seed', 562, '花种商店']]) {
        remove(n, 'cc.Widget'); pose(n, x, 0, 112, 110); const face = child(n, 'Face'); skin(face, 'garden-sign'); pose(face, 0, 52, 112, 58); remove(face, 'cc.Widget');
        picture('Icon', n, key, 23, 0, 66, 68);
        const title = child(n, 'Caption'); remove(title, 'cc.Widget'); pose(title, 0, 65, 112, 34); label(title, 23); component(title, 'cc.Label')._string = caption;
    }
    const choose = button('ChooseSeeds', root, '选花种', 316, 65, 123, 43, false, 23);
    // Reward collection is a separate deliberate action; these compact controls never cover the scroll.
    const field = child(root, 'FieldViewport'); pose(field, 0, 114, 680, 390); widget(field, 45, { _top: 114, _bottom: 24 });
    const content = child(field, 'Content'); pose(content, 0, 0, 680, 1206);
    const oldField = child(content, 'ContinuousField'); if (oldField !== undefined) d[oldField]._active = false;
    v.plots.forEach((item, i) => { const n = d[item.__id__].node.__id__; pose(n, 8 + i % 3 * 226, 7 + Math.floor(i / 3) * 200, 212, 184); d[n]._lscale = vec(1, 1, 1); });
    text('GardenScrollHint', root, '向上滑动 · 共18块花田', 180, 0, 320, 26, 21, 1, muted);
    widget(a.find('GardenScrollHint'), 20, { _bottom: 0, _horizontalCenter: 0 });

    const overlay = p.node('SeedPickerOverlay', overlayParent, 0, 0, 720, 1558); widget(overlay, 45);
    const dim = p.u.image('SeedPickerDim', overlay, 'assets/bundles/garden-map-ui/common/solid.png', 720, 1558, 0, 0, '#25170E');
    p.u.anchor(dim.n, 0, 1); d[dim.c]._color.a = 156; widget(dim.n, 45); p.u.comp(dim.n, 'cc.BlockInputEvents');
    const panel = p.node('SeedPickerPanel', overlay, 0, 598, 720, 960); widget(panel, 44);
    const face = picture('Paper', panel, 'panel', 0, 0, 720, 960, true); widget(face, 45);
    p.u.comp(panel, 'cc.BlockInputEvents');
    const title = picture('TitlePlaque', panel, 'title', 178, 30, 364, 95);
    text('SeedPickerTitle', title, '选择花种', 35, 16, 294, 62, 42);
    const cancel = button('CancelSeeds', panel, '×', 632, 34, 64, 64, false, 47); skin(child(cancel, 'Face'), 'round');
    const scroll = child(root, 'CropViewport'); reparent(scroll, panel); pose(scroll, 22, 143, 676, 615); widget(scroll, 45, { _left: 22, _right: 22, _top: 143, _bottom: 200 });
    Object.assign(component(scroll, 'cc.ScrollView'), { horizontal: false, vertical: true });
    const choices = child(scroll, 'Content'); pose(choices, 0, 0, 676, 708);
    v.cropLocks = [];
    for (const [i, control] of v.cropButtons.entries()) {
        const n = d[control.__id__].node.__id__; pose(n, i % 2 * 340, Math.floor(i / 2) * 236, 328, 216);
        const selected = v.cropSelected[i].__id__; pose(selected, 0, 0, 328, 216); skin(selected, 'panel', true);
        d[component(selected, script('GrowthImageSlot')).artwork.__id__]._color = color('#C3DE76');
        const face = child(n, 'Face'); pose(face, 5, 5, 318, 206);
        const inner = child(face, 'Card'); if (inner !== undefined) { pose(inner, 0, 0, 318, 206); skin(inner, 'panel', true); } else skin(face, 'panel', true);
        const icon = child(n, 'CropIcon'); pose(icon, 8, 35, 120, 132);
        const name = d[v.cropNames[i].__id__].node.__id__, owned = d[v.cropStocks[i].__id__].node.__id__, time = d[v.cropTimes[i].__id__].node.__id__;
        pose(name, 126, 28, 194, 42); label(name, 30);
        pose(owned, 126, 79, 194, 34); label(owned, 23);
        pose(time, 126, 128, 194, 34); label(time, 25, 1, muted);
        const lock = picture('CropLock', n, 'lock', 10, 137, 38, 42); v.cropLocks.push(ref(lock));
    }
    const summary = text('SelectionSummary', panel, '月露花 · 消耗1粒花种', 32, 0, 656, 40, 29); widget(summary, 20, { _bottom: 140 });
    const confirm = button('ConfirmSeeds', panel, '种下月露花', 132, 0, 456, 88, true, 39); widget(confirm, 20, { _bottom: 37 });
    p.u.comp(overlay, script('GrowthModalFit'), { panel: ref(panel), edgeMargin: 16 });
    Object.assign(v, { seedPicker: ref(overlay), chooseSeeds: reference(choose, 'cc.Button'), cancelSeeds: reference(cancel, 'cc.Button'), confirmSeeds: reference(confirm, 'cc.Button'), confirmCaption: reference(child(confirm, 'Caption'), 'cc.Label'), selectionSummary: reference(summary, 'cc.Label') });
    d[overlay]._active = false;
    // Panels belong above the original stock, keeping all labels and buttons separate from art.
    const backgrounds = [sign, stockFace]; d[root]._children = [...backgrounds.map(ref), ...d[root]._children.filter(r => !backgrounds.includes(r.__id__))];
}

for (const name of ['CampGardenPlot', 'CampGarden', 'CampHomePage']) {
    const a = edit(name), { p, d, child, find, component, pose, widget, label, picture, skin, resizeButton, text } = a;
    plots(a);
    if (name === 'CampGarden') garden(a, 1, 1);
    if (name === 'CampHomePage') {
        const header = find('HomeHeader'); pose(header, 0, 0, 720, 112);
        const back = find('CampBack'); resizeButton(back, 16, 26, 72, 72, 48); skin(child(back, 'Face'), 'round');
        const home = component(1, script('CampHomeView')); home.backCaption = null; component(child(back, 'Caption'), 'cc.Label')._string = '‹';
        const titleFace = find('CampTitleFace'); pose(titleFace, 96, 22, 272, 86); skin(titleFace, 'title');
        const title = find('CampPageTitle'); pose(title, 110, 33, 245, 62); label(title, 37); component(title, 'cc.Label')._string = '小狐的家';
        const life = find('CampStamina'); resizeButton(life, 393, 36, 130, 53, 31); skin(child(life, 'Face'), 'panel', true);
        const energy = child(life, 'EnergyIcon'); if (energy !== undefined) { pose(energy, -14, -8, 41, 65); skin(energy, 'energy'); }
        const lifeText = child(life, 'Caption'); widget(lifeText, 45, { _left: 27, _right: 5 });
        const coinFace = find('CoinFace'); pose(coinFace, 548, 36, 156, 53); skin(coinFace, 'panel', true);
        const coin = find('CoinIcon'); pose(coin, 535, 27, 64, 64); skin(coin, 'coin');
        const coins = find('CampCoins'); pose(coins, 591, 36, 104, 53); label(coins, 31);

        const goal = find('CampGoal'); pose(goal, 20, 140, 680, 148); widget(goal, 41, { _left: 20, _right: 20, _top: 140 });
        const face = child(goal, 'Card'); if (face !== undefined) { const actual = component(face, script('GrowthImageSlot')) ? face : child(face, 'Card'); skin(actual, 'panel', true); }
        const wish = picture('WishPlaque', goal, 'title', 0, -24, 192, 62); text('WishCaption', wish, '小狐心愿', 17, 8, 158, 42, 27);
        const texts = find('CampGoalText'); pose(texts, 25, 34, 449, 73);
        const main = d[home.title.__id__].node.__id__, note = d[home.note.__id__].node.__id__;
        pose(main, 0, 0, 449, 42); label(main, 31, 0); Object.assign(component(main, 'cc.Label'), { _enableWrapText: false, _overflow: 2 });
        pose(note, 0, 45, 449, 29); label(note, 22, 0, muted);
        resizeButton(find('CampPrimary'), 500, 45, 158, 65, 30, true);
        pose(find('CampGoalProgress'), 25, 113, 444, 26);
        const track = find('Track'); skin(track, 'secondary', true);
        const fill = find('Fill'); component(fill, 'cc.Sprite')._color = color('#A8BF55');
        const progress = d[home.progress.__id__].node.__id__; label(progress, 24);

        const field = find('CampGarden'); widget(field, 45, { _left: 20, _right: 20, _top: .4, _isAbsTop: false, _bottom: 302 });
        const viewport = find('CampWorldViewport'); widget(viewport, 45, { _top: 290, _bottom: 880 });
        const fit = component(1, script('GrowthViewportFit')); Object.assign(fit, { footer: ref(field), bottomGap: 0 });
        const world = find('CampWorld'); component(world, 'cc.UITransform')._contentSize.height = 330;
        pose(find('WorldArtwork'), -360, -165, 720, 330);
        const house = find('CampDwelling'); d[house]._lpos = vec(235, -324); d[house]._lscale = vec(1.05, 1.05, 1);
        pose(find('HousePlacementYard'), 25, 0, 480, 330);
        const fox = find('CampFox'); d[fox]._lpos = vec(535, -208); d[fox]._lscale = vec(1.7, 1.7, 1);
        const speech = picture('FoxSpeech', find('WorldArtwork'), 'speech', 305, 5, 213, 95);
        text('FoxGreeting', speech, '一起种花吧', 8, 5, 196, 60, 29);
        pose(find('HouseDragHint'), 30, 299, 350, 29); label(find('HouseDragHint'), 21, 1, muted);

        const footer = find('HomeFooter'); pose(footer, 20, 0, 680, 130); widget(footer, 44, { _left: 20, _right: 20, _bottom: 158 });
        for (const [i, name, key] of [[0, 'CampWorkshop', 'workshop'], [1, 'Camp_tasks', 'tasks'], [2, 'Camp_services', 'services']]) {
            const n = find(name); pose(n, 25 + i * 220, 0, 190, 128);
            const card = child(n, 'Card'); if (card !== undefined) d[card]._active = false;
            const face = child(n, 'Face'); if (face !== undefined) d[face]._active = false;
            const icon = child(n, 'Icon'); pose(icon, 51, 0, 88, 90); skin(icon, key);
            const plate = picture('NamePlate', n, 'secondary', 9, 87, 172, 40, true);
            const caption = child(n, 'Caption'); a.remove(caption, 'cc.Widget'); pose(caption, 9, 87, 172, 40); label(caption, 27);
            d[n]._children = [ref(plate), ...d[n]._children.filter(r => r.__id__ !== plate)];
            const dot = child(n, 'DailyDot'); if (dot !== undefined) pose(dot, 129, 1, 20, 20);
        }
        garden(a, field, 1);
    }
    save(a);
}

// Native navigation uses the same four symbols, order and state on all hub scenes.
{
    const a = edit('CampUI'), { d, find, child, component, pose, skin, picture, label } = a;
    const nav = find('GlobalNavigation'), ribbon = child(nav, 'CloudRibbon'); pose(ribbon, 0, 0, 720, 148); skin(ribbon, 'navigation', true);
    for (const [i, key] of ['supply', 'camp', 'backpack', 'world'].entries()) {
        const n = child(nav, 'Nav_' + key); pose(n, i * 180, 0, 180, 148);
        const glow = child(n, 'SelectedGlow'); pose(glow, 11, 0, 158, 145); skin(glow, 'selected');
        const icon = child(n, 'Icon'); pose(icon, 44, 12, 92, 90); skin(icon, key === 'supply' ? 'shop' : key);
        const caption = child(n, 'Caption'); pose(caption, 4, 103, 172, 42); label(caption, 34);
        const style = component(n, script('GrowthSelectionStyle')); style.selectedInk = color(ink); style.normalInk = color(ink);
    }
    const editor = component(1, script('GrowthEditorView')); editor.layoutRevision = 4;
    const page = editor.pages[0].__id__, screen = editor.screen.__id__;
    d[screen]._children = [...d[screen]._children.filter(r => r.__id__ !== page), ref(page)];
    save(a);
}
write(marker, { design: '28-main-pages-restored', supplements: ['05-garden-18-plots', '06-seed-selection', '13-garden-orders-home'], prefabs: ['CampUI', 'CampHomePage', 'CampGarden', 'CampGardenPlot'], playerRulesChanged: false, authoring: 'Offline migration only. Native assets own all static layout, palette and text style.' });
console.log('Saved native camp framework, 18 stone-bordered plots, scrollable seed picker and retained facilities.');
