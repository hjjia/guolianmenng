#!/usr/bin/env node
/** Offline authoring only: the resulting Prefabs remain the layout authority in Creator. */
const { Pavilion, ref, script, vec, color, fs, folder } = require('./lib/pavilion-visual-authoring.cjs');
const { UI } = require('./lib/cocos-ui-authoring.cjs');
const read = file => JSON.parse(fs.readFileSync(file));
function compact(data) {
    const used = new Set();
    function visit(value) {
        if (Array.isArray(value)) { value.forEach(visit); return; }
        if (!value || typeof value !== 'object') return;
        if ('__id__' in value) {
            if (!data[value.__id__]) throw Error('Invalid authored reference: ' + value.__id__);
            if (!used.has(value.__id__)) { used.add(value.__id__); visit(data[value.__id__]); }
        } else Object.values(value).forEach(visit);
    }
    visit(ref(0));
    const ids = Array.from(used).sort((a, b) => a - b), map = new Map(ids.map((id, i) => [id, i]));
    const rewrite = value => Array.isArray(value) ? value.map(rewrite) : value && typeof value === 'object'
        ? '__id__' in value ? ref(map.get(value.__id__)) : Object.fromEntries(Object.entries(value).map(([key, v]) => [key, rewrite(v)])) : value;
    return ids.map(id => rewrite(data[id]));
}
function author(name) {
    const file = `${folder}/prefabs/${name}.prefab`, data = read(file), p = new Pavilion(name);
    p.u = new UI(name, 720, 1400); p.u.d = data; p.root = 1;
    const child = (parent, name) => data[parent]._children.map(r => r.__id__).find(id => data[id]._name === name);
    const component = (node, type) => data[node]._components.map(r => data[r.__id__]).find(row => row.__type__ === type);
    const pose = (node, x, y, width, height) => {
        data[node]._lpos = vec(x, -y);
        Object.assign(component(node, 'cc.UITransform')._contentSize, { width, height });
    };
    const removeComponent = (node, type) => { data[node]._components = data[node]._components.filter(r => data[r.__id__].__type__ !== type); };
    const widget = (node, flags, values = {}) => {
        if (!component(node, 'cc.Widget')) p.widget(node, flags);
        Object.assign(component(node, 'cc.Widget'), { _enabled: true, _alignFlags: flags, _isAbsTop: true, _isAbsBottom: true, _isAbsLeft: true, _isAbsRight: true, ...values });
    };
    const label = (node, size, align = 0, ink = '#234B34') => {
        Object.assign(component(node, 'cc.Label'), { _fontSize: size, _actualFontSize: size, _lineHeight: size + 5, _horizontalAlign: align, _color: color(ink) });
    };
    const reparent = (node, parent) => {
        const old = data[node]._parent.__id__;
        data[old]._children = data[old]._children.filter(r => r.__id__ !== node);
        data[parent]._children.push(ref(node)); data[node]._parent = ref(parent);
    };
    const ensureText = (parent, name, text, x, y, width, height, size) => child(parent, name) ?? p.text(name, parent, text, x, y, width, height, size);
    const resizeButton = (node, x, y, width, height, size) => {
        pose(node, x, y, width, height);
        const caption = child(node, 'Caption'); pose(caption, 8, 0, width - 16, height); label(caption, size, 1);
        widget(caption, 45, { _left: 8, _right: 8 });
        const face = child(node, 'Face');
        if (face !== undefined) { pose(face, 0, 0, width, height); widget(face, 45); }
    };
    return { p, data, file, child, component, pose, removeComponent, widget, label, reparent, ensureText, resizeButton };
}

