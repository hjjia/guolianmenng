import { gameTransaction } from '../../../gameplay/application/GameTransactions';
import { Button, instantiate, Layout, Node, Prefab, Widget } from 'cc';
import { GrowthBindings } from '../GrowthBindings';
import { growthPrefab } from '../GrowthAssets';
import type { CoinLifeQuote } from '../../../gameplay/application/GrowthEconomy';
import type { GrowthWorld } from '../../../gameplay/application/GrowthCatalog';
import { STAMINA } from '../../../gameplay/application/Stamina';
import type { RewardedAdService } from '../../../gameplay/application/RewardedAds';
import { adventureAssets } from '../SceneNavigation';
import { platformAds, adNotice } from '../PlatformAds';
import { AdSceneOffer } from '../../../gameplay/application/AdSceneAnalytics';
import { trackAdSceneExposure } from '../AdSceneExposure';
import { button } from '../GameUI';
import type { CommonDialogContext } from './DialogContext';

export interface StaminaDialogActions { back?: () => void; continueGame?: () => void; }

/** One offer owns its ad request, reward receipt and original level action. */
class StaminaDialog {
    private version = -1;
    private watching = false;
    private coinQuote:CoinLifeQuote|null=null;
    private controls:Node|null=null;
    private offer:AdSceneOffer|null=null;
    private readonly bindings=new GrowthBindings(new Map());
    constructor(private readonly host: CommonDialogContext, private readonly actions: StaminaDialogActions,
        private readonly service: RewardedAdService | null,private readonly offerAtAnyLife=false,private readonly controlsPrefab:Prefab|null=null) { }
    private current(): boolean {
        return this.host.alive && !this.host.busy && this.host.modalVersion === this.version && this.host.dialogs.kind === 'stamina';
    }
    private back = (): void => {
        if (this.current() && !this.watching) (this.actions.back || (() => this.host.closeDialog()))();
    };
    private resume = (): void => {
        if (!this.current() || this.watching) return;
        this.host.closeDialog();
        this.actions.continueGame?.();
    };
    private open(ready: boolean): Node {
        const panel = this.host.openDialog('stamina', ready ? 360 : 640, ready ? 'stamina-restored' : 'stamina-empty');
        this.version = this.host.modalVersion;
        const frame = this.host.dialogs.current?.frame;
        if (frame) { frame.showClose = true; frame.rebuild(); this.host.dialogs.layout(); }
        this.host.dialogs.dismiss(panel, this.back);
        return panel;
    }
    showOffer(notice = ''): void {
        const s = this.host.app.staminaStatus(), earned = !!this.service?.hasEarnedReward('stamina', this.host.app);
        if (s.lives > 0 && !earned&&!this.offerAtAnyLife) { this.showReady(); return; }
        const panel = this.open(false), ui = this.host.dialogs.current;
        const growth=this.host.app.growthStatus(this.host.level.worldId as GrowthWorld),quote:CoinLifeQuote={day:growth.day,sequence:growth.sequence,price:growth.coinStamina.price,lives:s.lives},coinFirst=s.adRemaining<=2;
        if(this.coinQuote&&JSON.stringify(this.coinQuote)!==JSON.stringify(quote))this.coinQuote=null;
        const available = s.lives<s.maximum&&(earned || s.enabled && s.adRemaining > 0 && !!this.service?.available('stamina'));
        const caption = this.host.t(earned ? 'staminaAdRetry' : !s.adRemaining ? 'staminaAdLimit' : available ? 'staminaWatchAd' : 'staminaAdUnavailable');
        const note = notice || (this.coinQuote?`确认花费${quote.price}金币恢复1格？\n金币${this.host.app.snapshot().wallet.coins} → ${Math.max(0,this.host.app.snapshot().wallet.coins-quote.price)}`:this.host.t('staminaAdOffer', { lives: s.lives, maximum: s.maximum, remaining: s.adRemaining }));
        this.host.dialogs.title(panel, 'StaminaEmptyTitle', this.offerAtAnyLife?'体力恢复':this.host.t('staminaEmptyTitle'));
        const token=this.version,coins=this.host.app.snapshot().wallet.coins,canBuy=s.enabled&&s.lives<s.maximum&&growth.coinStamina.remaining>0&&coins>=quote.price;
        const coinCaption=!growth.coinStamina.remaining?'今日金币补充次数已用完':this.coinQuote?`确认花费${quote.price}金币`:`${quote.price}金币恢复1格`;
        const buyCoin=async ()=>{
            if(this.host.modalVersion!==token||!this.current()||this.watching)return;
            if(!this.coinQuote){this.coinQuote=quote;this.showOffer();return;}
            try{if(!await gameTransaction(this.host.app, () => this.host.app.buyCoinLife(this.coinQuote!))){this.coinQuote=null;this.showOffer('状态已更新，请重新确认。');return;}this.coinQuote=null;this.host.refreshView();this.showReady();}
            catch{this.coinQuote=null;this.showOffer('补充未保存，金币保持原样，请重试。');}
        };
        if(this.controlsPrefab){
            if(ui){ui.visible('SwitchSymbol',false);for(const name of ['SwitchNote','Enter','Cancel']){const old=ui.find(name);old.active=false;old.name='Legacy'+name;}}
            const controls=instantiate(this.controlsPrefab);this.controls=controls;controls.parent=ui?.section||panel;
            const widget=controls.getComponent(Widget)!;widget.target=panel;if(widget.enabled)widget.updateAlignment();
            this.bindings.text(controls,'SwitchNote',note);
            if(ui){ui.button('Enter',caption,()=>{void this.watch();},'StaminaWatchAd');ui.button('Cancel',this.host.t('returnLevelMap'),this.back,'StaminaReturnMap');ui.button('StaminaCoinRecovery',coinCaption,buyCoin);}
            else{this.bindings.button(controls,'Enter',caption,()=>{void this.watch();},available,'StaminaWatchAd');this.bindings.button(controls,'Cancel',this.host.t('returnLevelMap'),this.back,true,'StaminaReturnMap');this.bindings.button(controls,'StaminaCoinRecovery',coinCaption,buyCoin,canBuy);}
            const video=this.bindings.optional(controls,'Enter')||this.bindings.find(controls,'StaminaWatchAd'),coin=this.bindings.find(controls,'StaminaCoinRecovery');
            this.bindings.enabled(video,available);this.bindings.enabled(coin,canBuy);coin.setSiblingIndex(coinFirst?0:1);
            controls.getComponentsInChildren(Layout).forEach(layout=>{if(layout.enabled)layout.updateLayout();});controls.getComponentsInChildren(Widget).forEach(w=>{if(w.enabled)w.updateAlignment();});
        }else if(ui){
            // Retain the pre-existing resource-failure video/return controls if the new asset cannot load.
            ui.visible('SwitchSymbol',false);ui.text('SwitchNote',note);ui.button('Enter',caption,()=>{void this.watch();},'StaminaWatchAd');ui.find('Enter').getComponent(Button)!.interactable=available;ui.button('Cancel',this.host.t('returnLevelMap'),this.back,'StaminaReturnMap');
        }else{
            this.host.dialogs.paragraph(panel,'StaminaOfferNote',note,80,23,130);
            button('StaminaWatchAd',panel,caption,0,-45,468,92,()=>{void this.watch();},{primary:true,enabled:available});
            button('StaminaReturnMap',panel,this.host.t('returnLevelMap'),0,-265,360,80,this.back);
        }
        this.offer ||= new AdSceneOffer('stamina', panel.scene?.name || '');
        const watch = this.controls && this.bindings.optional(this.controls,'StaminaWatchAd')
            || this.host.dialogs.actionNode('StaminaWatchAd') || panel.getChildByName('StaminaWatchAd');
        trackAdSceneExposure(watch,this.service,this.offer,available&&!earned);
    }

