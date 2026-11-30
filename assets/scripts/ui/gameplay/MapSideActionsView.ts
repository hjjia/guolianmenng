import { _decorator, Button, Component, Label, Node, Sprite, UITransform, Widget, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import type { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { FEATURE_UNLOCK_CLEARS, MapFeatureId } from '../../gameplay/application/FeatureEconomy';
const { ccclass, property, executeInEditMode } = _decorator;
export const MAP_FEATURE_OPEN = 'map-feature-open';

@ccclass('MapSideActionsView')
@executeInEditMode
export class MapSideActionsView extends Component {
    @property(Button) shopButton: Button | null = null;
    @property(Button) backpackButton: Button | null = null;
    @property(Button) orchardButton: Button | null = null;
    @property(Button) staminaButton: Button | null = null;
    @property(Label) staminaLabel: Label | null = null;
    @property(Button) campButton: Button | null = null;
    @property(Button) dismissButton: Button | null = null;
    @property({ type: [Button] }) entries: Button[] = [];
    @property({ type: [Sprite] }) entryIcons: Sprite[] = [];
    @property({ type: [Label] }) unlockLabels: Label[] = [];
    @property({ type: [Node] }) redDots: Node[] = [];
    @property(Node) menu: Node | null = null;
    @property(Node) overlay: Node | null = null;
    @property(Label) statusLabel: Label | null = null;
    @property({ tooltip: '世界地图没有返回导航，侧栏从第一行开始。' }) worldTop = 92;
    @property({ tooltip: '大园页与关卡页共用同一个侧栏顶边，避开第一行导航。' }) mapTop = 204;
    @property({ tooltip: '侧栏按钮中心的竖向间距。' }) itemSpacing = 112;
    @property({ tooltip: 'Atlas uses authored bottom anchors instead of a map-covering sidebar.' }) docked = false;
    @property menuGap = 18;
    @property lockedMenuHeight = 202;
    @property unlockedMenuHeight = 306;
    @property menuTitleInset = 32;
    @property lockedEntryY = -12;
    @property unlockedEntryY = 34;
    @property noticeDuration = 3;
    private readonly shop = () => this.open('shop');
    private readonly backpack = () => this.open('backpack');
    private readonly orchard = () => this.open('orchard');
    private readonly stamina = () => this.open('stamina');
    private readonly camp = () => this.open('camp');
    private readonly dismiss = () => this.setExpanded(false);
    private readonly callbacks = new Map<Button, () => void>();
    protected onLoad(): void { this.layout(); if (!EDITOR) { this.setExpanded(false); if (this.overlay) this.overlay.active = false; if (this.statusLabel) this.statusLabel.node.active = false; } }
    protected onEnable(): void {
        this.layout(); if (EDITOR) return;
        for (const [b, f] of [[this.shopButton, this.shop], [this.backpackButton, this.backpack], [this.staminaButton, this.stamina], [this.campButton, this.camp], [this.orchardButton, this.orchard], [this.dismissButton, this.dismiss]] as const) if (b) { this.callbacks.set(b, f); b.node.on(Button.EventType.CLICK, f, this); }
        for (const b of this.entries) { const f = () => this.open(b.node.name.toLowerCase()); this.callbacks.set(b, f); b.node.on(Button.EventType.CLICK, f, this); }
    }
    protected onDisable(): void {
        for (const [b, f] of this.callbacks) if (isValid(b, true) && b.node && isValid(b.node, true)) b.node.off(Button.EventType.CLICK, f, this);
        this.callbacks.clear();
    }
    layout(): void {
        if (this.docked) return;
        const top = ['WorldMapNew', 'AtlasMap'].includes(this.node.scene?.name || '') ? this.worldTop : this.mapTop;
        for (const [n, offset] of [[this.shopButton?.node, 0], [this.campButton?.node, this.itemSpacing]] as const) {
            const widget = n?.getComponent(Widget); if (widget) { widget.top = top + offset; widget.updateAlignment(); }
        }
        const camp = this.campButton?.node, bounds = camp?.getComponent(UITransform), menuBounds = this.menu?.getComponent(UITransform), menuWidget = this.menu?.getComponent(Widget);
        if (bounds && menuBounds && menuWidget) {
            // Center the expanded menu beside camp, using the same anchor on both map pages.
            menuWidget.top = top + this.itemSpacing + (bounds.height - menuBounds.height) / 2;
            menuWidget.left = (camp?.getComponent(Widget)?.left || 0) + bounds.width + this.menuGap;
            menuWidget.updateAlignment();
        }
    }
    setExpanded(value: boolean): void { if (this.menu) this.menu.active = value; if (this.dismissButton) this.dismissButton.node.active = value; }
    private open(id: string): void { this.setExpanded(false); this.node.emit(MAP_FEATURE_OPEN, id); }
    render(status: ReturnType<LocalPlaySession['featureStatus']>, enabled = true): void {
        if (this.staminaButton) this.staminaButton.interactable = enabled;
        if (this.shopButton) this.shopButton.interactable = enabled;
        if (this.backpackButton) this.backpackButton.interactable = enabled;
        if (this.campButton) { this.campButton.node.active = true; this.campButton.interactable = enabled; }
        const orchard = status.orchard;
        const activitiesOpen=orchard.materialUnlocked||orchard.dailyUnlocked;
        if (this.orchardButton) { this.orchardButton.node.active = activitiesOpen; this.orchardButton.interactable = enabled; }
        if (this.menu) {
            const height = activitiesOpen ? this.unlockedMenuHeight : this.lockedMenuHeight;
            const box=this.menu.getComponent(UITransform),face=this.menu.getChildByName('MenuFace')?.getComponent(UITransform),title=this.menu.getChildByName('MenuTitle');
            if(box)box.height=height;if(face)face.height=height;
            if(title)title.setPosition(title.position.x,height/2-this.menuTitleInset,title.position.z);
            for (const entry of this.entries) entry.node.setPosition(entry.node.position.x, activitiesOpen ? this.unlockedEntryY : this.lockedEntryY,entry.node.position.z);
            this.menu.getComponent(Widget)?.updateAlignment(); this.layout();
        }
        const ready = [!status.signIn.signed && status.unlocked.signin, !status.spin.freeUsed && status.unlocked.spin, status.gifts.some(g => g.ready)];
        this.redDots.forEach((n, i) => n.active = i === 0 ? ready.some(Boolean) || orchard.welcome || orchard.harvestPending > 0 || orchard.dailyUnlocked && !orchard.dailyClaimed : ready[i - 1]);
        this.entries.forEach((b, i) => {
            const id = b.node.name.toLowerCase() as MapFeatureId, unlocked = status.unlocked[id];
            b.node.active = true; b.interactable = enabled;
            if (this.entryIcons[i]) this.entryIcons[i].grayscale = !unlocked;
            const label = this.unlockLabels[i];
            if (label) { label.node.active = !unlocked; label.string = `首通${FEATURE_UNLOCK_CLEARS[id]}关开放`; }
        });
        if (!enabled) this.setExpanded(false);
    }
    notice(message: string): void {
        if (!this.statusLabel) return; this.statusLabel.string = message; this.statusLabel.node.active = true;
        this.unscheduleAllCallbacks(); this.scheduleOnce(() => { if (this.statusLabel) this.statusLabel.node.active = false; }, this.noticeDuration);
    }
}
