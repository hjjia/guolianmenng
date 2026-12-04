import {
    _decorator,
    AudioSource,
    Button,
    Component,
    instantiate,
    isValid,
    Label,
    Node,
    Prefab,
    Sprite,
    sys,
    UITransform,
    Vec3,
    view
} from 'cc';
import { FriendPkInviteView } from './FriendPkInviteView';
import { useInvitationShare } from '../../gameplay/platform/WechatSharing';
import { FriendPkJournal } from '../../gameplay/application/FriendPkJournal';
import { BOOSTER_OFFERS } from '../../gameplay/application/LocalPlaySession';
import type { PkMove, PkOpening, PkScore, PkTool } from '../../gameplay/application/FriendPkRules';
import { FRIEND_PK_VERSION } from '../../gameplay/application/FriendPkVersion';
import { PlayerPortraitView } from './PlayerPortraitView';
import { loadPreferences } from './controllers/AdventurePreferences';
import { loadAssetBundle } from './AssetBundleLoader';
import { adventureAssets } from './SceneNavigation';
import { BoardView } from './BoardView';
import { boardDimensions, BOARD_EDGE_PADDING } from './BoardLayout';
import { boardGoals } from './BoardGoals';
import { confirmRankingProfile } from './GameAccountDialog';
import { authenticateGameAccount, gameAccount, reconcileIdleMapProgress } from './GameAccountRuntime';
import { watchPkExtra } from './PlatformAds';
import { canSendPk, createPk, pkMessage, pkNotice, pkRequest, pkShareCard, sharePk, sendPkToWechat, usesPkWechatShare } from './FriendPkData';
import type { PkMatch, PkSource } from './FriendPkData';
import type { GameplayTheme, GameplayUIArt } from './GameplayAssets';
import type { ThemeId } from '../../themes/ThemeCatalog';

const { ccclass, property } = _decorator;
const names = {
    draft: '待完成',
    uncleared: '未通关',
    open: '邀请中',
    playing: '挑战中',
    finished: '已完成',
    expired: '已过期',
    forfeit: '接招方超时'
};
const tools: PkTool[] = ['hammer', 'shuffle', 'hint'];
const toolNames = { hammer: '锤子', shuffle: '重排', hint: '换位手套' };
type Click = () => void | Promise<void>;
interface Entry {
    level: string;
    invite?: string;
    source?: PkSource;
    preview?: PkOpening;
}
const loading = new WeakSet<Node>();
export async function openFriendPk(parent: Node, entry: Entry, closed?: () => void): Promise<void> {
    if (loading.has(parent) || parent.getChildByName('FriendPkPanel')) return;
    loading.add(parent);
    try {
        const bundle = await loadAssetBundle('dialog-ui');
        const prefab = await new Promise<Prefab>((resolve, reject) =>
            bundle.load('dialogs/FriendPkPanel', Prefab, (error, value) =>
                error || !value ? reject(error || Error('挑战资源加载失败')) : resolve(value)
            )
        );
        if (!isValid(parent, true)) return;
        const node = instantiate(prefab);
        parent.addChild(node);
        node.getComponent(FriendPkPanel)!.open(entry, closed);
    } finally {
        loading.delete(parent);
    }
}