    showReady(continuation = false): void {
        this.offer=null;
        this.coinQuote=null;
        const panel = this.open(true), ui = this.host.dialogs.current, s = this.host.app.staminaStatus();
        const title = this.host.t(continuation ? 'continueReadyTitle' : 'staminaRestoredTitle');
        const note = continuation ? this.host.t('continueReadyNote', { n: STAMINA.continueSteps, moves: this.host.app.snapshot().activeRun!.board.steps })
            : this.host.t('staminaRestoredNote', { lives: s.lives, maximum: s.maximum });
        this.host.dialogs.title(panel, 'StaminaRestoredTitle', title);
        if (ui) {
            ui.text('RestoreNote', note);
            ui.button('ContinueSaved', this.host.t('continueGame'), this.resume, 'StaminaContinueGame');
        } else {
            this.host.dialogs.paragraph(panel, 'StaminaRestoredNote', note, 0);
            button('StaminaContinueGame', panel, this.host.t('continueGame'), 0, -107, 468, 92, this.resume, { primary: true });
        }
    }
    private async watch(): Promise<void> {
        if (!this.current() || this.watching || !this.service) return;
        this.watching = true;
        const ui = this.host.dialogs.current;
        if (ui) {
            ui.find('Enter').getComponent(Button)!.interactable = false;
            ui.find('Cancel').getComponent(Button)!.interactable = false;
            ui.text('SwitchNote', this.host.t('staminaAdPreparing'));
        }
        else if(this.controls){this.controls.getComponentsInChildren(Button).forEach(button=>button.interactable=false);this.bindings.text(this.controls,'SwitchNote',this.host.t('staminaAdPreparing'));}
        const outcome = await this.service.watch(this.host.app, 'stamina', this.offer?.entry);
        this.watching = false;
        if (!this.current()) return;
        this.host.refreshView();
        if (outcome === 'granted') this.showReady();
        else this.showOffer(adNotice(outcome));
    }
}

