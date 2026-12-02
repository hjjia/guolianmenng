import { CAMP_GARDEN_CATALOG_VERSION, CAMP_GARDEN_PRODUCTS } from './CampGardenCatalog';
import { FEATURE_ECONOMY_VERSION } from './FeatureEconomy';
import type { LocalPlaySession } from './LocalPlaySession';
import { shopPrice } from './ShopPricing';
import type { CoinPrice } from './ShopPricing';

interface ShopPurchase {
    productId: string;
    /** Number of packs. One pack can contain several items. */
    quantity: number;
    unitCoins: number;
    totalCoins: number;
    /** The shop sequence or garden revision shown when the purchase was offered. */
    expectedRevision: number;
}

export function quoteShopItem(offer: CoinPrice & { id: string }, quantity: number, expectedRevision: number, now = Date.now()): ShopPurchase {
    const price = shopPrice(offer, quantity, now);
    if (!price) throw new Error('购买数量或商品价格无效');
    return { productId: offer.id, quantity, ...price, expectedRevision };
}

/** Keep the persisted commands compatible with existing clients, receipts and servers. */
export function purchaseShopItem(session: LocalPlaySession, order: ShopPurchase): Promise<boolean> {
    const { productId, quantity, unitCoins, expectedRevision } = order;
    if (order.totalCoins !== unitCoins * quantity) return Promise.resolve(false);
    const gardenProduct = CAMP_GARDEN_PRODUCTS.find(product => product.id === productId);
    return session.transact(() => {
        if (gardenProduct) {
            return session.campGardenCommand({
                type: 'buy', productId: gardenProduct.id, revision: expectedRevision,
                catalogVersion: CAMP_GARDEN_CATALOG_VERSION, coins: unitCoins,
                ...(quantity === 1 ? {} : { quantity }),
            });
        }
        const quote = { version: FEATURE_ECONOMY_VERSION, coins: unitCoins };
        return session.purchaseOffer(productId, expectedRevision, quote, quantity);
    });
}
