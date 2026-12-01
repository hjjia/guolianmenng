#!/usr/bin/env node
/** Save the new public native shell, then migrate only this stage's garden orders. */
const { edit, save, read, write, imageFile, ink, muted } = require('./lib/unified-ui-authoring.cjs');
const { ref, script, frame, vec, color } = require('./lib/cocos-ui-authoring.cjs');
const fs = require('node:fs');
const marker = 'art-handoff/unified-ui-implementation-2026-11-30/native-dialogs.json';
if (fs.existsSync(marker) || fs.existsSync('assets/bundles/growth-ui/prefabs/UnifiedDialogShell.prefab')) throw Error('统一弹框已制作；后续请编辑原生 Prefab。');
{
    const a = edit('UnifiedDialogShell'), { p, picture, text, button, child, pose, widget, reference } = a;
    pose(1, 0, 0, 680, 840);
    const paper = picture('Paper', 1, 'panel', -340, -420, 680, 840, true); widget(paper, 45);
    const title = picture('TitlePlaque', 1, 'title', -205, -398, 410, 100); widget(title, 17, { _top: 22 });
    const titleLabel = text('Title', title, '花束订单', 32, 15, 346, 68, 43);
    const close = button('Close', 1, '×', 261, -388, 62, 62, false, 46); a.skin(child(close, 'Face'), 'round'); widget(close, 33, { _top: 32, _right: 17 });
    const content = p.node('Content', 1, -300, -290, 600, 680); widget(content, 45, { _left: 40, _right: 40, _top: 130, _bottom: 30 });
    p.u.comp(1, script('DialogSkinFrame'), { useAuthoredLayout: true, panelWidth: 680, maxPanelHeight: 1160, bodyHeight: 680, minimumBodyHeight: 240, contentPaddingTop: 130, contentPaddingBottom: 30, preserveAuthoredStyle: true, titleArea: ref(title), titleLabel: reference(titleLabel, 'cc.Label'), contentRoot: ref(content), closeRoot: ref(close), closeLabel: reference(child(close, 'Caption'), 'cc.Label'), showClose: true });
    save(a);
}
{
    const a = edit('GardenOrdersDialog'), { p, d, find, child, component, pose, label, picture, skin, resizeButton, widget } = a;
    const panel = find('ModalPanel'), shell = p.inline(panel, 'UnifiedDialogShell', 'UnifiedDialogShell');
    p.u.anchor(shell, .5, .5); d[shell]._lpos = vec();
    const content = child(shell, 'Content'), scroll = find('ModalScroll');
    // Retire the old nested shell and its mount overrides, preserving the existing order content/bindings.
    d[panel]._children = [ref(shell)]; d[scroll]._parent = ref(content); d[content]._children.push(ref(scroll));
    pose(scroll, 0, 0, 600, 680); widget(scroll, 45);
    const body = find('ModalContent'); pose(body, 0, 0, 600, 1388);
    const binding = component(1, script('GrowthDialogShell')); binding.shell = ref(shell); binding.bodyHeight = 680;
    const view = component(1, script('CampGardenOrdersView'));
    view.deliveries.forEach((r, i) => {
        const delivery = d[r.__id__].node.__id__, card = d[delivery]._parent.__id__;
        pose(card, 0, 45 + i * 222, 600, 208); skin(child(card, 'Card'), 'panel', true);
        picture('Bouquet', card, 'orders', 16, 35, 92, 104);
        const title = d[view.titles[i].__id__].node.__id__, needs = d[view.requirements[i].__id__].node.__id__;
        const rewards = d[view.rewards[i].__id__].node.__id__, hint = d[view.hints[i].__id__].node.__id__;
        pose(title, 116, 13, 464, 39); label(title, 32, 0);
        pose(needs, 116, 59, 464, 40); label(needs, 27, 0);
        pose(rewards, 116, 104, 464, 36); label(rewards, 25, 0);
        pose(hint, 18, 158, 370, 35); label(hint, 22, 0, muted);
        resizeButton(delivery, 400, 151, 180, 47, 26, true);
    });
    const intro = find('OrderIntroduction'); pose(intro, 0, 0, 600, 34); label(intro, 23, 1, muted);
    save(a);
}
write(marker, { shell: 'UnifiedDialogShell.prefab', migrated: ['GardenOrdersDialog.prefab'], layoutOwner: 'Native sprites, labels, buttons and Widget constraints. DialogSkinFrame changes only the configured adaptive body height.' });
console.log('Saved native ivory dialog shell and six garden order cards.');
