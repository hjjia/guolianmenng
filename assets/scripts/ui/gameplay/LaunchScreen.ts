import { openFriendPk } from './FriendPkPanel';
import { installPkInvitations, observePkInvitations, takePkInvitation } from './FriendPkData';
import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { _decorator, Animation, Button, Color, Component, Director, director, Graphics, JsonAsset, Label, Node, Sprite, UIOpacity, isValid, sys } from 'cc';
import { EDITOR } from 'cc/env';
import { launchAccountProvider, LaunchLoginMethod, validLaunchIdentity } from '../../gameplay/application/LaunchAccount';
import { LaunchViewport } from './LaunchViewport';
import { atlasPreviewMode, loadAdventureScene, preloadAdventureScene, prepareBattle, selectGardenMap, warmLaunchGarden } from './SceneNavigation';
import { configureSceneEnvironment } from './controllers/SceneEnvironment';
import { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } from '../../gameplay/application/LocalPlaySession';
import { ProfileReadError, profileReadDiagnostic, readStoredProfile } from '../../gameplay/application/ProfileRepository';
import { activeCampaign } from '../../gameplay/levels/LocalLevelCatalog';
import { returningGarden } from './MapPageModel';
import { loadPreferences } from './controllers/AdventurePreferences';
import { currentRunInfo } from '../../gameplay/application/DeferredBattle';
import { BROOK_CHAPTER } from '../../gameplay/levels/fruit/BrookCampaign';
import { GARDEN_PLAYTEST, gardenFrontier, gardenLevelId } from '../../gameplay/levels/WorldCatalog';
import type { AdventureScene } from './SceneNavigation';
import { accountMessage, gameAccount, gameAccountConfiguration, gameStorage,
    installGameAccount, startGameAccountSync, observeGameSync, holdGameSyncRestore, showAccountDiagnostics, usesWechatCloud } from './GameAccountRuntime';
import { openGameAccount } from './GameAccountDialog';
import type { DevelopmentSettings } from '../../gameplay/platform/gameapi/browser-preview';
import type { AccountConfig } from '../../gameplay/platform/gameapi/types';

const { ccclass, executeInEditMode, menu, property } = _decorator;
interface LaunchConfiguration { title?: string; platformNotice?: string[]; userAgreementUrl?: string; privacyPolicyUrl?: string; showAccountEntry?: boolean; showPolicyLinks?: boolean; account?: AccountConfig; developmentAccount?: DevelopmentSettings; }

@ccclass('LaunchScreen')
@executeInEditMode
@menu('UI/LaunchScreen')
export class LaunchScreen extends Component {
    @property(LaunchViewport) viewport: LaunchViewport | null = null;
    @property(JsonAsset) configuration: JsonAsset | null = null;
    @property(Sprite) background: Sprite | null = null;
    @property(Node) logo: Node | null = null;
    @property(Button) startButton: Button | null = null;
    @property(Label) startCaption: Label | null = null;
    @property(Button) accountButton: Button | null = null;
    @property(Label) accountCaption: Label | null = null;
    @property(Node) policyLinks: Node | null = null;
    @property(Label) notice: Label | null = null;
    @property(Label) status: Label | null = null;
    @property(Node) accountLayer: Node | null = null;
    @property(Node) accountPanel: Node | null = null;
    @property(Button) closeButton: Button | null = null;
    @property(Button) wechatButton: Button | null = null;
    @property(Button) phoneButton: Button | null = null;
    @property(Button) consentButton: Button | null = null;
    @property(Graphics) consentGraphic: Graphics | null = null;
    @property(Label) accountStatus: Label | null = null;
    @property({ type: [Button] }) agreementButtons: Button[] = [];
    @property({ type: [Button] }) privacyButtons: Button[] = [];
    @property({ tooltip: '编辑器中预览账号弹框。运行时从主画面开始。' }) previewAccountPanel = false;
    @property({ min: 0, tooltip: '启动页数据同步完成提示的显示秒数。' }) syncNoticeDuration = 2;
    ready = false;
    busy = false;
    consent = false;
    private alive = true;
    private previewReset = false;
    private revision = 0;
    private editorSignature = '';
    private archiveDiagnostic: string | null = null;
    private stopObservingSync?: () => void;
    private releaseWarmGarden?: () => void;
    private readonly bindings: { button: Button; action: () => void }[] = [];
    private get config(): LaunchConfiguration { return gameAccountConfiguration(this.configuration?.json || {}); }

