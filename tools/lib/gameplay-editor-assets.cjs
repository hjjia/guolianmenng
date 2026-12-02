const fs = require('node:fs');
const path = require('node:path');
const groups = require('../config/gameplay-editor-assets.json');

// Keep editor inputs in the source project. Remove them before Creator imports
// the isolated build project so it can generate manifests from the kept files.
function excludeEditorAssets(project, release = false) {
    const assets = path.join(project, 'assets');
    const excluded = Object.entries(groups).filter(([group]) => group !== 'previewOnly' || release);
    const files = new Set(excluded.flatMap(([, paths]) => paths.map(relative => path.join(assets, 'bundles', relative))));
    const ids = new Map();
    let bytes = 0;

    for (const file of files) {
        const meta = JSON.parse(fs.readFileSync(file + '.meta', 'utf8'));
        if (!meta.uuid) throw Error('Editor asset lacks a Cocos UUID: ' + file);
        ids.set(meta.uuid, path.relative(assets, file));
        bytes += fs.statSync(file).size;
    }

    // References to imported sub-assets share the parent UUID followed by @.
    function checkReferences(folder) {
        for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
            const file = path.join(folder, entry.name);
            if (entry.isDirectory()) {
                checkReferences(file);
                continue;
            }
            if (files.has(file) || (file.endsWith('.meta') && files.has(file.slice(0, -5)))) continue;
            if (!/\.(scene|prefab|anim|mtl|material|json|meta)$/.test(file)) continue;
            const source = fs.readFileSync(file, 'utf8');
            for (const match of source.matchAll(/"([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:@[0-9a-f]+)?"/gi)) {
                const skipped = ids.get(match[1]);
                if (skipped) throw Error(path.relative(assets, file) + ' references excluded asset ' + skipped);
            }
        }
    }

    checkReferences(assets);
    for (const file of files) {
        fs.unlinkSync(file);
        fs.unlinkSync(file + '.meta');
    }
    return { files: files.size, bytes };
}

function prepareHubPortraits(project) {
    const bundles = path.join(project, 'assets/bundles');
    const shop = path.join(bundles, 'growth-ui');
    const portraits = path.join(bundles, 'growth-portraits/art');
    const placeholder = JSON.parse(fs.readFileSync(path.join(shop, 'art/SHOP-CATEGORY-AVATAR.webp.meta'), 'utf8')).uuid;
    const fullSizeIds = new Set(fs.readdirSync(portraits).filter(name => name.endsWith('.webp.meta'))
        .map(name => JSON.parse(fs.readFileSync(path.join(portraits, name), 'utf8')).uuid));
    const folders = [path.join(shop, 'prefabs'), path.join(bundles, 'camp-scenes/ui'), path.join(bundles, 'camp-scenes/pages')];
    for (const file of folders.filter(folder => fs.existsSync(folder)).flatMap(folder => fs.readdirSync(folder).filter(name => name.endsWith('.prefab')).map(name => path.join(folder, name)))) {
        let changed = false;
        // Runtime binds the actual portraits after opening the tab or detail, while authored previews stay in the source project.
        const prefab = JSON.parse(fs.readFileSync(file, 'utf8'), (key, value) => {
            if ((key === 'previewIconKeys' || key === 'previewIcons' || key === 'previewTemplates') && Array.isArray(value) && value.length) {
                changed = true;
                return [];
            }
            if (key === '__uuid__' && typeof value === 'string') {
                const uuid = value.split('@')[0];
                if (fullSizeIds.has(uuid)) {
                    changed = true;
                    return placeholder + value.slice(uuid.length);
                }
            }
            return value;
        });
        if (changed) fs.writeFileSync(file, JSON.stringify(prefab, null, 2) + '\n');
    }
}

module.exports = { excludeEditorAssets, prepareHubPortraits };
