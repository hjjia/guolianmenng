#!/usr/bin/env node
/** New body content mounted into the existing DialogShell; no frame artwork is duplicated. */
const fs = require('node:fs'), crypto = require('node:crypto');
const { UI, ref, script } = require('./lib/cocos-ui-authoring.cjs');
const { meta } = require('./lib/map-feature-authoring.cjs');
const file = 'assets/bundles/dialog-ui/dialogs/DialogContinue.prefab';
const data = JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/dialogs/DialogRestart.prefab'));
const loss = JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/dialogs/DialogLoss.prefab'));
const ui = new UI('DialogContinue', 720, 1280); ui.d = data;
data[0]._name = data[1]._name = 'DialogContinue';
const body = data.findIndex(o => o._name === 'BodyContent' && o.__type__ === 'cc.Node');
data[body]._children = [];
const content = data.find(o => o.__type__ === script('DialogContentView'));
for (const [key, value] of Object.entries(content)) if (Array.isArray(value)) content[key] = [];
content.state = 0;
const start = data.length;
const plate = 'assets/bundles/dialog-ui/common/button_secondary.webp';
const primary = 'assets/bundles/theme-fruit/ui/primary.webp';
const field = (parent, name, value, y, size = 26, height = 48, group = 'bodyLabels') => {
    const label = ui.label(name, parent, value, 510, height, 0, y, size, '#633C24');
    content[group].push(ref(label.c)); return label;
};
const section = (name, state, height, title) => {
    const node = ui.node(name, body, 600, height);
    data[node]._active = state === 0;
    content.sections.push(ref(node)); content.sectionStates.push(state); content.sectionSkinMasks.push(15);
    content.sectionHeights.push(height); content.sectionTitles.push(title); content.sectionKeys.push(name);
    content.sectionClosable.push(true); return node;
};
const button = (parent, name, caption, y, secondary = false) => {
    const node = ui.node(name, parent, 448, secondary ? 66 : 90, 0, y); ui.button(node);
    const face = ui.image(name + 'Face', node, secondary ? plate : primary, 448, secondary ? 66 : 90, 0, 0, '#FFFFFF', true);
    content[secondary ? 'secondaryButtons' : 'primaryButtons'].push(ref(face.c));
    const label = ui.label(name + 'Text', node, caption, 410, 64, 0, 0, secondary ? 28 : 33);
    content[secondary ? 'bodyLabels' : 'lightLabels'].push(ref(label.c));
};
const offer = section('ContinuationOffer', 0, 700, '一步之遥');
field(offer, 'Encouragement', '再多3步，继续完成剩余目标', 230, 30);
const bonus = ui.node('BonusCard', offer, 250, 150, 0, 116);
content.cardBackgrounds.push(ref(ui.image('BonusFace', bonus, plate, 250, 150, 0, 0, '#FFFFFF', true).c));
const value = ui.label('BonusValue', bonus, '+3', 160, 100, -22, 2, 80, '#B17420');
content.progressValueLabels = [ref(value.c)];
const unit = ui.label('BonusUnit', bonus, '步', 58, 54, 81, -14, 32, '#633C24'); content.bodyLabels.push(ref(unit.c));
field(offer, 'ContinuationNote', '棋盘与进度保留 · 本局仅限一次', 6, 24, 44, 'mutedLabels');
field(offer, 'RemainingHeading', '剩余目标', -52, 26);
const goals = ui.node('GoalsRow', offer, 540, 70, 0, -122);
for (const [i, name] of ['RedGoal', 'PurpleGoal', 'ThirdGoal'].entries()) {
    const node = ui.node(name, goals, 196, 64, [-110, 110, 170][i], 0);
    content.cardBackgrounds.push(ref(ui.image(name + 'Face', node, plate, 196, 64, 0, 0, '#FFFFFF', true).c));
    const icon = ui.image(name + 'Icon', node, plate, 52, 52, -54, 0);
    const original = loss.find(o => o.__type__ === 'cc.Node' && o._name === 'RedGoalIcon');
    data[icon.c]._spriteFrame = structuredClone(loss[original._components.find(r => loss[r.__id__].__type__ === 'cc.Sprite').__id__]._spriteFrame);
    const count = ui.label(name + 'Value', node, '8', 88, 55, 30, 0, 35, '#633C24'); content.bodyLabels.push(ref(count.c));
}
field(offer, 'AdHint', '完整观看视频，即可获得3步', -192, 23, 40, 'mutedLabels');
button(offer, 'WatchAd', '看广告赢步数', -266);
field(offer, 'AdStatus', '每局仅有一次续玩机会', -334, 20, 38, 'mutedLabels');
const confirm = section('AbandonConfirmation', 1, 640, '确定放弃吗？');
field(confirm, 'ConfirmHeading', '还可以再争取3步', 230, 32);
field(confirm, 'ConfirmReason', '完整观看广告，就能获得续玩步数。\n确定要放弃这次机会吗？', 125, 27, 100);
field(confirm, 'LifeWarning', '确认放弃后，本局消耗1格体力', 25, 24, 48, 'warningLabels');
button(confirm, 'KeepPlaying', '看广告赢步数', -94);
button(confirm, 'GiveUp', '确认放弃', -206, true);
field(confirm, 'ConfirmStatus', '', -278, 19, 40, 'mutedLabels');
// Give appended nodes their own prefab records; keep the source shell's nested-prefab overrides.
const end = data.length;
for (let i = start; i < end; i++) {
    const item = data[i], fileId = crypto.createHash('sha256').update('continue-dialog:' + i).digest('hex').slice(0, 22);
    if (item.__type__ === 'cc.Node') item._prefab = ref(ui.add({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId, instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }));
    else if (item.node) item.__prefab = ref(ui.add({ __type__: 'cc.CompPrefabInfo', fileId }));
}
// Remove the old restart body and remap only serialized object references.
const reachable = new Set();
function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (Number.isInteger(value.__id__)) { const id = value.__id__; if (!reachable.has(id)) { reachable.add(id); visit(data[id]); } }
    else for (const v of Object.values(value)) visit(v);
}
visit(ref(0));
const ids = [...reachable].sort((a, b) => a - b), mapping = new Map(ids.map((id, i) => [id, i]));
const remap = value => {
    if (!value || typeof value !== 'object') return value;
    if (Number.isInteger(value.__id__)) return ref(mapping.get(value.__id__));
    if (Array.isArray(value)) return value.map(remap);
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, remap(v)]));
};
fs.writeFileSync(file, JSON.stringify(ids.map(id => remap(data[id])), null, 2) + '\n');
meta(file, 'prefab', { userData: { syncNodeName: 'DialogContinue' } });
meta('assets/scripts/ui/gameplay/dialogs/ContinuationDialog.ts', 'typescript');
const legacyAd = loss.find(o => o.__type__ === 'cc.Node' && o._name === 'WatchAd');
if (legacyAd) legacyAd._active = false;
// Restore the pre-advertising failure layout; continuation now has its own dialog.
for (const [name, y] of Object.entries({ Retry: -254, LossNote: 65, RetainedNote: 20, LossDivider: -18,
    RemainingTitle: -64, RemainingLeafLeft: -64, RemainingLeafRight: -64, GoalsRow: -145, Settings: -352, ReturnMap: -352 })) {
    loss.find(o => o.__type__ === 'cc.Node' && o._name === name)._lpos.y = y;
}
loss.find(o => o.__type__ === 'cc.Node' && o._name === 'RetainedNote')._active = false;
fs.writeFileSync('assets/bundles/dialog-ui/dialogs/DialogLoss.prefab', JSON.stringify(loss, null, 2) + '\n');
console.log('Continuation offer and abandonment confirmation authored using the shared DialogShell');
