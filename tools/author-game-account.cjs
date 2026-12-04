#!/usr/bin/env node
/** Incremental account UI authoring. Existing Inspector settings and asset UUIDs are preserved. */
const { fs, path, root, meta } = require('./lib/map-feature-authoring.cjs');
const { UI, ref, asset, script, metaUuid, color } = require('./lib/cocos-ui-authoring.cjs');
for (const name of ['GameAccountRuntime', 'GameAccountDialog', 'GameAccountEntry', 'PlayerIdentity', 'PlayerPortraitView', 'PlayerAvatarPicker']) meta('assets/scripts/ui/gameplay/' + name + '.ts', 'typescript');
const file = 'assets/bundles/dialog-ui/dialogs/DialogAccount.prefab';
const previousFile = 'assets/bundles/launch-ui/layouts/GameAccountDialog.prefab';
if (!fs.existsSync(path.join(root, file))) {
    const ui = new UI('GameAccountDialog', 720, 1558), parent = ui.root;
    ui.comp(parent, 'cc.BlockInputEvents');
    const backdrop = ui.image('Backdrop', parent, 'assets/bundles/garden-map-ui/common/solid.png', 720, 1558, 0, 0, '#092E29');
    ui.d[backdrop.c]._color.a = 175;
    const panel = ui.node('AccountPanel', parent, 700, 847.125);
    const shellFile = 'assets/bundles/dialog-ui/layouts/DialogShell.prefab';
    const shell = JSON.parse(fs.readFileSync(path.join(root, shellFile)));
    const fileId = value => shell[(value._prefab || value.__prefab).__id__].fileId;
    const shellFrame = shell.find(value => value.__type__ === script('DialogSkinFrame'));
    const nested = ui.add({ __type__: 'cc.Node', _objFlags: 0, __editorExtras__: {}, _parent: ref(panel), _prefab: null });
    ui.d[panel]._children.push(ref(nested));
    const body = ui.node('AccountContent', null, 540, 344);
    ui.d[body]._parent = ref(nested);
    const contentLayout = ui.comp(body, 'cc.Layout', { _layoutType: 2, _resizeMode: 1, _spacingY: 12, _paddingTop: 20, _paddingBottom: 20, _verticalDirection: 1, _affectedByScale: false });
    const status = ui.label('AccountStatus', body, '登录微信账号，同步游戏进度', 500, 72, 0, 12, 26, '#633C24');
    ui.d[status.c]._enableWrapText = true;
    const actions = ui.node('AccountActions', body, 480, 220);
    const actionsLayout = ui.comp(actions, 'cc.Layout', { _layoutType: 2, _resizeMode: 1, _spacingY: 12, _verticalDirection: 1, _affectedByScale: false });
    function button(name, caption, primary = true) {
        const node = ui.node(name, actions, 480, 76);
        const image = primary ? 'assets/bundles/world-map-ui/ui/button_plate.webp' : 'assets/bundles/dialog-ui/common/button_secondary.webp';
        const original = JSON.parse(fs.readFileSync(path.join(root, image + '.meta'))).subMetas.f9941.userData;
        const scale = 76 / original.height, face = ui.image('Face', node, image, 480 / scale, original.height, 0, 0, '#FFFFFF', true);
        ui.d[face.n]._lscale.x = ui.d[face.n]._lscale.y = scale;
        const label = ui.label('Caption', node, caption, 430, 58, 0, 0, 32, primary ? '#FFF3CF' : '#633C24');
        return { node, button: ui.button(node), label: label.c };
    }
    const login = button('LoginWechat', '微信登录'), authorize = button('AuthorizeWechatProfile', '设置微信头像昵称');
    ui.d[authorize.node]._active = false;
    const continued = button('ContinueLocal', '先本机游玩', false);
    const privacy = ui.label('PrivacyPolicy', actions, '查看隐私保护指引', 420, 44, 0, 0, 23, '#967647');
    const privacyButton = ui.button(privacy.n);
    const target = ui.add({ __type__: 'cc.TargetInfo', localID: [fileId(shell[shellFrame.contentRoot.__id__])] });
    const mount = ui.add({ __type__: 'cc.MountedChildrenInfo', targetInfo: ref(target), nodes: [ref(body)] });
    const overrides = [];
    for (const [value, propertyPath, replacement] of [
        [shellFrame, ['bodyHeight'], 344], [shellFrame, ['preserveAuthoredStyle'], true],
        [shell[shellFrame.titleLabel.__id__], ['_string'], '微信账号'],
        [shell.find(value => value._name === 'Backdrop'), ['_active'], false],
    ]) {
        const targetInfo = ui.add({ __type__: 'cc.TargetInfo', localID: [fileId(value)] });
        overrides.push(ref(ui.add({ __type__: 'CCPropertyOverrideInfo', targetInfo: ref(targetInfo), propertyPath, value: replacement })));
    }
    const instance = ui.add({ __type__: 'cc.PrefabInstance', fileId: 'accountSharedDialogShell', prefabRootNode: ref(parent), mountedChildren: [ref(mount)], mountedComponents: [], propertyOverrides: overrides, removedComponents: [] });
    ui.d[nested]._prefab = ref(ui.add({ __type__: 'cc.PrefabInfo', root: ref(nested), asset: asset(metaUuid(shellFile), 'cc.Prefab'), fileId: fileId(shell[shell[0].data.__id__]), instance: ref(instance), targetOverrides: null, nestedPrefabInstanceRoots: null }));
    ui.comp(parent, script('GameAccountDialog'), { panel: ref(panel), shell: ref(nested), backdrop: ref(backdrop.n), statusLabel: ref(status.c),
        contentLayout: ref(contentLayout), actionsLayout: ref(actionsLayout), loginButton: ref(login.button), authorizeButton: ref(authorize.button), continueButton: ref(continued.button), continueLabel: ref(continued.label), privacyButton: ref(privacyButton), safeMargin: 24 });
    const data = ui.finish(); data[0]._name = data[parent]._name = 'DialogAccount';
    data[data[parent]._prefab.__id__].nestedPrefabInstanceRoots = [ref(nested)];
    fs.writeFileSync(path.join(root, file), JSON.stringify(data, null, 2) + '\n');
    if (fs.existsSync(path.join(root, previousFile + '.meta'))) fs.renameSync(path.join(root, previousFile + '.meta'), path.join(root, file + '.meta'));
    else meta(file, 'prefab');
    if (fs.existsSync(path.join(root, previousFile))) fs.unlinkSync(path.join(root, previousFile));
}
const profileFile = 'assets/bundles/dialog-ui/dialogs/DialogProfile.prefab', data = JSON.parse(fs.readFileSync(path.join(root, profileFile)));
if (!data.some(value => value._name === 'AccountIdentity')) {
    const backup = path.join(root, 'output/wechat-account/before'); fs.mkdirSync(backup, { recursive: true });
    fs.copyFileSync(path.join(root, profileFile), path.join(backup, 'DialogProfile.prefab'));
    fs.copyFileSync(path.join(root, profileFile + '.meta'), path.join(backup, 'DialogProfile.prefab.meta'));
    const parent = data.findIndex(value => value._name === 'Content_profile_15');
    if (parent < 0) throw Error('Profile content binding missing');
    const ui = new UI('GameAccountEntry', 720, 1558); ui.d = data;
    const first = data.length, row = ui.node('AccountIdentity', parent, 456, 46, 0, -342);
    const action = ui.label('AccountProfileEntry', row, '账号与存档', 190, 44, -120, 0, 23, '#3E7755');
    const button = ui.button(action.n);
    ui.comp(row, script('GameAccountEntry'), { button: ref(button), statusLabel: ref(action.c), overlayRoot: ref(1) });
    const clear = data.find(value => value.__type__ === 'cc.Node' && value._name === 'ClearLocalData');
    clear._lpos.x = 120;
    clear._components.map(value => data[value.__id__]).find(value => value.__type__ === 'cc.UITransform')._contentSize.width = 190;
    // New objects get their own prefab IDs; existing objects remain byte-for-byte equivalent.
    const crypto = require('node:crypto');
    for (let i = first, end = data.length; i < end; i++) {
        const value = data[i], id = crypto.createHash('sha256').update('game-account-entry:' + i).digest('hex').slice(0, 22);
        if (value.__type__ === 'cc.Node') value._prefab = ref(data.push({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId: id, instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }) - 1);
        else if (value.node) value.__prefab = ref(data.push({ __type__: 'cc.CompPrefabInfo', fileId: id }) - 1);
    }
    fs.writeFileSync(path.join(root, profileFile), JSON.stringify(data, null, 2) + '\n');
}