function garden(a, root) {
    const { p, data, child, component, pose, widget, label, ensureText, resizeButton } = a;
    const panel = child(root, 'GardenPanel') ?? p.card('GardenPanel', root, 0, 0, 680, 600);
    widget(panel, 45);
    data[root]._children = [ref(panel), ...data[root]._children.filter(r => r.__id__ !== panel)];
    const header = child(root, 'GardenHeader'); data[header]._active = false;
    const title = ensureText(root, 'GardenSectionTitle', '我的花圃', 24, 13, 350, 43, 36); label(title, 36);
    const stock = child(root, 'GardenStock'); pose(stock, 24, 58, 422, 34); label(stock, 26);
    const task = child(root, 'GardenTask'); pose(task, 24, 99, 438, 31); label(task, 22, 0, '#637A53');
    const seeds = child(root, 'ClaimSeeds'); resizeButton(seeds, 452, 21, 204, 62, 27);
    label(child(seeds, 'Caption'), 27, 1, '#FFF5D6');
    const hint = ensureText(root, 'FlowerSelectionHint', '左右滑动选花', 472, 103, 184, 26, 20); label(hint, 20, 2, '#748765');
    const crops = child(root, 'CropViewport'); pose(crops, 18, 136, 644, 104);
    const choices = child(crops, 'Content'); pose(choices, 0, 0, 1356, 104);
    for (const [i, row] of data[choices]._children.map(r => r.__id__).entries()) {
        pose(row, i * 228, 0, 216, 104);
        pose(child(row, 'Selected'), 0, 0, 216, 104);
        pose(child(row, 'Face'), 5, 5, 206, 94);
        pose(child(row, 'CropIcon'), 9, 24, 53, 60);
        const name = child(row, 'CropTitle'), stock = child(row, 'CropStock'), time = child(row, 'CropTime');
        pose(name, 67, 11, 144, 30); label(name, 26, 1);
        pose(stock, 67, 43, 144, 26); label(stock, 21, 1);
        pose(time, 67, 71, 144, 24); label(time, 20, 1, '#748765');
    }
    const field = child(root, 'FieldViewport'); pose(field, 12, 250, 656, 290);
    widget(field, 45, { _left: 12, _right: 12, _top: 250, _bottom: 82 });
    const content = child(field, 'Content');
    // The authored soil and all eighteen saved plots keep their coordinates together.
    pose(content, -12, 0, 680, component(content, 'cc.UITransform')._contentSize.height);
    const orders = child(root, 'GardenOrders'), shop = child(root, 'GardenShop');
    resizeButton(orders, 18, 0, 316, 60, 28); widget(orders, 12, { _left: 18, _bottom: 12 });
    resizeButton(shop, 346, 0, 316, 60, 28); widget(shop, 36, { _right: 18, _bottom: 12 });
    label(child(orders, 'Caption'), 28, 1, '#FFF5D6'); label(child(shop, 'Caption'), 28, 1, '#FFF5D6');
}

function plot(a, root) {
    const { p, child, pose, label, ensureText } = a;
    const empty = child(root, 'Empty');
    const mark = ensureText(empty, 'EmptyPlantMark', '+', 0, 27, 200, 51, 46); label(mark, 46, 1, '#F7E5A2');
    pose(child(root, 'ActionPlate'), 16, 121, 168, 36);
    const caption = child(root, 'PlotCaption'); pose(caption, 16, 121, 168, 36); label(caption, 25, 1);
    const crop = child(root, 'CropName'); pose(crop, 8, 94, 112, 25); label(crop, 21);
}

