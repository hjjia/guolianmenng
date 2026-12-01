/** Offline native UI authoring, shared by the staged unified UI migrations. */
const { Pavilion, ref, script, vec, color, fs, folder, frame } = require('./pavilion-visual-authoring.cjs');
const { UI } = require('./cocos-ui-authoring.cjs');
const { meta } = require('./map-feature-authoring.cjs');
const read = file => JSON.parse(fs.readFileSync(file));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
const ink = '#583014', muted = '#876143';
const imageFile = key => folder + '/unified/' + key + '.webp';
function edit(name, { reset = false, width = 720, height = 1558 } = {}) {
    const file = name.includes('/') ? name : folder + '/prefabs/' + name + '.prefab', prefabName = name.split('/').pop().replace(/\.prefab$/, ''), p = new Pavilion(prefabName);
    const original = fs.existsSync(file) ? read(file) : null;
    const sourceRootFileId = reset && original ? original[original[original[0].data.__id__]._prefab.__id__].fileId : null;
    p.u = new UI(prefabName, width, height); if (original && !reset) p.u.d = original; else p.u.anchor(1, 0, 1); p.root = 1;
    const d = p.u.d;
    const child = (n, name) => d[n]._children.map(r => r.__id__).find(i => d[i]._name === name);
    const find = name => d.findIndex(n => n.__type__ === 'cc.Node' && n._name === name);
    const component = (n, type) => d[n]._components.map(r => d[r.__id__]).find(c => c.__type__ === type);
    const reference = (n, type) => d[n]._components.find(r => d[r.__id__].__type__ === type);
    const pose = (n, x, y, w, h) => { d[n]._lpos = vec(x, -y); Object.assign(component(n, 'cc.UITransform')._contentSize, { width: w, height: h }); };
    const widget = (n, flags, extra = {}) => {
        if (!component(n, 'cc.Widget')) p.widget(n, flags);
        Object.assign(component(n, 'cc.Widget'), { _alignFlags: flags, _enabled: true, _isAbsTop: true, _isAbsBottom: true, ...extra });
    };
    const label = (n, size, align = 1, hex = ink) => Object.assign(component(n, 'cc.Label'), { _fontSize: size, _actualFontSize: size, _lineHeight: size + 5, _horizontalAlign: align, _color: color(hex) });
    const remove = (n, type) => { d[n]._components = d[n]._components.filter(r => d[r.__id__].__type__ !== type); };
    const detach = n => { const parent = d[n]._parent.__id__; d[parent]._children = d[parent]._children.filter(r => r.__id__ !== n); };
    const reparent = (n, parent) => { detach(n); d[n]._parent = ref(parent); d[parent]._children.push(ref(n)); };
    function picture(name, parent, key, x, y, w, h, sliced = false) {
        const n = p.node(name, parent, x, y, w, h), a = p.u.image('Artwork', n, imageFile(key), w, h, w / 2, -h / 2, '#FFFFFF', sliced);
        p.widget(a.n, 18); p.u.comp(n, script('GrowthImageSlot'), { artwork: ref(a.c), sliced, fitSlicedCorners: sliced });
        return n;
    }
    function skin(n, key, sliced = false) {
        const slot = component(n, script('GrowthImageSlot'));
        if (slot) { d[slot.artwork.__id__]._spriteFrame = frame(imageFile(key)); Object.assign(slot, { sliced, fitSlicedCorners: sliced, vertical: false, tiled: false, cover: false }); }
        else if (component(n, 'cc.Sprite')) component(n, 'cc.Sprite')._spriteFrame = frame(imageFile(key));
        else throw Error('Missing image on ' + d[n]._name);
    }
    const text = (name, parent, caption, x, y, w, h, size, align = 1, hex = ink) => {
        const n = p.text(name, parent, caption, x, y, w, h, size); label(n, size, align, hex); return n;
    };
    function button(name, parent, caption, x, y, w, h, primary = false, size = 30) {
        const n = p.node(name, parent, x, y, w, h), face = picture('Face', n, primary ? 'primary' : 'secondary', 0, 0, w, h, true);
        widget(face, 45); const title = text('Caption', n, caption, 8, 0, w - 16, h, size); widget(title, 45, { _left: 8, _right: 8 });
        p.u.button(n); p.u.comp(n, script('GrowthButtonState'), { grayscaleWhenDisabled: true }); return n;
    }
    function resizeButton(n, x, y, w, h, size, primary = false) {
        pose(n, x, y, w, h);
        const caption = child(n, 'Caption'); pose(caption, 8, 0, w - 16, h); label(caption, size); widget(caption, 45, { _left: 8, _right: 8 });
        const face = child(n, 'Face'); if (face !== undefined) { pose(face, 0, 0, w, h); skin(face, primary ? 'primary' : 'secondary', true); widget(face, 45); }
    }
    return { p, d, file, sourceRootFileId, child, find, component, reference, pose, widget, label, remove, detach, reparent, picture, skin, text, button, resizeButton };
}
function compact(d) {
    const used = new Set();
    function visit(v) {
        if (Array.isArray(v)) return v.forEach(visit);
        if (!v || typeof v !== 'object') return;
        if ('__id__' in v) { if (!d[v.__id__]) throw Error('Invalid native reference ' + v.__id__); if (!used.has(v.__id__)) { used.add(v.__id__); visit(d[v.__id__]); } }
        else Object.values(v).forEach(visit);
    }
    visit(ref(0));
    const ids = [...used].sort((a, b) => a - b), map = new Map(ids.map((id, i) => [id, i]));
    const rewrite = v => Array.isArray(v) ? v.map(rewrite) : v && typeof v === 'object' ? '__id__' in v ? ref(map.get(v.__id__)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rewrite(x)])) : v;
    return ids.map(i => rewrite(d[i]));
}
function save(a) { const d = compact(a.p.u.finish()); if (a.sourceRootFileId) d[d[d[0].data.__id__]._prefab.__id__].fileId = a.sourceRootFileId; write(a.file, d); meta(a.file, 'prefab'); }

module.exports = { edit, save, compact, read, write, ink, muted, imageFile };
