import { Graphics, Node, Sprite, UIOpacity, UITransform } from 'cc';
import type { ForestRescueState } from '../../../../gameplay/mechanics/forest/ForestRescueTypes';
import type { GameplayUIArt, GameplayTheme } from '../../GameplayAssets';
import type { GameLanguage } from '../../GameText';
import { color, containedPicture, text, uiNode, roundRect } from '../../GameUI';
import { isEditorUI } from '../../EditorUI';

/** Keep original device colors; brightness follows saved progress, and hit animations own motion. */
function showCharge(node: Node, progress: number): void {
    if(isEditorUI(node))return;
    const box = node.getComponent(UITransform)!;
    const plan = containedPicture(node.name + 'Plan', node.parent!, node.getComponent(Sprite)!.spriteFrame!,
        box.width, box.height, node.position.x, node.position.y);
    plan.grayscale = true;
    plan.node.addComponent(UIOpacity).opacity = 200;
    plan.node.setSiblingIndex(node.getSiblingIndex());
    node.addComponent(UIOpacity).opacity = Math.round(115 + 140 * Math.max(0, Math.min(1, progress)));
}

/** Explicit single-line boxes keep all forest instructions above the illustrated lower rim. */
export function forestHeaderText(root: Node, name: string, value: string, y: number, size: number, height: number) {
    const label = text(name, root, value, 0, y, size, 218, '#694124');
    if(!isEditorUI(label.node)){label.lineHeight = size + 4;label.node.getComponent(UITransform)!.setContentSize(218, height);}
    return label;
}

