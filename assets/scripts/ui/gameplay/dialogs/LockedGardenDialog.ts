import { gameTransaction } from '../../../gameplay/application/GameTransactions';
import { localLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import { gardenWorld, gardenDistrict, GARDEN_WORLDS, gardenIsOpen, journeyExperience } from '../../../gameplay/levels/WorldCatalog';
import type { CommonDialogContext } from './DialogContext';
import { worldExperienceStatus } from '../../../gameplay/application/WorldExperience';
import type { ExperienceWorld } from '../../../gameplay/application/WorldExperience';
import { enterWorldExperience } from '../WorldExperienceEntry';
export class LockedGardenDialog {
    private enteringExperience=false;
    constructor(private readonly host: CommonDialogContext) { }
    show(id: string): void {
        const profile = this.host.app.snapshot(), world = GARDEN_WORLDS.find(item => item.id === id);
        const target = localLevel(id), district = world ? null : gardenDistrict(target?.chapterId || id);
        if (!world && !district) { this.host.message(this.host.t('lockedGarden')); return; }
        const panel = this.host.openDialog('locked', 470), ui = this.host.dialogs.content;
        this.host.dialogs.title(panel, 'LockedTitle', this.host.t('lockedTitle'));
        this.host.dialogs.dismiss(panel, () => this.host.closeDialog());
        const previous = target?.prerequisiteLevelId ? localLevel(target.prerequisiteLevelId) : undefined;
        const needsPrevious = previous && !profile.levels[previous.id]?.clears && gardenIsOpen(district!, profile);
        const region = world || gardenWorld(district!.worldId);
        const required = region.unlockLevel, current = journeyExperience(profile.character.experience).level;
        const en=this.host.preferences.language==='en';
        ui.text('Condition',needsPrevious ? (en?`Complete level ${previous.stage} first`:`先通关第 ${previous.stage} 关`)
            : en?`Explorer level ${required}: unlock for free`:`探险等级达到 ${required} 级免费开放`);
        ui.text('ProgressCaption',needsPrevious?(en?'Completed':'当前已完成'):(en?'Explorer level':'当前探险等级'));
        ui.text('ProgressValue',needsPrevious?'0/1':`Lv.${current} / ${required}`);
        const theme = region.themeId;
        ui.visible('FruitEntrance', theme === 'fruit');
        ui.visible('ForestEntrance', theme === 'pet');
        ui.visible('OceanEntrance', theme === 'ocean');
        ui.button('Dismiss', this.host.t('dismiss'), () => this.host.closeDialog(), 'CloseLockedGarden');
        const experience=worldExperienceStatus(profile,region.id),version=this.host.modalVersion;
        ui.visible('ExperienceActions',experience.available&&!needsPrevious);
        ui.visible('Dismiss',!experience.available||!!needsPrevious);
        ui.button('DismissExperience',this.host.t('dismiss'),()=>this.host.closeDialog(),'CloseExperienceOffer');
        ui.button('WorldExperience',en?'Try for free':'免费体验一关',()=>{
            if(this.enteringExperience||!this.host.alive||this.host.modalVersion!==version)return;
            this.enteringExperience=true;ui.text('UnlockNote',en?'Preparing your visit…':'正在准备体验…');
            void enterWorldExperience(region.id as ExperienceWorld,this.host.preferences,
                ()=>this.host.alive&&this.host.modalVersion===version).catch(error=>{
                if(this.host.alive&&this.host.modalVersion===version)ui.text('UnlockNote',en?'Please retry your visit':'体验暂未打开，请重试');
                console.warn('[WorldExperienceEntry]',error);
            }).finally(()=>{this.enteringExperience=false;});
        },'StartWorldExperience');
        const purchasable = !needsPrevious && region.unlockCoins > 0;
        ui.visible('UnlockActions', purchasable);
        if (!purchasable) return;
        let quote = this.host.app.worldUnlockStatus(region.id).quote;
        const render = (note?: string): void => {
            const status = this.host.app.worldUnlockStatus(region.id);
            quote = status.quote;
            ui.prepare({ alternate: !status.canPurchase });
            ui.text('KeyPrice', en ? `Key price: ${status.coins} coins` : `钥匙价格：${status.coins} 金币`);
            ui.text('CoinBalance', en ? `Your coins: ${status.balance}` : `当前金币：${status.balance}`);
            ui.text('ProgressValue', `Lv.${status.currentLevel} / ${status.unlockLevel}`);
            ui.text('UnlockNote', note || (status.canPurchase
                ? en ? 'Buy once to open this world permanently' : '购买后立即永久开放'
                : en ? `${status.missingCoins} more coins needed, or reach Lv.${status.unlockLevel}` : `还差 ${status.missingCoins} 金币，或达到 ${status.unlockLevel} 级免费开放`));
        };
        ui.button('PurchaseKey', en ? 'Buy key & unlock' : '购买钥匙并解锁', async () => {
            if (!this.host.alive || this.host.busy || this.host.modalVersion !== version) return;
            try {
                const purchased = await gameTransaction(this.host.app, () => this.host.app.purchaseWorldUnlock(quote));
                if (purchased || this.host.app.worldUnlockStatus(region.id).open) {
                    this.host.closeDialog(); this.host.refreshView();
                    this.host.message(en ? `${region.name.en} is now open` : `${region.name.zh}已永久开放`);
                } else render();
            } catch {
                ui.text('UnlockNote', en ? 'Save failed. Your coins are unchanged. Please retry.' : '保存失败，金币未扣除，请重试');
            }
        }, 'PurchaseWorldKey');
        render();
    }
}
