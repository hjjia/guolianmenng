const fs = require('node:fs');
const path = require('node:path');

// Keep the Creator project editable in its original folders. In the WeChat export
// each map owns its scene, scrolling templates and district backgrounds.
const gardens = [
    { world: 'Orchard', prefix: 'fruit_', detail: 'goldenleaf-passage.png', uuid: '96a2be7c-7a2b-4d64-88f1-b678cf2ade92' },
    { world: 'Forest', prefix: 'forest_', detail: 'forest-moon-entry.webp', uuid: 'c1ae5503-4d5c-4f29-9e7e-86682e879699' },
    { world: 'Ocean', prefix: 'ocean_', detail: 'ocean-section-plaque.webp', uuid: 'dba8bb4c-d26e-4ea1-86dc-4ea5015706ec' },
];

function moveAsset(source, destination) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    for (const suffix of ['', '.meta']) fs.renameSync(source + suffix, destination + suffix);
}

function prepareWechatGardenScenes(project) {
    const root = path.join(project, 'assets/bundles');
    const art = path.join(root, 'garden-map-art');
    const template = JSON.parse(fs.readFileSync(art + '.meta', 'utf8'));
    // These roots are referenced by UUID from each map. Keep one shared copy of
    // their dependencies so entering a map doesn't also open the shop and ranking.
    const common = path.join(root, 'garden-map-ui');
    const commonMeta = JSON.parse(fs.readFileSync(common + '.meta', 'utf8'));
    // The built-in main bundle has priority 7 and must still own its launch assets.
    commonMeta.userData.priority = 6;
    fs.writeFileSync(common + '.meta', JSON.stringify(commonMeta));
    for (const file of [
        'atlas-map-ui/AtlasCommonUI.prefab', 'atlas-map-ui/AtlasDock.prefab', 'atlas-map-ui/AtlasHeader.prefab',
        'atlas-map-ui/DiscoveryNotice.prefab', 'map-hud-ui/layouts/MapHudAtmosphere.prefab',
        'map-marker-fx/prefabs/LevelCurrentMarker.prefab', 'map-marker-fx/prefabs/PlayerPortrait.prefab',
        'map-marker-fx/configs/roof-anchors.json', 'world-route-art/OrchardSceneryTransition.mtl',
    ]) moveAsset(path.join(root, file), path.join(common, 'shared', path.basename(file)));
    // Only the workshop uses these rays in release. A portrait request on the map
    // should not import the workshop's scene bundle to resolve its texture.
    moveAsset(path.join(root, 'map-marker-fx/textures/building/rays.webp'), path.join(root, 'growth-ui/art/workshop-rays.webp'));
    // The fruit plaque appears on two maps and on the battle HUD. Keep its
    // addressable theme path and let the maps reuse the fruit art package.
    const fruitMetaFile = path.join(root, 'theme-fruit.meta');
    const fruitMeta = JSON.parse(fs.readFileSync(fruitMetaFile, 'utf8'));
    fruitMeta.userData.priority = 5;
    fs.writeFileSync(fruitMetaFile, JSON.stringify(fruitMeta));
    const sceneBundles = {};
    for (const { world, prefix, detail, uuid } of gardens) {
        const name = 'garden-route-' + world.toLowerCase();
        sceneBundles['GardenMap' + world] = name;
        const destination = path.join(root, name);
        fs.mkdirSync(destination, { recursive: true });
        fs.writeFileSync(destination + '.meta', JSON.stringify({ ...template, uuid,
            userData: { ...template.userData, bundleName: name, priority: 3 } }));
        for (const file of [world + 'RouteLandmarks.prefab', detail])
            moveAsset(path.join(root, 'world-route-art', file), path.join(destination, 'landmarks', file));
        for (const group of ['backgrounds-v3', 'layouts']) {
            const target = path.join(destination, group);
            fs.mkdirSync(target, { recursive: true });
            const folders = fs.readdirSync(path.join(art, group), { withFileTypes: true })
                .filter(entry => entry.isDirectory() && entry.name.startsWith(prefix));
            for (const folder of folders) {
                moveAsset(path.join(art, group, folder.name), path.join(target, folder.name));
            }
        }
    }
    return sceneBundles;
}

module.exports = { prepareWechatGardenScenes };
