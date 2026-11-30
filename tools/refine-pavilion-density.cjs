#!/usr/bin/env node
/** One-time optical sizing pass. Native prefabs remain the layout authority. */
const fs = require('node:fs');
const { script } = require('./lib/cocos-ui-authoring.cjs');
const root = 'assets/bundles/growth-ui/prefabs/';
const record = 'art-handoff/pavilion-sizing-2026-11-26/native-sizing.json';
if (fs.existsSync(record)) throw Error('尺寸已调整；后续请在 Cocos 编辑器中维护。');
const changes = [];

function edit(name, update, file = root + name + '.prefab') {
    const data = JSON.parse(fs.readFileSync(file));
    const component = (node, type) => node._components.map(r => data[r.__id__]).find(c => c.__type__ === type);
    const node = name => data.find(n => n.__type__ === 'cc.Node' && n._name === name);
    const rect = (n, x, y, width, height) => {
        const transform = component(n, 'cc.UITransform');
        changes.push({ prefab: name, node: n._name, before: { position: n._lpos, size: transform._contentSize }, after: { x, y, width, height } });
        n._lpos = { __type__: 'cc.Vec3', x, y: -y, z: 0 };
        Object.assign(transform._contentSize, { width, height });
        const slot = component(n, script('GrowthImageSlot'));
        if (slot && !slot.sliced) {
            const sprite = data[slot.artwork.__id__], art = data[sprite.node.__id__];
            const size = component(art, 'cc.UITransform')._contentSize;
            const ratio = size.width / size.height;
            const h = Math.min(height, width / ratio);
            Object.assign(size, { width: h * ratio, height: h });
            art._lpos = { __type__: 'cc.Vec3', x: width / 2, y: -height / 2, z: 0 };
        }
    };
    const font = (n, size) => {
        const label = component(n, 'cc.Label');
        label._fontSize = label._actualFontSize = size;
        label._lineHeight = size * 1.25;
    };
    update({ data, node, component, rect, font });
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

edit('ShopProductItem', ({ node, rect, font }) => {
    rect(node('Icon'), 90, 40, 138, 132);
    rect(node('ItemDish'), 72, 173, 174, 30);
    rect(node('QuantityBadge'), 239, 178, 62, 32);
    rect(node('Quantity'), 2, 0, 58, 32);
    font(node('Quantity'), 23);
    rect(node('Name'), 12, 212, 294, 46);
    font(node('Name'), 30);
    font(node('Caption'), 29);
    for (let i = 0; i < 2; i++) rect(node('BundleEmblem' + i), 130 + i * 30, 126, 38, 38);
});

edit('ShopStaminaItem', ({ data, node, rect, font }) => {
    for (const n of data.filter(n => n.__type__ === 'cc.Node' && n._name === 'OfferArt')) rect(n, 47, 30, 122, 128);
    rect(node('ItemDish'), 35, 157, 148, 32);
    rect(node('Name'), 220, 24, 416, 45); font(node('Name'), 34);
    rect(node('RecoveryAmount'), 220, 73, 240, 34); font(node('RecoveryAmount'), 26);
    font(node('Summary'), 23);
    for (const n of data.filter(n => n.__type__ === 'cc.Node' && n._name === 'OfferNote')) font(n, 19);
});

edit('ShopCatalog', ({ node, rect, font }) => {
    font(node('StaminaHeading'), 28); font(node('StaminaCount'), 27); font(node('RecoveryNote'), 21);
    for (let i = 0; i < 5; i++) rect(node('Life_' + i), 219 + i * 42, 18, 28, 28);
});

edit('ShopCategoryTab', ({ node, rect, font }) => {
    rect(node('Icon'), 14, 19, 28, 28); font(node('Caption'), 25);
});

edit('BagGridItem', ({ node, rect, font }) => {
    rect(node('Icon'), 51, 40, 106, 106);
    rect(node('Dish'), 44, 151, 120, 22);
    rect(node('QuantityBadge'), 120, 151, 72, 30);
    rect(node('Amount'), 4, 0, 64, 30); font(node('Amount'), 23);
    font(node('Name'), 26);
});

edit('CampServicesPage', ({ data, node, component, rect, font }) => {
    const entries = node('Entries');
    for (const entry of entries._children.map(r => data[r.__id__])) {
        const children = entry._children.map(r => data[r.__id__]);
        rect(children.find(n => n._name === 'Icon'), 18, 9, 52, 52);
        const title = children.find(n => n._name === 'Name');
        rect(title, 86, 9, 202, 52); font(title, 28);
    }
    for (const n of data.filter(n => n.__type__ === 'cc.Node' && /^Reward[01]$/.test(n._name))) {
        rect(n, 0, 6, 52, 52); component(n, 'cc.Widget')._top = 6;
    }
    for (const n of data.filter(n => n.__type__ === 'cc.Node' && /^Amount[01]$/.test(n._name))) font(n, 22);
    for (const day of data.filter(n => n.__type__ === 'cc.Node' && /^SignDay_/.test(n._name))) {
        const title = day._children.map(r => data[r.__id__]).find(n => n._name === 'Day'); font(title, 24);
    }
});

edit('PavilionDialogShell', ({ data, node, component, font }) => {
    const frame = data.find(c => c.__type__ === script('DialogSkinFrame'));
    frame.titleOffset = { __type__: 'cc.Vec2', x: 14, y: 24 };
    font(node('TitleText'), 40);
    const area = data[frame.titleArea.__id__];
    area._lpos.x += 14; area._lpos.y += 24;
}, 'assets/bundles/dialog-ui/layouts/PavilionDialogShell.prefab');

fs.writeFileSync(record, JSON.stringify({ version: 1, changes, runtimeFactoriesAdded: false }, null, 2) + '\n');
console.log('Adjusted native artwork, text sizes, spacing and optical title alignment.');
