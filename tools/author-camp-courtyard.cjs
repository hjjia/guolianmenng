#!/usr/bin/env node
/** Approved courtyard migration. Creator owns all geometry after this one-time pass. */
const fs = require('node:fs');
const A = require('./lib/pavilion-visual-authoring.cjs');
const { Pavilion, ref, asset, script, metaUuid, frame, vec, component, child, file, read, write } = A;
const archive = 'art-handoff/camp-courtyard-implementation-2026-11-26';
const marker = archive + '/native-layout.json';
if (fs.existsSync(marker)) throw Error('庭院已迁移；请在 Creator 中编辑，保留原生调整。');
const home = 'assets/bundles/growth-ui/camp-home';
const courtyard = 'assets/bundles/growth-ui/camp-courtyard';
const p = new Pavilion('CampHomePage', 720, 1558), u = p.u, root = p.root;
p.widget(root, 45);
const controls = [], controlKeys = [];
const bind = (node, key) => {
    controls.push(component(p, node, 'cc.Button') || ref(u.button(node)));
    controlKeys.push(key);
    return node;
};
const label = node => component(p, node, 'cc.Label');
function picture(name, parent, source, x, y, width, height) {
    const node = p.node(name, parent, x, y, width, height);
    const sprite = u.image('Visual', node, source, width, height, width / 2, -height / 2);
    p.widget(sprite.n, 18);
    u.comp(node, script('GrowthImageSlot'), { artwork: ref(sprite.c), cover: false, sliced: false, vertical: false, tiled: false });
    return node;
}
function dot(name, parent) {
    return picture(name, parent, 'assets/bundles/map-features/icons/dot.png', 108, -5, 22, 22);
}

// The header and footer retain touch sizes; only the authored courtyard scales on short phones.
const header = p.node('HomeHeader', root, 0, 0, 720, 220); p.widget(header, 41);
const back = bind(p.button('CampBack', header, '‹ 返回地图', 20, 18, 194, 50, true, 28), 'back');
const stamina = bind(p.button('CampStamina', header, '5/5', 396, 18, 126, 50, true, 29), 'stamina');
p.image('EnergyIcon', stamina, 'CU-02', 8, 9, 27, 32);
Object.assign(u.d[component(p, child(p, stamina, 'Caption'), 'cc.Widget').__id__], { _left: 34, _right: 9 });
p.capsule('CoinFace', header, 540, 18, 160, 50, true);
p.image('CoinIcon', header, 'CU-01', 545, 23, 39, 39);
const coins = p.text('CampCoins', header, '570', 581, 18, 108, 50, 29, true);
p.image('TitlePlate', header, 'PAV-title', 155, 85, 410, 139);
p.text('Title', header, '旅人营地', 222, 106, 294, 64, 44);

const footer = p.node('HomeFooter', root, 20, 0, 680, 330);
p.widget(footer, 44, { _left: 20, _right: 20, _bottom: 164 }); p.layout(footer, 2, 12);
const goal = p.card('CampGoal', footer, 0, 0, 680, 128);
const goalText = p.node('CampGoalText', goal, 23, 0, 445, 106);
p.layout(goalText, 2, 3); p.widget(goalText, 10, { _left: 23, _verticalCenter: 0 });
const title = p.text('CampGoalTitle', goalText, '给小灵狐添个暖家', 0, 0, 445, 42, 33);
const note = p.text('CampGoalNote', goalText, '再过2关，布置暖木小屋', 0, 0, 445, 33, 25);
const progressGroup = p.node('CampGoalProgress', goalText, 0, 0, 445, 25);
const bar = p.progress('ProgressBar', progressGroup, 10, 2, 350, 20);
const progress = p.text('ProgressCaption', progressGroup, '2/4', 369, 0, 64, 24, 24);
const primary = bind(p.button('CampPrimary', goal, '去闯关', 488, 36, 172, 61, true, 32), 'primary');

const dock = p.card('CampFacilities', footer, 0, 0, 680, 190);
const facilities = [
    ['CampWorkshop', 'workshop', 'NAV-workshop', '合成工坊'],
    ['CampCollection', 'collection', 'IC-03', '旅途收藏'],
    ['CampWheel', 'wheel', 'PAV-wheel', '幸运花轮'],
    ['CampCommissions', 'commissions', 'IC-05', '采集委托'],
    ['CampMilestones', 'milestones', 'IC-06', '旅途纪念'],
    ['CampOrchard', 'orchard', 'PAV-orchard', '果园活动'],
];
facilities.forEach(([name, key, icon, caption], index) => {
    const x = 14 + index % 3 * 222, y = 13 + Math.floor(index / 3) * 87;
    const button = bind(p.card(name, dock, x, y, 208, 76), key);
    p.image('Icon', button, icon, 9, 12, 50, 50);
    p.text('Caption', button, caption, 64, 0, 140, 76, 27);
    u.comp(button, script('GrowthButtonState'), { grayscaleWhenDisabled: true });
});

