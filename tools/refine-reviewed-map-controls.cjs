#!/usr/bin/env node
/** One-time native authoring pass for the marked review controls. No runtime UI construction. */
const fs = require('node:fs');
const { edit, save, write, imageFile } = require('./lib/unified-ui-authoring.cjs');
const { ref, script, frame, asset, metaUuid, vec } = require('./lib/cocos-ui-authoring.cjs');
const receipt = 'art-handoff/ui-controls-review-fix-2026-12-01/native-controls.json';
if (fs.existsSync(receipt)) throw Error('本轮原生调整已完成，请在对应 Prefab 中继续编辑。');
const modified = [];
function finish(a) { save(a); modified.push(a.file); }
function type(a, node, size, align = 1) {
    a.label(node, size, align);
    Object.assign(a.component(node, 'cc.Label'), { _font: null, _fontFamily: 'sans-serif', _isSystemFontUsed: true, _isBold: true });
}
function plaque(a, node) {
    a.skin(node, 'header-title-v2', true);
    const slot = a.component(node, script('GrowthImageSlot'));
    if (slot) slot.fitSlicedCorners = false;
}
function stamina(a, node, iconName, x = 393) {
    a.pose(node, x, 43, 130, 44);
    const widget = a.component(node, 'cc.Widget'); if (widget) widget._top = 43;
    const face = a.child(node, 'Face'); a.skin(face, 'header-pill-v2', true);
    a.pose(face, 0, 0, 130, 44);
    const icon = a.child(node, iconName); a.pose(icon, -8, -3, 32, 50);
    const caption = a.child(node, 'Caption'); a.widget(caption, 45, { _left: 25, _right: 4 }); type(a, caption, 29);
}
function header(file, names) {
    const a = edit(file), title = a.find(names.title), face = a.find(names.plaque);
    a.pose(face, 96, 27, 272, 74); plaque(a, face);
    a.pose(title, 110, 34, 245, 57); type(a, title, 35);
    if (names.stamina) stamina(a, a.find(names.stamina), names.energy);
    const wallet = a.find(names.wallet); a.pose(wallet, 548, 43, 156, 44); a.skin(wallet, 'header-pill-v2', true);
    a.pose(a.find(names.coin), 533, 36, 54, 54);
    const coins = a.find(names.coins); a.pose(coins, 586, 43, 109, 44); type(a, coins, 29);
    if (names.back) { const back = a.find(names.back), caption = a.child(back, 'Caption'); type(a, caption, 43); a.component(caption, 'cc.Label')._string = '←'; }
    const settings = a.find('Settings');
    if (settings >= 0) { a.pose(settings, 632, 122, 72, 72); a.pose(a.child(settings, 'Face'), 0, 0, 72, 72); a.skin(a.child(settings, 'Icon'), 'settings-gear-v2'); a.pose(a.child(settings, 'Icon'), 14, 14, 44, 44); }
    finish(a);
}
header('UnifiedPageHeader', { title: 'PageTitle', plaque: 'TitlePlaque', stamina: 'Stamina', energy: 'LifeIcon', wallet: 'WalletFace', coin: 'WalletCoin', coins: 'Coins', back: 'Return' });
header('assets/bundles/atlas-map-ui/AtlasHeader.prefab', { title: 'PageTitle', plaque: 'TitlePlaque', wallet: 'WalletFace', coin: 'Coin', coins: 'Coins' });
header('assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab', { title: 'PageTitle', plaque: 'TitlePlaque', wallet: 'WalletFace', coin: 'Coin', coins: 'Coins', back: 'BackToWorld' });
header('CampHomePage', { title: 'CampPageTitle', plaque: 'CampTitleFace', stamina: 'CampStamina', energy: 'EnergyIcon', wallet: 'CoinFace', coin: 'CoinIcon', coins: 'CampCoins', back: 'CampBack' });
// The CampUI header is retained for its native editor preview and non-home bindings.
header('CampUI', { title: 'PageTitle', plaque: 'TitlePlaque', stamina: 'Stamina', energy: 'LifeIcon', wallet: 'WalletFace', coin: 'WalletCoin', coins: 'Coins', back: 'Return' });
{
    const a = edit('assets/bundles/atlas-map-ui/AtlasCommonUI.prefab'); stamina(a, a.find('StaminaEntry'), 'Energy'); finish(a);
}
{
    const a = edit('MapDailyEntries'); a.pose(1, 0, 0, 264, 90); a.widget(1, 9, { _left: 16, _top: 120 });
    for (const [i, key] of ['signin', 'quests', 'activities'].entries()) {
        const button = a.find('Daily_' + key); a.pose(button, i * 88, 0, 80, 84);
        a.pose(a.child(button, 'Face'), 1, 1, 78, 78); a.pose(a.child(button, 'Icon'), 20, 5, 40, 40);
        const caption = a.child(button, 'Caption'); a.pose(caption, 0, 47, 80, 36); type(a, caption, 24);
        a.pose(a.child(button, 'ReadyDot'), 65, 0, 16, 16);
    }
    finish(a);
}
{
    const a = edit('UnifiedNavigation');
    for (const key of ['supply', 'camp', 'backpack', 'world']) {
        const entry = a.find('Nav_' + key), glow = a.child(entry, 'SelectedGlow');
        a.remove(glow, 'cc.Widget'); a.pose(glow, 22, 2, 136, 138);
        const caption = a.child(entry, 'Caption'); type(a, caption, 32);
    }
    finish(a);
}
for (const file of ['assets/bundles/atlas-map-ui/AtlasDock.prefab', ...['Fruit', 'Forest', 'Ocean'].map(theme => 'assets/bundles/garden-map-ui/layouts/GardenStart' + theme + '.prefab')]) {
    const a = edit(file), world = file.includes('AtlasDock'); a.pose(1, 0, 0, 680, 100);
    const paper = a.find('Paper'); a.pose(paper, 0, 0, 680, 100); a.skin(paper, 'map-continue-card-v2', true);
    const button = a.find(world ? 'Continue' : 'Start'); a.resizeButton(button, world ? 398 : 252, 14, world ? 260 : 406, 72, 33, true); type(a, a.child(button, 'Caption'), 33);
    if (world) { const icon = a.find('DestinationIcon'); a.skin(icon, 'camp'); a.pose(icon, 18, 22, 56, 56); const label = a.find('Destination'); a.pose(label, 88, 13, 294, 74); type(a, label, 28); }
    else { const locate = a.find('LocateCurrent'); a.pose(locate, 12, 9, 230, 82); type(a, a.find('LocateCaption'), 25); }
    finish(a);
}
const markerFile = 'assets/bundles/growth-ui/prefabs/WorldFoxMarker.prefab';
if (fs.existsSync(markerFile)) throw Error('定位 Prefab 已存在，拒绝重建。');
{
    const a = edit(markerFile, { width: 110, height: 164 }); a.p.u.anchor(1, .5, 0);
    const floating = a.p.u.node('Float', 1, 110, 164); a.p.u.anchor(floating, .5, 0);
    a.p.u.image('Artwork', floating, imageFile('world-fox-marker-v2'), 106, 164, 0, 82);
    finish(a);
}
{
    const a = edit('assets/scenes/AtlasMapV4.scene');
    const marker = a.d.find(n => n.__type__ === script('MapProgressMarkerView'));
    marker.portraitPrefab = asset(metaUuid(markerFile), 'cc.Prefab'); marker.buildingPortraitScale = 1;
    const atlas = a.d.find(n => n.__type__ === script('AtlasMapView'));
    atlas.entries.forEach((row, i) => { const entry = row.__id__, icon = a.child(entry, 'IconRoot'), height = a.component(icon, 'cc.UITransform')._contentSize.height; a.d[a.child(entry, 'AvatarAnchor')]._lpos = vec(i === 1 ? 184 : -184, -height / 2 - 62); });
    const locate = a.find('LocateProgress'); a.pose(locate, 0, 0, 88, 88); a.widget(locate, 36, { _right: 18, _bottom: 278 });
    a.pose(a.child(locate, 'Face'), 0, 0, 88, 88); a.pose(a.child(locate, 'Compass'), 22, 9, 44, 44);
    const caption = a.child(locate, 'Caption'); a.pose(caption, 4, 52, 80, 32); type(a, caption, 24);
    finish(a);
}
{
    const a = edit('assets/bundles/gameplay-ui/layouts/BattleHUD.prefab');
    a.skin(a.find('WoodSign'), 'header-title-v2'); type(a, a.find('ParkTitle'), 30);
    a.skin(a.find('WalletFace'), 'header-pill-v2'); type(a, a.find('CoinValue'), 29);
    const pause = a.find('PauseButton'), gear = a.find('SettingsGear');
    const face = a.p.u.image('Face', pause, imageFile('round'), 64, 64);
    a.d[pause]._children = [ref(face.n), ...a.d[pause]._children.filter(r => r.__id__ !== face.n)];
    a.skin(gear, 'settings-gear-v2'); a.pose(gear, 0, 0, 38, 38);
    finish(a);
}
write(receipt, { reference: ['27-world-unlock-states.png', '29-map-daily-entry-master.png'], modified, sharedHeader: 'UnifiedPageHeader.prefab', worldMarker: markerFile, playerDataChanged: false });
console.log('Updated ' + modified.length + ' native assets.');
