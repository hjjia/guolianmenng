import { gameTransaction } from '../../../gameplay/application/GameTransactions';
import { BOOSTER_OFFERS } from '../../../gameplay/application/LocalPlaySession';
import type { InventoryId } from '../../../gameplay/application/FeatureEconomy';
import { FEATURE_ECONOMY_VERSION, SHOP_OFFERS } from '../../../gameplay/application/FeatureEconomy';
import { Button, UITransform } from 'cc';
import type { BattleDialogContext } from './DialogContext';
export class BoosterShopDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(id: InventoryId): void {
        const offer = BOOSTER_OFFERS[id], profile = this.host.app.snapshot();
        const panel = this.host.openDialog('shop', 630), ui = this.host.dialogs.content;
        ui.prepare({ alternate: profile.wallet.coins < offer.coins });
        this.host.dialogs.title(panel, 'ShopTitle', this.host.t('buyTitle'));
        this.host.dialogs.dismiss(panel, () => this.host.closeDialog());
        ui.image('ToolImage', id === 'hint' ? this.host.art.hint : id === 'shuffle' ? this.host.art.shuffle : this.host.art.hammer);
        ui.text('QuantityValue', `×${offer.amount}`); ui.text('ToolCaption', this.host.t('buyNote', { name: this.host.t(id), n: offer.amount }));
        ui.text('CoinPrice', offer.coins); ui.text('Owned', this.host.t('stock', { n: profile.inventory[id] }));
        ui.text('InsufficientNote', this.host.t('notEnough'));
        const purchaseSequence = profile.features.purchaseSequence;
        const packQuote = { version: FEATURE_ECONOMY_VERSION, coins: offer.coins };
        ui.visible('SinglePurchase', id === 'hint');
        if (id === 'hint') {
            const single = SHOP_OFFERS.find(o => o.id === 'hint.single')!;
            const singleQuote = { version: FEATURE_ECONOMY_VERSION, coins: single.coins };
            const back = ui.find('Back'); back.setPosition(127, back.position.y); back.getComponent(UITransform)!.width = 236;
            ui.find('SinglePurchase').getComponent(Button)!.interactable = profile.wallet.coins >= single.coins;
            ui.button('SinglePurchase', `单个 ${single.coins} 金币`, async () => {
                try {
                    if (!await gameTransaction(this.host.app, () => this.host.app.purchaseOffer(single.id, purchaseSequence, singleQuote))) return;
                    this.host.closeDialog(); this.host.refreshView(); this.host.message(this.host.t('purchased'));
                } catch { this.host.message(this.host.t('savingError')); }
            }, 'BuySingleHint');
        }
        ui.button('Exchange', this.host.t('exchange'), async () => {
            try {
                if (!await gameTransaction(this.host.app, () => this.host.app.purchaseOffer(id + '.pack', purchaseSequence, packQuote))) return;
                this.host.closeDialog(); this.host.refreshView(); this.host.message(this.host.t('purchased'));
            } catch { this.host.message(this.host.t('savingError')); }
        }, 'BuyBooster');
        ui.button('Back', this.host.t('back'), () => this.host.closeDialog(), 'CloseShop');
    }
}