export function forestDeviceCopy(s: ForestRescueState, art: GameplayUIArt, language: GameLanguage) {
    const v = s.devices!, p = s.deviceProgress!, en = language === 'en';
    const leftGate = v.gates && Number(v.gates.doors[0].split('c')[1]) > Number(v.gates.doors[1].split('c')[1]) ? 1 : 0;
    const gateProgress = p.gate === leftGate ? en ? 'Left open · Right closed' : '左门开 · 右门关' : en ? 'Left closed · Right open' : '左门关 · 右门开';
    if (v.mushroom) return { title: en ? 'Mushroom hop' : '蘑菇弹跳', icon: art.forestMushroom!,
        compact: p.charge < v.mushroom.required ? `${en ? 'Mushroom' : '蘑菇蓄力'} ${p.charge}/${v.mushroom.required}` : '',
        purpose: en ? 'Match beside the mushroom to charge it' : '在蘑菇旁连线消除，为弹跳蓄力',
        note: en ? 'One charge per adjacent connection.\nWater marks a gap; charge fully to hop.' : '每次相邻连线蓄力一次\n水洼是断路，蓄满后伙伴可跳过去',
        goal: en ? 'Clear the rest of the trail and bring friends home' : '蘑菇无需合成；清通两端道路，伙伴自动跳跃回家',
        rules: en ? ['Match beside', 'Charge spring', 'Hop across'] : ['相邻连线', '蓄满弹簧', '跳过断路'],
        progress: p.charge === v.mushroom.required ? en ? 'Ready to hop' : '弹簧已蓄满' : `${p.charge} / ${v.mushroom.required} ${en ? 'charges' : '次蓄力'}` };
    if (v.gates) return { title: en ? 'Twin gates' : '双门机关', icon: art.forestSwitch!,
        compact: gateProgress,
        purpose: en ? 'Clear the leaf button tile to switch the two gates' : '消除叶子按钮格上的动物，两扇门交换开闭',
        note: en ? 'Rescue one side, switch, then rescue the other' : '先救一边，再切换另一边；已救伙伴不会回退',
        goal: en ? 'Clear both routes and rescue every friend' : '木门关闭时不能走；亮着的空门才可以通行',
        rules: en ? ['Rescue one side', 'Clear button', 'Rescue the other'] : ['先救一边', '消除按钮格', '再救另一边'],
        progress: gateProgress };
    if (v.log) return { title: en ? 'Rolling log bridge' : '滚木搭桥', icon: art.forestLog!,
        compact: p.logFallen ? '' : `${en ? 'Log supports' : '滚木支撑'} ${p.supports.length}/3`,
        purpose: en ? 'Clear all three marked log supports' : '消除圆木旁带木支撑的三个格子',
        note: en ? 'Remove all three supports.\nThe log fills the water gap as a bridge.' : '每清掉一处支撑就少一根\n全清后圆木滚入水洼，搭成通路',
        goal: en ? 'Cross the log and clear the remaining rescue route' : '圆木搭桥后继续清路，接伙伴回营地',
        rules: en ? ['Clear supports', 'Log rolls down', 'Path connected'] : ['清除支撑', '圆木滚入断口', '接通小径'],
        progress: p.logFallen ? en ? 'Log bridge ready' : '圆木桥已搭好' : `${p.supports.length} / 3 ${en ? 'supports cleared' : '处支撑已清'}` };
    if (!v.treasure?.mode) return { title: en ? 'Treasure detour' : '支路藏礼', icon: art.forestTreasure!,
        compact: p.treasureFound ? '' : en ? 'Optional chest' : '可选宝箱',
        purpose: en ? 'Open the detour to the chest' : '清开宝箱岔路，接通营地即可开箱',
        note: en ? 'Find treasure before rescuing the final friend' : '本局沿用旧规则：先取宝，再救回最后一位伙伴',
        goal: en ? 'Win to keep the treasure reward' : '通关后带走额外物资，每关宝箱只奖励一次',
        rules: en ? ['Clear detour','Reach chest','Win to keep'] : ['清理岔路','接通宝箱','通关带走'], progress: p.treasureFound ? en ? 'Found: Forest Emblem' : '箱中：森灵徽记' : en ? 'Optional chest' : '可选支路宝箱' };
    return { title: en ? 'Treasure detour' : '支路藏礼', icon: art.forestTreasure!,
        compact: p.treasureFound ? '' : `${en ? 'Chest' : '宝箱'} ${p.treasureHits || 0}/2`,
        purpose: en ? 'Match beside the chest twice to unlock it' : '宝箱上下左右相邻连线消除两次开箱',
        note: en ? 'Keep exploring after rescue, or tap Finish' : '救援后仍可寻宝，也可点完成本关；步数用完自动结算',
        goal: en ? 'One bonus emblem per chest, paid once on victory' : '通关后宝箱额外给1枚徽记，每关只能领取一次',
        rules: en ? ['Match beside', 'Unlock twice', 'Win to keep'] : ['相邻连线', '两次开箱', '通关带走'],
        progress: p.treasureFound ? en ? 'Found: Forest Emblem' : '箱中：森灵徽记' : en ? `${p.treasureHits || 0}/2 unlocks` : `开箱进度 ${p.treasureHits || 0}/2` };
}
export function renderForestDevice(root: Node, s: ForestRescueState, id: string, art: GameplayUIArt): boolean {
    const v = s.devices, p = s.deviceProgress; if (!v || !p) return false;
    const ground = () => containedPicture('DeviceGround', root, art.forestDeviceGround!, 100);
    if (id === v.mushroom?.id) {
        // The native terrain underneath already carries the dirt road to the creek bank.
        showCharge(containedPicture('Mushroom', root, art.forestMushroom!, 90).node, p.charge / v.mushroom.required);
        return true;
    }
    if (id.startsWith('gate.') && v.gates) {
        const open = Number(id.slice(5)) === p.gate;
        ground();
        containedPicture('Gate', root, open ? art.forestGateOpen! : art.forestGateClosed!, 90);
        return true;
    }
    if (id === v.log?.id) { if (!p.logFallen) { ground(); containedPicture('RoundLog', root, art.forestLog!, v.log.span === 3 ? 286 : 100, 95); } return true; }
    if (id === v.treasure?.id) {
        ground();
        const chest = containedPicture('TreasureChest', root, p.treasureFound ? art.forestTreasureOpen! : art.forestTreasure!, 90);
        showCharge(chest.node, p.treasureFound ? 1 : (p.treasureHits || 0) / 2);
        if (p.treasureFound) containedPicture('ChestReward', root, art.forestEmblem!, 36, 36, 0, 8);
        return true;
    }
    return false;
}
export function renderForestDeviceHeader(root: Node, s: ForestRescueState, art: GameplayUIArt, language: GameLanguage): void {
    const copy = forestDeviceCopy(s, art, language);
    forestHeaderText(root, 'DeviceTitle', copy.title, 70, 22, 30);
    if (s.devices?.gates) {
        const order = [0, 1].sort((a, b) => Number(s.devices!.gates!.doors[a].split('c')[1]) - Number(s.devices!.gates!.doors[b].split('c')[1]));
        for (const [position, index] of order.entries()) containedPicture('Gate_' + index, root, s.deviceProgress!.gate === index ? art.forestGateOpen! : art.forestGateClosed!, 52, 44, (position - .5) * 112, 30);
    } else {
        const p = s.deviceProgress!, v = s.devices!;
        const icon = containedPicture('DeviceIcon', root, v.treasure && p.treasureFound ? art.forestTreasureOpen! : copy.icon, 62, 44, 0, 30);
        if (v.mushroom || v.treasure) showCharge(icon.node, v.mushroom ? p.charge / v.mushroom.required : p.treasureFound ? 1 : (p.treasureHits || 0) / 2);
    }
    if (s.devices?.mushroom || s.devices?.log) {
        const max=s.devices.mushroom?.required || 3, value=s.devices.mushroom?s.deviceProgress!.charge:s.deviceProgress!.supports.length;
        const meter=uiNode('DeviceMeter',root,190,12,0,2);
        if(isEditorUI(meter))meter.children.forEach((segment,i)=>{segment.active=i<max;segment.getChildByName('Fill')!.active=i<value;});
        else for(let i=0;i<max;i++) { const segment=uiNode('Segment_'+i,meter,176/max-5,10,(i-(max-1)/2)*180/max,0);roundRect(segment,176/max-5,10,i<value?'#F2B936':'#315E5A',5,255,'#A77B31'); }
    }
    if (s.devices?.gates) containedPicture('ButtonMeaning',root,art.forestSwitch!,40,40,0,30);
    forestHeaderText(root, 'DeviceProgress', copy.progress, -18, 18, 24).color = color('#376B45');
    const en = language === 'en';
    const hint = !s.devices?.mushroom && !s.devices?.gates && !s.devices?.log && s.deviceProgress?.treasureFound ? en ? 'Win to keep · Once per level' : '通关结算，每关只领取一次'
        : s.devices?.gates ? en ? 'Match animals on the leaf switch' : '消除叶子底座上的动物切门'
        : s.devices?.mushroom ? en ? 'Match beside, charge, hop the gap' : '相邻消除蓄力，蓄满后跨水洼'
        : s.devices?.log ? en ? 'Clear all three wooden supports' : '清掉三处木支撑格'
        : s.devices?.treasure?.mode === 'adjacent' ? en ? 'Two matches beside open the chest' : '相邻连线消除两次开箱'
        : en ? 'Clear the detour to the chest' : '清开岔路，接通宝箱';
    forestHeaderText(root, 'DeviceTap', hint, -42, 14, 20);
}
export function renderForestDeviceExample(root: Node, s: ForestRescueState, theme: GameplayTheme, art: GameplayUIArt, language: GameLanguage, completed: boolean): void {
    const box = root.getComponent(UITransform)!, sample = uiNode('ForestDeviceExample', root, 250, 160);
    const scale = Math.min(box.width / 250, box.height / 160); sample.setScale(scale, scale, 1);
    const v = s.devices!, en = language === 'en'; let caption = '';
    if (v.gates) {
        for (let i = 0; i < 2; i++) containedPicture('Gate_' + i, sample, i === (completed ? 1 : 0) ? art.forestGateOpen! : art.forestGateClosed!, 79, 79, (i - .5) * 115, 18);
        containedPicture('Button', sample, art.forestSwitch!, 43, 43, 0, -25); caption = en ? completed ? 'Other gate opens' : 'Clear the leaf button tile' : completed ? '另一扇门打开' : '消除叶子按钮格';
    } else if (v.log) {
        containedPicture('Log', sample, art.forestLog!, 105, 80, 0, completed ? 0 : 40);
        if (!completed) for (let i = 0; i < 3; i++) containedPicture('SupportAnimal_' + i, sample, theme.pieces.red.normal, 55, 55, (i - 1) * 59, -28);
        else containedPicture('Friend', sample, theme.pieces.red.normal, 55, 55, 0, 42);
        caption = en ? completed ? 'A new bridge' : 'Clear three support tiles' : completed ? '圆木滚入断口，通路接好' : '清掉三个支撑格';
    } else if (v.mushroom) {
        containedPicture('Mushroom', sample, art.forestMushroom!, 83, 83, -64, 0);
        containedPicture('Friend', sample, theme.pieces.red.normal, 65, 65, completed ? 63 : -64, completed ? 20 : 48);
        containedPicture('Camp', sample, art.forestCamp!, 65, 65, 82, -14);
        const arrow = uiNode('HopArrow', sample, 70, 55, 8, 34).addComponent(Graphics);
        arrow.strokeColor = color('#C28A20'); arrow.lineWidth = 4; arrow.moveTo(-22, -6); arrow.quadraticCurveTo(0, 26, 24, 1); arrow.lineTo(12, 4); arrow.moveTo(24, 1); arrow.lineTo(22, 14); arrow.stroke(); caption = en ? completed ? 'Hop over the gap' : 'Match beside to charge' : completed ? '蓄满后，伙伴跳过断路' : '相邻连线，给蘑菇蓄力';
    } else {
        containedPicture('Chest', sample, completed ? art.forestTreasureOpen! : art.forestTreasure!, 96, 96, 0, 12);
        if (completed) containedPicture('Reward', sample, art.forestEmblem!, 48, 48, 59, 39);
        else for (const x of [-82, 82]) containedPicture('BesideAnimal' + x, sample, theme.pieces.red.normal, 58, 58, x, -10);
        caption = s.devices?.treasure?.mode ? en ? completed ? 'Chest unlocked: win to keep' : 'Two matches beside unlock it' : completed ? '开箱成功，通关带走' : '相邻消除两次，打开宝箱' : en ? completed ? 'Win to keep the treasure' : 'Clear the detour' : completed ? '找到宝箱，通关带走' : '清开岔路，顺路取宝';
    }
    text('ExampleCaption', sample, caption, 0, -66, 22, 250, '#694124');
}