    protected onLoad(): void {
        if (!EDITOR) this.previewReset = configureSceneEnvironment();
        if (!EDITOR) installGameAccount(this.config.account, this.config.developmentAccount);
        this.notice!.string = (this.config.platformNotice || []).join('\n');
        if (this.accountLayer) this.accountLayer.active = EDITOR && this.previewAccountPanel;
        this.drawGlyphs(); this.layout(); this.refreshAccounts();
        if (!EDITOR) {
            this.status?.node.on(Node.EventType.TOUCH_END, this.copyArchiveDiagnostic, this);
            this.bind(this.startButton, () => { void this.begin(); });
            this.bind(this.accountButton, () => this.openAccount());
            this.bind(this.closeButton, () => this.closeAccount());
            this.bind(this.wechatButton, () => { void this.signIn('wechat'); });
            this.bind(this.phoneButton, () => { void this.signIn('phone'); });
            this.bind(this.consentButton, () => { if (!this.busy) { this.consent = !this.consent; this.refreshAccounts(); } });
            this.agreementButtons.forEach(b => this.bind(b, () => this.openPolicy('userAgreementUrl')));
            this.privacyButtons.forEach(b => this.bind(b, () => this.openPolicy('privacyPolicyUrl')));
            this.stopObservingSync = observeGameSync(status => {
                if (!this.alive) return;
                this.refreshAccounts();
                if (this.busy || this.archiveDiagnostic || !this.status) return;
                this.unschedule(this.clearSyncNotice);
                if (status.state === 'syncing' && status.pending) this.status.string = '正在同步游戏数据…';
                else if (status.state === 'ready') { this.status.string = '数据已同步'; this.scheduleOnce(this.clearSyncNotice, this.syncNoticeDuration); }
                else if (status.code && usesWechatCloud(this.config.account) && showAccountDiagnostics()) this.status.string = accountMessage(status.code);
                else this.status.string = '';
            });
        }
        this.ready = true;
    }
    private stopPkInvites?:()=>void;
    private readonly openInvitation=():void=>{
        if(!this.alive||this.busy||this.node.getChildByName('FriendPkPanel'))return;
        const invite=takePkInvitation();
        if(invite)void openFriendPk(this.node,{level:'fruit.intro.001',invite},this.openInvitation)
            .catch(()=>{if(this.alive&&this.status)this.status.string='挑战资源暂未加载，请从分享卡重试';});
    };
    protected start(): void {
        if (!EDITOR) director.once(Director.EVENT_AFTER_DRAW, this.onLaunchDrawn, this);
    }
    private onLaunchDrawn(): void {
        installPkInvitations();
        this.stopPkInvites=observePkInvitations(this.openInvitation);
        startGameAccountSync();
        this.openInvitation();
        if (GARDEN_PLAYTEST.brook || GARDEN_PLAYTEST.atlas) void this.begin();
        else if (!this.busy && !this.previewReset && !atlasPreviewMode()) {
            // The actual tap resolves the current archive again, including any intervening cloud restore.
            this.releaseWarmGarden = warmLaunchGarden();
        }
    }
    protected update(): void {
        if (!EDITOR) return;
        const signature = `${this.previewAccountPanel}:${JSON.stringify(this.config)}`;
        if (signature === this.editorSignature) return;
        this.editorSignature = signature;
        if (this.accountLayer) this.accountLayer.active = this.previewAccountPanel;
        if (this.notice) this.notice.string = (this.config.platformNotice || []).join('\n');
        this.layout(); this.refreshAccounts();
    }
    protected onDestroy(): void {
        this.stopPkInvites?.();
        this.alive = false; this.revision++;
        director.off(Director.EVENT_AFTER_DRAW, this.onLaunchDrawn, this);
        this.releaseWarmGarden?.();
        this.stopObservingSync?.(); this.unschedule(this.clearSyncNotice);
        const statusNode = this.status && isValid(this.status, true) ? this.status.node : null;
        if (statusNode && isValid(statusNode, true)) statusNode.off(Node.EventType.TOUCH_END, this.copyArchiveDiagnostic, this);
        for (const { button, action } of this.bindings) if (isValid(button, true) && button.node) button.node.off(Button.EventType.CLICK, action, this);
    }
    private bind(button: Button | null, action: () => void): void {
        if (!button) return;
        button.node.on(Button.EventType.CLICK, action, this); this.bindings.push({ button, action });
    }
    layout(): void {
        if (!this.viewport) throw new Error('LaunchScreen: bind the native LaunchViewport component.');
        this.viewport.fit();
    }
    async begin(): Promise<void> {
        if (this.busy || this.accountLayer?.active) return;
        this.busy = true; this.startCaption!.string = '正在启程…'; this.refreshAccounts();
        this.archiveDiagnostic = null;
        if (this.status) this.status.string = '';
        let destination: AdventureScene;
        try {
            destination = this.resumeDestination();
        } catch (error) {
            console.warn('[LaunchScreen] 档案校验失败', error);
            const code = error instanceof ProfileReadError ? error.issue.code : 'S99';
            this.retryStart(`暂时无法读取存档（${code}）\n原档案已保留，点此复制诊断`);
            return;
        }
        try {
            if (destination === 'GardenMap') {
                await loadAdventureScene(destination, holdGameSyncRestore);
                return;
            }
            await preloadAdventureScene(destination);
            if (!this.alive) return;
            holdGameSyncRestore();
            if (GARDEN_PLAYTEST.brook) {
                const app = LocalPlaySession.browse(gameStorage(), activeCampaign());
                const profile = app.snapshot(), current = currentRunInfo(profile);
                const id = current?.context.chapterId === BROOK_CHAPTER && current.board.status === 'ready' ? current.context.levelId
                    : gardenLevelId(BROOK_CHAPTER, gardenFrontier(BROOK_CHAPTER, profile.levels));
                await prepareBattle(id, app.previewLevel(id));
                if (!this.alive) return;
                await gameTransaction(app, () => app.resumeOrStart(id));
            }
            await loadAdventureScene(destination);
        } catch (error) {
            console.warn('[LaunchScreen] 场景准备失败', error);
            this.retryStart('场景暂时无法加载，请重试');
        }
    }
    private resumeDestination(): AdventureScene {
        const campaign = activeCampaign(), key = campaign.saveKey || LOCAL_PLAY_SAVE_KEY;
        let archived: string | null = null;
        try {
            archived = readStoredProfile(gameStorage(), key);
            if (archived === null && this.previewReset && !GARDEN_PLAYTEST.atlas) return 'Battle';
            // Validate migrations in a copy, then use that same archive to find a returning player's garden.
            const draft = new Map([[key, archived]]);
            const session = archived === null ? null : LocalPlaySession.browse({
                getItem: name => draft.get(name) ?? null,
                setItem: (name, value) => { draft.set(name, value); },
            }, campaign);
            if (GARDEN_PLAYTEST.brook) return 'Battle';
            if (atlasPreviewMode()) return 'AtlasMap';
            const preferences = loadPreferences(sys.localStorage);
            selectGardenMap(returningGarden(preferences, session?.snapshot()));
            return 'GardenMap';
        } catch (error) {
            this.archiveDiagnostic = profileReadDiagnostic(error, archived);
            throw error;
        }
    }
    private readonly clearSyncNotice = (): void => { if (this.alive && !this.busy && !this.archiveDiagnostic && this.status) this.status.string = ''; };
    private readonly copyArchiveDiagnostic = (): void => {
        if (this.busy || !this.archiveDiagnostic) return;
        const done = (): void => { if (this.alive && this.status) this.status.string = '诊断已复制，请反馈给我们\n原档案保持不变'; };
        const failed = (): void => { if (this.alive && this.status) this.status.string = '诊断复制失败，请重试\n原档案保持不变，点此复制诊断'; };
        const host = globalThis as unknown as { wx?: { setClipboardData?(options: { data: string; success: () => void; fail: () => void }): void } };
        try {
            if (host.wx?.setClipboardData) host.wx.setClipboardData({ data: this.archiveDiagnostic, success: done, fail: failed });
            else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) void navigator.clipboard.writeText(this.archiveDiagnostic).then(done, failed);
            else failed();
        } catch { failed(); }
    };
    private retryStart(message: string): void {
        if (!this.alive) return;
        this.busy = false; this.startCaption!.string = '重新启程';
        if (this.status) this.status.string = message;
        this.refreshAccounts();
    }
    openAccount(): void {
        if (this.busy || !this.accountLayer || this.config.showAccountEntry === false) return;
        if (gameAccount()) {
            this.busy = true; this.refreshAccounts();
            void openGameAccount(this.node, () => { if (this.alive) { this.busy = false; this.refreshAccounts(); } })
                .catch(() => { if (this.alive) { this.busy = false; this.refreshAccounts(); if (this.status) this.status.string = '账号界面暂未打开，请重试'; } });
            return;
        }
        this.accountLayer.active = true; this.refreshAccounts();
    }
    closeAccount(): void {
        if (!this.busy && this.accountLayer) { this.accountLayer.active = false; this.refreshAccounts(); }
    }
    refreshAccounts(): void {
        const provider = launchAccountProvider(), current = provider?.currentAccount?.();
        for (const node of [this.startButton?.node, this.accountButton?.node, this.policyLinks, this.status?.node]) {
            if (node) node.active = !this.accountLayer?.active;
        }
        if (this.accountButton) this.accountButton.node.active = this.config.showAccountEntry !== false && !this.accountLayer?.active;
        if (this.policyLinks) this.policyLinks.active = this.config.showPolicyLinks !== false && !this.accountLayer?.active;
        if (this.startButton) this.startButton.interactable = !this.busy;
        const motion = this.startButton?.getComponent(Animation);
        if (!EDITOR && motion?.enabledInHierarchy) { if (this.busy) motion.pause(); else motion.resume(); }
        if (this.accountButton) this.accountButton.interactable = !this.busy;
        if (this.closeButton) this.closeButton.interactable = !this.busy;
        if (this.consentButton) this.consentButton.interactable = !this.busy;
        if (this.accountCaption) this.accountCaption.string = current && validLaunchIdentity(current) ? current.displayName : '登录账号';
        for (const [method, button] of [['wechat', this.wechatButton], ['phone', this.phoneButton]] as const) {
            const available = !!provider?.methods.includes(method);
            if (button) { button.interactable = available && !this.busy; const opacity = button.node.getComponent(UIOpacity); if (opacity) opacity.opacity = available || EDITOR ? 255 : 150; }
        }
        if (this.accountStatus) this.accountStatus.string = this.busy ? '正在登录…' : provider?.methods.length ? '选择一种方式，继续你的旅程' : '账号登录暂未开放，可先开始冒险';
        this.agreementButtons.forEach(button => button.interactable = this.hasPolicy('userAgreementUrl') && !this.busy);
        this.privacyButtons.forEach(button => button.interactable = this.hasPolicy('privacyPolicyUrl') && !this.busy);
        this.drawConsent();
    }
    async signIn(method: LaunchLoginMethod): Promise<void> {
        if (this.busy || !this.accountLayer?.active) return;
        const provider = launchAccountProvider();
        if (!provider?.methods.includes(method)) return;
        if (!this.consent) { this.accountStatus!.string = '请先阅读并同意用户协议和隐私政策'; return; }
        if (!this.hasPolicy('userAgreementUrl') || !this.hasPolicy('privacyPolicyUrl')) { this.accountStatus!.string = '相关说明暂未开放，请稍后再试'; return; }
        this.busy = true; const revision = ++this.revision; this.refreshAccounts();
        try {
            const identity = await provider.signIn(method);
            if (!this.alive || revision !== this.revision) return;
            if (!validLaunchIdentity(identity)) throw new Error('Invalid account');
            this.busy = false; this.accountLayer.active = false; this.refreshAccounts();
            this.accountCaption!.string = identity.displayName;
            if (this.status) this.status.string = '登录成功';
        } catch {
            if (!this.alive || revision !== this.revision) return;
            this.busy = false; this.refreshAccounts();
            if (showAccountDiagnostics()) this.accountStatus!.string = '登录未完成，请重试或返回';
        }
    }
    private openPolicy(key: 'userAgreementUrl' | 'privacyPolicyUrl'): void {
        const url = this.config[key]; if (url && /^https:\/\//i.test(url) && !this.busy) sys.openURL(url);
    }
    private hasPolicy(key: 'userAgreementUrl' | 'privacyPolicyUrl'): boolean { return /^https:\/\//i.test(this.config[key] || ''); }
    private drawConsent(): void {
        const g = this.consentGraphic; if (!g) return;
        g.clear(); g.strokeColor = new Color(244, 228, 176); g.lineWidth = 2.5; g.roundRect(-12, -12, 24, 24, 3); g.stroke();
        if (this.consent) { g.moveTo(-7, 0); g.lineTo(-1, -6); g.lineTo(8, 7); g.stroke(); }
    }
    private drawGlyphs(): void {
        const close = this.closeButton?.getComponent(Graphics);
        if (close) { close.clear(); close.fillColor = new Color(12, 87, 57); close.strokeColor = new Color(242, 205, 106); close.lineWidth = 2.5; close.circle(0, 0, 26); close.fill(); close.stroke(); }
        const icon = (name: string): Graphics | null => this.accountPanel?.getChildByPath(name)?.getComponent(Graphics) || null;
        const wechat = icon('WechatLogin/Icon');
        if (wechat) {
            wechat.clear(); wechat.fillColor = new Color(255, 246, 210); wechat.ellipse(-8, 5, 16, 13); wechat.fill();
            wechat.moveTo(-20, -2); wechat.lineTo(-23, -12); wechat.lineTo(-9, -5); wechat.fill();
            wechat.ellipse(11, -6, 13, 11); wechat.fill(); wechat.moveTo(19, -12); wechat.lineTo(24, -21); wechat.lineTo(10, -16); wechat.fill();
            wechat.fillColor = new Color(25, 94, 46); for (const [x, y] of [[-13, 8], [-3, 8], [7, -4], [15, -4]]) { wechat.circle(x, y, 1.8); wechat.fill(); }
        }
        const phone = icon('PhoneLogin/Icon');
        if (phone) { phone.clear(); phone.strokeColor = new Color(15, 80, 49); phone.fillColor = phone.strokeColor; phone.lineWidth = 4; phone.roundRect(-11, -19, 22, 38, 4); phone.stroke(); phone.circle(0, -12, 1.8); phone.fill(); }
        this.drawConsent();
    }
}
