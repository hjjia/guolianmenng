import { Label, UITransform } from 'cc';
import { terrainDiorama } from '../GardenDecor';
import { containedPicture } from '../GameUI';
import { instantiateIceCover } from '../IceCoverView';
import type { BattleDialogContext } from './DialogContext';
import { mechanicPresentation } from '../mechanics/GardenMechanicPresentation';
import { hasForestEnclosure } from '../mechanics/forest/ForestEnclosurePresentation';
export class BridgeHelpDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(): void {
        if (this.host.busy || this.host.location !== 'game') return;
        const panel = this.host.openDialog('bridge', 650), ui = this.host.dialogs.content;
        const board = this.host.app.snapshot().activeRun!.board;
        const presentation = mechanicPresentation(board.mechanic?.kind);
        const forestBridge = this.host.theme.definition.id === 'pet' && board.bridge.cells.length > 0;
        const help = !forestBridge && presentation?.help(this.host.art, this.host.preferences.language, board);
        const crateMode = !help && !!board.crateObjective && board.bridge.cells.length === 0;
        const en = this.host.preferences.language === 'en';
        this.host.dialogs.title(panel, 'BridgeTitle', this.host.currentArt.presentation.device[this.host.preferences.language]);
        this.host.dialogs.dismiss(panel, () => this.host.closeDialog());
        if (this.host.preferences.language === 'en') {
            ui.text('Purpose', 'Connect pieces to collect energy'); ui.text('ExpandNote', 'Fill the meter to extend the path');
            ['3-5: +1', '6-9: +2', '10+: +3'].forEach((value, i) => ui.text(`Rule${i + 1}Text`, value));
        }
        ui.text('RoadGoal', board.bridgeRequired ? this.host.t('bridgeGoal') : '');
        if (forestBridge && board.bridge.energyMode === 'target-pieces') {
            ui.image('Device', this.host.art.bridge);
            ui.text('Purpose', en ? 'Clear the target animal to grow the bridge' : '消除左侧指定的目标动物\n生长桥同步生长');
            ui.text('ExpandNote', en ? 'Every target cleared adds one. Other colors add zero.' : '每消除1只目标动物增长1点\n其他颜色不增长');
            (en ? ['Target +1', '4: first plank', '12: full bridge'] : ['目标每只＋1', '每4点长一段', '12点接通全桥']).forEach((v,i)=>ui.text(`Rule${i+1}Text`,v));
            ui.text('RoadGoal', board.mechanic ? en ? 'Grow the bridge and rescue all friends' : '完成目标收集，桥长出来后继续清路救援' : en ? 'Collect all targets to grow the bridge' : '收集12只目标动物，长出完整生长桥');
        }
        if (forestBridge && hasForestEnclosure(board)) {
            ui.text('Purpose', en ? 'Grow the bridge; clear beside friends to cut vines' : '长连蓄能搭桥，伙伴旁消除解困');
            ui.text('ExpandNote', en ? 'Opening fences does not cut vines.\nLinks of 3–5 / 6–9 / 10+ give 1 / 2 / 3 energy.' : '拆掉出口围栏不会解除身上的围困\n3～5连+1，6～9连+2，10连+3');
            ui.text('RoadGoal', en ? 'Free the friends, grow the bridge and open a way home' : '伙伴解困、桥梁接通、回家道路清通后获救');
        }
        if (crateMode) {
            ui.image('Device', this.host.art.crateReinforced);
            this.host.dialogs.title(panel, 'BridgeTitle', en ? 'Clear crates' : '木箱清理');
            ui.text('Purpose', en ? 'Clear pieces beside a crate to damage it' : '消除木箱上下左右相邻的棋子');
            ui.text('ExpandNote', en ? 'Metal bands: 2 hits. Wood: 1 hit.' : '铁箍木箱两层，普通木箱一层');
            (en ? ['Adjacent', 'Specials', '1 layer / move'] : ['相邻消除', '特效命中', '每步一层'])
                .forEach((value, i) => ui.text(`Rule${i + 1}Text`, value));
            ui.text('RoadGoal', en ? 'Clear every crate to complete this goal' : '木箱挡住下落，清空全部木箱才算完成');
        }
        if (!help && board.iceObjective) {
            ui.image('Device', this.host.art.frost);
            this.host.dialogs.title(panel, 'BridgeTitle', en ? 'Break the ice' : '冰层清理');
            ui.text('Purpose', board.freezeIce ? en ? 'Clear beside ice, or use specials or a hammer' : '四邻消除、特效或锤子逐层破冰' : en ? 'Clear the fruit on an ice cell' : '消除冰格上的水果，或用特效命中');
            ui.text('ExpandNote', board.freezeIce ? en ? 'Frozen fruit cannot connect or fall until thawed' : '冰格水果不能连线或下落，破冰后恢复' : en ? 'Ice stays on its cell while fruit falls' : '水果可以连线与下落，冰层留在原格');
            (en ? [board.freezeIce ? 'Adjacent clears' : 'On-cell clear', 'Special hits', '1 layer / move'] : [board.freezeIce ? '四邻消除' : '本格消除', '特效命中', '每步一层']).forEach((v, i) => ui.text(`Rule${i + 1}Text`, v));
            ui.text('RoadGoal', en ? 'Remove all ice cells to finish this goal' : '清空全部冰格才算完成目标，重排不会破冰');
        }
        if (help) {
            ui.image('Device', help.device);
            this.host.dialogs.title(panel, 'BridgeTitle', help.title);
            ui.text('Purpose', help.purpose); ui.text('ExpandNote', help.note); ui.text('RoadGoal', help.goal);
            help.rules.forEach((value, i) => ui.text(`Rule${i + 1}Text`, value));
        }
        if (forestBridge ? board.bridge.energyMode === 'target-pieces' : board.mechanic?.kind === 'forest-rescue' || board.mechanic?.kind === 'ocean-delivery') {
            for (const [name, height, size, line] of [['Purpose', 64, 24, 30], ['ExpandNote', 48, 19, 24], ['RoadGoal', 48, 20, 24]] as const) {
                const node = ui.find(name); node.getComponent(UITransform)!.setContentSize(460, height);
                const label = node.getComponent(Label)!; label.fontSize = size; label.lineHeight = line; label.enableWrapText = true;
            }
        }
        for (const [name, opened] of [['Before', false], ['After', true]] as const) {
            const root = ui.find(name); root.children.forEach(child => child.active = false);
            if (help && presentation?.renderHelpExample) presentation.renderHelpExample(root, board, this.host.theme, this.host.art, this.host.preferences.language, opened);
            else if (help) containedPicture('MechanicExample', root, opened ? help.after : help.before, root.getComponent(UITransform)!.width * .68);
            else if (crateMode) containedPicture('CrateExample', root, opened ? this.host.art.crate : this.host.art.crateReinforced,
                root.getComponent(UITransform)!.width * .68);
            else if (board.iceObjective) {
                containedPicture('IceExampleFruit', root, this.host.theme.pieces.red.normal, root.getComponent(UITransform)!.width * .75);
                const ice=instantiateIceCover(this.host.art.iceCover,root,opened?1:2),box=root.getComponent(UITransform)!,base=ice.getComponent(UITransform)!;
                const scale=Math.min(box.width/base.width,box.height/base.height);
                ice.name='IceLayerExample';ice.setScale(ice.scale.x*scale,ice.scale.y*scale,ice.scale.z);
            }
            else terrainDiorama(root, board, this.host.currentArt, this.host.theme, 0, 0, root.getComponent(UITransform)!.width, opened);
        }
        ui.button('Dismiss', this.host.t('dismiss'), () => this.host.closeDialog(), 'CloseBridgeHelp');
    }
}
