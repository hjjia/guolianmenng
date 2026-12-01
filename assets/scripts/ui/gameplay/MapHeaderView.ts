import { _decorator, Button, Component, Label, Node, ProgressBar, Sprite, UITransform, Widget, isValid, view } from 'cc';
import { EDITOR } from 'cc/env';
import type { LocalPlayProfile } from '../../gameplay/application/LocalPlaySession';
import { journeyExperience } from '../../gameplay/levels/WorldCatalog';
import { MAP_BACK, MAP_PROFILE, MAP_SETTINGS } from './MapUiEvents';
import type { GameLanguage } from './GameText';
import type { AvatarId } from '../../gameplay/application/GardenWorkshop';
import { avatarSprite } from './FeatureAssets';
import { SharedPageHeaderView } from './SharedPageHeaderView';

const { ccclass, executeInEditMode, menu, property } = _decorator;

/** All serialized references live inside MapHeader.prefab; pages need no per-button bindings. */
@ccclass('MapHeaderView')
@executeInEditMode
@menu('UI/MapHeaderView')
export class MapHeaderView extends Component {
    @property(Node) sharedHeaderRoot: Node | null = null;
    @property({ tooltip: '世界共用头部显示经验等级；关卡页的标题和返回由 GardenMapNavigationView 绑定。' }) sharedTitleShowsLevel = false;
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
    @property(Label) backLabel: Label | null = null;
    @property(Label) pageTitle: Label | null = null;
    @property titleChinese = '世界';
    @property titleEnglish = 'World';
    @property alignCoinToText = true;
    @property fullSafeArea = false;
    @property(Sprite) portrait: Sprite | null = null;
    private portraitId = '';
    private portraitVersion = 0;
    private readonly profile = (): void => { this.node.emit(MAP_PROFILE); };
    private readonly settings = (): void => { this.node.emit(MAP_SETTINGS); };
    private readonly back = (): void => { this.node.emit(MAP_BACK); };
    private walletSignature = '';

    protected lateUpdate(): void {
        if (!this.alignCoinToText) return;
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

    private bindSharedHeader(): void {
        if (this.sharedHeaderRoot) {
            const shared = this.sharedHeaderRoot.getComponent(SharedPageHeaderView);
            if (!shared?.title || !shared.coins || !shared.returnButton) throw Error('地图公共头部缺少原生绑定。');
            this.coinsLabel = shared.coins;
            this.levelLabel = this.sharedTitleShowsLevel ? shared.title : null;
            this.pageTitle = null;
            this.backButton = this.sharedTitleShowsLevel ? shared.returnButton : null;
            this.backLabel = null;
        }
    }
    protected onEnable(): void {
        this.bindSharedHeader();
        if (EDITOR) {
            if (!this.sharedHeaderRoot && this.backButton) this.backButton.node.active = this.node.scene?.name === 'ParkMapNew';
            return;
        }
        this.profileButton?.node.on(Button.EventType.CLICK, this.profile, this);
        this.settingsButton?.node.on(Button.EventType.CLICK, this.settings, this);
        this.backButton?.node.on(Button.EventType.CLICK, this.back, this);
    }
    protected onDisable(): void {
        this.portraitVersion++; this.portraitId = '';
        if (EDITOR) return;
        for (const [button, action] of [[this.profileButton, this.profile], [this.settingsButton, this.settings], [this.backButton, this.back]] as const)
            if (button && isValid(button, true)) button.node.off(Button.EventType.CLICK, action, this);
    }
    render(profile: LocalPlayProfile, canBack: boolean, language: GameLanguage = 'zh', avatar: AvatarId = 'boy'): void {
        this.bindSharedHeader();
        if (this.portrait && this.portraitId !== avatar) {
            const version = ++this.portraitVersion; this.portraitId = avatar;
            void avatarSprite(avatar).then(frame => {
                if (version === this.portraitVersion && isValid(this, true) && this.portrait) this.portrait.spriteFrame = frame;
            }).catch(error => { if (version === this.portraitVersion) this.portraitId = ''; console.warn('[MapHeader] 头像加载失败', error); });
        }
        if (this.pageTitle) this.pageTitle.string = language === 'en' ? this.titleEnglish : this.titleChinese;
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
