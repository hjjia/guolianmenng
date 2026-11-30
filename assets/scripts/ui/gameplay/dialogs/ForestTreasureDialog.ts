import { UITransform } from 'cc';
import { forestTreasureContents } from '../../../gameplay/application/ForestEconomy';
import { button, containedPicture, scorePlate, text } from '../GameUI';
import type { BattleDialogContext } from './DialogContext';
import { REGIONAL_MATERIALS } from '../../../gameplay/application/GrowthCatalog';
import { growthSprite } from '../GrowthAssets';

/** The opening notice reads an already-saved receipt; closing it never pays a reward. */
export class ForestTreasureDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(): boolean {
        const run = this.host.app.snapshot().activeRun!, loot = forestTreasureContents(run);
        if (!loot) return false;
        const en = this.host.preferences.language === 'en', panel = this.host.openDialog('treasure', 560);
        const version = this.host.modalVersion;
        let closed = false;
        const resume = (): void => {
            if (closed || !this.host.alive || this.host.modalVersion !== version || this.host.app.snapshot().activeRun?.context.runId !== run.context.runId) return;
            closed = true;
            this.host.closeDialog();
            if (this.host.app.settlement()) this.host.showResult();
        };
        this.host.dialogs.title(panel, 'TreasureTitle', en ? 'Chest opened' : '宝箱开启');
        this.host.dialogs.dismiss(panel, resume);
        containedPicture('OpenedTreasure', panel, this.host.art.forestTreasureOpen!, 130, 130, 0, 100);
        const row = scorePlate('TreasureContents', panel, 444, 96, 0, -22);
        const icon=containedPicture('TreasureRewardIcon', row, this.host.art.forestEmblem!, 74, 74, -148, 0);
        const material=run.context.growthRun?.regional?REGIONAL_MATERIALS.find(m=>m.id===run.context.growthRun!.material):undefined;
        if(material)void growthSprite(material.art).then(frame=>{if(this.host.alive&&this.host.modalVersion===version)icon.spriteFrame=frame;}).catch(e=>console.warn('[TreasureMaterial]',e));
        text('TreasureRewardName', row, material?material.name:en ? 'Forest Emblem' : '森灵徽记', 26, 18, 28, 300, '#376B45');
        text('TreasureRewardAmount', row, loot.amount ? `×${loot.amount}` : en ? 'Display only' : '本局仅展示', 26, -19, 27, 300, '#694124');
        const note = loot.status === 'awarded' ? material?'已计入本局'+material.name+'奖励':en ? 'Included in this victory’s emblem reward' : '已计入本局森灵徽记奖励'
            : loot.status === 'claimed' ? en ? 'Already claimed for this level.\nReplays do not award it again.' : '本关宝箱奖励已领取\n重玩不重复发放'
            : loot.status === 'unavailable' ? en ? 'This run does not grant chest rewards.' : '当前对局不发放宝箱物资'
            : en ? 'Win to receive this bonus emblem.\nEach level’s chest pays once.' : '通关后额外获得\n每关宝箱只领取一次';
        const label = text('TreasureRewardNote', panel, note, 0, -110, 22, 470, '#694124');
        label.lineHeight = 30;
        label.node.getComponent(UITransform)!.setContentSize(470, 66);
        button('TreasureContinue', panel, this.host.app.settlement() ? en ? 'View results' : '查看结算' : en ? 'Continue' : '继续游戏',
            0, -207, 430, 84, resume, { primary: true });
        return true;
    }
}
