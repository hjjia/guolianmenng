import { purchaseShopItem, quoteShopItem } from '../../../gameplay/application/ShopPurchase';
import { BOOSTER_OFFERS } from '../../../gameplay/application/LocalPlaySession';
import type { InventoryId } from '../../../gameplay/application/FeatureEconomy';
import { SHOP_OFFERS } from '../../../gameplay/application/FeatureEconomy';
import { Button, UITransform } from 'cc';
import type { BattleDialogContext } from './DialogContext';
export class BoosterShopDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(id: InventoryId): void {
        const profile = this.host.app.snapshot(), expectedRevision = profile.features.purchaseSequence;
        const amount = BOOSTER_OFFERS[id].amount;
        const pack = quoteShopItem(SHOP_OFFERS.find(o => o.id === id + '.pack')!, 1, expectedRevision);
        const panel = this.host.openDialog('shop', 630), ui = this.host.dialogs.content;
        ui.prepare({ alternate: profile.wallet.coins < pack.totalCoins });
        this.host.dialogs.title(panel, 'ShopTitle', this.host.t('buyTitle'));
        this.host.dialogs.dismiss(panel, () => this.host.closeDialog());
        ui.image('ToolImage', id === 'hint' ? this.host.art.hint : id === 'shuffle' ? this.host.art.shuffle : this.host.art.hammer);
        ui.text('QuantityValue', `×${amount}`); ui.text('ToolCaption', this.host.t('buyNote', { name: this.host.t(id), n: amount }));
        ui.text('CoinPrice', pack.totalCoins); ui.text('Owned', this.host.t('stock', { n: profile.inventory[id] }));
        ui.text('InsufficientNote', this.host.t('notEnough'));
        ui.visible('SinglePurchase', id === 'hint');
        if (id === 'hint') {
            const single = quoteShopItem(SHOP_OFFERS.find(o => o.id === 'hint.single')!, 1, expectedRevision);
            const back = ui.find('Back'); back.setPosition(127, back.position.y); back.getComponent(UITransform)!.width = 236;
            ui.find('SinglePurchase').getComponent(Button)!.interactable = profile.wallet.coins >= single.totalCoins;
            ui.button('SinglePurchase', `单个 ${single.totalCoins} 金币`, async () => {
                try {
                    if (!await purchaseShopItem(this.host.app, single)) { this.host.closeDialog(); this.show(id); return; }
                    this.host.closeDialog(); this.host.refreshView(); this.host.message(this.host.t('purchased'));
                } catch { this.host.message(this.host.t('savingError')); }
            }, 'BuySingleHint');
        }
        ui.button('Exchange', this.host.t('exchange'), async () => {
            try {
                if (!await purchaseShopItem(this.host.app, pack)) { this.host.closeDialog(); this.show(id); return; }
                this.host.closeDialog(); this.host.refreshView(); this.host.message(this.host.t('purchased'));
            } catch { this.host.message(this.host.t('savingError')); }
        }, 'BuyBooster');
        ui.button('Back', this.host.t('back'), () => this.host.closeDialog(), 'CloseShop');
    }
}
