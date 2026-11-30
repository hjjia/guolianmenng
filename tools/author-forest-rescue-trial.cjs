#!/usr/bin/env node
/** Add native rescue templates and migrate the header once; preserve later editor adjustments. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { UI, ref, asset, script, frame, metaUuid, color } = require('./lib/cocos-ui-authoring.cjs');
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const metadata = (file, importer, ver, files = [], userData = {}) => {
    if (!fs.existsSync(file + '.meta')) write(file + '.meta', { ver, importer, imported: true, uuid: crypto.randomUUID(), files, subMetas: {}, userData });
};
for (const file of ['assets/scripts/gameplay/levels/forest/ForestRescuePreview.ts', 'assets/scripts/gameplay/mechanics/forest/ForestRescueVines.ts',
    'assets/scripts/gameplay/levels/forest/ForestRescueLevels.ts', 'assets/scripts/gameplay/levels/forest/ForestRescueCandidateData.ts',
    'assets/scripts/gameplay/application/ForestRescueMigration.ts',
    'assets/scripts/ui/gameplay/mechanics/forest/ForestEnclosurePresentation.ts']) metadata(file, 'typescript', '4.0.24');
const directory = 'assets/bundles/theme-pet/rescue', animationFile = directory + '/ForestRoadYield.anim';
if (!fs.existsSync(animationFile)) {
    const data = [{ __type__: 'cc.AnimationClip', _name: 'ForestRoadYield', _objFlags: 0, _native: '', sample: 60,
        speed: 1, wrapMode: 1, enableTrsBlending: false, _duration: .48, _hash: 0, _tracks: [], _exoticAnimation: null, _events: [] }];
    const add = value => data.push(value) - 1;
    const channel = values => ref(add({ __type__: 'cc.animation.Channel', _curve: ref(add({ __type__: 'cc.RealCurve',
        _times: [0, .16, .48], _values: values.map(value => ({ __type__: 'cc.RealKeyframeValue', interpolationMode: 2,
            tangentWeightMode: 0, value, rightTangent: 0, rightTangentWeight: 0, leftTangent: 0, leftTangentWeight: 0, easingMethod: 0 })),
        preExtrapolation: 1, postExtrapolation: 1 })) }));
    for (const [property, values] of [['position', [[0, 12, 48], [0, 4, 10], [0, 0, 0]]], ['scale', [[1, .96, .7], [1, 1, .7], [1, 1, 1]]]]) {
        const hierarchy = add({ __type__: 'cc.animation.HierarchyPath', path: 'Motion' });
        const binding = add({ __type__: 'cc.animation.TrackPath', _paths: [ref(hierarchy), property] });
        data[0]._tracks.push(ref(add({ __type__: 'cc.animation.VectorTrack', _binding: { __type__: 'cc.animation.TrackBinding', path: ref(binding) },
            _channels: values.map(channel), _nComponents: 3 })));
    }
    const hierarchy = add({ __type__: 'cc.animation.HierarchyPath', path: 'Motion' });
    const component = add({ __type__: 'cc.animation.ComponentPath', component: 'cc.UIOpacity' });
    const binding = add({ __type__: 'cc.animation.TrackPath', _paths: [ref(hierarchy), ref(component), 'opacity'] });
    data[0]._tracks.push(ref(add({ __type__: 'cc.animation.RealTrack', _binding: { __type__: 'cc.animation.TrackBinding', path: ref(binding) },
        _channel: channel([255, 255, 0]) })));
    write(animationFile, data);
}
metadata(animationFile, 'animation-clip', '2.0.3', ['.cconb'], { name: 'ForestRoadYield' });
const file = directory + '/ForestRescueActor.prefab', data = JSON.parse(fs.readFileSync(file, 'utf8'));
const root = data[0].data.__id__, view = data.find(item => item.__type__ === script('mechanics/forest/ForestRescueActorView'));
if (!view) throw Error('Missing ForestRescueActorView.');
let changed = false;
function append(ui, field, component, first = false) {
    if (view[field]) return;
    const source = ui.finish(), offset = data.length - 1;
    const remap = value => {
        if (Array.isArray(value)) return value.map(remap);
        if (!value || typeof value !== 'object') return value;
        if ('__id__' in value) return ref(value.__id__ === 0 ? 0 : value.__id__ + offset);
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, remap(item)]));
    };
    const copied = source.slice(1).map(remap); copied[0]._parent = ref(root);
    for (const item of copied) if (item.__type__ === 'cc.PrefabInfo') { item.root = ref(root); item.asset = ref(0); }
    data.push(...copied);
    const link = ref(ui.root + offset); first ? data[root]._children.unshift(link) : data[root]._children.push(link);
    view[field] = ref((component || ui.root) + offset); changed = true;
}
if (!view.enclosureBase) {
    const ui = new UI('EnclosureBase', 100, 100);
    ui.image('Visual', ui.root, 'assets/bundles/theme-pet/ui/forest_device_ground.webp', 118, 118);
    ui.d[ui.root]._active = false; append(ui, 'enclosureBase', null, true);
}
if (!view.captureNet) {
    const ui = new UI('CaptureNet', 100, 100);
    ui.image('Visual', ui.root, 'assets/bundles/theme-pet/ui/forest_grass_one_v2.webp', 122, 122);
    ui.d[ui.root]._active = false; append(ui, 'captureNet');
}
if (!view.rescueStatus) {
    const ui = new UI('RescueStatus', 150, 30);
    const label = ui.label('Status', ui.root, '待解困', 150, 28, 0, -62, 21, '#FFF0B3'); ui.outline(label.n, '#51371D', 1.5);
    ui.d[label.n]._active = false; append(ui, 'rescueStatus', label.c);
}
if (!view.enclosureHeader) {
    const ui = new UI('EnclosureHeader', 250, 160); ui.d[ui.root]._active = false;
    ui.d[ui.root].__editorExtras__.compactForestHeaderVersion = 1;
    ui.label('Title', ui.root, '帮伙伴回家', 210, 34, 0, 54, 24, '#694124');
    ui.label('Progress', ui.root, '0 / 1', 236, 58, 0, 8, 44, '#376B45');
    ui.label('Status', ui.root, '相邻消除藤蔓', 236, 28, 0, -39, 19, '#7D6547');
    ui.label('Help', ui.root, '?', 24, 32, 108, 54, 24, '#AA7D48');
    append(ui, 'enclosureHeader');
}
const header = data[view.enclosureHeader.__id__];
if (header.__editorExtras__?.compactForestHeaderVersion !== 1) {
    const child = name => data[header._children.find(link => data[link.__id__]._name === name).__id__];
    for (const [oldName, name, value, x, y, width, height, size, tint] of [
        ['Title','Title','帮伙伴回家',0,54,210,34,24,'#694124'],
        ['Progress','Progress','0 / 1',0,8,236,58,44,'#376B45'],
        ['Captivity','Status','相邻消除藤蔓',0,-39,236,28,19,'#7D6547'],
        ['Road','Help','?',108,54,24,32,24,'#AA7D48'],
    ]) {
        const node = child(oldName); node._name = name; node._lpos.x = x; node._lpos.y = y;
        const components = node._components.map(link => data[link.__id__]);
        Object.assign(components.find(item => item.__type__ === 'cc.UITransform')._contentSize, { width, height });
        Object.assign(components.find(item => item.__type__ === 'cc.Label'), {
            _string:value, _fontSize:size, _actualFontSize:size, _lineHeight:size+8, _color:color(tint),
        });
    }
    header._children = header._children.filter(link => data[link.__id__]._name !== 'Hint');
    header.__editorExtras__ = { ...header.__editorExtras__, compactForestHeaderVersion:1 }; changed = true;
}
if (!view.roadYieldTemplate) {
    const ui = new UI('RoadYieldTemplate', 100, 100); ui.d[ui.root]._active = false;
    const motion = ui.node('Motion', ui.root, 100, 100); ui.comp(motion, 'cc.UIOpacity', { _opacity: 255 });
    ui.image('Portrait', motion, 'assets/bundles/theme-pet/pieces/fox.png', 111.8, 111.8);
    const clip = asset(metaUuid(animationFile), 'cc.AnimationClip');
    ui.comp(ui.root, 'cc.Animation', { playOnLoad: false, _clips: [clip], _defaultClip: clip });
    append(ui, 'roadYieldTemplate');
}
if (!view.enclosureExample) {
    const ui = new UI('EnclosureExample', 280, 190); ui.d[ui.root]._active = false;
    for (const x of [-88, -44, 0, 44, 88]) ui.image('Road_' + x, ui.root, 'assets/bundles/theme-pet/ui/forest_route_v2.webp', 46, 46, x, 12);
    ui.image('FriendBase', ui.root, 'assets/bundles/theme-pet/ui/forest_device_ground.webp', 58, 58, -88, 12);
    ui.image('WaitingFriend', ui.root, 'assets/bundles/theme-pet/pieces/fox.png', 55, 55, -88, 12);
    ui.image('CaptureNet', ui.root, 'assets/bundles/theme-pet/ui/forest_grass_one_v2.webp', 61, 61, -88, 12);
    for (const [name, x, y] of [['AnchorUp', -88, 56], ['AnchorLeft', -132, 12], ['AnchorRight', -44, 12], ['AnchorDown', -88, -32]])
        ui.image(name, ui.root, 'assets/bundles/theme-pet/ui/forest_fence_one.webp', 40, 40, x, y);
    ui.image('Roadblock', ui.root, 'assets/bundles/theme-pet/ui/forest_rock_one.webp', 44, 44, 0, 12);
    ui.image('RoadAnimal', ui.root, 'assets/bundles/theme-pet/pieces/fox.png', 54, 54, 44, 12);
    ui.image('Camp', ui.root, 'assets/bundles/theme-pet/ui/device.webp', 57, 57, 88, 12);
    const star = ui.image('RescuedStar', ui.root, 'assets/bundles/theme-pet/ui/star.webp', 48, 48, 88, 12); ui.d[star.n]._active = false;
    ui.label('FriendTitle', ui.root, '受困伙伴', 110, 28, -88, 84, 18, '#694124');
    ui.label('CampTitle', ui.root, '营地', 80, 28, 88, 68, 18, '#694124');
    ui.label('Caption', ui.root, '相邻消除，解除围困', 276, 32, 0, -74, 21, '#694124');
    append(ui, 'enclosureExample');
}
if (changed) {
    // Remove detached old header labels while preserving every retained prefab fileId and reference.
    const used = new Set();
    const visit = value => {
        if (!value || typeof value !== 'object') return;
        if (Number.isInteger(value.__id__)) {
            if (!data[value.__id__]) throw Error('Invalid forest prefab reference.');
            if (!used.has(value.__id__)) { used.add(value.__id__); visit(data[value.__id__]); }
        } else Object.values(value).forEach(visit);
    };
    visit(ref(0));
    const ids = [...used].sort((a,b)=>a-b), mapping = new Map(ids.map((id,index)=>[id,index]));
    const remap = value => !value || typeof value !== 'object' ? value
        : Number.isInteger(value.__id__) ? ref(mapping.get(value.__id__))
        : Array.isArray(value) ? value.map(remap) : Object.fromEntries(Object.entries(value).map(([key,item])=>[key,remap(item)]));
    write(file, ids.map(id=>remap(data[id])));
}
console.log('Forest enclosure and road-yield templates are ready; existing author settings are preserved.');