for (const name of ['CampHomePage', 'CampGarden', 'CampGardenPlot']) {
    const a = author(name), { p, data, child, component, pose, removeComponent, widget, label, reparent, ensureText, resizeButton } = a;
    if (name === 'CampHomePage') {
        const viewport = child(1, 'CampWorldViewport'), world = child(viewport, 'CampWorld'), artwork = child(world, 'WorldArtwork');
        const field = child(artwork, 'CampGarden') ?? child(1, 'CampGarden');
        if (data[field]._parent.__id__ !== 1) reparent(field, 1);
        widget(field, 45, { _left: 20, _right: 20, _top: .30, _isAbsTop: false, _bottom: 274 });
        pose(field, 20, 467, 680, 817);
        widget(viewport, 45, { _left: 0, _right: 0, _top: 246, _bottom: 1054 });
        component(1, script('GrowthViewportFit')).footer = ref(field);
        component(1, script('GrowthViewportFit')).bottomGap = 10;
        component(world, 'cc.UITransform')._contentSize.height = 220;
        pose(artwork, -360, -110, 720, 220);
        const dwelling = child(artwork, 'CampDwelling'); data[dwelling]._lpos = vec(235, -210); data[dwelling]._lscale = vec(.64, .64, 1);
        pose(child(artwork, 'HousePlacementYard'), 20, 0, 472, 216);
        data[child(artwork, 'CampFox')]._lpos = vec(550, -113);
        const dragHint = child(artwork, 'HouseDragHint'); pose(dragHint, 44, 195, 424, 26); label(dragHint, 22, 1, '#4A6E45');

        const header = child(1, 'HomeHeader');
        resizeButton(child(header, 'CampBack'), 20, 13, 150, 54, 26); label(child(child(header, 'CampBack'), 'Caption'), 26, 1, '#FFF5D6');
        const titleFace = child(header, 'CampTitleFace') ?? p.capsule('CampTitleFace', header, 183, 13, 205, 54);
        data[header]._children = [ref(titleFace), ...data[header]._children.filter(r => r.__id__ !== titleFace)];
        const heading = ensureText(header, 'CampPageTitle', '小狐营地', 183, 10, 205, 60, 37); label(heading, 37, 1);
        resizeButton(child(header, 'CampStamina'), 402, 15, 126, 50, 29); label(child(child(header, 'CampStamina'), 'Caption'), 29, 1, '#FFF5D6');

        const goal = child(1, 'CampGoal'); pose(goal, 20, 86, 680, 152); widget(goal, 41, { _left: 20, _right: 20, _top: 86 });
        const text = child(goal, 'CampGoalText'); removeComponent(text, 'cc.Layout'); removeComponent(text, 'cc.Widget'); pose(text, 24, 10, 454, 100);
        const title = child(text, 'CampGoalTitle'), note = child(text, 'CampGoalNote');
        pose(title, 0, 0, 454, 65); label(title, 31); Object.assign(component(title, 'cc.Label'), { _enableWrapText: true, _overflow: 1, _lineHeight: 32 });
        pose(note, 0, 73, 454, 30); label(note, 24, 0, '#637A53');
        resizeButton(child(goal, 'CampPrimary'), 500, 45, 158, 62, 29); label(child(child(goal, 'CampPrimary'), 'Caption'), 29, 1, '#FFF5D6');
        const progress = child(goal, 'CampGoalProgress'); pose(progress, 24, 118, 438, 28);
        const track = child(progress, 'ProgressBar'); pose(track, 0, 7, 310, 15);
        pose(child(track, 'Track'), 0, 0, 310, 15); pose(child(track, 'Fill'), 3, 3, 304, 9);
        const number = child(progress, 'ProgressCaption'); pose(number, 322, 0, 105, 28); label(number, 23, 0);

        const footer = child(1, 'HomeFooter'); component(footer, 'cc.Widget')._bottom = 164;
        const facilities = child(footer, 'CampFacilities'); pose(facilities, 0, 0, 680, 96);
        data[child(facilities, 'Card')]._active = false;
        for (const [i, name] of ['CampWorkshop', 'Camp_tasks', 'Camp_services'].entries()) {
            const button = child(facilities, name); pose(button, i * 230, 0, 220, 88);
            const oldFace = child(button, 'Face'); if (oldFace !== undefined) data[oldFace]._active = false;
            const face = child(button, 'Card') ?? p.skin('Card', button, 'PAV-card', 0, 0, 220, 88, true); pose(face, 0, 0, 220, 88); widget(face, 45);
            data[button]._children = [ref(face), ...data[button]._children.filter(r => r.__id__ !== face)];
            const icon = child(button, 'Icon') ?? p.image('Icon', button, 'PAV-daily', 12, 18, 50, 50); pose(icon, 12, 18, 50, 50);
            const caption = child(button, 'Caption'); removeComponent(caption, 'cc.Widget'); pose(caption, 68, 0, 146, 88); label(caption, 26, 1);
            const dot = child(button, 'DailyDot'); if (dot !== undefined) pose(dot, 196, 0, 20, 20);
        }
        garden(a, field);
    } else if (name === 'CampGarden') garden(a, 1);
    for (const view of data.filter(row => row.__type__ === script('CampGardenPlotView'))) plot(a, view.node.__id__);
    fs.writeFileSync(a.file, JSON.stringify(compact(p.u.finish()), null, 2) + '\n');
}
const uiFile = `${folder}/prefabs/CampUI.prefab`, ui = read(uiFile);
ui.find(row => row.__type__ === script('GrowthEditorView')).layoutRevision = 3;
fs.writeFileSync(uiFile, JSON.stringify(ui, null, 2) + '\n');
console.log('营地原生布局已更新：独立花圃、响应式庭院、清晰任务与统一设施入口；玩法和存档不变。');
