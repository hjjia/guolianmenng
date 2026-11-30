#!/usr/bin/env node
/** Mount editable feature bodies into the same DialogShell used by battle and journey dialogs. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { UI, ref, script, frame } = require('./lib/cocos-ui-authoring.cjs');
const folder = 'assets/bundles/map-features/prefabs/';
const definitions = {
    StaminaPanel: { height: 700, close: 'Continue', primary: ['Watch'] },
    OrchardPanel: { height: 740, close: 'Close', primary: ['ClaimDew', 'HarvestStart', 'DailyStart'] },
    SignInPanel: { height: 740, close: 'Close', primary: ['Sign'] },
    SpinPanel: { height: 700, close: 'Close', primary: ['Spin'] },
    GiftsPanel: { height: 740, close: 'Close', primary: ['Welcome', 'ClaimAll'] },
    QuestsPanel: { height: 700, close: 'Close', primary: ['Continue'] },
    RewardPopup: { height: 520, close: 'Close', primary: ['Close'], title: '获得补给' },
    PurchasePopup: { height: 520, close: 'Cancel', primary: ['Confirm'], title: '确认补给' },
};
const copy = value => JSON.parse(JSON.stringify(value));
function mapRefs(value, resolve) {
    if (!value || typeof value !== 'object') return value;
    if (Number.isInteger(value.__id__)) return ref(resolve(value.__id__));
    if (Array.isArray(value)) return value.map(v => mapRefs(v, resolve));
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, mapRefs(v, resolve)]));
}
function compact(data) {
    const used = new Set();
    function visit(value) {
        if (!value || typeof value !== 'object') return;
        if (Number.isInteger(value.__id__)) {
            if (!data[value.__id__]) throw Error('Invalid prefab reference: ' + value.__id__);
            if (!used.has(value.__id__)) { used.add(value.__id__); visit(data[value.__id__]); }
        } else for (const v of Object.values(value)) visit(v);
    }
    visit(ref(0)); const ids = [...used].sort((a, b) => a - b), mapping = new Map(ids.map((id, i) => [id, i]));
    return ids.map(id => mapRefs(data[id], source => mapping.get(source)));
}
function mount(source, name) {
    if (source.some(o => o.__type__ === script('DialogContentView'))) return source;
    const data = JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/dialogs/DialogRestart.prefab'));
    data[0]._name = data[1]._name = name;
    const parent = data.findIndex(o => o.__type__ === 'cc.Node' && o._name === 'BodyContent');
    data[parent]._children = [];
    const presentation = data.find(o => o.__type__ === script('DialogContentView'));
    for (const [key, value] of Object.entries(presentation)) if (Array.isArray(value)) presentation[key] = [];
    const offset = data.length - 1, resolve = id => id === 0 ? 0 : offset + id;
    const appended = source.slice(1).map(o => mapRefs(o, resolve)); data.push(...appended);
    for (const o of appended) if (o.__type__ === 'cc.PrefabInfo') { o.root = ref(1); o.asset = ref(0); }
    const body = resolve(1), content = data[body]; content._name = 'FeatureContent'; content._parent = ref(parent);
    data[parent]._children.push(ref(body));
    const binding = content._components.find(r => data[r.__id__].__type__ === script('FeaturePanelView'));
    content._components = content._components.filter(r => r !== binding);
    data[binding.__id__].node = ref(1); data[1]._components.push(binding);
    presentation.sections = [ref(body)]; presentation.sectionStates = [0]; presentation.sectionSkinMasks = [15];
    return data;
}
function authorFeatureDialogs(names = Object.keys(definitions)) {
    for (const name of names) {
        const config = definitions[name]; if (!config) throw Error('Unknown feature dialog: ' + name);
        const path = folder + name + '.prefab', data = mount(JSON.parse(fs.readFileSync(path)), name);
        const ui = new UI(name, 720, 1280); ui.d = data;
        const start = data.length, node = name => data.find(o => o.__type__ === 'cc.Node' && o._name === name);
        const index = n => data.indexOf(n), component = (n, type) => n?._components?.map(r => data[r.__id__]).find(c => c.__type__ === type);
        const box = n => component(typeof n === 'string' ? node(n) : n, 'cc.UITransform');
        const label = n => component(typeof n === 'string' ? node(n) : n, 'cc.Label');
        const binding = data.find(o => o.__type__ === script('FeaturePanelView'));
        const presentation = data.find(o => o.__type__ === script('DialogContentView'));
        const body = node('FeatureContent');
        box(body)._contentSize = { __type__: 'cc.Size', width: 600, height: config.height };
        const place = (name, x, y, w, h, font) => {
            const n = node(name); if (!n) throw Error('Missing ' + name + ' in ' + path);
            if (x !== null) n._lpos.x = x; if (y !== null) n._lpos.y = y;
            if (w !== undefined) box(n)._contentSize.width = w; if (h !== undefined) box(n)._contentSize.height = h;
            if (font !== undefined && label(n)) { label(n)._fontSize = label(n)._actualFontSize = font; label(n)._lineHeight = font + 8; }
            return n;
        };
        const hide = name => { const n = node(name); if (n) n._active = false; };
        for (const old of ['Scrim', 'Paper', 'PopupFace', 'Title']) hide(old);
        if (name !== 'RewardPopup') hide('Close');
        if (name === 'StaminaPanel') {
            place('StaminaMeter', 0, 195); place('Recovery', 0, 113, 510, 48, 28);
            place('Daily', 0, 57, 510, 44, 24); place('Note', 0, 1, 510, 56, 23);
            place('Watch', 0, -102, 440, 90); place('Continue', 0, -214, 400, 76);
        } else if (name === 'OrchardPanel') {
            place('FruitDewIcon', -200, 268, 42, 42); place('Balance', -93, 268, 170, 48, 27); place('ClaimDew', 160, 268, 220, 62);
            place('HarvestCard', 0, 156, 534, 154); place('HarvestTitle', 0, 201, 500, 42, 28);
            place('HarvestStatus', 0, 165, 500, 36, 21); place('HarvestStart', 0, 115, 300, 58);
            place('DailyCard', 0, -19, 534, 174); place('DailyTitle', 0, 36, 500, 40, 28);
            place('DailyStatus', 0, 0, 500, 34, 21); place('Journal', 0, -33, 500, 28, 18); place('DailyStart', 0, -76, 300, 58);
            place('ExchangeCard', 0, -190, 534, 148); place('ExchangeTitle', 0, -137, 500, 40, 28);
            place('ExchangeNote', 0, -177, 500, 34, 20); place('ExchangeMaterials', 0, -223, 330, 58);
            place('Continue', 0, -306, 400, 68); hide('Footer');
        } else if (name === 'SignInPanel') {
            place('Subtitle', 0, 248, 520, 42, 23); place('Book', 0, -9, 540, 418);
            const book = component(node('Book'), 'cc.Sprite'); book._spriteFrame = frame('assets/bundles/map-features/art/product.webp'); book._type = 1;
            place('TodayNote', -142, 155, 240, 34, 20); place('TodayDay', -142, 115, 240, 48, 30);
            place('TodaySlot0', -142, 0); place('TodaySlot1', -17, 0); place('TravelNote', -142, -143, 220, 80, 22);
            place('OtherDays', 140, 197, 240, 38, 24);
            for (let i = 0; i < 6; i++) { const y = 144 - 59 * i; place('DayLabel' + i, 40, y, 72, 36, 20); place('Day' + i + 'Slot0', 126, y); place('Day' + i + 'Slot1', 210, y); }
            place('RuleNote', 0, -236, 520, 32, 21); place('Sign', 0, -300, 440, 84);
        } else if (name === 'SpinPanel') {
            hide('Subtitle'); place('Wheel', 0, 65); const wheel = node('Wheel'); wheel._lscale.x = wheel._lscale.y = 420 / 552;
            place('WheelHub', 0, 65, 96, 84); place('Pointer', 0, 292, 40, 40);
            place('Tickets', 0, -174, 520, 36, 23); place('SpinCount', 0, -209, 520, 32, 21);
            place('LastPrize', 0, -241, 520, 30, 18); place('Spin', 0, -303, 440, 84);
        } else if (name === 'GiftsPanel') {
            place('Subtitle', 0, 278, 520, 40, 23); place('WelcomePlate', 0, 142, 534, 174);
            const welcome = component(node('WelcomePlate'), 'cc.Sprite'); welcome._spriteFrame = frame('assets/bundles/map-features/art/product.webp'); welcome._type = 1;
            welcome._color = { __type__: 'cc.Color', r: 255, g: 255, b: 255, a: 255 };
            place('WelcomeChest', -150, 142, 160, 160); place('WelcomeTitle', 130, 205, 260, 36, 30);
            place('WelcomeNote', 130, 174, 260, 26, 20); place('WelcomeSlot0', 130, 135); place('WelcomeSlot1', 220, 135);
            place('Welcome', 130, 87, 220, 52); place('WelcomeReceived', 130, 87, 220, 42, 25);
            for (const [prefix, x] of [['Garden', -136], ['Star', 136]]) {
                place(prefix + 'Plate', x, -69, 254, 228); const art = node(prefix + 'Art'), b = box(art)._contentSize, ratio = b.height / b.width;
                place(prefix + 'Art', x, 5, 48, 48 * ratio); place(prefix + 'Title', x, -40, 244, 38, 26);
                place(prefix + 'Slot0', x - 45, -137); place(prefix + 'Slot1', x + 45, -137); place(prefix + 'Status', x, -169, 244, 26, 18);
            }
            place('GardenName', -136, -74, 244, 28, 18); place('GardenProgress', -136, -105, 244, 32, 21); place('StarProgress', 136, -105, 244, 32, 21);
            place('Quests', 0, -216, 520, 54); place('QuestBook', -202, 0, 34, 34); place('QuestLink', -65, 0, 220, 40, 24); place('QuestLinkNote', 151, 0, 190, 36, 18);
            place('ClaimAll', 0, -301, 440, 84);
        } else if (name === 'QuestsPanel') {
            place('Subtitle', 0, 248, 520, 42, 23); place('QuestPaper', 0, -25, 534, 460); place('QuestBook', 0, 180, 66, 66);
            place('QuestDate', 0, 125, 510, 34, 19);
            for (let i = 0; i < 3; i++) { const y = 67 - i * 104; place('QuestTitle' + i, -35, y, 370, 42, 26); place('QuestProgress' + i, -35, y - 33, 370, 34, 21); place('QuestCoin' + i, 190, y - 6); place('QuestReward' + i, 232, y - 6, 60, 36, 24); }
            place('QuestBonus', 0, -232, 510, 45, 23); place('Continue', 0, -314, 440, 84);
        } else if (name === 'RewardPopup') {
            place('RewardSlot0', -60, 120); place('RewardSlot1', 65, 120); place('Summary', 0, -38, 500, 100, 28); place('Close', 0, -205, 440, 90);
        } else if (name === 'PurchasePopup') {
            place('Summary', 0, 165, 500, 74, 29); place('PriceCoin', -45, 75, 38, 38); place('Price', 30, 75, 106, 54, 36);
            place('Note', 0, 2, 500, 66, 23); place('Confirm', 0, -99, 440, 90);
            place('Cancel', 0, -189, 400, 60); place('Earn', -110, -189, 200, 60); place('Rewards', 110, -189, 200, 60);
        }
        const title = label('Title'); if (config.title && !title._string) title._string = config.title;
        presentation.sectionHeights = [config.height]; presentation.sectionTitles = [title._string];
        presentation.sectionStates = [0]; presentation.sectionSkinMasks = [15]; presentation.sectionKeys = ['feature']; presentation.sectionClosable = [true];
        for (const key of ['primaryButtons', 'secondaryButtons', 'valueButtons', 'fixedButtons', 'cardBackgrounds', 'dividers', 'stars', 'bodyLabels', 'mutedLabels', 'warningLabels', 'accentLabels', 'lightLabels', 'toggleRoots', 'artTargets', 'themeArt', 'artBounds', 'artFitModes', 'symbols', 'symbolKinds', 'disabledInAlternate']) presentation[key] = [];
        const primaryLabels = new Set();
        for (const action of binding.actions) {
            const n = data[action.__id__].node, actionNode = data[n.__id__];
            if (!actionNode._active) continue;
            const primary = config.primary.includes(actionNode._name), rootLabel = label(actionNode);
            if (rootLabel) {
                // Native text buttons need a separate caption above the shared sliced face.
                const caption = ui.node(actionNode._name + 'Text', index(actionNode), box(actionNode)._contentSize.width - 20, 48, 0, 0);
                actionNode._components = actionNode._components.filter(r => data[r.__id__] !== rootLabel);
                rootLabel.node = ref(caption); data[caption]._components.push(ref(data.indexOf(rootLabel)));
                rootLabel._fontSize = rootLabel._actualFontSize = 25; rootLabel._lineHeight = 33;
            }
            let face = actionNode._children.map(r => data[r.__id__]).find(child => child._name === actionNode._name + 'Face');
            if (!face) {
                const size = box(actionNode)._contentSize;
                const image = ui.image(actionNode._name + 'Face', index(actionNode), 'assets/bundles/dialog-ui/common/button_secondary.webp', size.width, size.height, 0, 0, '#FFFFFF', true);
                face = data[image.n]; actionNode._children = [ref(image.n), ...actionNode._children.filter(r => r.__id__ !== image.n)];
            }
            presentation[primary ? 'primaryButtons' : 'secondaryButtons'].push(ref(data.indexOf(component(face, 'cc.Sprite'))));
            const collect = current => { for (const r of current._components || []) if (data[r.__id__].__type__ === 'cc.Label' && primary) primaryLabels.add(r.__id__); for (const r of current._children || []) collect(data[r.__id__]); };
            collect(actionNode);
            for (const child of actionNode._children) {
                const l = label(data[child.__id__]); if (!l) continue;
                if (actionNode._name === 'Quests') continue;
                box(data[child.__id__])._contentSize.width = Math.max(40, box(actionNode)._contentSize.width - 24);
                box(data[child.__id__])._contentSize.height = Math.max(40, box(actionNode)._contentSize.height - 10);
                if (actionNode._name !== 'Quests') { l._fontSize = l._actualFontSize = box(actionNode)._contentSize.height >= 76 ? 30 : 25; l._lineHeight = l._fontSize + 8; }
            }
        }
        for (const r of binding.fields) {
            const l = data[r.__id__], n = data[l.node.__id__];
            const key = primaryLabels.has(r.__id__) ? 'lightLabels' : /Note|Status|Footer|Subtitle|Journal|Progress|Rule/.test(n._name) ? 'mutedLabels' : 'bodyLabels';
            presentation[key].push(r);
            if (/Summary|Status|Note/.test(n._name)) l._enableWrapText = true;
        }
        binding.dialogCloseAction = config.close;
        // Keep all old business references and preserve exact artwork proportions after resizing.
        binding.imageBounds = binding.images.map(r => { const n = data[data[r.__id__].node.__id__], b = box(n)._contentSize; return { __type__: 'cc.Vec2', x: b.width, y: b.height }; });
        for (const [i, r] of binding.images.entries()) {
            const sprite = data[r.__id__], n = data[sprite.node.__id__];
            if (sprite._type !== 0 || !n._active || !sprite._spriteFrame) continue;
            presentation.artTargets.push(r); presentation.artBounds.push(copy(binding.imageBounds[i])); presentation.artFitModes.push(0);
            presentation.themeArt.push(...Array.from({ length: 4 }, () => copy(sprite._spriteFrame)));
        }
        const end = data.length;
        for (let i = start; i < end; i++) {
            const o = data[i], fileId = crypto.createHash('sha256').update('feature-shell:' + name + ':' + i).digest('hex').slice(0, 22);
            if (o.__type__ === 'cc.Node') o._prefab = ref(ui.add({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId, instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }));
            else if (o.node) o.__prefab = ref(ui.add({ __type__: 'cc.CompPrefabInfo', fileId }));
        }
        fs.writeFileSync(path, JSON.stringify(compact(data), null, 2) + '\n');
    }
}
if (require.main === module) { authorFeatureDialogs(); console.log('Eight feature modals now inherit DialogShell with editable, themed bodies'); }
module.exports = { authorFeatureDialogs };
