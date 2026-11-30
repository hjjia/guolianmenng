/** Native campfire templates and flipbook animation, shared by authoring and asset migration. */
const { ref, asset, frame } = require('./cocos-ui-authoring.cjs');
const fireFrame = index => 'assets/bundles/theme-pet/board/fire/camp_flame_' + index + '.webp';

function createCampAnimation() {
    const times = [0, .4, .8, 1.2, 1.6];
    const data = [{ __type__: 'cc.AnimationClip', _name: 'ForestCampIdle', _objFlags: 0, _native: '', sample: 30,
        speed: 1, wrapMode: 2, enableTrsBlending: false, _duration: 1.6, _hash: 0, _tracks: [], _exoticAnimation: null, _events: [] }];
    const add = value => data.push(value) - 1;
    const binding = (path, property, component) => {
        const paths = [ref(add({ __type__: 'cc.animation.HierarchyPath', path }))];
        if (component) paths.push(ref(add({ __type__: 'cc.animation.ComponentPath', component })));
        paths.push(property);
        return { __type__: 'cc.animation.TrackBinding', path: ref(add({ __type__: 'cc.animation.TrackPath', _paths: paths })) };
    };
    const curve = add({ __type__: 'cc.ObjectCurve', _times: Array.from({ length: 17 }, (_, i) => i / 10),
        _values: Array.from({ length: 17 }, (_, i) => frame(fireFrame(i % 8))) });
    data[0]._tracks.push(ref(add({ __type__: 'cc.animation.ObjectTrack', _binding: binding('Flame', 'spriteFrame', 'cc.Sprite'),
        _channel: ref(add({ __type__: 'cc.animation.Channel', _curve: ref(curve) })) })));
    const track = (path, property, values, component) => {
        const channels = values.map(values => ref(add({ __type__: 'cc.animation.Channel', _curve: ref(add({
            __type__: 'cc.RealCurve', _times: times, preExtrapolation: 1, postExtrapolation: 1,
            _values: values.map(value => ({ __type__: 'cc.RealKeyframeValue', interpolationMode: 2, tangentWeightMode: 0,
                value, rightTangent: 0, rightTangentWeight: 0, leftTangent: 0, leftTangentWeight: 0, easingMethod: 0 })),
        })) })));
        const common = { _binding: binding(path, property, component) };
        data[0]._tracks.push(ref(add(values.length === 1
            ? { __type__: 'cc.animation.RealTrack', ...common, _channel: channels[0] }
            : { __type__: 'cc.animation.VectorTrack', ...common, _channels: channels, _nComponents: values.length })));
    };
    track('Flame', 'scale', [[1, .98, 1.02, .99, 1], [1, 1.06, .96, 1.03, 1], [1, 1, 1, 1, 1]]);
    track('WarmGlow', 'opacity', [[30, 75, 45, 80, 30]], 'cc.UIOpacity');
    track('WarmGlow', 'scale', [[1, 1.1, .95, 1.04, 1], [1, 1.08, .96, 1.06, 1], [1, 1, 1, 1, 1]]);
    for (let i = 0; i < 3; i++) {
        const path = 'Ember' + i + '/Motion';
        track(path, 'position', [[0, 4 - i, -3, 3 + i, 0], [0, 12, 28, 40 - i, 0], [0, 0, 0, 0, 0]]);
        track(path, 'opacity', [[[0, 180, 230, 70, 0], [180, 230, 70, 0, 180], [230, 70, 0, 180, 230]][i]], 'cc.UIOpacity');
    }
    return data;
}

function createCampTemplate(ui, clipUuid) {
    const glow = ui.image('WarmGlow', ui.root, fireFrame(0), 96, 26, 0, -42, '#FFAD62');
    ui.d[glow.c]._dstBlendFactor = 1;
    ui.comp(glow.n, 'cc.UIOpacity', { _opacity: 30 });
    ui.image('Visual', ui.root, 'assets/bundles/map-hud-ui/art/camp.webp', 116, 116, 0, 3);
    const flame = ui.image('Flame', ui.root, fireFrame(0), 52, 86, 0, -50);
    ui.anchor(flame.n, .5, 0);
    for (const [i, point] of [[-13, -20], [10, -11], [-3, 8]].entries()) {
        const root = ui.node('Ember' + i, ui.root, 8, 12, point[0], point[1]);
        const motion = ui.node('Motion', root, 8, 12);
        ui.comp(motion, 'cc.UIOpacity', { _opacity: 0 });
        const spark = ui.image('Spark', motion, fireFrame(0), 5 - i, 9 - i, 0, 0, '#FFAC54');
        ui.d[spark.c]._dstBlendFactor = 1;
    }
    const clip = asset(clipUuid, 'cc.AnimationClip');
    ui.comp(ui.root, 'cc.Animation', { playOnLoad: true, _clips: [clip], _defaultClip: clip });
}

module.exports = { createCampAnimation, createCampTemplate };
