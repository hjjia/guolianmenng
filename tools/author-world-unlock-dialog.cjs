#!/usr/bin/env node
/** One-time native authoring migration. Runtime only binds status and purchase actions. */
const fs = require('node:fs');
const crypto = require('node:crypto');
const { UI, ref, script } = require('./lib/cocos-ui-authoring.cjs');
const file = 'assets/bundles/dialog-ui/dialogs/DialogLocked.prefab';
const ui = new UI('DialogLocked', 720, 1280);
ui.d = JSON.parse(fs.readFileSync(file));
const data = ui.d;
const node = name => data.find(o => o.__type__ === 'cc.Node' && o._name === name);
const index = name => data.indexOf(node(name));
const component = (name, type) => node(name)._components.map(r => data[r.__id__]).find(o => o.__type__ === type);
const content = data.find(o => o.__type__ === script('DialogContentView'));
const place = (name, y, width, height, font) => {
    node(name)._lpos.y = y;
    const box = component(name, 'cc.UITransform');
    if (width !== undefined) box._contentSize.width = width;
    if (height !== undefined) box._contentSize.height = height;
    if (font !== undefined) {
        const label = component(name, 'cc.Label');
        label._fontSize = label._actualFontSize = font; label._lineHeight = font + 8;
    }
};
if (!node('UnlockActions')) {
    // Reuse the already authored button artwork and native Button settings.
    const from = index('Dismiss'), ids = new Set();
    const visit = id => {
        if (ids.has(id)) return; ids.add(id);
        const o = data[id];
        for (const child of o._children || []) visit(child.__id__);
        for (const c of o._components || []) ids.add(c.__id__);
    };
    visit(from);
    const mapping = new Map([...ids].map((id, i) => [id, data.length + i]));
    const copy = value => {
        if (!value || typeof value !== 'object') return value;
        if (Number.isInteger(value.__id__)) return ref(mapping.get(value.__id__) ?? value.__id__);
        if (Array.isArray(value)) return value.map(copy);
        return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, copy(v)]));
    };
    const clones = [...ids].map(id => copy(data[id]));
    for (const o of clones) {
        if (o.__type__ === 'cc.Node') { o._name = o._name.replace(/^Dismiss/, 'PurchaseKey'); o._prefab = null; }
        else if (o.node) o.__prefab = null;
    }
    data.push(...clones);
    const actions = ui.node('UnlockActions', index('Content_locked_15'), 520, 310, 0, -130);
    const purchase = mapping.get(from); data[purchase]._parent = ref(actions); data[actions]._children.push(ref(purchase));
    const price = ui.label('KeyPrice', actions, '钥匙价格：8888 金币', 520, 42, 0, 56, 28, '#75502F');
    const balance = ui.label('CoinBalance', actions, '当前金币：0', 520, 40, 0, 13, 26, '#75502F');
    const note = ui.label('UnlockNote', actions, '购买后立即永久开放', 520, 64, 0, -159, 22, '#99714A');
    data[note.c]._enableWrapText = true;
    content.bodyLabels.push(ref(price.c), ref(balance.c)); content.mutedLabels.push(ref(note.c));
    const face = component('PurchaseKeyFace', 'cc.Sprite');
    content.primaryButtons.push(ref(data.indexOf(face)));
    content.disabledInAlternate.push(ref(data.indexOf(face)));
    component('PurchaseKeyCaption', 'cc.Label')._string = '购买钥匙并解锁';
    place('PurchaseKeyCaption', 0, 356, 82, 30);
    // Dismiss uses the existing secondary skin, configured in the Prefab.
    const dismissFace = component('DismissFace', 'cc.Sprite');
    content.primaryButtons = content.primaryButtons.filter(r => r.__id__ !== data.indexOf(dismissFace));
    content.secondaryButtons.push(ref(data.indexOf(dismissFace)));
    const dismissCaption = data.indexOf(component('DismissCaption', 'cc.Label'));
    content.lightLabels = content.lightLabels.filter(r => r.__id__ !== dismissCaption);
}
place('LockedHero', 214);
place('ConditionDividerTop', 69);
place('Condition', 25, 520, 62, 28);
place('ConditionDividerBottom', -20);
place('ProgressPlate', -64, 440, 68);
place('ProgressCaption', 0, 230, 44, 28);
place('ProgressValue', -2, 160, 48, 28);
node('ProgressCaption')._lpos.x = -90;
node('ProgressValue')._lpos.x = 130;
place('UnlockActions', -176);
place('KeyPrice', 56, 520, 38, 27);
place('CoinBalance', 13, 520, 38, 26);
place('PurchaseKey', -46, 412, 94);
place('UnlockNote', -120, 520, 48, 21);
place('Dismiss', -354, 332, 64);
place('DismissCaption', 0, 310, 62, 27);
if (!node('ForestEntrance')) {
    // Native variants reuse the atlas artwork. Center each visible building, including
    // its transparent source padding, without changing the shared texture metadata.
    const atlas = JSON.parse(fs.readFileSync('assets/scenes/AtlasMapV4.scene'));
    const atlasNode = name => atlas.find(o => o.__type__ === 'cc.Node' && o._name === name);
    const atlasComponent = (n, type) => n._components.map(r => atlas[r.__id__]).find(c => c.__type__ === type);
    const sprite = component('LockedScenery', 'cc.Sprite');
    const artIndex = content.artTargets.findIndex(r => r.__id__ === data.indexOf(sprite));
    if (artIndex < 0) throw Error('Missing locked scenery art binding');
    const bounds = content.artBounds[artIndex];
    for (const [name, realm, art] of [
        ['FruitEntrance', 'FruitRealm', 'fruit'],
        ['ForestEntrance', 'ForestRealm', 'forest'],
        ['OceanEntrance', 'OceanRealm', 'ocean'],
    ]) {
        const entry = atlasNode(realm);
        const iconRoot = entry._children.map(r => atlas[r.__id__]).find(n => n._name === 'IconRoot');
        const state = iconRoot._children.map(r => atlas[r.__id__]).find(n => n._name === 'UnlockedState');
        const icon = state._children.map(r => atlas[r.__id__]).find(n => n._name === 'Icon');
        const locked = iconRoot._children.map(r => atlas[r.__id__]).find(n => n._name === 'LockedState');
        const lockedIcon = locked?._children.map(r => atlas[r.__id__]).find(n => n._name === 'Icon');
        const visible = atlasComponent(iconRoot, 'cc.UITransform')._contentSize;
        const canvas = atlasComponent(icon, 'cc.UITransform')._contentSize;
        const scale = Math.min(bounds.x / visible.width, bounds.y / visible.height);
        const image = ui.image(name, index('LockedScenery'), `assets/bundles/world-route-art/${art}-entrance.png`,
            canvas.width * scale, canvas.height * scale, icon._lpos.x * scale, icon._lpos.y * scale);
        data[image.c]._useGrayscale = true;
        if (lockedIcon) data[image.c]._customMaterial = atlasComponent(lockedIcon, 'cc.Sprite')._customMaterial;
        data[image.n]._active = name === 'ForestEntrance';
    }
    // The old themed scenery binder must no longer overwrite the selected entrance.
    sprite._enabled = false; sprite._spriteFrame = null;
    node('LockedScenery')._lpos.y = -28;
    component('LockedScenery', 'cc.UITransform')._contentSize = { __type__: 'cc.Size', width: bounds.x, height: bounds.y };
    content.artTargets.splice(artIndex, 1); content.artBounds.splice(artIndex, 1);
    content.artFitModes.splice(artIndex, 1); content.themeArt.splice(artIndex * 4, 4);
    content.grayscaleArt = content.grayscaleArt.filter(r => r.__id__ !== data.indexOf(sprite));
}
content.sectionHeights = [860];
component('Content_locked_15', 'cc.UITransform')._contentSize.height = 860;
component('Condition', 'cc.Label')._string = '探险等级达到 10 级免费开放';
component('ProgressValue', 'cc.Label')._string = 'Lv.1 / 10';
const length = data.length;
for (let i = 1; i < length; i++) {
    const o = data[i], fileId = crypto.createHash('sha256').update('world-unlock-v1:' + i).digest('hex').slice(0, 22);
    if (o.__type__ === 'cc.Node' && !o._prefab)
        o._prefab = ref(ui.add({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId, instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }));
    else if (o.node && !o.__prefab) o.__prefab = ref(ui.add({ __type__: 'cc.CompPrefabInfo', fileId }));
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');

const atlasFile = 'assets/scenes/AtlasMapV4.scene';
const atlas = JSON.parse(fs.readFileSync(atlasFile));
for (const item of atlas.filter(o => o.__type__ === 'cc.Node' && o._name === 'StatusText')) {
    // Unlock requirements live in the entry's dialog, not below the map title.
    item._active = false;
}
fs.writeFileSync(atlasFile, JSON.stringify(atlas, null, 2) + '\n');
console.log('Native world unlock dialog authored; atlas unlock captions hidden.');
