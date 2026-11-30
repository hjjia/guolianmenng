#!/usr/bin/env node
/** Native flow assets; migrate the retired arrow schema once and preserve later editor changes. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { UI, ref, asset, script, color } = require('./lib/cocos-ui-authoring.cjs');
const folder = 'assets/bundles/gameplay-ui/route-guidance';
fs.mkdirSync(folder, { recursive: true });
const read = file => JSON.parse(fs.readFileSync(file));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
function metadata(file, importer, ver, userData = {}) {
    if (fs.existsSync(file + '.meta')) return read(file + '.meta').uuid;
    const uuid = crypto.randomUUID();
    write(file + '.meta', { ver, importer, imported: true, uuid, files: ['folder', 'typescript'].includes(importer) ? [] : ['.json'], subMetas: {}, userData });
    return uuid;
}
function writeOnce(file, value) { if (!fs.existsSync(file)) write(file, value); }
metadata(folder, 'folder', '1.2.0');
for (const name of ['RouteGuidanceView', 'RouteFlowGeometry', 'BoardLayersView']) metadata('assets/scripts/ui/gameplay/' + name + '.ts', 'typescript', '4.0.24');
const layerFile = folder + '/RouteGuidance.prefab';
const migrating = fs.existsSync(layerFile) && read(layerFile).some(object => object.endpointTemplate);
const effect = metadata(folder + '/RouteFlow.effect', 'effect', '1.7.0');
const vec4 = values => ({ __type__: 'cc.Vec4', x: values[0], y: values[1], z: values[2], w: values[3] });
const materials = [];
for (const name of ['ForestRouteGlow', 'BrookRouteGlow']) {
    const file = folder + '/' + name + '.mtl';
    materials.push(metadata(file, 'material', '1.0.20'));
    const material = { __type__: 'cc.Material', _name: name, _objFlags: 0, _native: '', _effectAsset: asset(effect, 'cc.EffectAsset'),
        _techIdx: 0, _defines: [{}], _states: [{}], _props: [{
            flowColor: vec4([1, 249 / 255, 230 / 255, .8]),
            flowParams: vec4([.50484, 4.54362, 1, 0]),
            strandParams: vec4([.32815, .000708, .001991, .009466]),
            lightParams: vec4([.6, .025, .18, 3]),
            waveParams: vec4([1.14096, .6, .21035, .66])
        }] };
    if (migrating) write(file, material); else writeOnce(file, material);
}
const spriteFrame = '57520716-48c8-4a19-8acf-41c9f8777fb0@f9941';
function visual(name, width, height) {
    const ui = new UI(name, width, height);
    ui.comp(ui.root, 'cc.Sprite', { _visFlags: 0, _customMaterial: asset(materials[0], 'cc.Material'), _srcBlendFactor: 1, _dstBlendFactor: 8,
        _color: color(), _spriteFrame: asset(spriteFrame, 'cc.SpriteFrame'), _type: 0, _fillType: 0, _sizeMode: 0,
        _fillCenter: { __type__: 'cc.Vec2', x: 0, y: 0 }, _fillStart: 0, _fillRange: 1, _isTrimmedMode: false, _useGrayscale: false, _atlas: null });
    const file = folder + '/' + name + '.prefab', uuid = metadata(file, 'prefab', '1.1.45', { syncNodeName: name });
    if (migrating) write(file, ui.finish()); else writeOnce(file, ui.finish());
    return uuid;
}
const segment = visual('RouteGuideSegment', 100, 100), corner = visual('RouteGuideCorner', 200, 200);
const layer = new UI('RouteGuidance', 600, 600);
const segments = layer.node('Segments', layer.root, 600, 600), corners = layer.node('Corners', layer.root, 600, 600);
layer.comp(layer.root, script('RouteGuidanceView'), { segments: ref(segments), corners: ref(corners),
    segmentTemplate: asset(segment, 'cc.Prefab'), cornerTemplate: asset(corner, 'cc.Prefab'),
    forestMaterial: asset(materials[0], 'cc.Material'), brookMaterial: asset(materials[1], 'cc.Material'), cornerRadius: 49 });
metadata(layerFile, 'prefab', '1.1.45', { syncNodeName: 'RouteGuidance' });
if (migrating) write(layerFile, layer.finish()); else writeOnce(layerFile, layer.finish());

const board = new UI('GameBoard', 600, 600);
board.d[board.root]._lpos.y = -12;
const bindings = {};
for (const [field, name] of [['tiles', 'Tiles'], ['routeSlot', 'RouteFlow'], ['connections', 'Connections'], ['pieces', 'Pieces'],
    ['trails', 'TrailMarkers'], ['obstacles', 'Obstacles'], ['mechanics', 'GardenMechanics'], ['effects', 'BoardEffects']])
    bindings[field] = ref(board.node(name, board.root, 600, 600));
board.comp(board.root, script('BoardLayersView'), bindings);
const boardFile = 'assets/bundles/gameplay-ui/battle/GameBoardLayers.prefab';
metadata(boardFile, 'prefab', '1.1.45', { syncNodeName: 'GameBoard' });
writeOnce(boardFile, board.finish());
console.log('Native route flow is ready; existing UUIDs and modern editor settings are preserved.');
