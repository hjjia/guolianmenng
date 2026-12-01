import { _decorator, Button, Component, Label } from 'cc';
import { GrowthButtonState } from './GrowthButtonState';
const { ccclass, property } = _decorator;

/** Native quantity controls; the caller owns the quoted price and transaction. */
@ccclass('PurchaseQuantityView')
export class PurchaseQuantityView extends Component {
    @property(Label) count: Label | null = null;
    @property(Button) decrease: Button | null = null;
    @property(Button) increase: Button | null = null;
    private quantity = 1;
    private maximum = 1;
    private changed: ((quantity: number) => void) | null = null;
    private readonly less = (): void => { if (this.quantity > 1) { this.quantity--; this.refresh(); } };
    private readonly more = (): void => { if (this.quantity < this.maximum) { this.quantity++; this.refresh(); } };

    bind(maximum: number, changed: (quantity: number) => void): void {
        if (!this.count || !this.decrease || !this.increase) throw Error('购买数量缺少原生控件绑定。');
        this.maximum = maximum;
        this.quantity = 1;
        this.changed = changed;
        this.decrease.node.active = true;
        this.increase.node.active = true;
        this.node.active = true;
        this.refresh();
    }
    protected onEnable(): void {
        this.decrease?.node.on(Button.EventType.CLICK, this.less, this);
        this.increase?.node.on(Button.EventType.CLICK, this.more, this);
    }
    protected onDisable(): void {
        this.decrease?.node.off(Button.EventType.CLICK, this.less, this);
        this.increase?.node.off(Button.EventType.CLICK, this.more, this);
        this.changed = null;
    }
    private refresh(): void {
        if (this.count) this.count.string = String(this.quantity);
        for (const [button, enabled] of [[this.decrease, this.quantity > 1], [this.increase, this.quantity < this.maximum]] as const) {
            if (!button) continue;
            button.interactable = enabled;
            button.node.getComponent(GrowthButtonState)?.refresh();
        }
        this.changed?.(this.quantity);
    }
}
