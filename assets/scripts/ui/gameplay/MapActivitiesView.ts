import { _decorator, Button, Component, Label, Layout, Node, ScrollView } from 'cc';
import type { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { FEATURE_UNLOCK_CLEARS } from '../../gameplay/application/FeatureEconomy';

const { ccclass, property } = _decorator;
type Status = ReturnType<LocalPlaySession['featureStatus']>;

function activityEntries(status: Status) {
    const wheelReady = !status.spin.freeUsed || (!status.spin.ticketUsed && status.tickets > 0);
    const giftReady = status.gifts.some(gift => gift.ready);
    const orchard = status.orchard;
    return [
        { id: 'friendPk', open: true, ready: false, unlockAt: 0, detail: '邀好友玩同一盘，看看谁的分数高' },
        { id: 'gifts', open: status.unlocked.gifts, ready: giftReady, unlockAt: FEATURE_UNLOCK_CLEARS.gifts,
            detail: giftReady ? '有旅途礼物可领取' : '沿主线探索，收集旅途礼物' },
        { id: 'spin', open: status.unlocked.spin, ready: wheelReady, unlockAt: FEATURE_UNLOCK_CLEARS.spin,
            detail: !status.spin.freeUsed ? '今日可免费转动一次' : wheelReady ? '可使用花轮券' : '今日免费机会已用' },
        { id: 'orchard', open: orchard.dailyUnlocked || orchard.materialUnlocked, ready: !!orchard.harvestPending || !!orchard.dailyResume,
            unlockAt: orchard.dailyUnlockClears, detail: orchard.dailyResume ? '上次的每日挑战可以继续' : orchard.harvestPending ? '丰收挑战已开放' : '参与每日挑战，收集果露' },
    ];
}
export function mapActivityRewardReady(status: Status): boolean {
    return activityEntries(status).some(entry => entry.open && entry.ready);
}

@ccclass('MapActivitiesView')
export class MapActivitiesView extends Component {
    @property(Button) closeButton: Button | null = null;
    @property(Button) backdrop: Button | null = null;
    @property([Button]) filters: Button[] = [];
    @property([Node]) selected: Node[] = [];
    @property([Button]) entries: Button[] = [];
    @property([Label]) details: Label[] = [];
    @property([Label]) actions: Label[] = [];
    @property(Label) empty: Label | null = null;
    @property(ScrollView) scroll: ScrollView | null = null;
    private upcoming = false;
    private status?: Status;
    private select?: (id: string) => void;
    private readonly listeners = new Map<Button, () => void>();

    show(status: Status, select: (id: string) => void): void {
        this.select = select;
        this.upcoming = !activityEntries(status).some(entry => entry.open);
        this.node.active = true;
        this.render(status);
        this.scroll?.scrollToTop(0);
    }
    render(status: Status): void {
        this.status = status;
        const items = activityEntries(status);
        this.selected.forEach((node, index) => node.active = index === Number(this.upcoming));
        this.entries.forEach((button, index) => {
            const item = items.find(entry => entry.id === button.node.name);
            button.node.active = !!item && item.open !== this.upcoming;
            if (!item) return;
            button.interactable = item.open;
            this.details[index].string = item.open ? item.detail : '首通 ' + item.unlockAt + ' 关后开放';
            this.actions[index].string = item.open ? '前往' : '待开放';
        });
        if (this.empty) this.empty.node.active = !this.entries.some(button => button.node.active);
        this.scroll?.content?.getComponent(Layout)?.updateLayout();
    }
    close(): void { this.node.active = false; }
    protected onEnable(): void {
        const bind = (button: Button | null, run: () => void) => {
            if (!button) return;
            this.listeners.set(button, run); button.node.on(Button.EventType.CLICK, run, this);
        };
        bind(this.closeButton, () => this.close());
        bind(this.backdrop, () => this.close());
        this.filters.forEach((button, index) => bind(button, () => {
            this.upcoming = index === 1;
            if (this.status) this.render(this.status);
            this.scroll?.scrollToTop(0);
        }));
        this.entries.forEach(button => bind(button, () => {
            if (!button.interactable) return;
            this.close(); this.select?.(button.node.name);
        }));
    }
    protected onDisable(): void {
        this.listeners.forEach((run, button) => button.node.off(Button.EventType.CLICK, run, this));
        this.listeners.clear();
    }
}