function extendPrefab(file, marker, edit) {
    const data = JSON.parse(fs.readFileSync(path.join(root, file)));
    if (data.some(node => node._name === marker)) return;
    const ui = new UI(marker, 1, 1), first = data.length;
    ui.d = data;
    const node = name => data.findIndex(value => value.__type__ === 'cc.Node' && value._name === name);
    const component = (i, type) => data[i]._components.map(value => data[value.__id__]).find(value => value.__type__ === type);
    edit(ui, node, component);
    for (let i = first, end = data.length; i < end; i++) {
        const value = data[i], fileId = require('node:crypto').createHash('sha256').update(marker + ':' + i).digest('hex').slice(0, 22);
        if (value.__type__ === 'cc.Node') value._prefab = ref(ui.add({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId, instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }));
        else if (value.node) value.__prefab = ref(ui.add({ __type__: 'cc.CompPrefabInfo', fileId }));
    }
    fs.writeFileSync(path.join(root, file), JSON.stringify(data, null, 2) + '\n');
}
const greenPlate = 'assets/bundles/world-map-ui/ui/button_plate.webp';
function plate(ui, parent, w, h, scale) {
    const face = ui.image('Face', parent, greenPlate, w / scale, h / scale, 0, 0, '#FFFFFF', true);
    ui.d[face.n]._lscale.x = ui.d[face.n]._lscale.y = scale;
}
extendPrefab(profileFile, 'ProfileIdentityName', (ui, node, comp) => {
    const crest = ui.d[node('CrestGroup')], row = node('AccountIdentity'), action = node('AccountProfileEntry');
    crest._lpos.x = -146; crest._lscale.x = crest._lscale.y = .77;
    ui.d[row]._lpos.x = 91; ui.d[row]._lpos.y = 236;
    Object.assign(comp(row, 'cc.UITransform')._contentSize, { width: 272, height: 126 });
    ui.d[action]._lpos.x = 0; ui.d[action]._lpos.y = -25;
    Object.assign(comp(action, 'cc.UITransform')._contentSize, { width: 270, height: 84 });
    // Move the old label onto a child so the background draws behind it.
    const labelIndex = ui.d[action]._components.find(r => ui.d[r.__id__].__type__ === 'cc.Label').__id__;
    ui.d[action]._components = ui.d[action]._components.filter(r => r.__id__ !== labelIndex);
    plate(ui, action, 270, 80, .46);
    const caption = ui.node('ProfileActionCaption', action, 238, 60);
    ui.d[caption]._components.push(ref(labelIndex)); ui.d[labelIndex].node = ref(caption);
    Object.assign(ui.d[labelIndex], { _string: '授权微信头像', _fontSize: 32, _actualFontSize: 32, _lineHeight: 42, _color: color('#FFF4DC') });
    const name = ui.label('ProfileIdentityName', row, '个人资料', 258, 44, 0, 37, 30, '#59361C');
    ui.d[name.c]._overflow = 2;
    comp(row, script('GameAccountEntry')).identityLabel = ref(name.c);
    ui.d[node('ClearLocalData')]._lpos.x = 0;
});
extendPrefab(file, 'ProfileConfirmation', (ui, node, comp) => {
    const panel = comp(1, script('GameAccountDialog')), body = node('AccountContent'), auth = node('AuthorizeWechatProfile');
    const face = ui.d[auth]._children.find(r => ui.d[r.__id__]._name === 'Face').__id__;
    const caption = ui.d[auth]._children.find(r => ui.d[r.__id__]._name === 'Caption').__id__;
    comp(auth, 'cc.UITransform')._contentSize.height = 96;
    const scale = 96 / 144; ui.d[face]._lscale.x = ui.d[face]._lscale.y = scale;
    comp(face, 'cc.UITransform')._contentSize.width = 480 / scale;
    Object.assign(comp(caption, 'cc.Label'), { _string: '授权微信头像昵称', _fontSize: 38, _actualFontSize: 38, _lineHeight: 48 });
    const confirmation = ui.node('ProfileConfirmation', body, 480, 155);
    ui.d[body]._children = [ref(confirmation), ...ui.d[body]._children.filter(r => r.__id__ !== confirmation)];
    ui.d[confirmation]._active = false;
    // Two native sprite strokes keep the check legible with the game's subset font.
    const stroke = (name, x, y, w, angle) => {
        const mark = ui.image(name, confirmation, 'assets/bundles/garden-map-ui/common/solid.png', w, 8, x, y, '#25734E');
        const n = ui.d[mark.n], radians = angle * Math.PI / 180;
        n._euler.z = angle; n._lrot.z = Math.sin(radians / 2); n._lrot.w = Math.cos(radians / 2);
    };
    stroke('CheckShort', -8, 51, 22, -45);
    stroke('CheckLong', 11, 56, 40, 45);
    ui.label('SuccessTitle', confirmation, '微信资料已同步', 448, 60, 0, 0, 40, '#195D42');
    const detail = ui.label('SavedNickname', confirmation, '微信昵称', 422, 40, 0, -50, 28, '#684324');
    panel.profileConfirmation = ref(confirmation); panel.confirmationDetail = ref(detail.c);
});
for (const [header, x, y] of [['assets/bundles/atlas-map-ui/AtlasHeader.prefab', -54, -27], ['assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab', -46, -19]]) {
    extendPrefab(header, 'ProfileCaption', (ui, node, comp) => {
        const view = ui.d.find(item => item.profileButton && item.levelLabel);
        const button = ui.d[view.profileButton.__id__].node.__id__;
        const label = ui.label('ProfileCaption', button, '资料', 74, 30, x, y, 21, '#FFF6DC');
        ui.outline(label.n, '#234D35', 2.6);
        view.profileCaption = ref(label.c);
    });
}
const starterArt = 'assets/bundles/map-marker-fx/avatars/boy.webp';
const rimArt = 'assets/bundles/dialog-ui/pavilion/portrait-rim.webp';
function bindPortrait(ui, parent, base, diameter) {
    const clip = ui.node('WechatPhotoMask', parent, diameter, diameter);
    ui.comp(clip, 'cc.Mask', { _type: 1, _segments: 64, _inverted: false });
    const photo = ui.image('WechatPhoto', clip, starterArt, diameter, diameter);
    ui.d[clip]._active = false;
    return ui.comp(parent, script('PlayerPortraitView'), { portrait: ref(base), roundPhoto: ref(photo.c) });
}
function playerName(label) {
    // Nicknames can contain characters and emoji outside the game's bundled title font.
    Object.assign(label, { _font: null, _fontFamily: 'sans-serif', _isSystemFontUsed: true });
}
function size(comp, id, width, height) {
    Object.assign(comp(id, 'cc.UITransform')._contentSize, { width, height });
}
for (const [header, compact] of [['assets/bundles/atlas-map-ui/AtlasHeader.prefab', true], ['assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab', false]]) {
    extendPrefab(header, 'WechatPhotoMask', (ui, node, comp) => {
        const view = ui.d.find(item => item.profileButton && item.levelLabel);
        const button = ui.d[view.profileButton.__id__].node.__id__;
        const portrait = compact ? node('Portrait') : node('ExperienceLeaf');
        const sprite = comp(portrait, 'cc.Sprite');
        view.portrait = ref(ui.d.indexOf(sprite));
        view.playerPortrait = ref(bindPortrait(ui, portrait, ui.d.indexOf(sprite), 56));
        size(comp, button, 244, 84);
        const at = (id, x, y) => Object.assign(ui.d[id]._lpos, { x, y });
        if (compact) {
            ui.d[button]._lpos.x += 32;
            size(comp, node('Badge'), 240 / .48, 66 / .48);
            at(node('PortraitRim'), -86, 0);
        } else {
            comp(portrait, 'cc.Sprite')._spriteFrame = asset(metaUuid(starterArt) + '@f9941', 'cc.SpriteFrame');
            size(comp, portrait, 68, 68);
            const plate = ui.image('ProfilePlate', button, 'assets/bundles/dialog-ui/pavilion/status.webp', 240 / .48, 66 / .48, 0, 0, '#FFFFFF', true);
            ui.d[plate.n]._lscale.x = ui.d[plate.n]._lscale.y = .48;
            ui.d[button]._children = [ref(plate.n), ...ui.d[button]._children.filter(r => r.__id__ !== plate.n)];
            ui.image('PortraitRim', button, rimArt, 72, 72, -86, 0);
        }
        at(portrait, -86, 0);
        // The name and level share a left edge. Center their combined height on the portrait.
        const textLeft = -43, nameY = 13, levelY = -15, nameWidth = 152, levelWidth = 47;
        const track = node('ExperienceTrack');
        const trackX = textLeft + levelWidth + 7 + comp(track, 'cc.UITransform')._contentSize.width / 2;
        const trackY = levelY - 3;
        at(track, trackX, trackY);
        if (compact) at(node('Track'), trackX, trackY);
        const level = node('Level'), name = node('ProfileCaption');
        at(level, textLeft + levelWidth / 2, levelY); size(comp, level, levelWidth, 24);
        Object.assign(comp(level, 'cc.Label'), { _fontSize: 19, _lineHeight: 22, _horizontalAlign: 0 });
        at(name, textLeft + nameWidth / 2, nameY); size(comp, name, nameWidth, 28);
        const caption = comp(name, 'cc.Label');
        playerName(caption);
        Object.assign(caption, { _string: '果园旅人', _fontSize: 24, _lineHeight: 26, _horizontalAlign: 0, _color: color('#29452E') });
        comp(name, 'cc.LabelOutline')._enabled = false;
    });
}
extendPrefab('assets/bundles/map-marker-fx/prefabs/PlayerPortrait.prefab', 'WechatPhotoMask', (ui, node, comp) => {
    const portrait = node('Portrait');
    bindPortrait(ui, portrait, ui.d.indexOf(comp(portrait, 'cc.Sprite')), 63);
});
for (const [file, opening, costumeSize] of [
    ['assets/bundles/atlas-map-ui/AtlasHeader.prefab', 68, 84],
    ['assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab', 68, 84],
    ['assets/bundles/map-marker-fx/prefabs/PlayerPortrait.prefab', 82, 102],
]) {
    extendPrefab(file, 'MaskedCostume', (ui, node, comp) => {
        const mask = node('WechatPhotoMask'), photo = node('WechatPhoto');
        const portrait = ui.d[mask]._parent.__id__;
        size(comp, mask, opening, opening);
        size(comp, photo, opening, opening);
        ui.widget(photo, 45);
        const costume = ui.image('MaskedCostume', mask, starterArt, costumeSize, costumeSize);
        const base = comp(portrait, 'cc.Sprite');
        ui.d[costume.c]._spriteFrame = base._spriteFrame;
        comp(portrait, script('PlayerPortraitView')).maskedCostume = ref(costume.c);
        base._enabled = false;
        ui.d[mask]._active = true;
        ui.d[photo]._active = false;
    });
}
extendPrefab(profileFile, 'JourneyPortrait', (ui, node, comp) => {
    const row = node('AccountIdentity'), entry = comp(row, script('GameAccountEntry'));
    ui.d[row]._lpos.x = 0; size(comp, row, 476, 136);
    ui.d[node('ExplorerCrest')]._active = false;
    const portrait = ui.image('JourneyPortrait', row, starterArt, 130, 130, -168, 0);
    entry.playerPortrait = ref(bindPortrait(ui, portrait.n, portrait.c, 107));
    ui.image('JourneyPortraitRim', row, rimArt, 117, 117, -168, 0);
    const name = node('ProfileIdentityName'), level = node('ExplorerLevel'), action = node('AccountProfileEntry');
    Object.assign(ui.d[name]._lpos, { x: 59, y: 27 }); size(comp, name, 321, 63);
    const label = comp(name, 'cc.Label'); playerName(label);
    Object.assign(label, { _enableWrapText: true, _horizontalAlign: 0, _lineHeight: 29 });
    const crest = node('CrestGroup');
    ui.d[crest]._children = ui.d[crest]._children.filter(r => r.__id__ !== level);
    ui.d[level]._parent = ref(row); ui.d[row]._children.push(ref(level));
    Object.assign(ui.d[level]._lpos, { x: -16, y: -34 }); size(comp, level, 166, 41);
    Object.assign(comp(level, 'cc.Label'), { _horizontalAlign: 0, _fontSize: 25, _lineHeight: 32, _color: color('#694A29') });
    comp(level, 'cc.LabelShadow')._enabled = false;
    const dialog = ui.d.find(item => item.lightLabels);
    dialog.lightLabels = dialog.lightLabels.filter(r => ui.d[r.__id__].node.__id__ !== level);
    Object.assign(ui.d[action]._lpos, { x: 142, y: -32 }); size(comp, action, 168, 64);
    const face = ui.d[action]._children.find(r => ui.d[r.__id__]._name === 'Face').__id__;
    size(comp, face, 168/.46, 62/.46);
    const caption = node('ProfileActionCaption'); size(comp, caption, 149, 53);
    Object.assign(comp(caption, 'cc.Label'), { _fontSize: 28, _lineHeight: 34 });
});
extendPrefab(file, 'AvatarChoices', (ui, node, comp) => {
    const body = node('AccountContent'), group = ui.node('AvatarChoices', body, 480, 225);
    ui.d[group]._active = false;
    const children = ui.d[body]._children, actions = children.findIndex(r => r.__id__ === node('AccountActions'));
    children.pop(); children.splice(actions, 0, ref(group));
    function choice(name, x, text) {
        const tile = ui.node(name, group, 174, 154, x, 16);
        const button = ui.button(tile);
        const face = ui.image('Picture', tile, starterArt, 100, 100, 0, 24);
        const view = bindPortrait(ui, face.n, face.c, 78);
        ui.image('Rim', tile, rimArt, 87, 87, 0, 24);
        const caption = ui.label('Name', tile, text, 172, 48, 0, -46, 26, '#603A21');
        return { button: ref(button), view: ref(view), label: ref(caption.c) };
    }
    const wx = choice('UseWechatPhoto', -105, '微信头像'), costume = choice('UseCostumePhoto', 97, '装扮头像');
    function arrow(name, x, label) {
        const a = ui.label(name, group, label, 58, 83, x, 39, 38, '#76532B');
        return ref(ui.button(a.n));
    }
    const picker = ui.comp(group, script('PlayerAvatarPicker'), {
        wechatPhoto: wx.view, costumePhoto: costume.view, wechatButton: wx.button, costumeButton: costume.button,
        wechatCaption: wx.label, costumeCaption: costume.label, previous: arrow('PreviousCostume', 4, '‹'), next: arrow('NextCostume', 194, '›'),
        selectionStatus: ref(ui.label('AvatarChoiceStatus', group, '正在使用微信头像', 465, 45, 0, -82, 24, '#346047').c),
    });
    comp(1, script('GameAccountDialog')).avatarPicker = ref(picker);
    playerName(comp(node('SavedNickname'), 'cc.Label'));
});
console.log('微信头像、玩家名片与装扮选择已就绪。');
