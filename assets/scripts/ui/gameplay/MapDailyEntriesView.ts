import { _decorator, Button, Component, isValid, Node } from 'cc';
import type { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
const { ccclass, property } = _decorator;
export const MAP_DAILY_OPEN = 'map-daily-open';

/** The same authored three-button row is used only by world and level maps. */
@ccclass('MapDailyEntriesView')
export class MapDailyEntriesView extends Component {
    @property([Button]) controls: Button[] = [];
    @property([String]) keys: string[] = [];
    @property([Node]) dots: Node[] = [];
    private callbacks: (() => void)[] = [];
    protected onEnable(): void {
        if (this.controls.length !== this.keys.length) throw Error('地图日常入口缺少原生绑定。');
        this.controls.forEach((button, index) => {
            const action = () => this.node.emit(MAP_DAILY_OPEN, this.keys[index]);
            this.callbacks.push(action); button.node.on(Button.EventType.CLICK, action);
        });
    }
    render(status: ReturnType<LocalPlaySession['featureStatus']>, enabled: boolean): void {
        this.controls.forEach(button => { button.interactable = enabled; });
        const ready = [status.unlocked.signin && !status.signIn.signed, false,
            status.unlocked.spin && !status.spin.freeUsed || status.gifts.some(gift => gift.ready)];
        this.dots.forEach((dot, index) => { dot.active = !!ready[index]; });
    }
    protected onDisable(): void {
        this.controls.forEach((button, index) => { if (isValid(button, true)) button.node.off(Button.EventType.CLICK, this.callbacks[index]); });
        this.callbacks = [];
    }
}
