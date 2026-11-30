#!/usr/bin/env node
/** One-time native camp migration. Normal builds read the saved assets and never rerun it. */
const fs = require('node:fs'), path = require('node:path');
const { EditorUI, animation, art, ref, asset, script, metaUuid, frame, color } = require('./lib/growth-ui-editor.cjs');
const { UI } = require('./lib/cocos-ui-authoring.cjs');
const { meta } = require('./lib/map-feature-authoring.cjs');
const base = 'assets/bundles/growth-ui', marker = base + '/camp-home-layout-v1.json';
if (fs.existsSync(marker)) throw Error('营地原生界面已生成；请在 Creator 中调整，避免覆盖作者配置。');
const read = file => JSON.parse(fs.readFileSync(file));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
for (const name of ['CampHomeView', 'CampSceneFit']) meta('assets/scripts/ui/gameplay/' + name + '.ts', 'typescript', { ver: '4.0.24' });
meta('assets/scripts/gameplay/application/CampHome.ts', 'typescript', { ver: '4.0.24' });
const homeFile = base + '/prefabs/CampHomePage.prefab';
const oldHome = read(homeFile);
const backup = 'art-handoff/camp-spirit-home-2026-11-25/before';
fs.mkdirSync(backup, { recursive: true });
for (const file of [homeFile, homeFile + '.meta', base + '/prefabs/CampUI.prefab', base + '/prefabs/CampUI.prefab.meta'])
    fs.copyFileSync(file, backup + '/' + path.basename(file));
oldHome[0]._name = 'CampServicesPage'; oldHome[oldHome[0].data.__id__]._name = 'Page_services';
write(base + '/prefabs/CampServicesPage.prefab', oldHome); meta(base + '/prefabs/CampServicesPage.prefab', 'prefab');

animation('CampFoxIdle', 2.4, [{ path: 'Visual', property: 'scale', times: [0, 1.2, 2.4],
    values: [[1, 1.012, 1], [1, 1.018, 1], [1, 1, 1]], ease: [2, 2, 2] }], true);
animation('CampFoxGreet', .65, [
    { path: 'Visual', property: 'position', times: [0, .18, .35, .5, .65], values: [[0, 0, 0, 0, 0], [0, 12, 0, 5, 0], [0, 0, 0, 0, 0]] },
    { path: 'Visual', property: 'scale', times: [0, .18, .35, .5, .65], values: [[1, .97, 1.03, .99, 1], [1, 1.04, .97, 1.02, 1], [1, 1, 1, 1, 1]] },
]);

const p = new EditorUI('CampHomePage', 720, 1558), u = p.u, root = p.root;
u.d[root]._name = 'Page_camp'; p.widget(root, 45);
const controls = [], controlKeys = [];
function bind(node, key) {
    const existing = u.d[node]._components.find(r => u.d[r.__id__].__type__ === 'cc.Button');
    controls.push(existing || ref(u.button(node))); controlKeys.push(key); return node;
}
function labelComponent(node) { return u.d[node]._components.find(r => u.d[r.__id__].__type__ === 'cc.Label'); }
const source = id => base + '/camp-home/' + id + '.webp';
function fitted(parent, name, file, width, height, x = 0, y = 0) {
    const node = u.node(name, parent, width, height, x, y);
    const image = u.image('Visual', node, file, width, height);
    u.comp(node, script('GrowthImageSlot'), { artwork: ref(image.c), sliced: false, tiled: false, vertical: false, cover: false });
    return { node, image };
}
function sign(parent, caption, y, width = 140) {
    u.image('Sign', parent, art('UI-09'), width, 47, 0, y);
    u.label('Caption', parent, caption, width - 12, 42, 0, y, 27, '#684225');
}

