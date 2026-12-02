import { _decorator, Button, Component, Label, Node, isValid } from 'cc';
import type { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { MapActivitiesView, mapActivityRewardReady } from './MapActivitiesView';

const { ccclass, property } = _decorator;
export const MAP_FEATURE_OPEN = 'map-feature-open';

@ccclass('MapSideActionsView')
export class MapSideActionsView extends Component {
    @property(Button) shopButton: Button | null = null;
    @property(Button) campButton: Button | null = null;
    @property(Button) backpackButton: Button | null = null;
    @property(Button) worldButton: Button | null = null;
    @property(Button) dailyButton: Button | null = null;
    @property(Button) eventsButton: Button | null = null;
    @property(Button) staminaButton: Button | null = null;
    @property(Label) staminaLabel: Label | null = null;
    @property(Node) campDot: Node | null = null;
    @property(Node) dailyDot: Node | null = null;
    @property(Node) eventsDot: Node | null = null;
    @property(MapActivitiesView) activities: MapActivitiesView | null = null;
    @property(Node) overlay: Node | null = null;
    @property(Label) statusLabel: Label | null = null;
    @property noticeDuration = 3;
    private readonly callbacks = new Map<Button, () => void>();
    private readonly open = (id: string): void => { this.node.emit(MAP_FEATURE_OPEN, id); };
    protected onEnable(): void {
        for (const [button, id] of [[this.shopButton,'shop'],[this.campButton,'camp'],[this.backpackButton,'backpack'],
            [this.worldButton,'world'],[this.dailyButton,'signin'],[this.eventsButton,'events'],[this.staminaButton,'stamina']] as const) {
            if (!button) continue;
            const click = () => this.open(id);
            this.callbacks.set(button, click); button.node.on(Button.EventType.CLICK, click, this);
        }
    }
    protected onDisable(): void {
        this.callbacks.forEach((click, button) => { if (isValid(button, true)) button.node.off(Button.EventType.CLICK, click, this); });
        this.callbacks.clear();
    }
    showActivities(status: ReturnType<LocalPlaySession['featureStatus']>): void { this.activities?.show(status, id => this.node.emit(MAP_FEATURE_OPEN, id, true)); }
    render(status: ReturnType<LocalPlaySession['featureStatus']>, enabled: boolean, gardenReady = false): void {
        for (const button of this.callbacks.keys()) button.interactable = enabled;
        if (this.campDot) this.campDot.active = gardenReady;
        if (this.dailyDot) this.dailyDot.active = status.unlocked.signin && !status.signIn.signed;
        if (this.eventsDot) this.eventsDot.active = mapActivityRewardReady(status);
        if (this.activities?.node.active) this.activities.render(status);
    }
    notice(message: string): void {
        if (!this.statusLabel) return;
        this.statusLabel.string = message; this.statusLabel.node.active = true;
        this.unscheduleAllCallbacks();
        this.scheduleOnce(() => { if (this.statusLabel) this.statusLabel.node.active = false; }, this.noticeDuration);
    }
}
