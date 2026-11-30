#!/usr/bin/env node
/** Targeted refresh: preserve editor changes outside the logo and primary button styling. */
const { fs, path, root, directory, meta } = require('./lib/map-feature-authoring.cjs');
const { refreshLaunchUI } = require('./lib/launch-ui-style.cjs');
meta('assets/scripts/ui/gameplay/LaunchViewport.ts', 'typescript');
const folder = 'assets/bundles/launch-ui/animations'; directory(folder);
function motion(name, duration, target, property, keyframes) {
    const file = folder + '/' + name + '.anim';
    // Animations subsequently tuned in Creator remain editor-owned.
    if (!fs.existsSync(path.join(root, file))) {
        const clip = JSON.parse(fs.readFileSync(path.join(root, 'assets/bundles/map-marker-fx/animations/AvatarFloat.anim')));
        clip[0]._name = name; clip[0]._duration = duration;
        clip.find(o => o.__type__ === 'cc.animation.HierarchyPath').path = target;
        clip.find(o => o.__type__ === 'cc.animation.TrackPath')._paths[1] = property;
        clip.filter(o => o.__type__ === 'cc.RealCurve').forEach((curve, axis) => {
            curve._times = [0, duration / 2, duration];
            curve._values.forEach((key, index) => { key.value = axis < 3 ? keyframes[index][axis] : 0; key.easingMethod = 20; });
        });
        fs.writeFileSync(path.join(root, file), JSON.stringify(clip, null, 2) + '\n');
    }
    meta(file, 'animation-clip', { ver: '2.0.3', userData: { name } });
}
motion('StartButtonBreathe', 3, 'Visual/Idle', 'scale', [[1,1,1],[1.025,1.025,1],[1,1,1]]);
const file = 'assets/bundles/launch-ui/layouts/LaunchUI.prefab';
fs.writeFileSync(path.join(root, file), JSON.stringify(refreshLaunchUI(JSON.parse(fs.readFileSync(path.join(root, file)))), null, 2) + '\n');
// Explicit migration only: the former execute-in-editor layout saved stale instance transforms.
// Normal refreshes must keep all later scene-instance adjustments.
if (process.argv.includes('--migrate-scene')) {
    const sceneFile = 'assets/scenes/Launch.scene';
    const scene = JSON.parse(fs.readFileSync(path.join(root, sceneFile)));
    const launchUuid = JSON.parse(fs.readFileSync(path.join(root, file + '.meta'))).uuid;
    for (const info of scene) if (info.__type__ === 'cc.PrefabInfo' && info.asset?.__uuid__ === launchUuid && info.instance)
        scene[info.instance.__id__].propertyOverrides = [];
    const seen = new Set();
    const visit = value => {
        if (Array.isArray(value)) return value.forEach(visit);
        if (!value || typeof value !== 'object') return;
        if ('__id__' in value) { if (!seen.has(value.__id__)) { seen.add(value.__id__); visit(scene[value.__id__]); } }
        else Object.values(value).forEach(visit);
    };
    visit({ __id__: 0 });
    const indices = [...seen].sort((a, b) => a - b), remap = new Map(indices.map((index, i) => [index, i]));
    const rewrite = value => Array.isArray(value) ? value.map(rewrite) : value && typeof value === 'object'
        ? '__id__' in value ? { __id__: remap.get(value.__id__) } : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewrite(item)])) : value;
    fs.writeFileSync(path.join(root, sceneFile), JSON.stringify(indices.map(i => rewrite(scene[i])), null, 2) + '\n');
}
console.log('Cloud-entrance launch prefab migrated; existing editor adjustments are preserved.');
