export const MAX_SHOP_PURCHASE_QUANTITY = 99;

export interface CoinPrice {
    /** Regular price of one pack, in whole coins. */
    coins: number;
    discount?: { unitCoins: number; minQuantity?: number; startsAt?: number; endsAt?: number };
}

export function validPurchaseQuantity(quantity: number): boolean {
    return Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= MAX_SHOP_PURCHASE_QUANTITY;
}

/** Both the confirmation screen and the authoritative transaction price the same number of packs. */
export function shopPrice(offer: CoinPrice, quantity: number, now: number): { unitCoins: number; totalCoins: number } | undefined {
    if (!validPurchaseQuantity(quantity) || !Number.isSafeInteger(offer.coins) || offer.coins < 0) return;
    let unitCoins = offer.coins;
    const discount = offer.discount;
    if (discount) {
        const { minQuantity = 1, startsAt = 0, endsAt = Number.MAX_SAFE_INTEGER } = discount;
        if (!validPurchaseQuantity(minQuantity) || !Number.isSafeInteger(discount.unitCoins)
            || discount.unitCoins < 0 || discount.unitCoins > offer.coins
            || !Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) || endsAt <= startsAt) return;
        if (quantity >= minQuantity && now >= startsAt && now < endsAt) unitCoins = discount.unitCoins;
    }
    const totalCoins = unitCoins * quantity;
    return Number.isSafeInteger(totalCoins) ? { unitCoins, totalCoins } : undefined;
}
