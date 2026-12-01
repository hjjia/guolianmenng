#!/usr/bin/env node
/** One-time edits to the real native map/header/navigation assets. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { edit, save, write, imageFile } = require('./lib/unified-ui-authoring.cjs');
const { ref, script, frame, vec, color } = require('./lib/cocos-ui-authoring.cjs');
const base = 'art-handoff/ui-detail-review-2026-12-01', receipt = base + '/native-detail-review.json';
if (fs.existsSync(receipt)) throw Error('本轮已制作，请保留原生作者编辑。');
const modified = [];
function finish(a) { save(a); modified.push(a.file); }
function type(a, n, size, align = 1) {
    a.label(n, size, align);
    Object.assign(a.component(n, 'cc.Label'), { _font: null, _fontFamily: 'sans-serif', _isSystemFontUsed: true, _isBold: true });
}
function fitHeight(a, n) { const slot = a.component(n, script('GrowthImageSlot')); if (slot) slot.fitSlicedCorners = false; }
function resources(file, names) {
    const a = edit(file);
    if (names.stamina) {
        const root = a.find(names.stamina), face = a.child(root, 'Face'); fitHeight(a, face);
        a.pose(a.child(root, names.energy), -13, -9, 42, 62);
    }
    fitHeight(a, a.find(names.wallet));
    finish(a);
}
resources('UnifiedPageHeader', { stamina: 'Stamina', energy: 'LifeIcon', wallet: 'WalletFace' });
resources('CampHomePage', { stamina: 'CampStamina', energy: 'EnergyIcon', wallet: 'CoinFace' });
resources('CampUI', { stamina: 'Stamina', energy: 'LifeIcon', wallet: 'WalletFace' });
resources('assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab', { wallet: 'WalletFace' });
{
    const a = edit('assets/bundles/atlas-map-ui/AtlasCommonUI.prefab'), stamina = a.find('StaminaEntry');
    fitHeight(a, a.child(stamina, 'Face')); a.pose(a.child(stamina, 'Energy'), -13, -9, 42, 62); finish(a);
}
{
    const a = edit('assets/bundles/atlas-map-ui/AtlasHeader.prefab'); fitHeight(a, a.find('WalletFace'));
    const view = a.d.find(n => n.__type__ === script('MapHeaderView')), title = a.find('PageTitle');
    view.levelLabel = a.reference(title, 'cc.Label'); view.pageTitle = null; a.component(title, 'cc.Label')._string = 'Lv.1';
    const profile = a.find('Profile'), face = a.child(profile, 'Face'); a.skin(face, 'profile-frame-v3');
    const mask = a.child(profile, 'PortraitMask'); a.pose(mask, 9, 9, 62, 62);
    const portrait = a.child(mask, 'Portrait'); a.pose(portrait, 31, 31, 76, 76);
    a.d[profile]._children = [...a.d[profile]._children.filter(r => r.__id__ !== face), ref(face)]; finish(a);
}
{
    const a = edit('MapDailyEntries');
    for (const key of ['signin', 'quests', 'activities']) {
        const n = a.find('Daily_' + key); a.skin(a.child(n, 'Face'), 'daily-disc-v3');
        const caption = a.child(n, 'Caption'); a.pose(caption, 0, 47, 80, 32); type(a, caption, 21);
    }
    finish(a);
}
{
    const a = edit('UnifiedNavigation'), ribbon = a.find('CloudRibbon'); a.skin(ribbon, 'navigation-ribbon-v3'); fitHeight(a, ribbon);
    for (const key of ['supply', 'camp', 'backpack', 'world']) {
        const root = a.find('Nav_' + key), glow = a.child(root, 'SelectedGlow');
        a.skin(glow, 'navigation-selected-v3'); a.pose(glow, 15, 1, 150, 140);
        type(a, a.child(root, 'Caption'), 28);
    }
    finish(a);
}
for (const file of ['assets/bundles/atlas-map-ui/AtlasDock.prefab', ...['Fruit', 'Forest', 'Ocean'].map(t => 'assets/bundles/garden-map-ui/layouts/GardenStart' + t + '.prefab')]) {
    const a = edit(file), world = file.includes('AtlasDock'), paper = a.find('Paper');
    a.skin(paper, 'map-continue-card-v3', true); fitHeight(a, paper);
    const button = a.find(world ? 'Continue' : 'Start'), face = a.child(button, 'Face');
    a.skin(face, 'map-continue-button-v4', true); fitHeight(a, face);
    type(a, a.child(button, 'Caption'), 30);
    if (world) {
        const destination = a.find('Destination'); a.pose(destination, 82, 13, 304, 74); type(a, destination, 27, 0);
        a.p.line('DestinationSeparator', 1, 72, 29, 2, 42, '#B7996E');
        const icon = a.find('DestinationIcon'); a.skin(icon, 'destination-island-v3'); a.pose(icon, 16, 22, 48, 56);
    }
    finish(a);
}
{
    const a = edit('assets/scenes/AtlasMapV4.scene'), atlas = a.d.find(n => n.__type__ === script('AtlasMapView'));
    atlas.bottomInset = 340;
    atlas.entries.forEach((row, i) => {
        const entry = row.__id__, icon = a.child(entry, 'IconRoot'), height = a.component(icon, 'cc.UITransform')._contentSize.height;
        const unlocked = a.child(icon, 'UnlockedState'), image = a.child(unlocked, 'Icon');
        const replacement = i ? frame('assets/bundles/atlas-map-ui/unified/' + (i === 1 ? 'forest' : 'ocean') + '-entrance-v3.webp') : null;
        if (replacement) a.component(image, 'cc.Sprite')._spriteFrame = replacement;
        const names = a.child(entry, 'NameGroup'); a.pose(names, [-180, -35, 35][i], height / 2 + (i ? 28 : -10), 240, 116);
        const plate = a.child(names, 'Nameplate'); a.pose(plate, 0, 0, 222, 64); a.component(plate, 'cc.Sprite')._spriteFrame = frame(imageFile('garden-nameplate-v3'));
        const caption = a.child(names, 'GardenName'); a.pose(caption, -102, -25, 204, 50); type(a, caption, 28);
        a.d[a.child(entry, 'AvatarAnchor')]._lpos = vec([-30, 140, -150][i], -height / 2 - 45);
        if (!i) { const hit = a.child(entry, 'HitArea'); a.pose(hit, -50, 15, 500, height + 130); }
        else {
            const locked = a.child(icon, 'LockedState'); a.d[locked]._children = [];
            const bed = a.p.u.image('Icon', locked, 'assets/bundles/atlas-map-ui/unified/' + (i === 1 ? 'forest' : 'ocean') + '-entrance-v3.webp', 350, height);
            Object.assign(a.d[bed.c], { _useGrayscale: false, _color: color('#D6D6BE', 255) });
            const mist = a.p.u.image('Mist', locked, imageFile('locked-mist-v3'), 440, height * 1.18, 0, -height * .06);
            a.d[mist.c]._color = color('#FFF9E9', 155);
            const status = a.p.u.node('LockedStatus', names, 156, 42, 0, -47);
            a.picture('Face', status, 'header-pill-v2', -78, -21, 156, 42, true); fitHeight(a, a.child(status, 'Face'));
            const lock = a.p.u.image('Lock', status, imageFile('lock'), 20, 24, -56, 0);
            Object.assign(a.d[lock.c], { _useGrayscale: true, _color: color('#705033') });
            const label = a.text('Caption', status, '待解锁', -37, -20, 104, 40, 23); type(a, label, 23);
        }
    });
    finish(a);
}
const apple = 'assets/bundles/atlas-map-ui/unified/landmark-apple.webp';
const baseline = JSON.parse(fs.readFileSync(base + '/baseline.json')).files.find(row => row.file === apple);
if (crypto.createHash('sha256').update(fs.readFileSync(apple)).digest('hex') !== baseline.sha256) throw Error('果乡图不应改动。');
write(receipt, { modified, appleIconUnchanged: true, headingUsesExistingExperienceLevel: true, lockedState: 'opaque house, independent mist layer, native status badge', runtimeRulesChanged: false });
console.log('Saved native detail review: ' + modified.length + ' assets.');
