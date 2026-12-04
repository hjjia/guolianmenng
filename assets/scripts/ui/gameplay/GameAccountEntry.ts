import { _decorator, Button, Component, game, isValid, Label, Node, sys } from 'cc';
import { openGameAccount } from './GameAccountDialog';
import { gameAccount, PLAYER_IDENTITY_CHANGED } from './GameAccountRuntime';
import { playerDisplayProfile } from './PlayerIdentity';
import { PlayerPortraitView } from './PlayerPortraitView';
import { loadPreferences } from './controllers/AdventurePreferences';
const { ccclass, property } = _decorator;
@ccclass('GameAccountEntry')
export class GameAccountEntry extends Component {
    @property(Button) button: Button | null = null;
    @property(Label) statusLabel: Label | null = null;
    @property(Label) identityLabel: Label | null = null;
    @property(PlayerPortraitView) playerPortrait: PlayerPortraitView | null = null;
    @property(Node) overlayRoot: Node | null = null;
    private opening = false;
    protected onEnable(): void {
        this.button!.node.on(Button.EventType.CLICK, this.open, this);
        game.on(PLAYER_IDENTITY_CHANGED, this.render, this);
        this.render();
    }
    private render(): void {
        const appearance = loadPreferences(sys.localStorage);
        this.playerPortrait?.show(appearance.avatar, appearance.avatarFrame);
        const account = gameAccount();
        const profile = playerDisplayProfile();
        this.identityLabel!.string = profile?.display_name || (appearance.language === 'en' ? 'Explorer' : '果园旅人');
        this.statusLabel!.string = account?.mode !== 'wechat' ? '账号与存档' : profile?.source === 'wechat' ? '换头像' : '授权微信头像';
    }
    private async open(): Promise<void> {
        if (this.opening || !this.overlayRoot?.parent) return;
        this.opening = true;
        const profile = this.overlayRoot;
        try {
            await openGameAccount(profile.parent!, () => {
                this.opening = false;
                if (isValid(profile, true)) profile.active = true;
            });
            if (isValid(profile, true)) profile.active = false;
        }
        catch { this.opening = false; if (this.statusLabel && isValid(this.statusLabel, true)) this.statusLabel.string = '暂未打开，请重试'; }
    }
    protected onDisable(): void {
        game.off(PLAYER_IDENTITY_CHANGED, this.render, this);
        if (this.button && isValid(this.button, true)) this.button.node.off(Button.EventType.CLICK, this.open, this);
    }
}
