#!/usr/bin/env node
/** Migrate the old wooden banner once; preserve later native layout and animation edits. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { UI, ref, asset, script, metaUuid, color } = require('./lib/cocos-ui-authoring.cjs');
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
function metadata(file, importer, ver, files = []) {
    if (!fs.existsSync(file + '.meta')) write(file + '.meta', {
        ver, importer, imported: true, uuid: crypto.randomUUID(), files, subMetas: {}, userData: {},
    });
}
metadata('assets/scripts/ui/gameplay/AutoReshuffleNoticeView.ts', 'typescript', '4.0.24');
const directory = 'assets/bundles/gameplay-ui/battle';
const animationFile = directory + '/AutoReshuffleNotice.anim';
metadata(animationFile, 'animation-clip', '2.0.3', ['.cconb']);
if (!fs.existsSync(animationFile)) {
    const data = [{ __type__: 'cc.AnimationClip', _name: 'AutoReshuffleNotice', _objFlags: 0, _native: '',
        sample: 60, speed: 1, wrapMode: 1, enableTrsBlending: false, _duration: 1.25, _hash: 0,
        _tracks: [], _exoticAnimation: null, _events: [] }];
    const add = value => data.push(value) - 1;
    const curve = add({ __type__: 'cc.RealCurve', _times: [0, .12, 1.1, 1.25],
        _values: [0, 255, 255, 0].map(value => ({ __type__: 'cc.RealKeyframeValue',
            interpolationMode: 0, tangentWeightMode: 0, value, rightTangent: 0, rightTangentWeight: 0,
            leftTangent: 0, leftTangentWeight: 0, easingMethod: 0 })), preExtrapolation: 1, postExtrapolation: 1 });
    const channel = add({ __type__: 'cc.animation.Channel', _curve: ref(curve) });
    const component = add({ __type__: 'cc.animation.ComponentPath', component: 'cc.UIOpacity' });
    const path = add({ __type__: 'cc.animation.TrackPath', _paths: [ref(component), 'opacity'] });
    data[0]._tracks.push(ref(add({ __type__: 'cc.animation.RealTrack',
        _binding: { __type__: 'cc.animation.TrackBinding', path: ref(path) }, _channel: ref(channel) })));
    write(animationFile, data);
}
const prefabFile = directory + '/AutoReshuffleNotice.prefab';
metadata(prefabFile, 'prefab', '1.1.45', ['.json']);
const existing = fs.existsSync(prefabFile) ? JSON.parse(fs.readFileSync(prefabFile)) : null;
if (!existing || !existing[existing[0].data.__id__].__editorExtras__?.lightweightNoticeVersion) {
    const ui = new UI('AutoReshuffleNotice', 410, 58);
    ui.d[ui.root].__editorExtras__.lightweightNoticeVersion = 1;
    ui.d[ui.root]._active = false;
    const background = ui.image('Background', ui.root, directory + '/neutral-toast-background.png', 410, 58, 0, 0, '#FFF7E8', true);
    ui.d[background.c]._color = color('#FFF7E8', 240);
    const message = ui.label('Message', ui.root, '暂无可连，自动重排中…', 370, 38, 0, 0, 25, '#75563B');
    ui.comp(ui.root, 'cc.UIOpacity', { _opacity: 0 });
    const clip = asset(metaUuid(animationFile), 'cc.AnimationClip');
    const animation = ui.comp(ui.root, 'cc.Animation', { playOnLoad: false, _clips: [clip], _defaultClip: clip });
    ui.comp(ui.root, script('AutoReshuffleNoticeView'), { message: ref(message.c), animation: ref(animation) });
    write(prefabFile, ui.finish());
}
console.log('Native automatic reshuffle notice is ready; existing editor settings are preserved.');