/** Templates and ad inventory may fail independently; local themed controls still provide an exit. */
export async function showStaminaEmpty(host: CommonDialogContext, actions: StaminaDialogActions = {}): Promise<void> {
    if (!host.alive || host.busy || host.dialogs.kind === 'stamina') return;
    const version = host.modalVersion;
    const [service,controls] = await Promise.all([platformAds().catch(() => null),growthPrefab('StaminaOfferControls').catch(()=>null),
        adventureAssets.editorUI(host.location === 'map' ? 'map' : 'battle', ['Switch', 'Restore']).catch(() => {})]);
    if (!host.alive || host.busy || host.modalVersion !== version) return;
    new StaminaDialog(host, actions, service,false,controls).showOffer();
}

export async function showStaminaRecovered(host: CommonDialogContext, actions: StaminaDialogActions = {}, continuation = false): Promise<void> {
    if (!host.alive || host.busy) return;
    const version = host.modalVersion;
    await adventureAssets.editorUI(host.location === 'map' ? 'map' : 'battle', ['Restore']).catch(() => {});
    if (!host.alive || host.busy || host.modalVersion !== version) return;
    new StaminaDialog(host, actions, null).showReady(continuation);
}
/** The existing map stamina entry also permits topping up a partially filled meter. */
export async function showStaminaOptions(host:CommonDialogContext):Promise<void>{
    if(!host.alive||host.busy||host.dialogs.kind==='stamina')return;const version=host.modalVersion;
    const [service,controls]=await Promise.all([platformAds().catch(()=>null),growthPrefab('StaminaOfferControls').catch(()=>null),adventureAssets.editorUI('map',['Switch','Restore']).catch(()=>{})]);
    if(!host.alive||host.busy||host.modalVersion!==version)return;new StaminaDialog(host,{},service,true,controls).showOffer();
}
