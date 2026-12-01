#!/usr/bin/env node
/** Extract the validated dock as a shared native prefab; do not rebuild it at runtime. */
const { edit, save, read, write } = require('./lib/unified-ui-authoring.cjs');
const { ref, script } = require('./lib/cocos-ui-authoring.cjs');
const fs = require('node:fs');
const marker = 'art-handoff/unified-ui-implementation-2026-11-30/native-navigation.json';
if (fs.existsSync(marker) || fs.existsSync('assets/bundles/growth-ui/prefabs/UnifiedNavigation.prefab')) throw Error('公共导航已制作，请在 UnifiedNavigation.prefab 调整。');
const camp = edit('CampUI'), sourceRoot = camp.find('GlobalNavigation');
const copy = JSON.parse(JSON.stringify(camp.d));
copy[sourceRoot]._parent = null;
for (const row of copy) {
    if (row.__type__ === 'cc.Node') row._prefab = null;
    else if (row.node) row.__prefab = null;
}
const used = new Set();
function visit(v) {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!v || typeof v !== 'object') return;
    if ('__id__' in v) { if (!used.has(v.__id__)) { used.add(v.__id__); visit(copy[v.__id__]); } }
    else Object.values(v).forEach(visit);
}
visit(ref(sourceRoot));
const ids = [sourceRoot, ...[...used].filter(i => i !== sourceRoot).sort((a, b) => a - b)];
const map = new Map(ids.map((id, index) => [id, index + 1]));
const rewrite = v => Array.isArray(v) ? v.map(rewrite) : v && typeof v === 'object' ? '__id__' in v ? ref(map.get(v.__id__)) : Object.fromEntries(Object.entries(v).map(([key, value]) => [key, rewrite(value)])) : v;
const target = edit('UnifiedNavigation'); target.p.u.d = [target.d[0], ...ids.map(i => rewrite(copy[i]))]; save(target);
const editor = camp.component(1, script('GrowthEditorView')), parent = camp.d[sourceRoot]._parent.__id__;
camp.p.preview(parent, 'UnifiedNavigation');
const mounted = camp.p.nested[0].__id__;
editor.pageNavigation = ref(mounted);
camp.d[parent]._children = camp.d[parent]._children.filter(r => r.__id__ !== sourceRoot);
const page = editor.pages[0].__id__;
camp.d[parent]._children = [...camp.d[parent]._children.filter(r => r.__id__ !== page), ref(page)];
const info = camp.d[camp.d[1]._prefab.__id__]; info.nestedPrefabInstanceRoots = [...(info.nestedPrefabInstanceRoots || []), ref(mounted)];
save(camp);
write(marker, { prefab: 'UnifiedNavigation.prefab', usedBy: ['CampUI.prefab'], order: ['商店', '营地', '背包', '世界'] });
console.log('Camp now inherits the shared native navigation prefab.');
