import { _decorator, Button, Component, Label, Node, Widget, isValid } from 'cc';
import type { GameLanguage } from './GameText';
import type { ThemeId } from '../../themes/ThemeCatalog';
import type { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { MapActivitiesView, mapActivityRewardReady } from './MapActivitiesView';

const { ccclass, property } = _decorator;
export const MAP_FEATURE_OPEN = 'map-feature-open';
export const GARDEN_HINT_SKIPPED = 'garden-hint-skipped';

@ccclass('MapSideActionsView')
export class MapSideActionsView extends Component {
    @property(Button) shopButton: Button | null = null;
    @property(Button) campButton: Button | null = null;
    @property(Button) backpackButton: Button | null = null;
    @property(Button) worldButton: Button | null = null;
    @property(Label) gardenCaption: Label | null = null;
    @property(Node) gardenHint: Node | null = null;
    @property(Label) gardenHintText: Label | null = null;
    @property(Widget) gardenHintBackdrop: Widget | null = null;
    @property(Button) gardenHintSkip: Button | null = null;
    @property(Label) gardenHintSkipText: Label | null = null;
    @property(Button) dailyButton: Button | null = null;
    @property(Button) eventsButton: Button | null = null;
    @property(Button) friendPkButton: Button | null = null;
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
    private readonly skipGardenHint = (): void => { this.node.emit(GARDEN_HINT_SKIPPED); };
    protected onEnable(): void {
        this.gardenHintSkip?.node.on(Button.EventType.CLICK, this.skipGardenHint, this);
        for (const [button, id] of [[this.shopButton,'shop'],[this.campButton,'camp'],[this.backpackButton,'backpack'],
            [this.worldButton,'world'],[this.dailyButton,'signin'],[this.eventsButton,'events'],[this.staminaButton,'stamina'],
            [this.friendPkButton,'friendPk']] as const) {
            if (!button) continue;
            const click = () => this.open(id);
            this.callbacks.set(button, click); button.node.on(Button.EventType.CLICK, click, this);
        }
    }
    protected onDisable(): void {
        this.gardenHintSkip?.node.off(Button.EventType.CLICK, this.skipGardenHint, this);
        this.callbacks.forEach((click, button) => { if (isValid(button, true)) button.node.off(Button.EventType.CLICK, click, this); });
        this.callbacks.clear();
    }
    setGardenCaption(language: GameLanguage): void {
        if (this.gardenCaption) this.gardenCaption.string = language === 'en' ? 'Gardens' : '换园';
    }
    showGardenHint(language: GameLanguage, theme: ThemeId, canvas: Node): void {
        if (!this.gardenHint || !this.gardenHintText || !this.gardenHintBackdrop || !this.gardenHintSkipText
            || !this.gardenHintSkip || !this.worldButton?.node.activeInHierarchy) return;
        const destinations = language === 'en'
            ? { fruit: 'Forest and Ocean', pet: 'Orchard and Ocean', ocean: 'Orchard and Forest' }
            : { fruit: '森林和海洋', pet: '果园和海洋', ocean: '果园和森林' };
        this.gardenHintText.string = language === 'en'
            ? `Explore ${destinations[theme]}\nTap the map to look around` : `${destinations[theme]}也能玩\n点这里看看`;
        this.gardenHintSkipText.string = language === 'en' ? 'Skip' : '跳过';
        // The entry respects the HUD safe area. Its backdrop covers the entire canvas.
        this.gardenHintBackdrop.target = canvas;
        this.gardenHintBackdrop.node.active = true;
        this.gardenHintBackdrop.updateAlignment();
        this.gardenHint.active = true;
    }
    hideGardenHint(): void {
        if (this.gardenHint) this.gardenHint.active = false;
        if (this.gardenHintBackdrop) this.gardenHintBackdrop.node.active = false;
    }
    showActivities(status: ReturnType<LocalPlaySession['featureStatus']>): void { this.activities?.show(status, id => this.node.emit(MAP_FEATURE_OPEN, id, true)); }
    render(status: ReturnType<LocalPlaySession['featureStatus']>, enabled: boolean, gardenReady = false): void {
        for (const button of this.callbacks.keys()) button.interactable = enabled;
        if (this.campDot) this.campDot.active = gardenReady;
        if (this.dailyDot) this.dailyDot.active = status.unlocked.signin && !status.signIn.signed;
        if (this.eventsDot) this.eventsDot.active = mapActivityRewardReady(status);
        if (this.activities?.node.active) this.activities.render(status);
    }
    private readonly clearNotice = (): void => { if (this.statusLabel) this.statusLabel.node.active = false; };
    notice(message: string): void {
        if (!this.statusLabel) return;
        this.statusLabel.string = message; this.statusLabel.node.active = true;
        this.unschedule(this.clearNotice);
        this.scheduleOnce(this.clearNotice, this.noticeDuration);
    }
}