const head = p.node('HomeHeader', root, 0, 0, 720, 160); p.widget(head, 41);
bind(p.button('CampBack', head, '‹ 返回', 20, 18, 145, 50, true, 26), 'back');
const stamina = bind(p.button('CampStamina', head, '5/5', 359, 18, 148, 50, true, 28), 'stamina');
p.text('EnergyCaption', head, '体力', 359, 70, 148, 28, 23, true);
p.image('CoinFace', head, 'UI-R02', 520, 18, 180, 50, 'sliced');
p.image('CoinIcon', head, 'CU-01', 523, 21, 42, 42);
const coins = p.text('CampCoins', head, '0', 563, 18, 127, 50, 29, true);
p.image('TitlePlate', head, 'UI-09', 190, 88, 340, 92);
p.text('Title', head, '旅人营地', 222, 106, 276, 52, 43, true);

const viewport = p.node('CampWorldViewport', root, 0, 170, 720, 1068);
p.widget(viewport, 45, { _top: 170, _bottom: 320 });
const world = u.node('CampWorld', viewport, 720, 1000, 360, -534); u.widget(world, 18);
u.comp(viewport, script('CampSceneFit'), { content: ref(world) });
const dwellings = [];
dwellings.push(ref(u.node('RestingPlace', world, 460, 300, 105, 120)));
for (const [name, image, width, height] of [
    ['GrassNest', 'camp-grass-nest', 440, 300], ['LeafShelter', 'camp-leaf-shelter', 480, 350], ['WoodHome', 'camp-wood-home', 480, 390],
]) {
    const dwelling = fitted(world, name, source(image), width, height, 105, 120);
    u.d[dwelling.node]._active = false; dwellings.push(ref(dwelling.node));
}
const actor = fitted(world, 'CampFox', source('spirit-fox'), 235, 250, -75, 82);
const fit = u.d[actor.node]._components.find(r => u.d[r.__id__].__type__ === script('GrowthImageSlot'));
u.d[fit.__id__]._enabled = false;
const foxMeta = read(source('spirit-fox') + '.meta').subMetas.f9941.userData;
const foxScale = Math.min(235 / foxMeta.rawWidth, 250 / foxMeta.rawHeight);
u.d[actor.image.n]._components.map(r => u.d[r.__id__]).find(c => c.__type__ === 'cc.UITransform')._contentSize =
    { __type__: 'cc.Size', width: foxMeta.rawWidth * foxScale, height: foxMeta.rawHeight * foxScale };
bind(actor.node, 'fox');
const idle = asset(metaUuid(base + '/animations/CampFoxIdle.anim'), 'cc.AnimationClip');
const greet = asset(metaUuid(base + '/animations/CampFoxGreet.anim'), 'cc.AnimationClip');
const foxAnimation = u.comp(actor.node, 'cc.Animation', { playOnLoad: true, _clips: [idle, greet], _defaultClip: idle });
u.d[actor.node]._active = false;

const work = fitted(world, 'CampWorkshop', art('AT-WORKSHOP-V6'), 235, 190, -210, -170);
bind(work.node, 'workshop'); sign(work.node, '工坊', -93);
const collection = fitted(world, 'CampCollection', art('AT-COLLECTION-DESK'), 190, 225, 217, -175);
bind(collection.node, 'collection'); sign(collection.node, '收藏', -112);
const fire = fitted(world, 'TravelCampfire', 'assets/bundles/map-hud-ui/art/camp.webp', 135, 135, -40, -350);
u.d[fire.node]._active = false;
for (const [key, caption, y] of [['services', '日常', 182], ['tasks', '任务', 247], ['gifts', '礼物', 312]]) {
    const node = bind(p.button('Camp_' + key, root, caption, 588, y, 112, 51, true, 26), key);
    p.widget(node, 33, { _right: 20, _top: y });
}

