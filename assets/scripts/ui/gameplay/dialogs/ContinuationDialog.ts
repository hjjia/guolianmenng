import { gameTransaction } from '../../../gameplay/application/GameTransactions';
import type { BattleDialogContext } from './DialogContext';
import { STAMINA } from '../../../gameplay/application/Stamina';
import { AdSceneOffer } from '../../../gameplay/application/AdSceneAnalytics';
import { trackAdSceneExposure } from '../AdSceneExposure';
import { platformAds } from '../PlatformAds';

/** A continuation offer and an explicit abandonment decision share the existing themed shell. */
export class ContinuationDialog {
    constructor(private readonly host: BattleDialogContext) { }
    private trackOffer(buttonName:string,earned:boolean):void {
        if(earned)return;
        const version=this.host.modalVersion,button=this.host.dialogs.actionNode(buttonName),offer=new AdSceneOffer('continue','Battle');
        void platformAds().then(service=>{
            if(this.host.alive&&this.host.modalVersion===version)
                trackAdSceneExposure(button,service,offer,service.available('continue'));
        }).catch(()=>{});
    }
    show(notice = '', earned = false): void {
        if (!this.host.app.canContinueWithAd()) { this.host.showResult(); return; }
        const panel = this.host.openDialog('continue', 700, 'continue'), ui = this.host.dialogs.content;
        this.host.dialogs.title(panel, 'ContinueTitle', '一步之遥');
        ui.text('BonusValue', `+${STAMINA.continueSteps}`);
        ui.text('AdHint', earned ? '已完整观看，无需再次播放' : `完整观看视频，即可获得${STAMINA.continueSteps}步`);
        ui.goals(this.host.app.snapshot().activeRun!.board, this.host.theme, this.host.art);
        this.host.dialogs.dismiss(panel, () => { if (!this.host.busy) this.host.showContinuationConfirmation(); });
        ui.button('WatchAd', earned ? '领取步数继续' : '看广告赢步数', () => { void this.host.watchRewardedAd('continue'); });
        ui.text('AdStatus', earned ? '步数尚未保存，点击即可重试领取' : notice || '每局仅有一次续玩机会');
        this.trackOffer('WatchAd',earned);
    }
    confirm(cancelled = false, earned = false): void {
        if (!this.host.app.canContinueWithAd()) { this.host.showResult(); return; }
        const panel = this.host.openDialog('abandon', 640, 'abandon'), ui = this.host.dialogs.content;
        this.host.dialogs.title(panel, 'AbandonTitle', '确定放弃吗？');
        ui.text('ConfirmReason', earned ? '续玩步数已获得，等待保存。\n确定放弃领取并结束本局吗？'
            : cancelled ? '广告尚未看完，本次没有增加步数。\n完整观看后才能获得续玩步数。' : '完整观看广告，就能获得续玩步数。\n确定要放弃这次机会吗？');
        const run = this.host.app.snapshot().activeRun!;
        ui.text('LifeWarning', run.context.life?.protected ? '新手保护，本局放弃也不扣体力'
            : run.lifeDebit === 1 ? '本局已扣1格，放弃不会重复扣除' : '确认放弃后，本局消耗1格体力');
        const abandon = async (): Promise<void> => {
            if (this.host.busy) return;
            try { await gameTransaction(this.host.app, () => this.host.app.finalizeLoss()); this.host.refreshView(); this.host.showResult(); }
            catch { ui.text('ConfirmStatus', '未能保存，请重试；体力未重复扣除'); }
        };
        this.host.dialogs.dismiss(panel, abandon);
        ui.button('KeepPlaying', earned ? '领取步数继续' : '看广告赢步数', () => { void this.host.watchRewardedAd('continue'); });
        ui.button('GiveUp', '确认放弃', abandon);
        this.trackOffer('KeepPlaying',earned);
    }
}
