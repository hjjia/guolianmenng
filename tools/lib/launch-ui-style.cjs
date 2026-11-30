/** One-time migration to the approved composition. Later Creator edits remain authoritative. */
const { UI, ref, asset, script, metaUuid, color, vec } = require('./cocos-ui-authoring.cjs');
const { fs, path, root, crypto } = require('./map-feature-authoring.cjs');
const ART = 'assets/bundles/launch-ui/art/';
const CLIP = 'assets/bundles/launch-ui/animations/StartButtonBreathe.anim';

function refreshLaunchUI(data) {
    const named = name => data.findIndex(o => o.__type__ === 'cc.Node' && o._name === name);
    if (named('LandscapeStage') >= 0) return data;
    const firstNew = data.length, ui = new UI('LaunchCloudEntrance', 720, 1560); ui.d = data;
    const component = (node, type) => data[node]._components.map(r => data[r.__id__]).find(c => c.__type__ === type);
    const box = node => component(node, 'cc.UITransform');
    const size = (node, width, height) => Object.assign(box(node)._contentSize, { width, height });
    const place = (node, x, y) => { data[node]._lpos = vec(x, y); data[node]._lscale = vec(1, 1, 1); };
    const reparent = (node, parent) => {
        const oldParent = data[node]._parent.__id__;
        data[oldParent]._children = data[oldParent]._children.filter(r => r.__id__ !== node);
        data[node]._parent = ref(parent); data[parent]._children.push(ref(node));
    };
    const source = name => JSON.parse(fs.readFileSync(path.join(root, ART + name + '.webp.meta'))).subMetas.f9941.userData;
    const frame = (node, name, width, height) => {
        const image = source(name), scale = height === undefined ? width / image.width : height / image.height;
        size(node, width / scale, image.height);
        data[node]._lscale = vec(scale, scale, 1);
        Object.assign(component(node, 'cc.Sprite'), { _spriteFrame: asset(metaUuid(ART + name + '.webp') + '@f9941', 'cc.SpriteFrame'), _type: 1 });
    };
    const rootNode = 1; size(rootNode, 720, 1560);
    const backdrop = source('background');
    const landscape = ui.node('LandscapeStage', rootNode, backdrop.width, backdrop.height);
    const content = ui.node('InterfaceStage', rootNode, 720, 1560);
    const background = named('GardenBackground'); reparent(background, landscape);
    size(background, backdrop.width, backdrop.height); place(background, 0, 0);
    const fox = source('fox-guide'), foxWidth = 190;
    ui.image('FoxGuide', content, ART + 'fox-guide.webp', foxWidth, foxWidth * fox.height / fox.width, -110, -209);
    for (const name of ['GameLogo', 'StartAdventure', 'OpenAccount', 'PolicyLinks', 'LaunchStatus', 'AccountLayer', 'PlatformNotice'])
        reparent(named(name), content);

    const logo = named('GameLogo'), logoVisual = data[logo]._children.map(r => r.__id__).find(i => data[i]._name === 'Visual');
    const logoArt = source('logo-guolianmeng'), logoWidth = 520, logoHeight = logoWidth * logoArt.height / logoArt.width;
    size(logo, logoWidth, logoHeight); place(logo, 0, 566);
    size(logoVisual, logoWidth, logoHeight); place(logoVisual, 0, 0);
    component(logoVisual, 'cc.Sprite')._spriteFrame = asset(metaUuid(ART + 'logo-guolianmeng.webp') + '@f9941', 'cc.SpriteFrame');

    const start = named('StartAdventure');
    const visual = data[start]._children.map(r => r.__id__).find(i => data[i]._name === 'Visual');
    const idle = data[visual]._children.map(r => r.__id__).find(i => data[i]._name === 'Idle');
    const face = data[idle]._children.map(r => r.__id__).find(i => data[i]._name === 'Face');
    const caption = data[idle]._children.map(r => r.__id__).find(i => data[i]._name === 'Caption');
    for (const node of [start, visual, idle]) size(node, 540, 135);
    place(start, 0, -442); place(visual, 0, 0); place(idle, 0, 0);
    frame(face, 'button-primary', 540);
    size(caption, 444, 108); place(caption, 0, 0);
    Object.assign(component(caption, 'cc.Label'), { _fontSize: 60, _actualFontSize: 60, _lineHeight: 68, _color: color('#FFF3CD') });
    const button = component(start, 'cc.Button');
    Object.assign(button, { _target: ref(visual), _zoomScale: .96, _duration: .12 });
    if (!component(start, 'cc.Animation')) ui.comp(start, 'cc.Animation', {
        playOnLoad: true, _clips: [asset(metaUuid(CLIP), 'cc.AnimationClip')], _defaultClip: asset(metaUuid(CLIP), 'cc.AnimationClip'),
    });

    const account = named('OpenAccount'); place(account, 0, 410);
    const policies = named('PolicyLinks'); place(policies, 0, 350);
    const status = named('LaunchStatus'); place(status, 0, -552); size(status, 630, 64);
    Object.assign(component(status, 'cc.Label'), { _fontSize: 23, _lineHeight: 29 });
    ui.outline(status, '#16465E', 1);
    const notice = named('PlatformNotice'); place(notice, 0, -650); size(notice, 656, 118);
    Object.assign(component(notice, 'cc.Label'), { _fontSize: 23, _actualFontSize: 23, _lineHeight: 34, _color: color('#FFF2D2'), _overflow: 1 });
    Object.assign(component(notice, 'cc.LabelOutline'), { _color: color('#225B76'), _width: 1 });
    const layer = named('AccountLayer'), widget = component(layer, 'cc.Widget');
    if (widget) widget._enabled = false;
    place(layer, 0, 0);
    const panel = named('AccountPanel'), panelMeta = source('account-panel');
    place(panel, 0, 0); size(panel, 624, 624 * panelMeta.height / panelMeta.width);
    const wechat = named('WechatLogin'), wechatFace = data[wechat]._children.map(r => r.__id__).find(i => data[i]._name === 'Face');
    frame(wechatFace, 'button-primary', 492, 84);
    const viewport = ui.comp(rootNode, script('LaunchViewport'), {
        landscape: ref(data.indexOf(box(landscape))), content: ref(data.indexOf(box(content))),
        modalBlocker: ref(data.indexOf(box(named('ModalBlocker')))), maximumContentScale: 1,
    });
    component(rootNode, script('LaunchScreen')).viewport = ref(viewport);
    // Append IDs only for newly authored objects; preserve every existing binding.
    const end = data.length;
    for (let i = firstNew; i < end; i++) {
        const object = data[i], fileId = crypto.createHash('sha256').update('launch-cloud-entrance:' + i).digest('hex').slice(0, 22);
        if (object.__type__ === 'cc.Node') object._prefab = ref(ui.add({
            __type__: 'cc.PrefabInfo', root: ref(rootNode), asset: ref(0), fileId, instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null,
        }));
        else if (object.node) object.__prefab = ref(ui.add({ __type__: 'cc.CompPrefabInfo', fileId }));
    }
    return data;
}
module.exports = { refreshLaunchUI };
