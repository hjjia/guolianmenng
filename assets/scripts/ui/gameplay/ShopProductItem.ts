import { _decorator, Button, Component, Label, Node, SpriteFrame } from 'cc';
import type { GrowthBindings } from './GrowthBindings';
import { GrowthImageSlot } from './GrowthImageSlot';
import { GrowthButtonState } from './GrowthButtonState';
const { ccclass, property } = _decorator;

export interface ShopProductData {
    id: string; title: string; icon: string; amount: number; summary: string; kind?: string; permanent?: boolean;
    price?: { amount: number; icon: string; name: string; currency: string };
    button?: string; owned?: boolean; disabled?: boolean; description?: string; emblems?: string[]; illustrationKey?: string;
}

/** One complete item: artwork, product and text are edited together in this prefab. */
@ccclass('ShopProductItem')
export class ShopProductItem extends Component {
    @property(Label) productName: Label | null = null;
    @property(GrowthImageSlot) productIcon: GrowthImageSlot | null = null;
    @property(Label) quantity: Label | null = null;
    @property(Node) quantityBadge: Node | null = null;
    @property(Node) permanentTag: Node | null = null;
    @property(Label) description: Label | null = null;
    @property(Label) availability: Label | null = null;
    @property(Label) kindLabel: Label | null = null;
    @property(Label) buyCaption: Label | null = null;
    @property([String]) illustrationKeys: string[] = [];
    @property([Node]) illustrations: Node[] = [];
    @property(Node) ownedTag: Node | null = null;
    @property([GrowthImageSlot]) bundleEmblems: GrowthImageSlot[] = [];
    @property(GrowthImageSlot) currencyIcon: GrowthImageSlot | null = null;
    @property(Label) price: Label | null = null;
    @property(Label) stateCaption: Label | null = null;
    @property(SpriteFrame) coinCurrencyFrame: SpriteFrame | null = null;
    @property(Button) buyButton: Button | null = null;
    @property(Button) detailButton: Button | null = null;
    private buy: (() => void) | null = null;
    private detail: (() => void) | null = null;
    bind(row: ShopProductData, bindings: GrowthBindings, open: () => void): void {
        if (this.productName) this.productName.string = row.title;
        if (this.description) this.description.string = row.description || '';
        if (this.availability) this.availability.string = row.summary;
        if (this.kindLabel) this.kindLabel.string = row.kind==='avatar'?'永久头像':row.kind==='frame'?'永久头像框':row.kind==='background'||row.kind==='scenery'?'永久背景':'';
        if (this.buyCaption) this.buyCaption.string = row.owned?'已拥有':'兑换';
        this.illustrations.forEach((node,index)=>node.active=this.illustrationKeys[index]===row.illustrationKey);
        if (this.ownedTag) this.ownedTag.active = !!row.owned;
        this.bundleEmblems.forEach((slot,index)=>{const id=row.emblems?.[index];slot.node.active=!!id;if(id)bindings.thumbnail(slot.node,id);});
        if (this.permanentTag) this.permanentTag.active = !!row.permanent;
        if (this.quantity) { this.quantity.string = '×' + row.amount; this.quantity.node.active = row.amount > 0; }
        if (this.quantityBadge) this.quantityBadge.active = row.amount > 0;
        if (this.productIcon) bindings.thumbnail(this.productIcon.node, row.icon);
        const currency = row.price && (row.price.currency==='coins' ? this.coinCurrencyFrame || bindings.frames.get(row.price.icon) : bindings.frames.get(row.price.icon));
        const state = row.owned ? '已拥有' : row.button || (!row.price ? '查看' : '');
        if (this.stateCaption) { this.stateCaption.node.active = !!state; this.stateCaption.string = state; }
        if (this.currencyIcon) { this.currencyIcon.node.active = !!currency && !row.button && !(this.stateCaption && state); if (currency) this.currencyIcon.setFrame(currency); }
        if (this.price) {
            if (this.stateCaption) this.price.node.active = !state;
            this.price.string = this.buyCaption ? String(row.price?.amount ?? '') : row.button || String(row.price?.amount ?? '查看');
        }
        if (this.buyButton) {
            if (this.buy) this.buyButton.node.off(Button.EventType.CLICK, this.buy);
            this.buy = open; this.buyButton.node.on(Button.EventType.CLICK, open);
            this.buyButton.interactable = !row.owned && !row.disabled;
            this.buyButton.node.getComponent(GrowthButtonState)?.refresh();
            this.buyButton.node.name = 'Buy_' + row.id;
        }
        if (this.detailButton) {
            if (this.detail) this.detailButton.node.off(Button.EventType.CLICK, this.detail);
            this.detail = open; this.detailButton.node.on(Button.EventType.CLICK, open);
        }
        this.node.name = 'Product_' + row.id;
    }
}
