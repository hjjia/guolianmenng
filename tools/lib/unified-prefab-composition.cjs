/** Native prefab composition for offline migrations, retaining Creator inheritance. */
const { edit, save, read } = require('./unified-ui-authoring.cjs');
const { ref } = require('./cocos-ui-authoring.cjs');
function exportSubtree(source, root, name) {
    const copy = JSON.parse(JSON.stringify(source.d)); copy[root]._parent = null;
    for (const row of copy) { if (row.__type__ === 'cc.Node') row._prefab = null; else if (row.node) row.__prefab = null; }
    const used = new Set();
    function visit(v) {
        if (Array.isArray(v)) return v.forEach(visit);
        if (!v || typeof v !== 'object') return;
        if ('__id__' in v) { if (!used.has(v.__id__)) { used.add(v.__id__); visit(copy[v.__id__]); } }
        else Object.values(v).forEach(visit);
    }
    visit(ref(root));
    const ids = [root, ...[...used].filter(i => i !== root).sort((a, b) => a - b)], map = new Map(ids.map((id, index) => [id, index + 1]));
    const rewrite = v => Array.isArray(v) ? v.map(rewrite) : v && typeof v === 'object' ? '__id__' in v ? ref(map.get(v.__id__)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rewrite(x)])) : v;
    const target = edit(name); target.p.u.d = [target.d[0], ...ids.map(id => rewrite(copy[id]))]; save(target);
}
function mountPrefab(a, parent, key, name) {
    a.p.preview(parent, key);
    const root = a.p.nested[a.p.nested.length - 1].__id__, info = a.d[a.d[root]._prefab.__id__], instance = a.d[info.instance.__id__];
    if (name) {
        const target = a.p.u.add({ __type__: 'cc.TargetInfo', localID: [info.fileId] });
        instance.propertyOverrides.push(ref(a.p.u.add({ __type__: 'CCPropertyOverrideInfo', targetInfo: ref(target), propertyPath: ['_name'], value: name })));
    }
    if (!a.d[1]._prefab) a.p.u.finish();
    const outer = a.d[a.d[1]._prefab.__id__]; outer.nestedPrefabInstanceRoots = [...(outer.nestedPrefabInstanceRoots || []), ref(root)];
    return root;
}
module.exports = { exportSubtree, mountPrefab };
