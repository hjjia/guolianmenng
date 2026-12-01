/** Mount existing dialog bodies into the shared native shell, retaining their business bindings. */
const { read } = require('./unified-ui-authoring.cjs');
const { ref, script, asset, metaUuid } = require('./cocos-ui-authoring.cjs');
const shellFile = 'assets/bundles/growth-ui/prefabs/UnifiedDialogShell.prefab';
function mountUnifiedDialog(a, title) {
    const { p, d, find, component, widget } = a;
    const source = read(shellFile), frame = source.find(o => o.__type__ === script('DialogSkinFrame'));
    const id = row => source[(row._prefab || row.__prefab).__id__].fileId;
    const panel = find('ModalPanel'), scroll = find('ModalScroll');
    p.preview(panel, 'UnifiedDialogShell');
    const nested = p.nested[p.nested.length - 1].__id__, info = d[d[nested]._prefab.__id__], instance = d[info.instance.__id__];
    const target = p.u.add({ __type__: 'cc.TargetInfo', localID: [id(source[frame.contentRoot.__id__])] });
    const mount = p.u.add({ __type__: 'cc.MountedChildrenInfo', targetInfo: ref(target), nodes: [ref(scroll)] });
    instance.mountedChildren = [ref(mount)];
    const titleTarget = p.u.add({ __type__: 'cc.TargetInfo', localID: [id(source[frame.titleLabel.__id__])] });
    instance.propertyOverrides = [ref(p.u.add({ __type__: 'CCPropertyOverrideInfo', targetInfo: ref(titleTarget), propertyPath: ['_string'], value: title }))];
    d[panel]._children = [ref(nested)]; d[scroll]._parent = ref(nested);
    widget(scroll, 45, { _left: 0, _right: 0, _top: 0, _bottom: 0 });
    const body = find('ModalContent');
    if (body >= 0) widget(body, 17, { _top: 0, _horizontalCenter: 0 });
    d[d[1]._prefab.__id__].nestedPrefabInstanceRoots = [ref(nested)];
    component(1, script('GrowthDialogShell')).shell = ref(nested);
    return nested;
}
module.exports = { mountUnifiedDialog };
