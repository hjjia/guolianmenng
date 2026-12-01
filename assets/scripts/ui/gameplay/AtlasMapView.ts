import { _decorator, Animation, Button, Component, Label, Node, ScrollView, UITransform, Vec2, sys, isValid, view } from 'cc';
import { EDITOR } from 'cc/env';
import { GARDEN_WORLDS, gardenDistrict, worldIsOpen } from '../../gameplay/levels/WorldCatalog';
import type { LocalPlayProfile } from '../../gameplay/application/LocalPlaySession';
import { ATLAS_GARDENS, ATLAS_LAYOUT_VERSION, ATLAS_TRANSITIONS, ATLAS_VISIT_KEY, atlasRegions, atlasThemeAt, clearAtlasVisit } from './AtlasMapModel';
import type { GameLanguage } from './GameText';
import { MAP_PAGE_READY, PARK_GARDEN_CLICK } from './MapUiEvents';
import { takeHubMapReturn, takeAtlasFocus } from './SceneNavigation';
import { currentHudInsets } from './SafeAreaLayout';
const { ccclass, property } = _decorator;

@ccclass('AtlasMapView')
export class AtlasMapView extends Component {
    @property(ScrollView) scroll: ScrollView | null = null;
    @property([Node]) entries: Node[] = [];
    @property([Animation]) entryFeedback: Animation[] = [];
    @property([String]) worldIds: string[] = [];
    @property([Node]) worldStarts: Node[] = [];
    @property([Node]) regionLabels: Node[] = [];
    @property([Node]) clouds: Node[] = [];
    @property(Button) locateButton: Button | null = null;
    @property(Label) title: Label | null = null;
    @property visitVersion = ATLAS_LAYOUT_VERSION;
    @property topInset = 96;
    @property bottomInset = 136;
    coverageCorrections = 0;
    private initialized = false;
    private positioned = false;
    private initialGarden: string | null = null;
    private preserveVisit = true;
    private progressGarden = 'chapter.fruit.intro';
    private language: GameLanguage = 'zh';
    private readonly revealedThemes = new Set<string>();
    private readonly callbacks: (() => void)[] = [];
    private pendingEntry = -1;
    private readonly finishEntryFeedback = (): void => {
        const index = this.pendingEntry;
        this.pendingEntry = -1;
        if (index >= 0) this.node.emit(PARK_GARDEN_CLICK, this.worldIds[index] || ATLAS_GARDENS[index].id);
    };
    private readonly locate = (): void => { this.focus(this.progressGarden, .35); };
    private readonly scrollEnded = (): void => { this.rememberVisit(); this.refreshHeading(); };
    private readonly scrolling = (): void => { this.refreshHeading(); };
    private readonly resize = (): void => { this.scheduleOnce(() => { this.ensureCoverage(); this.refreshHeading(); }, 0); };
    get ready(): boolean { return this.positioned; }
    protected onEnable(): void {
        if (EDITOR) return;
        this.entries.forEach((entry, index) => {
            const click = (): void => {
                if (this.pendingEntry >= 0) return;
                this.pendingEntry = index;
                const feedback = this.entryFeedback[index];
                if (!feedback?.defaultClip) { this.finishEntryFeedback(); return; }
                feedback.once(Animation.EventType.FINISHED, this.finishEntryFeedback, this);
                feedback.play();
            };
            this.callbacks[index] = click;
            entry.getComponentInChildren(Button)?.node.on(Button.EventType.CLICK, click, this);
        });
        this.locateButton?.node.on(Button.EventType.CLICK, this.locate, this);
        this.scroll?.node.on(ScrollView.EventType.SCROLL_ENDED, this.scrollEnded, this);
        this.scroll?.node.on(ScrollView.EventType.SCROLLING, this.scrolling, this);
        view.on('canvas-resize', this.resize, this);
    }
    protected onDisable(): void {
        const feedback = this.entryFeedback[this.pendingEntry];
        this.pendingEntry = -1;
        if (feedback && isValid(feedback, true)) {
            feedback.off(Animation.EventType.FINISHED, this.finishEntryFeedback, this);
            const state = feedback.defaultClip && feedback.getState(feedback.defaultClip.name);
            // Sample the authored resting pose when a reused view is interrupted mid-click.
            if (state) { state.time = state.duration; state.sample(); }
            feedback.stop();
        }
        this.entries.forEach((entry, index) => {
            if (isValid(entry, true)) entry.getComponentInChildren(Button)?.node.off(Button.EventType.CLICK, this.callbacks[index], this);
        });
        this.locateButton?.node?.off(Button.EventType.CLICK, this.locate, this);
        this.scroll?.node?.off(ScrollView.EventType.SCROLL_ENDED, this.scrollEnded, this);
        this.scroll?.node?.off(ScrollView.EventType.SCROLLING, this.scrolling, this);
        view.off('canvas-resize', this.resize, this);
    }
    render(profile: LocalPlayProfile, language: GameLanguage, gardenId: string): void {
        this.progressGarden = gardenId;
        this.language = language;
        if (this.worldIds.length) this.renderWorlds(profile);
        else this.renderDistricts(profile);
        this.refreshHeading();
        if (!this.initialized) {
            this.initialized = true;
            this.initialGarden = takeAtlasFocus() || gardenId;
        }
    }
    private renderWorlds(profile: LocalPlayProfile): void {
        this.revealedThemes.clear();
        this.worldIds.forEach((id, index) => {
            const world = GARDEN_WORLDS.find(item => item.id === id);
            const entry = this.entries[index];
            if (!entry || !world) return;
            const revealed = worldIsOpen(world, profile);
            if (revealed) this.revealedThemes.add(world.themeId);
            entry.active = true;
            const icon = entry.getChildByName('IconRoot');
            const unlocked = icon?.getChildByName('UnlockedState'), locked = icon?.getChildByName('LockedState');
            if (unlocked) unlocked.active = revealed;
            if (locked) locked.active = !revealed;
            const cloud = this.clouds[index];
            if (cloud) cloud.active = false;
            const plate = entry.getChildByPath('NameGroup/Nameplate');
            const name = entry.getChildByPath('NameGroup/GardenName')?.getComponent(Label);
            const english = entry.getChildByPath('NameGroup/EnglishName')?.getComponent(Label);
            const lockedPlate = entry.getChildByPath('NameGroup/LockedNameplate');
            if (plate) plate.active = (!lockedPlate || revealed) && (!!name || this.language === 'zh');
            if (lockedPlate) lockedPlate.active = !revealed;
            if (name) { name.node.active = true; name.string = world.name[this.language]; }
            else if (english) {
                english.node.active = this.language === 'en';
                english.string = world.name.en;
            }
            const lockedStatus = entry.getChildByPath('NameGroup/LockedStatus');
            if (lockedStatus) {
                lockedStatus.active = !revealed;
                const status = lockedStatus.getChildByName('Caption')?.getComponent(Label);
                if (status) status.string = this.language === 'en' ? 'Locked' : '待解锁';
            }
        });
    }
    private renderDistricts(profile: LocalPlayProfile): void {
        const language = this.language;
        const regions = atlasRegions(profile);
        this.revealedThemes.clear(); regions.filter(r => r.revealed).forEach(r => this.revealedThemes.add(r.world.themeId));
        regions.forEach((region, worldIndex) => {
            if (this.clouds[worldIndex]) this.clouds[worldIndex].active = !region.revealed;
            if (this.regionLabels[worldIndex]) this.regionLabels[worldIndex].active = region.revealed;
            const title = this.regionLabels[worldIndex]?.getComponent(Label);
            if (title) title.string = region.world.name[language];
            region.world.districts.forEach((garden, index) => {
                const entry = this.entries[worldIndex * 3 + index];
                if (!entry) return;
                entry.active = region.revealed;
                if (!region.revealed) return;
                const open = region.gardens[index].open;
                const icon = entry.getChildByName('IconRoot');
                const unlocked = icon?.getChildByName('UnlockedState'), locked = icon?.getChildByName('LockedState');
                if (unlocked) unlocked.active = open;
                if (locked) locked.active = !open;
                const name = entry.getChildByPath('NameGroup/GardenName')?.getComponent(Label);
                if (name) name.string = garden.name[language];
                const status = icon?.getChildByPath('LockedState/StatusText')?.getComponent(Label);
                if (status) status.string = language === 'en' ? `Free at Lv.${region.world.unlockLevel}` : `${region.world.unlockLevel}级免费开放`;
                const selection = entry.getChildByName('SelectionMarker'); if (selection) selection.active = false;
            });
        });
    }
    private refreshHeading(): void {
        const root = this.scroll?.content, box = root?.getComponent(UITransform);
        if (!this.title || !root?.parent || !box) return;
        const center = box.convertToNodeSpaceAR(root.parent.worldPosition);
        const y = center.y + box.height * box.anchorY;
        if (this.worldIds.length) {
            const viewportHeight = root.parent.getComponent(UITransform)!.height;
            const range = Math.max(1, box.height - viewportHeight);
            const progress = Math.max(0, Math.min(1, (y - viewportHeight / 2) / range));
            const at = progress * box.height;
            let index = 0;
            for (const [i, start] of this.worldStarts.entries()) {
                if (start.position.y <= at) index = i;
            }
            const world = GARDEN_WORLDS.find(item => item.id === this.worldIds[index]);
            if (world) this.applyHeading(world.name[this.language]);
            return;
        }
        const transition = ATLAS_TRANSITIONS.find(t => y >= t.bottom && y < t.bottom + t.height);
        if (transition) {
            const nextWorld = GARDEN_WORLDS.find(world => world.themeId === transition.to)!;
            this.applyHeading(this.revealedThemes.has(transition.to) ? transition.name[this.language]
                : this.unknownHeading(nextWorld.unlockLevel));
            return;
        }
        const theme = atlasThemeAt(center.x + box.width * box.anchorX, y);
        const world = GARDEN_WORLDS.find(world => world.themeId === theme)!;
        this.applyHeading(this.revealedThemes.has(theme) ? world.name[this.language]
            : this.unknownHeading(world.unlockLevel));
    }
    private unknownHeading(level: number): string {
        return this.language === 'en' ? `Uncharted · Lv.${level}` : `${level}级解锁新区域`;
    }
    private applyHeading(text: string): void {
        if (!this.title) return;
        this.title.string = text;
        // Long names and unlock hints use the full label width; ornaments fit four-character titles.
        for (const name of ['TitleFlourishLeft', 'TitleFlourishRight']) {
            const decoration = this.title.node.getChildByName(name);
            if (decoration) decoration.active = this.language === 'zh' && text.length <= 4;
        }
    }
    entry(gardenId: string): Node | null {
        const index = this.worldIds.length ? this.worldIds.indexOf(gardenDistrict(gardenId)?.worldId || gardenId)
            : ATLAS_GARDENS.findIndex(garden => garden.id === gardenId);
        return this.entries[index] || null;
    }
    focus(gardenId: string, duration = .2): void {
        const entry = this.entry(gardenId);
        const scroll = this.scroll, root = scroll?.content;
        if (!entry?.activeInHierarchy || !scroll || !root) return;
        const box = root.getComponent(UITransform)!;
        const point = box.convertToNodeSpaceAR(entry.worldPosition);
        const viewport = root.parent!.getComponent(UITransform)!;
        const max = scroll.getMaxScrollOffset();
        const insets = currentHudInsets();
        scroll.stopAutoScroll();
        scroll.scrollToOffset(new Vec2(0,
            Math.max(0, Math.min(max.y, box.height * (1 - box.anchorY) - point.y - viewport.height / 2 + (this.bottomInset + insets.bottom - this.topInset - insets.top) / 2))), duration);
        this.refreshHeading();
    }
    protected lateUpdate(): void {
        if (this.initialGarden) {
            const requested = this.initialGarden, returned = takeHubMapReturn('AtlasMap');
            this.initialGarden = null;
            if (returned?.mapVersion === this.visitVersion && this.scroll) {
                this.scroll.stopAutoScroll();
                this.scroll.scrollToOffset(new Vec2(0, Math.min(returned.offset, this.scroll.getMaxScrollOffset().y)), 0);
            } else this.focus(this.entry(requested)?.activeInHierarchy ? requested : this.progressGarden, 0);
            this.positioned = true;
            this.ensureCoverage();
            this.rememberVisit();
            this.refreshHeading();
            this.node.parent?.emit(MAP_PAGE_READY);
        } else if (this.positioned) this.ensureCoverage();
    }
    /** Clamp against the actual resized viewport, including programmatic scrolls and large flicks. */
    private ensureCoverage(): void {
        const scroll = this.scroll, root = scroll?.content, box = root?.getComponent(UITransform);
        const viewport = root?.parent?.getComponent(UITransform);
        if (!scroll || !root || !box || !viewport) return;
        const minY = viewport.height * (1 - viewport.anchorY) - box.height * (1 - box.anchorY);
        const maxY = -viewport.height * viewport.anchorY + box.height * box.anchorY;
        const y = Math.max(minY, Math.min(maxY, root.position.y));
        const x = viewport.width * (.5 - viewport.anchorX) - box.width * (.5 - box.anchorX);
        if (Math.abs(root.position.y - y) > .1 || Math.abs(root.position.x - x) > .1) {
            scroll.stopAutoScroll();
            // A vertical ScrollView ignores horizontal offsets, so repair lateral drift explicitly.
            if (Math.abs(root.position.x - x) > .1) root.setPosition(x, root.position.y, root.position.z);
            const offset = Math.max(0, Math.min(scroll.getMaxScrollOffset().y,
                y + box.height * (1 - box.anchorY) - viewport.height * (1 - viewport.anchorY)));
            scroll.scrollToOffset(new Vec2(0, offset), 0);
            this.coverageCorrections++;
        }
    }
    rememberVisit(): void {
        const scroll = this.scroll; if (!scroll || !this.positioned || !this.preserveVisit) return;
        scroll.stopAutoScroll();
        const p = scroll.getScrollOffset();
        // Cocos reports horizontal offsets as negative coordinates; scrollToOffset expects positive distance.
        try { sys.localStorage.setItem(this.worldIds.length ? ATLAS_VISIT_KEY + '.v4' : ATLAS_VISIT_KEY, JSON.stringify({ version: this.visitVersion, x: Math.max(0, -p.x), y: Math.max(0, p.y) })); } catch { /* View preference only. */ }
    }
    resetVisit(): void {
        this.preserveVisit = false;
        if (this.worldIds.length) {
            try { sys.localStorage.removeItem(ATLAS_VISIT_KEY + '.v4'); } catch { /* View preference only. */ }
        } else clearAtlasVisit(sys.localStorage);
    }
}