@ccclass('FriendPkPanel')
export class FriendPkPanel extends Component {
    @property(Node) consoleRoot: Node = null!;
    @property(FriendPkInviteView) invitation: FriendPkInviteView = null!;
    @property([Label]) resultStats: Label[] = [];
    private clearShare?: () => void;
    private shareImage = '';
    @property([PlayerPortraitView]) portraits: PlayerPortraitView[] = [];
    @property([Label]) nicknames: Label[] = [];
    @property([Label]) historyNicknames: Label[] = [];
    @property(Label) title: Label = null!;
    @property(Node) pageRoot: Node = null!;
    @property(Label) intro: Label = null!;
    @property(Label) info: Label = null!;
    @property(Label) clock: Label = null!;
    @property(Label) notice: Label = null!;
    @property(Node) boardSlot: Node = null!;
    @property(AudioSource) audio: AudioSource = null!;
    @property([Button]) buttons: Button[] = [];
    @property([Button]) items: Button[] = [];
    @property([Sprite]) goals: Sprite[] = [];
    @property(Button) close: Button = null!;
    private entry!: Entry;
    private owner = '';
    private match: PkMatch | null = null;
    private board?: BoardView;
    private theme?: GameplayTheme;
    private art?: GameplayUIArt;
    private journal?: FriendPkJournal;
    private busy = false;
    private clockDelta = 0;
    private armed?: PkTool;
    private closed?: () => void;
    private offset = 0;
    private page = 0;
    private history: PkMatch[] = [];
    private historyInvite = '';
    private moreHistory = false;
    private actions = new Map<Button, Click>();
    private nextRetry = 0;
    private createKey = '';
    private historyScreen = false;
    protected onLoad(): void {
        for (const button of [...this.buttons, ...this.items, this.invitation.primary, this.invitation.secondary])
            button.node.on(
                Button.EventType.CLICK,
                () => {
                    const fn = this.actions.get(button);
                    if (fn) this.run(fn);
                },
                this
            );
        for (const close of [this.close, this.invitation.close]) close.node.on(
            Button.EventType.CLICK,
            () => {
                if (!this.busy) this.node.destroy();
            },
            this
        );
        this.layout();
        view.on('canvas-resize', this.layout, this);
        this.schedule(this.tick, 1);
    }
    private layout = (): void => {
        const size = view.getVisibleSize(),
            page = this.pageRoot.getComponent(UITransform)!;
        const fit = Math.min(1, size.width / page.width, size.height / (page.height + 96));
        this.pageRoot.setScale(fit, fit, 1);
    };
    open(entry: Entry, closed?: () => void): void {
        this.closed = closed;
        this.entry = entry;
        this.clear();
        this.envelope('正在准备挑战…');
        this.run(() => this.initialize());
    }
    private async initialize(): Promise<void> {
        if (this.entry.preview && !this.invitation.card.active) {
            await this.invitation.showBoard(this.entry.preview, '', this.audio);
        }
        const account = await authenticateGameAccount().catch((error) => {
            const cached = gameAccount();
            if (cached?.client.hasCredentials()) return cached;
            throw error;
        });
        this.owner = account.client.current()!.player.id;
        if (this.entry.source) await this.create(this.entry.source);
        else if (this.entry.invite) await this.detail(this.entry.invite);
        else await this.lobby();
    }
    private async run(fn: Click): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.notice.string = '';
        this.board?.setEnabled(false);
        this.close.interactable = false;
        try {
            await fn();
        } catch (error) {
            if (!isValid(this, true)) return;
            const unavailable = (error as { code?: string })?.code === 'not_found' && !!this.entry.source;
            const message = unavailable ? '当前服务尚未开放好友 PK' : pkMessage(error);
            if (this.invitation.node.active) {
                this.invitation.note.string = message;
                if (unavailable) this.bind(this.invitation.primary, '返回成绩', () => { this.node.destroy(); });
                else if (!this.actions.size) this.bind(this.invitation.primary, '重试', fn);
                return;
            }
            this.info.string = '';
            this.notice.string = message;
            if (this.journal?.pending) this.battleButtons();
            else if (!this.actions.size) {
                this.bind(this.buttons[0], '重试', fn);
            }
        } finally {
            if (!isValid(this, true)) return;
            this.busy = false;
            this.close.interactable = true;
            this.board?.setEnabled(
                !!this.journal &&
                    !this.journal.pending &&
                    this.journal.game.snapshot().status === 'ready' &&
                    !this.timedOut()
            );
        }
    }
    private bind(button: Button, text: string, fn: Click, label = button.node.getComponentInChildren(Label)!): void {
        button.node.active = true;
        label.string = text;
        this.actions.set(button, fn);
    }
    private envelope(note: string): void {
        this.consoleRoot.active = false;
        this.close.node.active = false;
        this.invitation.node.active = true;
        this.invitation.heading.string = '好友挑战信';
        this.invitation.note.string = note;
    }
    private clear(keepPreview = false): void {
        this.clearShare?.();
        this.clearShare = undefined;
        this.shareImage = '';
        if (!keepPreview) this.invitation.reset();
        this.invitation.node.active = false;
        this.invitation.primary.node.active = this.invitation.secondary.node.active = false;
        this.consoleRoot.active = true;
        this.close.node.active = true;
        this.resultStats.forEach(label => label.node.active = false);
        this.actions.clear();
        for (const b of [...this.buttons, ...this.items]) b.node.active = false;
        this.portraits.forEach((p) => (p.node.active = false));
        this.nicknames.forEach((n) => (n.node.active = false));
        this.goals.forEach((g) => (g.node.active = false));
        this.clock.string = '';
        this.notice.string = '';
        this.info.string = '';
        this.intro.string = '';
        this.board?.dispose();
        this.board = undefined;
        this.journal = undefined;
        this.armed = undefined;
        this.boardSlot.active = false;
        this.historyScreen = false;
    }
    private cacheKey(): string {
        return 'friend-pk.active.' + this.owner;
    }
    private cached(): PkMatch | undefined {
        const raw = sys.localStorage.getItem(this.cacheKey());
        return raw ? JSON.parse(raw) : undefined;
    }
    private async lobby(invite = ''): Promise<void> {
        if (invite !== this.historyInvite) {
            this.offset = 0;
            this.page = 0;
            this.historyInvite = invite;
        }
        this.clear();
        this.match = null;
        this.historyScreen = true;
        if (invite) {
            this.title.string = '本场接招记录';
            this.intro.string = '点选好友，查看你们的对局。';
            this.bind(this.buttons[0], '返回邀请', () => this.detail(invite));
        } else {
            this.title.string = '好友 PK';
            this.intro.string = '一张邀请可发给多位好友，每人可接一次。\n各玩同一盘，通关优先，再比分数。';
            this.bind(this.buttons[0], '发起新挑战', () => this.create({ level: this.entry.level }));
            const resume = this.cached();
            if (resume) this.bind(this.buttons[1], '继续本机对局', () => this.detail(resume.id));
        }
        const path = (invite ? '/' + encodeURIComponent(invite) + '/challengers/' : '/history/') + this.offset;
        const history = await pkRequest<{ records: PkMatch[]; hasMore: boolean }>(path, undefined, this.owner);
        if (!isValid(this, true)) return;
        this.moreHistory = history.hasMore;
        this.history = history.records;
        this.showHistory();
    }
    private showHistory(): void {
        const pageSize = this.items.length;
        this.items.forEach((button, index) => {
            const m = this.history[this.page * pageSize + index];
            button.node.active = !!m;
            if (!m) return;
            let label = '我接招 · ' + m.host.name;
            if (m.role === 'host') {
                label = m.guest ? m.guest.name : '我发起 · 第 ' + Number(m.level.split('.').pop()) + ' 关';
                if (!m.guest && m.hostResult && m.status !== 'uncleared') label += ' · ' + (m.acceptedCount || 0) + ' 人接招';
            }
            this.bind(button, label + '  ' + names[m.status], () => this.detail(m.id), this.historyNicknames[index]);
        });
        const prev = this.buttons[2],
            next = this.buttons[3];
        prev.node.active = false;
        next.node.active = false;
        if (this.offset || this.page)
            this.bind(prev, '上一页', async () => {
                if (this.page) {
                    this.page--;
                    this.showHistory();
                } else {
                    this.offset -= 20;
                    this.page = Math.ceil(20 / pageSize) - 1;
                    await this.lobby(this.historyInvite);
                }
            });
        if ((this.page + 1) * pageSize < this.history.length || this.moreHistory)
            this.bind(next, '下一页', async () => {
                if ((this.page + 1) * pageSize < this.history.length) {
                    this.page++;
                    this.showHistory();
                } else {
                    this.offset += 20;
                    this.page = 0;
                    await this.lobby(this.historyInvite);
                }
            });
        if (!this.history.length) this.notice.string = this.historyInvite ? '还没有好友接招' : '暂无挑战记录';
    }
    private async create(source: PkSource): Promise<void> {
        if (!this.createKey) this.createKey = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
        const m = await createPk(source, this.createKey, this.owner);
        this.createKey = '';
        await this.present(m);
    }
    private async detail(id: string): Promise<void> {
        let m: PkMatch;
        try {
            m = await pkRequest<PkMatch>('/' + id, undefined, this.owner);
        } catch (error) {
            const saved = this.cached();
            if (!saved || saved.id !== id || (error as { status?: number }).status) throw error;
            m = saved;
        }
        await this.present(m);
    }
    private async present(m: PkMatch): Promise<void> {
        if (!isValid(this, true)) return;
        this.clear(m.status === 'open');
        this.match = m;
        this.title.string = '好友 PK · ' + names[m.status];
        const cached = this.cached();
        if (m.opening) {
            if (m.rules !== FRIEND_PK_VERSION) throw Error('请更新游戏后继续本场挑战');
            this.clockDelta = (m as PkMatch & { delta?: number }).delta ?? m.now - Date.now();
            sys.localStorage.setItem(this.cacheKey(), JSON.stringify({ ...m, delta: this.clockDelta }));
            await this.battle(m);
            return;
        }
        if (cached?.id === m.id) sys.localStorage.removeItem(this.cacheKey());
        if (m.role !== 'visitor' && !m.otherDevice)
            sys.localStorage.removeItem(FriendPkJournal.storageKey(this.owner, m.id));
        this.clockDelta = m.now - Date.now();
        this.tick();
        if (m.status === 'uncleared' && m.hostResult) {
            this.title.string = '本局未通关';
            this.info.string = this.report(m.hostResult);
            this.bind(this.buttons[0], '返回活动', () => this.lobby());
            return;
        }
        if (m.status === 'open') {
            await this.showInvitation(m);
            return;
        }
        const participant = m.role !== 'visitor',
            done = m.status === 'finished' || m.status === 'forfeit';
        const outcome = m.winner === 'draw' ? '平局' : m.winner === m.role ? '你赢了' : '你输了';
        this.title.string = participant && done ? outcome : '好友 PK · ' + names[m.status];
        [m.host, m.guest].forEach((p, i) => {
            this.portraits[i].node.active = this.nicknames[i].node.active = !!p;
            if (p) {
                this.portraits[i].showPublic('boy', p.avatar);
                this.nicknames[i].string = (i ? '接招 · ' : '发起 · ') + p.name;
            }
        });
        const lines: string[] = m.otherDevice ? ['请回到开局设备继续这盘挑战。'] : [];
        const invitation = m.role === 'host' && !m.inviteId && !!m.hostResult;
        if (invitation) lines.push('已有 ' + (m.acceptedCount || 0) + ' 位好友接招');
        if (m.status === 'expired') lines.push(m.hostResult || m.role === 'visitor' ? '接招时间已结束。' : '发起挑战已超时。');
        if (m.status === 'forfeit') lines.push('接招方未在规定时间内完成。');
        if (participant && done) {
            [m.hostResult, m.guestResult].forEach((score, i) => {
                const label = this.resultStats[i];
                label.node.active = true;
                label.string = score ? this.report(score) : '超时';
            });
        } else if (m.hostResult) lines.push(this.report(m.hostResult));
        this.info.string = done ? '' : lines.filter(Boolean).join('\n');
        if (invitation) this.bind(this.buttons[1], '本场接招记录', () => this.lobby(m.id));
        if (participant && done)
            this.bind(this.buttons[0], '再来一盘', () =>
                this.create({ level: m.level.replace(/\d+$/, (n) => String(Number(n) + 1).padStart(3, '0')), rematch: m.id })
            );
        if (m.role === 'host' && m.inviteId) this.bind(this.buttons[2], '本场接招记录', () => this.lobby(m.inviteId));
        else this.bind(this.buttons[2], '挑战记录', () => this.lobby());
        this.bind(this.buttons[3], '刷新', () => this.detail(m.id));
    }
    private async showInvitation(m: PkMatch): Promise<void> {
        const view = this.invitation;
        this.envelope('正在准备棋盘…');
        if (m.rules !== FRIEND_PK_VERSION) throw Error('请更新游戏后查看挑战');
        if (!m.preview) throw Error('邀请棋盘暂时无法读取');
        const [notice] = await Promise.all([
            pkNotice(m, this.owner).catch(() => undefined),
            view.showBoard(m.preview, m.host.name, this.audio)
        ]);
        if (!isValid(this, true)) return;
        const host = m.role === 'host';
        const readyNote = host ? '好友可在 24 小时内接招' : '每人一次，接招后 30 分钟内完成';
        view.note.string = readyNote;
        if (host) {
            this.hostInvitation(m, readyNote, notice);
        } else {
            this.bind(view.primary, '接受挑战', async () => {
                if (await confirmRankingProfile(this.node, 'pk'))
                    await this.present(await pkRequest('/' + m.id + '/accept', {}, this.owner));
            });
        }
        if (usesPkWechatShare()) {
            try { await this.prepareShare(m); }
            catch { view.note.string = '邀请图片暂未就绪，点击可重试'; }
        }
    }
    private hostInvitation(m: PkMatch, note: string, notify?: Awaited<ReturnType<typeof pkNotice>>): void {
        const view = this.invitation;
        view.heading.string = '好友挑战信';
        view.note.string = note;
        this.bind(view.secondary, m.acceptedCount ? '已有 ' + m.acceptedCount + ' 位好友接招' : '查看接招记录', () => this.lobby(m.id));
        this.bind(view.primary, canSendPk(m) ? '发给好友' : '预览邀请', async () => {
            if (Date.now() + this.clockDelta >= m.inviteUntil) return this.detail(m.id);
            if (!canSendPk(m)) {
                view.heading.string = '邀请预览';
                view.note.string = '微信小游戏中可直接选择好友发送';
                view.secondary.node.active = false;
                this.bind(view.primary, '返回邀请', () => this.hostInvitation(m, note, notify));
                return;
            }
            if (usesPkWechatShare() && !this.shareImage) {
                await this.prepareShare(m);
                view.note.string = '棋盘已就绪，轻点发给好友';
                return;
            }
            if (notify) {
                const status = await notify(() => sendPkToWechat(m, this.shareImage));
                if (isValid(this, true) && this.match === m)
                    view.note.string = status === 'registered' ? '已订阅本次挑战的一条战报' : status === 'retry' ? '战报提醒登记失败，可再次点发给好友' : note;
            } else {
                await sharePk(m, this.shareImage);
                view.note.string = note;
            }
        });
    }
    private async prepareShare(m: PkMatch): Promise<void> {
        const image = await this.invitation.snapshot();
        if (!image || !isValid(this, true) || this.match !== m) return;
        this.shareImage = image;
        this.clearShare?.();
        this.clearShare = useInvitationShare(pkShareCard(m, image));
    }
    private report(s: PkScore): string {
        return [(s.won ? '通关' : '未通关') + ' · ' + s.score + ' 分',
            '用步 ' + s.steps + '　额外 +' + s.extra + '（用 ' + s.extraUsed + '）',
            ...tools.filter(t => s.tools[t]).map(t => toolNames[t] + ' ×' + s.tools[t]),
            ...(tools.some(t => s.tools[t]) ? [] : ['未使用道具'])].join('\n');
    }
    private async battle(m: PkMatch): Promise<void> {
        const opening = m.opening!,
            themeId = opening.level.split('.')[0] as ThemeId;
        const journal = new FriendPkJournal(sys.localStorage, this.owner, m.id, opening);
        const [common, theme] = await Promise.all([
            adventureAssets.loadCommon(themeId, opening.definition.mechanic?.kind),
            adventureAssets.theme(themeId, opening.palette)
        ]);
        if (!isValid(this, true)) return;
        this.journal = journal;
        this.theme = theme;
        this.art = common.art;
        this.boardSlot.active = true;
        this.board = new BoardView(
            this.boardSlot,
            common.art,
            common.feedback,
            common.sounds,
            this.audio,
            () => new Vec3(),
            () => this.boardSlot,
            {
                submit: (cells) => this.run(() => this.move({ kind: 'link', cells })),
                hammer: (id) => this.run(() => this.move({ kind: 'hammer', cells: [id] })),
                swap: (a, b) => this.run(() => this.move({ kind: 'hint', cells: [a, b] })),
                selection: () => {},
                mechanicHint: () => journal.game.hint()
            }
        );
        const size = boardDimensions(opening.definition),
            slot = this.boardSlot.getComponent(UITransform)!;
        const fit = Math.min(
            slot.width / (size.width + 2 * BOARD_EDGE_PADDING),
            slot.height / (size.height + 2 * BOARD_EDGE_PADDING)
        );
        this.board.root.setScale(fit, fit, 1);
        this.board.setArt(common.art);
        this.board.feedback.setSound(loadPreferences(sys.localStorage).sound);
        await this.draw();
        this.tick();
    }
    private async draw(): Promise<void> {
        const state = this.journal!.game.snapshot();
        await this.board!.render(state, this.theme!);
        if (!isValid(this, true)) return;
        this.title.string = '好友 PK · 第 ' + Number(this.match!.level.split('.').pop()) + ' 关';
        this.intro.string =
            (state.status === 'ready' ? '剩余 ' + state.steps + ' 步' : state.status === 'won' ? '已通关' : '步数已用完') +
            '　' +
            state.score +
            ' 分　金币 ' +
            this.match!.balance!.coins;
        const targets = boardGoals(state, this.theme!, this.art!);
        this.goals.forEach((sprite, i) => {
            const target = targets[i];
            sprite.node.active = !!target;
            if (target) {
                sprite.spriteFrame = target.icon;
                sprite.node.getComponentInChildren(Label)!.string = String(target.remaining);
            }
        });
        this.battleButtons();
        if (state.status === 'won' || this.journal!.finishing) await this.settle();
    }
    private async settle(): Promise<void> {
        const j = this.journal!,
            id = this.match!.id;
        if (!j.finishing) j.finish();
        this.battleButtons();
        this.nextRetry = Date.now() + 15000;
        const m = await pkRequest<PkMatch>('/' + id + '/finish', { moves: j.moves }, this.owner);
        await this.present(m);
    }
    private battleButtons(): void {
        const j = this.journal!,
            m = this.match!;
        for (const b of this.buttons) {
            this.actions.delete(b);
            b.node.active = false;
        }
        if (j.pending) {
            this.bind(this.buttons[0], '同步上次操作', () => this.syncAction());
            return;
        }
        if (this.timedOut()) {
            this.bind(this.buttons[0], '查看结果', () => this.detail(m.id));
            return;
        }
        const board = j.game.snapshot();
        if (board.status !== 'ready') {
            this.bind(this.buttons[0], j.finishing ? '重新提交成绩' : '结束本局', () => this.settle());
            if (!j.finishing && board.status === 'lost' && !board.adSteps)
                this.bind(this.buttons[1], '额外加步 +3', async () => {
                    if (!(await watchPkExtra())) throw Error('未获得额外步数，可以稍后重试');
                    j.begin('extra', 'steps', { kind: 'extra' });
                    await this.syncAction();
                });
            return;
        }
        tools.forEach((t, i) => {
            const count = m.balance!.inventory[t] || 0,
                pack = BOOSTER_OFFERS[t];
            this.bind(
                this.buttons[i],
                count ? toolNames[t] + ' ×' + count : '购买' + toolNames[t] + ' ' + pack.coins + '金',
                async () => {
                    if (!count) {
                        this.buttons.forEach((b) => {
                            b.node.active = false;
                            this.actions.delete(b);
                        });
                        this.notice.string =
                            '花费 ' + pack.coins + ' 金币，购买 ' + pack.amount + ' 个' + toolNames[t] + '？';
                        this.bind(this.buttons[0], '确认购买', async () => {
                            j.begin('buy', t);
                            await this.syncAction();
                        });
                        this.bind(this.buttons[1], '返回棋盘', () => {
                            this.battleButtons();
                        });
                        return;
                    }
                    if (t === 'shuffle') {
                        await this.move({ kind: t });
                        return;
                    }
                    this.armed = this.armed === t ? undefined : t;
                    this.board!.setSwap(this.armed === 'hint');
                    this.board!.setHammer(this.armed === 'hammer');
                    this.notice.string =
                        this.armed === 'hammer'
                            ? '点选要敲碎的棋子'
                            : this.armed === 'hint'
                              ? '点选要交换的两个相邻棋子'
                              : '';
                }
            );
        });
        if (j.game.canFinishExploration()) this.bind(this.buttons[3], '完成探索', () => this.move({ kind: 'explore' }));
    }
    private async move(move: PkMove): Promise<void> {
        if (this.timedOut()) return this.detail(this.match!.id);
        const j = this.journal!;
        if (move.kind === 'hammer' || move.kind === 'hint' || move.kind === 'shuffle') {
            j.begin('use', move.kind, move);
            await this.syncAction();
            return;
        }
        j.move(move);
        await this.draw();
    }
    private async syncAction(): Promise<void> {
        const j = this.journal!,
            m = this.match!,
            a = j.pending!.action;
        try {
            m.balance = await pkRequest('/' + m.id + '/actions', a, this.owner);
        } catch (error) {
            if (['pk_balance', 'pk_ended'].includes((error as { code: string }).code)) {
                j.reject();
                await this.detail(m.id);
            }
            throw error;
        }
        j.complete();
        this.armed = undefined;
        this.board!.setSwap(false);
        this.board!.setHammer(false);
        await this.draw();
    }
    private timedOut(): boolean {
        const m = this.match;
        return !!m && m.role === 'guest' && m.status === 'playing' && Date.now() + this.clockDelta >= m.playUntil;
    }
    private tick = (): void => {
        const m = this.match;
        if (!m || this.historyScreen) return;
        if (!this.busy && this.journal?.finishing && Date.now() >= this.nextRetry) {
            this.run(() => this.settle());
            return;
        }
        if (m.status === 'open' && this.invitation.node.active) {
            if (Date.now() + this.clockDelta >= m.inviteUntil && !this.busy && this.invitation.primary.node.active) {
                this.clearShare?.();
                this.invitation.primary.node.active = false;
                this.invitation.note.string = '接招时间已结束';
            }
            return;
        }
        const deadline = m.status === 'open' ? m.inviteUntil : m.status === 'playing' ? m.playUntil : 0;
        if (!deadline) {
            this.clock.string = '';
            return;
        }
        const sec = Math.max(0, Math.ceil((deadline - Date.now() - this.clockDelta) / 1000));
        this.clock.string =
            (m.status === 'open' ? '接招剩余 ' : '挑战剩余 ') +
            Math.floor(sec / 3600) +
            '时 ' +
            Math.floor((sec % 3600) / 60) +
            '分 ' +
            (sec % 60) +
            '秒';
        if (!sec && this.journal) {
            this.board?.setEnabled(false);
            this.battleButtons();
        }
    };
    protected update(dt: number): void {
        if (!this.busy) this.board?.advanceIdle(dt);
    }
    protected onDestroy(): void {
        this.clearShare?.();
        view.off('canvas-resize', this.layout, this);
        this.board?.dispose();
        reconcileIdleMapProgress();
        this.closed?.();
    }
}
