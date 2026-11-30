#!/usr/bin/env node
/** Incremental account UI authoring. Existing Inspector settings and asset UUIDs are preserved. */
const { fs, path, root, meta } = require('./lib/map-feature-authoring.cjs');
const { UI, ref, asset, script, metaUuid } = require('./lib/cocos-ui-authoring.cjs');
for (const name of ['GameAccountRuntime', 'GameAccountDialog', 'GameAccountEntry']) meta('assets/scripts/ui/gameplay/' + name + '.ts', 'typescript');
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
console.log('微信账号原生界面已就绪；再次执行保留现有编辑器配置。');