const viewport = p.node('CampWorldViewport', root, 0, 230, 720, 816);
p.widget(viewport, 45, { _left: 0, _right: 0, _top: 230, _bottom: 512 });
const world = u.node('CampWorld', viewport, 720, 750, 360, -408); p.widget(world, 18);
u.comp(viewport, script('CampSceneFit'), { content: ref(world) });
u.comp(root, script('GrowthViewportFit'), { viewport: ref(viewport), manageTop: false, headers: [], footer: ref(footer), bottomGap: 20 });
const terrain = p.node('WorldArtwork', world, -360, -375, 720, 750);
const dwellings = [ref(p.node('RestingPlace', terrain, 90, 250, 280, 100))];
for (const [name, source, x, width] of [
    ['GrassNest', home + '/camp-grass-nest.webp', 107, 275],
    ['LeafShelter', courtyard + '/leaf-shelter.webp', 88, 320],
    ['WoodHome', courtyard + '/wood-home.webp', 82, 340],
]) {
    const size = read(source + '.meta').subMetas.f9941.userData;
    const height = width * size.rawHeight / size.rawWidth;
    const node = picture(name, terrain, source, x, 350 - height, width, height);
    u.d[node]._active = false; dwellings.push(ref(node));
}

// Existing animation paths retain Visual at the actor origin. The original fox bitmap is reused.
const foxFile = home + '/spirit-fox.webp';
const actor = bind(picture('CampFox', terrain, foxFile, 0, 0, 138, 138), 'fox');
u.anchor(actor, .5, .5); u.d[actor]._lpos = vec(365, -300);
const actorSlot = u.d[component(p, actor, script('GrowthImageSlot')).__id__]; actorSlot._enabled = false;
const foxArt = u.d[actorSlot.artwork.__id__], visual = u.d[foxArt.node.__id__];
const foxSize = read(foxFile + '.meta').subMetas.f9941.userData;
const foxScale = Math.min(138 / foxSize.rawWidth, 138 / foxSize.rawHeight);
p.box(foxArt.node.__id__)._contentSize = { __type__: 'cc.Size', width: foxSize.rawWidth * foxScale, height: foxSize.rawHeight * foxScale };
visual._lpos = vec(); u.d[actor]._active = false;
const idle = asset(metaUuid('assets/bundles/growth-ui/animations/CampFoxIdle.anim'), 'cc.AnimationClip');
const greet = asset(metaUuid('assets/bundles/growth-ui/animations/CampFoxGreet.anim'), 'cc.AnimationClip');
const animation = u.comp(actor, 'cc.Animation', { playOnLoad: true, _clips: [idle, greet], _defaultClip: idle });

// Invisible, editable space reservations only: no baked plots, planting UI or new gameplay rule.
const placements = p.node('CourtyardPlacementAnchors', terrain, 0, 0, 720, 750);
for (const [name, x, y, width, height] of [
    ['West', 80, 440, 130, 105], ['FrontLeft', 160, 560, 145, 110],
    ['FrontCenter', 345, 615, 140, 100], ['FrontRight', 555, 575, 145, 110],
    ['East', 585, 405, 130, 105], ['BackRight', 520, 290, 130, 100],
]) {
    const node = u.node('Placement_' + name, placements, width, height, x, -y);
    u.d[node].__editorExtras__ = { description: '后续由玩家选择布置；当前没有图片、按钮或固定花圃。' };
}

let dailyDot, giftDot;
for (const [key, caption, top] of [['services', '日常', 218], ['tasks', '任务', 290], ['gifts', '礼物', 362]]) {
    const button = bind(p.button('Camp_' + key, root, caption, 572, top, 128, 55, false, 28), key);
    p.widget(button, 33, { _right: 20, _top: top });
    if (key === 'services') dailyDot = dot('DailyDot', button);
    if (key === 'gifts') giftDot = dot('GiftDot', button);
}
u.comp(root, script('CampHomeView'), {
    coins: label(coins), stamina: label(child(p, stamina, 'Caption')), backCaption: label(child(p, back, 'Caption')),
    title: label(title), note: label(note), progress: label(progress), primaryCaption: label(child(p, primary, 'Caption')),
    progressFill: component(p, child(p, bar, 'Fill'), 'cc.Sprite'), progressGroup: ref(progressGroup),
    actor: ref(actor), invitation: ref(goal), dailyDot: ref(dailyDot), giftDot: ref(giftDot),
    dwellings, controls, controlKeys, foxAnimation: ref(animation), reaction: greet,
});
p.save();

// The shared subpage background and global tabs keep their existing native configuration.
const campFile = file('CampUI'), camp = read(campFile);
const backdrop = camp.find(n => n.__type__ === 'cc.Node' && n._name === 'CampLivingBackdrop');
const slot = backdrop._components.map(r => camp[r.__id__]).find(c => c.__type__ === script('GrowthImageSlot'));
camp[slot.artwork.__id__]._spriteFrame = frame(courtyard + '/background.webp');
Object.assign(slot, { vertical: true, cover: false, sliced: false, tiled: false });
write(campFile, camp);
write(marker, { design: 'docs/game-renewal/designs/camp-courtyard-v2', placementAnchors: 6, visiblePlantingPlots: 0,
    controls: controlKeys, nativePrefabs: ['CampHomePage', 'CampUI'], originalFoxAndAnimationsPreserved: true,
    ownership: 'Native prefab layout, images, widgets, serialized responsive fit and existing animation clips.' });
console.log('Authored the editable courtyard, six shortcuts, original fox, growth stages and hidden placement anchors.');
