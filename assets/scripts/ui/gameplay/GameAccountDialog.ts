import { _decorator, Button, Component, instantiate, isValid, Label, Layout, Node, Prefab, sys, UITransform, view } from 'cc';
import { NativeUserButton } from '../../gameplay/platform/gameapi/wechat';
import { AccountError } from '../../gameplay/platform/gameapi/types';
import { ensureGameAccount, authenticateGameAccount, accountMessage, GameAccount, developmentLoginAvailable, gameAccount, gameSyncStatus, gameAccountAuthenticated, observeGameSync, showAccountDiagnostics } from './GameAccountRuntime';
import { loadAssetBundle } from './AssetBundleLoader';
import { currentScreenInsets } from './SafeAreaLayout';
import { DialogSkinFrame } from './DialogSkinFrame';
import { wechatProfileButtonRect } from './WechatProfileButton';
import { PlayerAvatarPicker } from './PlayerAvatarPicker';
const { ccclass, property } = _decorator;
const profileSetupMessage = '游戏的微信头像授权暂未配置好，请稍后再试';

async function loadAccountDialog(parent: Node): Promise<GameAccountDialog | null> {
    const bundle = await loadAssetBundle('dialog-ui');
    const prefab = await new Promise<Prefab>((resolve, reject) => bundle.load('dialogs/DialogAccount', Prefab, (error, value) => error || !value ? reject(error || new Error('Account dialog asset missing')) : resolve(value)));
    if (!isValid(parent, true)) return null;
    const node = instantiate(prefab); node.active = false; node.parent = parent;
    const dialog = node.getComponent(GameAccountDialog);
    if (!dialog) { node.destroy(); throw new Error('GameAccountDialog binding missing'); }
    return dialog;
}

export async function openGameAccount(parent: Node, continued: () => void = () => {}): Promise<void> {
    const dialog = await loadAccountDialog(parent);
    if (!dialog) return;
    dialog.continued = continued;
    dialog.node.active = true;
}

export async function confirmRankingProfile(parent: Node, purpose: 'ranking'|'pk' = 'ranking'): Promise<boolean> {
    if (sys.platform !== sys.Platform.WECHAT_GAME && gameAccount()?.mode !== 'wechat') return true;
    const account = gameAccountAuthenticated() ? gameAccount()! : await authenticateGameAccount();
    const player = account.client.current();
    if (account.mode !== 'wechat' || !player) return false;
    const profile = player.profileLoaded ? player.profile : await account.client.readProfile();
    if (profile.source === 'wechat') return true;
    const dialog = await loadAccountDialog(parent);
    if (!dialog) return false;
    return new Promise(resolve => {
        dialog.pkConsent = purpose === 'pk';
        dialog.rankingResult = saved => {
            const current = account.client.current();
            resolve(saved && current?.player.id === player.player.id && current.profile.source === 'wechat');
        };
        dialog.node.active = true;
    });
}

