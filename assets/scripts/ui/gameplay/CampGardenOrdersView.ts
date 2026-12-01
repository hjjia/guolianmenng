import { _decorator, Button, Component, isValid, Label } from 'cc';
import type { CampGardenCommand, CampGardenStatus } from '../../gameplay/application/CampGarden';
import { CAMP_CROP_IDS, campCrop } from '../../gameplay/application/CampGardenCatalog';
const { ccclass, property } = _decorator;

/** Authored scrollable order cards, sharing the existing game dialog shell. */
@ccclass('CampGardenOrdersView')
export class CampGardenOrdersView extends Component {
    @property([Label]) titles: Label[] = [];
    @property([Label]) requirements: Label[] = [];
    @property([Label]) rewards: Label[] = [];
    @property([Label]) hints: Label[] = [];
    @property([Button]) deliveries: Button[] = [];
    private read?: () => CampGardenStatus;
    private busy?: () => boolean;
    private act?: (command: CampGardenCommand) => void;
    private readonly listeners: (() => void)[] = [];
    protected onLoad(): void {
        if (!this.deliveries.length || [this.titles, this.requirements, this.rewards, this.hints].some(rows => rows.length !== this.deliveries.length)) throw Error('花束订单缺少原生卡片绑定。');
        this.deliveries.forEach((button, i) => {
            const action = () => {
                if (!this.read || this.busy?.()) return;
                const status = this.read(), order = status.orders[i];
                if (order.canDeliver) this.act?.({ type: 'deliver', orderId: order.id, revision: status.revision });
            };
            this.listeners.push(action); button.node.on(Button.EventType.CLICK, action);
        });
    }
    bind(read: () => CampGardenStatus, busy: () => boolean, act: (command: CampGardenCommand) => void): void {
        this.read = read; this.busy = busy; this.act = act; this.refresh(); this.unschedule(this.refresh); this.schedule(this.refresh, 1);
    }
    refresh = (): void => {
        if (!this.read) return;
        const status = this.read();
        if (status.orders.length !== this.deliveries.length) throw Error('订单数量与原生卡片绑定不一致。');
        status.orders.forEach((order, i) => {
            this.titles[i].string = order.name;
            this.requirements[i].string = order.gift ? '送给完成首单的你，无需交花' : order.required.map(item => item.name + ' ' + Math.min(item.have, item.need) + '/' + item.need).join(' · ');
            const gifts = CAMP_CROP_IDS.filter(id => order.giftSeeds[id]).map(id => campCrop(id).name + '种' + order.giftSeeds[id]);
            this.rewards[i].string = order.gift ? gifts.join('、') : order.coins + '金币＋花肥 ' + order.fertilizer;
            this.hints[i].string = !status.started ? '先领取小狐送的花种' : !order.unlocked ? '完成「' + order.prerequisiteName + '」后开放'
                : order.gift ? '适合隔夜种植，收获返还花种' : gifts.length ? '赠' + gifts.join('、') : '订单一直保留，种好再来';
            const button = this.deliveries[i]; button.node.active = true; button.node.name = 'DeliverOrder_' + order.id;
            button.interactable = order.canDeliver && !this.busy?.();
            const caption = button.node.getComponentInChildren(Label);
            if (caption) caption.string = !order.unlocked ? '待解锁' : order.gift ? '领取花种' : order.canDeliver ? '交付花束' : '还差鲜花';
        });
    };
    protected onDisable(): void { this.unschedule(this.refresh); }
    protected onDestroy(): void {
        this.unschedule(this.refresh);
        this.deliveries.forEach((button, i) => { if (isValid(button, true)) button.node.off(Button.EventType.CLICK, this.listeners[i]); });
    }
}
