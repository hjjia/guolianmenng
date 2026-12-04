import { _decorator, Button, Component, isValid, Label, sys } from 'cc';
import { AvatarItem, backpackItems } from '../../gameplay/application/BackpackCatalog';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { activeCampaign } from '../../gameplay/levels/LocalLevelCatalog';
import { gameStorage } from './GameAccountRuntime';
import { loadPreferences, savePreferences } from './controllers/AdventurePreferences';
import { choosePortraitSource, usesWechatPortrait, wechatDisplayProfile } from './PlayerIdentity';
import { PlayerPortraitView } from './PlayerPortraitView';

const { ccclass, property } = _decorator;
@ccclass('PlayerAvatarPicker')
export class PlayerAvatarPicker extends Component {
    @property(PlayerPortraitView) wechatPhoto: PlayerPortraitView = null!;
    @property(PlayerPortraitView) costumePhoto: PlayerPortraitView = null!;
    @property(Button) wechatButton: Button = null!;
    @property(Button) costumeButton: Button = null!;
    @property(Button) previous: Button = null!;
    @property(Button) next: Button = null!;
    @property(Label) wechatCaption: Label = null!;
    @property(Label) costumeCaption: Label = null!;
    @property(Label) selectionStatus: Label = null!;
    completed?: () => void;
    private app!: LocalPlaySession;
    private costumes: AvatarItem[] = [];
    private index = 0;
    private saving = false;

    protected onLoad(): void {
        this.wechatButton.node.on(Button.EventType.CLICK, () => this.choose('wechat'), this);
        this.costumeButton.node.on(Button.EventType.CLICK, () => this.choose('costume'), this);
        this.previous.node.on(Button.EventType.CLICK, () => this.browse(-1), this);
        this.next.node.on(Button.EventType.CLICK, () => this.browse(1), this);
    }
    protected onEnable(): void {
        this.app = LocalPlaySession.browse(gameStorage(), activeCampaign());
        const prefs = loadPreferences(sys.localStorage);
        this.costumes = backpackItems(this.app.snapshot(), prefs.avatar).filter((item): item is AvatarItem => item.category === 'avatars');
        this.index = Math.max(0, this.costumes.findIndex(item => item.equipped));
        this.render();
    }
    private browse(delta: number): void {
        if (this.saving) return;
        this.index = (this.index + delta + this.costumes.length) % this.costumes.length;
        this.render();
    }
    private render(): void {
        const prefs = loadPreferences(sys.localStorage), item = this.costumes[this.index];
        const wechat = usesWechatPortrait();
        this.wechatPhoto.show(prefs.avatar, prefs.avatarFrame, 'wechat');
        this.costumePhoto.show(item.avatar, prefs.avatarFrame, 'costume');
        this.wechatCaption.string = '微信头像';
        this.costumeCaption.string = item.name[prefs.language];
        this.selectionStatus.string = wechat ? '正在使用微信头像' : '正在使用' + this.costumes.find(c => c.equipped)!.name[prefs.language];
        this.previous.interactable = this.next.interactable = this.costumes.length > 1;
    }
    private async choose(source: 'wechat' | 'costume'): Promise<void> {
        const profile = wechatDisplayProfile();
        if (this.saving || !profile) return;
        this.saving = true;
        try {
            const item = this.costumes[this.index];
            if (source === 'costume' && !item.equipped) {
                const ok = await gameTransaction(this.app, () => this.app.setEquipment({ avatar: item.avatar }));
                if (!ok) throw new Error('avatar unavailable');
                if (wechatDisplayProfile()?.player_id !== profile.player_id) return;
                const prefs = loadPreferences(sys.localStorage);
                prefs.avatar = item.avatar;
                if (!savePreferences(sys.localStorage, prefs)) throw new Error('preference unavailable');
            }
            choosePortraitSource(source, profile);
            if (isValid(this, true) && this.node.activeInHierarchy) this.completed?.();
        } catch {
            if (isValid(this, true)) this.selectionStatus.string = '头像未切换，请重试';
        } finally { this.saving = false; }
    }
}
