import { _decorator, Button, Component, Label, ProgressBar, Sprite, UITransform, Widget, isValid, view } from 'cc';
import { EDITOR } from 'cc/env';
import type { LocalPlayProfile } from '../../gameplay/application/LocalPlaySession';
import { journeyExperience } from '../../gameplay/levels/WorldCatalog';
import { MAP_BACK, MAP_PROFILE, MAP_SETTINGS } from './MapUiEvents';
import { avatarSprite } from './FeatureAssets';
import { applyAvatarFrame } from './GrowthAppearance';
import type { AdventurePreferences } from './controllers/AdventurePreferences';
import type { GameLanguage } from './GameText';

const { ccclass, executeInEditMode, menu, property } = _decorator;

/** All serialized references live inside MapHeader.prefab; pages need no per-button bindings. */
@ccclass('MapHeaderView')
@executeInEditMode
@menu('UI/MapHeaderView')
export class MapHeaderView extends Component {
    @property(Sprite) portrait: Sprite | null = null;
    private portraitKey = '';
    @property(Label) levelLabel: Label | null = null;
    @property(Label) coinsLabel: Label | null = null;
    @property(Sprite) coinIcon: Sprite | null = null;
    @property({ tooltip: '金币图标与数字实际字宽之间的间距。' }) coinGap = 3;
    @property({ tooltip: '补偿统一字体的数字视觉中心，使金币与数字对齐。' }) coinVisualOffsetY = 3;
    @property(ProgressBar) experienceBar: ProgressBar | null = null;
    @property({ type: [Sprite] }) leafMarkers: Sprite[] = [];
    @property(Button) profileButton: Button | null = null;
    @property(Button) settingsButton: Button | null = null;
    @property(Button) backButton: Button | null = null;
    @property(Label) placeLabel: Label | null = null;
    @property(Label) backLabel: Label | null = null;
    private readonly profile = (): void => { this.node.emit(MAP_PROFILE); };
    private readonly settings = (): void => { this.node.emit(MAP_SETTINGS); };
    private readonly back = (): void => { this.node.emit(MAP_BACK); };
    private walletSignature = '';

    protected lateUpdate(): void {
        const label = this.coinsLabel, icon = this.coinIcon;
        if (!label?.renderData || !icon) return;
        const box = label.node.getComponent(UITransform)!, position = label.node.position;
        const iconBox = icon.node.getComponent(UITransform)!;
        const signature = [label.string, label.font?.uuid, label.fontSize, box.width, box.height,
            position.x, position.y, view.getScaleX(), iconBox.width, icon.node.scale.x,
            this.coinGap, this.coinVisualOffsetY].join('|');
        if (signature === this.walletSignature) return;
        const width = box.width, height = box.height, overflow = label.overflow;
        label.overflow = Label.Overflow.NONE; label.updateRenderData(true);
        const textWidth = Math.min(width, box.width);
        label.overflow = overflow; box.setContentSize(width, height); label.updateRenderData(true);
        label.node.getComponent(Widget)?.updateAlignment();
        const iconWidth = iconBox.width * icon.node.scale.x;
        icon.node.setPosition(label.node.position.x - textWidth / 2 - this.coinGap - iconWidth / 2,
            label.node.position.y + this.coinVisualOffsetY);
        this.walletSignature = signature;
    }

    protected onEnable(): void {
        if (EDITOR) return;
        this.profileButton?.node.on(Button.EventType.CLICK, this.profile, this);
        this.settingsButton?.node.on(Button.EventType.CLICK, this.settings, this);
        this.backButton?.node.on(Button.EventType.CLICK, this.back, this);
    }
    protected onDisable(): void {
        if (EDITOR) return;
        for (const [button, action] of [[this.profileButton, this.profile], [this.settingsButton, this.settings], [this.backButton, this.back]] as const)
            if (button && isValid(button, true)) button.node.off(Button.EventType.CLICK, action, this);
    }
    render(profile: LocalPlayProfile, canBack: boolean, language: GameLanguage = 'zh', appearance?: AdventurePreferences, place?: string): void {
        if (this.placeLabel) this.placeLabel.string = place || (language === 'en' ? 'World Map' : '世界地图');
        if (appearance && this.portrait) {
            const key = appearance.avatar + '/' + (appearance.avatarFrame || '');
            if (key !== this.portraitKey) {
                this.portraitKey = key;
                const portrait = this.portrait, frame = appearance.avatarFrame;
                void avatarSprite(appearance.avatar).then(image => {
                    if (!isValid(portrait, true) || this.portraitKey !== key) return;
                    portrait.spriteFrame = image; applyAvatarFrame(portrait, frame);
                }).catch(error => { if (this.portraitKey === key) this.portraitKey = ''; console.warn('[MapHeader] avatar', error); });
            }
        }
        const xp = journeyExperience(profile.character.experience);
        if (this.levelLabel) this.levelLabel.string = `Lv.${xp.level}`;
        if (this.coinsLabel) this.coinsLabel.string = String(profile.wallet.coins);
        if (this.experienceBar) {
            this.experienceBar.progress = xp.progress;
            if (this.experienceBar.barSprite) this.experienceBar.barSprite.node.active = xp.progress > 0;
        }
        this.leafMarkers.forEach((sprite, index) => { sprite.grayscale = (index + 1) / this.leafMarkers.length > xp.progress; });
        if (this.backButton) this.backButton.node.active = canBack;
        if (this.backLabel) this.backLabel.node.active = false;
    }
}