/** Cocos owns the visible layout; the native WeChat authorization hit area follows it. */
@ccclass('GameAccountDialog')
export class GameAccountDialog extends Component {
    @property(Node) panel: Node | null = null;
    @property(Node) shell: Node | null = null;
    @property(Node) backdrop: Node | null = null;
    @property(Label) titleLabel: Label | null = null;
    @property(Label) statusLabel: Label | null = null;
    @property(Node) profileConfirmation: Node | null = null;
    @property(Label) confirmationDetail: Label | null = null;
    @property(PlayerAvatarPicker) avatarPicker: PlayerAvatarPicker = null!;
    @property({ type: Layout, tooltip: '正文高度由原生 Layout 及其子节点尺寸决定，外框随正文收拢。' }) contentLayout: Layout | null = null;
    @property(Layout) actionsLayout: Layout | null = null;
    @property(Button) loginButton: Button | null = null;
    @property(Button) authorizeButton: Button | null = null;
    @property(Button) continueButton: Button | null = null;
    @property(Label) continueLabel: Label | null = null;
    @property(Button) privacyButton: Button | null = null;
    @property({ min: 0 }) safeMargin = 24;
    continued: () => void = () => {};
    pkConsent = false;
    rankingResult?: (saved: boolean) => void;
    private account: GameAccount | null = null;
    private native: NativeUserButton | null = null;
    private alive = true;
    private operation: 'login' | 'authorize' | 'profile' | null = null;
    private profileStep: 'privacy' | 'native' | 'settings' = 'privacy';
    private profileFeedback = '';
    private justSaved = false;
    private get busy(): boolean { return this.operation !== null; }
    private frame: DialogSkinFrame | null = null;
    private revision = 0;
    private bounds = '';
    private nativeUnavailable = false;
    private stopObservingSync?: () => void;
    protected onLoad(): void {
        this.frame = this.shell?.getComponentInChildren(DialogSkinFrame) || null;
        if (!this.frame?.titleLabel || !this.frame.closeRoot || !this.panel || !this.backdrop
            || !this.statusLabel || !this.profileConfirmation || !this.confirmationDetail || !this.loginButton || !this.authorizeButton
            || !this.continueButton || !this.continueLabel || !this.privacyButton || !this.contentLayout || !this.actionsLayout) throw new Error('Account dialog native bindings missing');
        this.titleLabel = this.frame.titleLabel;
        this.avatarPicker.completed = () => this.finish();
        this.frame.closeRoot.on(Node.EventType.TOUCH_END, this.finish, this);
        this.loginButton!.node.on(Button.EventType.CLICK, this.login, this);
        this.authorizeButton!.node.on(Button.EventType.CLICK, this.prepareProfile, this);
        this.continueButton!.node.on(Button.EventType.CLICK, this.finish, this);
        this.privacyButton!.node.on(Button.EventType.CLICK, this.openPrivacy, this);
        view.on('canvas-resize', this.layout, this); this.layout();
        this.render();
        this.stopObservingSync = observeGameSync(() => { if (this.alive && this.account && !this.busy) this.render(); });
        void ensureGameAccount().then(async value => {
            if (!this.alive) return;
            this.account = value;
            this.render();
            const revision = this.revision;
            if (value.mode === 'wechat' && await value.profilePrivacyReady() && this.alive && this.revision === revision && !this.busy) {
                this.profileStep = 'native'; this.render();
            }
        }, error => { if (this.alive && !this.busy) this.render(error); });
    }
    private render(loginError?: unknown): void {
        const value = this.account?.client.current();
        const preview = this.account?.mode === 'development' || !this.account && developmentLoginAvailable();
        const authenticated = !!this.account && (preview ? this.account.client.hasCredentials() : gameAccountAuthenticated());
        const saved = value?.profile.source === 'wechat';
        const confirmed = this.justSaved && saved && authenticated;
        const choosing = !!saved && !preview && !confirmed && !this.busy;
        if (this.titleLabel) this.titleLabel.string = this.pkConsent ? '好友挑战资料' : this.rankingResult ? '排行榜资料' : choosing ? '换头像' : preview ? '开发者账号' : authenticated ? '微信资料' : '微信账号';
        this.avatarPicker.node.active = choosing;
        this.profileConfirmation!.active = !!confirmed;
        if (confirmed) this.confirmationDetail!.string = value!.profile.display_name;
        this.statusLabel!.node.active = !confirmed;
        this.loginButton!.node.active = !authenticated || this.operation === 'login';
        this.authorizeButton!.node.active = !!authenticated && !preview && !confirmed && this.operation !== 'login';
        this.privacyButton!.node.active = !preview;
        const loginCaption = this.loginButton!.node.getComponentInChildren(Label);
        if (loginCaption) loginCaption.string = this.operation === 'login' ? '正在连接…' : preview ? '开发者登录' : '微信登录';
        this.authorizeButton!.interactable = !this.busy;
        this.loginButton!.interactable = !this.busy;
        this.continueButton!.interactable = true;
        this.privacyButton!.interactable = !this.busy;
        this.continueLabel!.string = this.pkConsent ? '返回挑战' : this.rankingResult ? '返回地图' : '继续游戏';
        const caption = this.authorizeButton!.node.getComponentInChildren(Label);
        if (caption) caption.string = this.operation === 'profile' ? '正在保存…' : this.operation === 'authorize' ? '等待微信确认…'
            : this.profileStep === 'settings' ? '打开微信授权设置' : saved ? '更新微信头像昵称' : '授权微信头像昵称';
        this.statusLabel!.string = this.operation === 'login' ? '正在连接账号并同步游戏数据…' : this.operation === 'profile' ? '正在同步微信头像和昵称…'
            : preview ? value ? '已连接本地后台，当前使用开发身份' : '连接开发后台，使用默认开发者账号'
                : this.pkConsent ? '接受后，对手可以看到你的微信头像和昵称。' : this.rankingResult ? '授权后即可查看排名。其他玩家会在榜上看到你的微信头像和昵称。'
                : saved ? '点选头像，昵称和头像框会保留' : authenticated ? '授权后，在地图和我的旅程显示头像和昵称' : '连接账号后可设置头像昵称，当前可继续游戏';
        const sync = gameSyncStatus();
        const issue = loginError ?? sync.code;
        if (!this.busy && !this.rankingResult && (issue || sync.conflicts)) {
            if (showAccountDiagnostics()) {
                this.statusLabel!.string = issue ? accountMessage(issue) : `已恢复确认进度，${sync.conflicts} 项离线冲突记录已保留`;
            }
        } else if (!this.busy && sync.pending && !this.rankingResult) this.statusLabel!.string = '游戏进度已保存在本机，联网后会自动同步';
        if (this.operation === 'authorize') this.statusLabel!.string = '请在微信中确认授权';
        else if (!this.busy && this.profileFeedback) this.statusLabel!.string = this.profileFeedback;
        this.layout();
        if (!this.authorizeButton!.node.activeInHierarchy || this.profileStep !== 'native') this.clearNative();
        else if (!this.busy) this.mountNative();
    }
    async login(): Promise<void> {
        if (this.busy) return;
        this.operation = 'login'; this.clearNative(); this.render(); const revision = ++this.revision;
        try {
            const account = await authenticateGameAccount();
            if (!this.alive || revision !== this.revision) return;
            this.account = account; this.operation = null; this.render();
        } catch (error) { if (this.alive && revision === this.revision) { this.operation = null; this.render(error); } }
    }
    async prepareProfile(): Promise<void> {
        if (this.busy || this.native || !this.account || this.account.mode !== 'wechat') return;
        const account = this.account;
        const settings = this.profileStep === 'settings';
        this.operation = 'authorize'; this.profileFeedback = ''; this.render(); const revision = ++this.revision;
        try {
            if (await account.syncAuthorizedProfile(settings)) {
                if (this.alive && revision === this.revision) this.showProfileSaved();
                return;
            }
            if (!this.alive || revision !== this.revision) return;
            this.operation = null;
            this.profileStep = settings ? 'settings' : 'native';
            this.profileFeedback = settings ? '头像昵称权限仍未开启，可重新设置或返回' : '再点一次「授权微信头像昵称」，在微信中确认';
            this.nativeUnavailable = false; this.render();
        } catch (error) {
            if (!this.alive || revision !== this.revision) return;
            this.operation = null;
            this.profileFeedback = settings ? '微信授权设置未完成，可重试或返回' : '微信授权未完成，可重试或返回';
            if (error instanceof AccountError && error.code === 'profile_setup_missing') this.profileFeedback = profileSetupMessage;
            if (error instanceof AccountError && error.code === 'privacy_unavailable') this.profileFeedback = '当前微信版本暂不支持资料授权，请更新微信';
            this.render();
        }
    }
    private buttonRect(): { left: number; top: number; width: number; height: number } {
        return wechatProfileButtonRect(this.authorizeButton!.node);
    }
    private showProfileSaved(): void {
        this.profileFeedback = '';
        if (this.rankingResult) { this.close(true); return; }
        this.operation = null;
        this.justSaved = true;
        this.render();
    }
    private mountNative(): void {
        if (this.nativeUnavailable || !this.account || this.account.mode !== 'wechat' || !this.alive || !this.authorizeButton!.node.activeInHierarchy) return;
        const rect = this.buttonRect(), bounds = JSON.stringify(rect);
        if (this.native && bounds === this.bounds) return;
        this.clearNative(); this.bounds = bounds;
        try { this.native = this.account.createProfileButton(rect, status => {
            if (!this.alive) return;
            if (status === 'saved') { this.showProfileSaved(); return; }
            this.operation = null; this.clearNative();
            if (status === 'denied') {
                this.profileStep = this.account?.mode === 'wechat' && this.account.canOpenProfileSettings ? 'settings' : 'native';
                this.profileFeedback = this.profileStep === 'settings' ? '头像昵称未授权，可打开微信设置或返回' : '头像昵称未授权，可重试或返回';
                if (!this.rankingResult) {
                    try { this.account!.client.skipProfilePrompt(); } catch { /* Keep the retry available if local storage is full. */ }
                }
            } else if (status === 'failed') {
                this.profileFeedback = '头像昵称未保存，可重试或返回';
            } else {
                this.profileStep = 'privacy';
                this.profileFeedback = status === 'setup' ? profileSetupMessage
                    : status === 'privacy' ? '需要先确认微信隐私指引，请点击授权' : '微信未返回头像昵称，请重试';
            }
            this.render();
        }, () => {
            if (!this.alive) return;
            this.native?.hide?.();
            this.operation = 'profile'; this.render();
        }); } catch (error) {
            this.nativeUnavailable = true;
            console.warn('[GameAccountDialog] 原生资料按钮暂不可用', error);
            this.statusLabel!.string = this.profileFeedback = '微信授权按钮暂不可用，可重试或返回';
        }
    }
    protected lateUpdate(): void {
        this.actionsLayout!.updateLayout(); this.contentLayout!.updateLayout();
        if (this.frame!.bodyHeight !== this.contentLayout!.node.getComponent(UITransform)!.height) this.layout();
        if (this.native && !this.busy && this.bounds !== JSON.stringify(this.buttonRect())) this.mountNative();
    }
    private clearNative(): void { this.native?.destroy(); this.native = null; this.bounds = ''; }
    private finish(): void {
        this.close(false);
    }
    private close(saved: boolean): void {
        if (!this.alive) return;
        const result = this.rankingResult;
        this.rankingResult = undefined;
        this.node.active = false; this.node.destroy();
        if (result) result(saved);
        else this.continued();
    }
    private openPrivacy(): void { if (this.account?.mode === 'wechat') this.account.openPrivacy(); }
    private readonly layout = (): void => {
        const visible = view.getVisibleSize(), insets = currentScreenInsets();
        this.node.getComponent(UITransform)!.setContentSize(visible.width, visible.height);
        this.backdrop!.getComponent(UITransform)!.setContentSize(visible.width, visible.height);
        this.actionsLayout!.updateLayout(); this.contentLayout!.updateLayout();
        this.frame!.bodyHeight = this.contentLayout!.node.getComponent(UITransform)!.height;
        this.frame!.rebuild();
        const frameBox = this.frame!.node.getComponent(UITransform)!;
        this.shell!.getComponent(UITransform)!.setContentSize(frameBox.width, frameBox.height);
        const box = this.panel!.getComponent(UITransform)!;
        box.setContentSize(frameBox.width, frameBox.height);
        const scale = Math.min(1, (visible.width - insets.left - insets.right - this.safeMargin * 2) / box.width, (visible.height - insets.top - insets.bottom - this.safeMargin * 2) / box.height);
        this.panel!.setScale(scale, scale, 1); this.panel!.setPosition((insets.left - insets.right) / 2, (insets.bottom - insets.top) / 2);
    };
    protected onDisable(): void { this.alive = false; this.revision++; this.clearNative(); this.stopObservingSync?.(); }
    protected onDestroy(): void {
        this.rankingResult?.(false);
        this.alive = false; this.revision++; this.clearNative(); this.stopObservingSync?.();
        if (this.frame?.closeRoot && isValid(this.frame.closeRoot, true)) this.frame.closeRoot.off(Node.EventType.TOUCH_END, this.finish, this);
        view.off('canvas-resize', this.layout, this);
    }
}
