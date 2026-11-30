#!/usr/bin/env node
/** Create native forest templates once; later editor changes are preserved. */
const fs = require('node:fs');
const crypto = require('node:crypto');
const { UI, ref, asset, script, metaUuid } = require('./lib/cocos-ui-authoring.cjs');
const directory = 'assets/bundles/theme-pet/board';
fs.mkdirSync(directory, { recursive: true });
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
function metadata(file, importer, ver, files = ['.json']) {
    if (!fs.existsSync(file + '.meta')) write(file + '.meta', {
        ver, importer, imported: true, uuid: crypto.randomUUID(), files, subMetas: {}, userData: {},
    });
    return metaUuid(file);
}
function writeOnce(file, data) { if (!fs.existsSync(file)) write(file, data); }
metadata(directory, 'directory', '1.2.0', []);
metadata('assets/scripts/ui/gameplay/mechanics/forest/ForestBoardArtView.ts', 'typescript', '4.0.24', []);
const effect = metadata(directory + '/ForestRoadCurve.effect', 'effect', '1.7.0');
const materialFile = directory + '/ForestRoadCurve.mtl';
const material = metadata(materialFile, 'material', '1.0.20');
writeOnce(materialFile, {
    __type__: 'cc.Material', _name: 'ForestRoadCurve', _objFlags: 0, _native: '',
    _effectAsset: asset(effect, 'cc.EffectAsset'), _techIdx: 0,
    _defines: [{ USE_TEXTURE: true, IS_GRAY: false, CC_USE_EMBEDDED_ALPHA: false }], _states: [{}],
    _props: [{ edgeParams: { __type__: 'cc.Vec4', x: .012, y: .988, z: 1, w: 0 } }],
});

const artFile = directory + '/ForestBoardArt.prefab';
const campAnimationFile = directory + '/ForestCampIdle.anim';
const { createCampAnimation, createCampTemplate } = require('./lib/forest-camp-art.cjs');
if (!fs.existsSync(campAnimationFile)) write(campAnimationFile, createCampAnimation());
metadata(campAnimationFile, 'animation-clip', '2.0.3', ['.cconb']);
function campTemplate(ui) { createCampTemplate(ui, metaUuid(campAnimationFile)); }
metadata(artFile, 'prefab', '1.1.45');
if (!fs.existsSync(artFile)) {
    const ui = new UI('ForestBoardArt', 100, 100);
    const templates = ui.node('Templates', ui.root, 100, 100);
    ui.d[templates]._active = false;
    const bindings = {};
    const frames = {
        ordinary: 'cell', straight: 'forest_route_v2', corner: 'forest_route_v2',
        end: 'forest_route_end', junction: 'forest_route_junction', cross: 'forest_route_cross',
        leafSwitch: 'forest_switch_tile', bridge: 'forest_bridge_deck', waterGap: 'forest_water_gap',
        singleNet: 'forest_grass_one_v2', doubleNet: 'forest_grass_two_v2',
        crackedRock: 'forest_rock_one', intactRock: 'forest_rock_two',
    };
    for (const [field, name] of Object.entries(frames)) {
        const template = ui.node(field, templates, 100, 100);
        const visual = ui.image('Visual', template, 'assets/bundles/theme-pet/ui/' + name + '.webp', 100, 100);
        if (field === 'ordinary') ui.d[visual.n]._lscale = { __type__: 'cc.Vec3', x: .94, y: .94, z: 1 };
        if (field === 'corner') ui.d[visual.c]._customMaterial = asset(material, 'cc.Material');
        bindings[field] = ref(template);
    }
    const animalSize = ui.node('AnimalSize', templates, 111.8, 111.8);
    bindings.animalSize = ui.d[animalSize]._components.find(r => ui.d[r.__id__].__type__ === 'cc.UITransform');
    ui.comp(ui.root, script('mechanics/forest/ForestBoardArtView'), bindings);
    write(artFile, ui.finish());
}

// Extend the existing prefab without replacing its authored roads, nets or animal sizing.
{
    const data = JSON.parse(fs.readFileSync(artFile));
    const view = data.find(item => item.__type__ === script('mechanics/forest/ForestBoardArtView'));
    const templates = data.findIndex(item => item.__type__ === 'cc.Node' && item._name === 'Templates');
    if (!view || templates < 0) throw Error('ForestBoardArt.prefab is missing native bindings.');
    let changed = false;
    if (!Object.hasOwn(view, 'roadAnimalScale')) { view.roadAnimalScale = 1.08; changed = true; }
    for (const [field, file] of [['crackedRock', 'forest_rock_one'], ['intactRock', 'forest_rock_two'], ['waterGap', 'forest_water_gap'], ['camp', null]]) {
        if (view[field]) continue;
        const ui = new UI(field, 100, 100);
        if (field === 'camp') campTemplate(ui);
        else ui.image('Visual', ui.root, 'assets/bundles/theme-pet/ui/' + file + '.webp', 100, 100);
        const source = ui.finish(), offset = data.length - 1;
        const remap = value => {
            if (Array.isArray(value)) return value.map(remap);
            if (value && typeof value === 'object') {
                if ('__id__' in value) return ref(value.__id__ === 0 ? 0 : value.__id__ + offset);
                return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, remap(item)]));
            }
            return value;
        };
        const nodes = source.slice(1).map(remap), root = ui.root + offset;
        nodes[0]._parent = ref(templates);
        for (const item of nodes) if (item.__type__ === 'cc.PrefabInfo') { item.root = ref(data[0].data.__id__); item.asset = ref(0); }
        data.push(...nodes); data[templates]._children.push(ref(root)); view[field] = ref(root); changed = true;
    }
    if (changed) write(artFile, data);
}

const boardFile = directory + '/ForestBoardLayers.prefab';
metadata(boardFile, 'prefab', '1.1.45');
if (!fs.existsSync(boardFile)) {
    const ui = new UI('GameBoard', 600, 600);
    ui.d[ui.root]._lpos.y = -12;
    const bindings = {};
    for (const [field, name] of [['tiles', 'Tiles'], ['routeSlot', 'RouteFlow'], ['connections', 'Connections'], ['pieces', 'Pieces'],
        ['trails', 'TrailMarkers'], ['obstacles', 'Obstacles'], ['mechanics', 'GardenMechanics'], ['effects', 'BoardEffects']])
        bindings[field] = ref(ui.node(name, ui.root, 600, 600));
    ui.comp(ui.root, script('BoardLayersView'), { ...bindings, routeGuidanceEnabled: false });
    write(boardFile, ui.finish());
}
console.log('ForestBoardArt.prefab and ForestBoardLayers.prefab are ready; existing templates are preserved.');