const goal = p.node('CampGoal', root, 18, 1238, 684, 180); p.widget(goal, 44, { _left: 18, _right: 18, _bottom: 140 });
const goalFace = u.image('GoalFace', goal, 'assets/bundles/gameplay-ui/battle/wood-tray.webp', 684, 180, 342, -90);
u.widget(goalFace.n, 45);
const portrait = fitted(goal, 'FoxPortrait', source('spirit-fox'), 105, 115, 71, -85);
const title = p.text('CampGoalTitle', goal, '这里还很安静', 132, 24, 335, 45, 33, true);
const note = p.text('CampGoalNote', goal, '邀一位伙伴来安家吧', 132, 70, 335, 50, 24, true, true);
const progress = p.node('CampGoalProgress', goal, 132, 126, 318, 30);
const bar = p.progress('ProgressBar', progress, 0, 3, 205, 23);
const progressLabel = p.text('ProgressCaption', progress, '0 / 1', 214, 0, 100, 30, 25, true);
const fillNode = u.d[bar]._children.map(r => r.__id__).find(id => u.d[id]._name === 'Fill');
const fillSprite = u.d[fillNode]._components.find(r => u.d[r.__id__].__type__ === 'cc.Sprite');
const primary = bind(p.button('CampPrimary', goal, '免费邀请', 480, 54, 184, 76, false, 30), 'primary');
u.comp(root, script('CampHomeView'), {
    coins: labelComponent(coins), stamina: labelComponent(u.d[stamina]._children.map(r => r.__id__).find(id => u.d[id]._name === 'Caption')),
    title: labelComponent(title), note: labelComponent(note), progress: labelComponent(progressLabel),
    primaryCaption: labelComponent(u.d[primary]._children.map(r => r.__id__).find(id => u.d[id]._name === 'Caption')),
    progressFill: fillSprite, progressGroup: ref(progress), actor: ref(actor.node), invitation: ref(portrait.node),
    dwellings, controls, controlKeys, foxAnimation: ref(foxAnimation), reaction: greet,
});
p.save();

const shellFile = base + '/prefabs/CampUI.prefab', data = read(shellFile), shellRoot = data[0].data.__id__;
const editor = data.find(o => o.__type__ === script('GrowthEditorView'));
const screen = editor.screen.__id__, shell = new EditorUI('CampUI', 720, 1558);
shell.u.d = data; shell.root = shellRoot;
shell.nested = data[data[shellRoot]._prefab.__id__].nestedPrefabInstanceRoots || [];
shell.preview(screen, 'CampServicesPage');
const services = data[screen]._children.at(-1); editor.pages.push(services); editor.pageKeys.push('services');
data[data[shellRoot]._prefab.__id__].nestedPrefabInstanceRoots = shell.nested;

const backdrop = new UI('CampLivingBackdrop', 720, 1558); backdrop.anchor(backdrop.root, 0, 1);
const background = backdrop.image('Artwork', backdrop.root, source('camp-clearing'), 720, 1558, 360, -779);
backdrop.widget(background.n, 18);
backdrop.comp(backdrop.root, script('GrowthImageSlot'), { artwork: ref(background.c), cover: true, sliced: false, tiled: false, vertical: false });
const widget = backdrop.comp(backdrop.root, 'cc.Widget', {
    _alignFlags: 45, _target: null, _left: 0, _right: 0, _top: 0, _bottom: 0,
    _isAbsLeft: true, _isAbsRight: true, _isAbsTop: true, _isAbsBottom: true, _alignMode: 2,
    _originalWidth: 720, _originalHeight: 1558,
});
const sourceData = backdrop.finish(), offset = data.length - 1;
const remap = value => Array.isArray(value) ? value.map(remap) : value && typeof value === 'object'
    ? '__id__' in value ? ref(value.__id__ === 0 ? 0 : value.__id__ + offset)
        : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, remap(item)])) : value;
const copied = sourceData.slice(1).map(remap); copied[0]._parent = ref(shellRoot);
for (const item of copied) if (item.__type__ === 'cc.PrefabInfo') { item.root = ref(shellRoot); item.asset = ref(0); }
data.push(...copied); data[shellRoot]._children.splice(1, 0, ref(backdrop.root + offset));
editor.campBackdrop = ref(widget + offset); write(shellFile, data);
write(marker, { version: 1, design: 'docs/game-renewal/designs/camp-growth-v3', pages: ['CampHomePage', 'CampServicesPage'],
    ownership: 'Native Cocos prefab states, widgets, images and animation clips; runtime binds status only.' });
meta(marker, 'json', { ver: '1.0.0' });
console.log('CampHomePage and the preserved camp services are saved as native Cocos assets.');
