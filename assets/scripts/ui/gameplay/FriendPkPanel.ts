import { _decorator, AudioSource, Button, Component, isValid, Label, Node, Sprite, sys, UITransform, view } from 'cc';
import { currentPkEntry, enterPkBattle, leavePk, openFriendPk, openPkInvitationMap, playCurrentGardenLevel, type PkEntry } from './FriendPkNavigation';
import { currentScreenInsets } from './SafeAreaLayout';
import { avatarSprite } from './FeatureAssets';
import { FriendPkInviteView } from './FriendPkInviteView';
import { useInvitationShare } from '../../gameplay/platform/WechatSharing';
import { FriendPkJournal } from '../../gameplay/application/FriendPkJournal';
import type { PkScore } from '../../gameplay/application/FriendPkRules';
import { FRIEND_PK_VERSION } from '../../gameplay/application/FriendPkVersion';
import { THEME_CATALOG, type ThemeId } from '../../themes/ThemeCatalog';
import { PkDuelUsage } from './PkDuelUsage';
import { PkDuelSide } from './PkDuelSide';
import { PlayerPortraitView } from './PlayerPortraitView';
import { confirmRankingProfile } from './GameAccountDialog';
import { authenticateGameAccount, gameAccount } from './GameAccountRuntime';
import {
    canSendPk,
    createPk,
    observePkInvitations,
    takePkInvitation,
    pkMessage,
    pkNotice,
    pkRequest,
    pkShareCard,
    sharePk,
    sendPkToWechat,
    usesPkWechatShare
} from './FriendPkData';
import type { PkMatch, PkSource } from './FriendPkData';

const { ccclass, property } = _decorator;
const names = {
    draft: '待完成',
    uncleared: '失败',
    open: '邀请中',
    playing: '挑战中',
    finished: '已完成',
    expired: '已过期',
    forfeit: '接招方超时'
};
function scoreText(score: PkScore | undefined, forfeit = false): string {
    if (!score) return forfeit ? '失败' : '—';
    return score.won ? String(score.score) : '失败';
}

function pkLevelTitle(level: string): string {
    const parts = level.split('.');
    const garden = THEME_CATALOG[parts[0] as ThemeId]?.title;
    const number = Number(parts[parts.length - 1]);
    return (garden ? garden + ' · ' : '') + '第 ' + number + ' 关';
}

type Click = () => void | Promise<void>;
@ccclass('FriendPkPanel')
export class FriendPkPanel extends Component {
    @property(Node) consoleRoot: Node = null!;
    @property(FriendPkInviteView) invitation: FriendPkInviteView = null!;
    @property([PkDuelUsage]) resultStats: PkDuelUsage[] = [];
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
    @property(Node) mapShade: Node = null!;
    @property(Sprite) backdropArt: Sprite = null!;
    @property([Label]) rowScores: Label[] = [];
    @property(Node) scorecard: Node = null!;
    @property([Label]) totals: Label[] = [];
    @property([PkDuelSide]) sides: PkDuelSide[] = [];
    @property([Label]) roles: Label[] = [];
    @property(Node) resultHome: Node = null!;
    @property(Node) detailHome: Node = null!;
    @property(Node) duelReport: Node = null!;
    @property(Label) reason: Label = null!;
    @property(Label) resultLevel: Label = null!;
    @property([Label]) rowLevels: Label[] = [];
    @property([Label]) rowOutcomes: Label[] = [];
    @property(Node) recordDialog: Node = null!;
    @property(Label) recordTitle: Label = null!;
    @property(Button) recordBack: Button = null!;
    @property(AudioSource) audio: AudioSource = null!;
    @property([Button]) buttons: Button[] = [];
    @property([Button]) items: Button[] = [];
    @property(Button) close: Button = null!;
    private mapHost?: Node;
    private entry!: PkEntry;

    mountOnMap(map: Node, invite: string, level: string): void {
        this.mapHost = map;
        this.entry = { level, invite };
        this.backdropArt.node.parent!.active = false;
        this.mapShade.active = true;
    }
    private owner = '';
    private match: PkMatch | null = null;
    private busy = false;
    private clockDelta = 0;
    private offset = 0;
    private page = 0;
    private history: PkMatch[] = [];
    private historyInvite = '';
    private moreHistory = false;
    private actions = new Map<Button, Click>();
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
        for (const close of [this.close, this.invitation.close])
            close.node.on(
                Button.EventType.CLICK,
                () => {
                    if (this.busy) return;
                    if (this.mapHost) this.node.destroy();
                    else void this.run(leavePk);
                },
                this
            );
        this.recordBack.node.on(
            Button.EventType.CLICK,
            () => {
                this.recordDialog.active = false;
                this.duelReport.active = false;
                this.duelReport.setParent(this.resultHome);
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
        const art = this.backdropArt.spriteFrame!.originalSize;
        const cover = Math.max(size.width / art.width, size.height / art.height);
        this.backdropArt.node.getComponent(UITransform)!.setContentSize(art.width * cover, art.height * cover);
        const inset = currentScreenInsets();
        const fit = Math.min(1, size.width / page.width, (size.height - inset.top - inset.bottom) / page.height);
        this.pageRoot.setPosition(0, (inset.bottom - inset.top) / 2);
        this.pageRoot.setScale(fit, fit, 1);
    };
    private stopInvites?: () => void;
    readonly openIncoming = (): void => {
        if (this.busy || !this.owner) return;
        const invite = takePkInvitation();
        if (!invite || invite === this.match?.id || invite === this.match?.inviteId) return;
        this.entry = { level: this.entry.level, invite };
        this.run(async () => {
            this.clear();
            this.envelope('正在拆开挑战信…');
            if (this.mapHost) await this.detail(invite);
            else await openPkInvitationMap(invite);
        });
    };
    protected start(): void {
        if (!this.mapHost) {
            this.stopInvites = observePkInvitations(this.openIncoming);
            this.entry = currentPkEntry();
        }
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
        if (!isValid(this, true)) return;
        this.owner = account.client.current()!.player.id;
        if (this.entry.result && this.entry.owner === this.owner) await this.present(this.entry.result);
        else if (this.entry.source) await this.create(this.entry.source);
        else if (this.entry.invite) await this.detail(this.entry.invite);
        else await this.lobby();
    }
    private async run(fn: Click): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.notice.string = '';
        this.close.interactable = false;
        try {
            await fn();
        } catch (error) {
            if (!isValid(this, true)) return;
            const unavailable = (error as { code?: string })?.code === 'not_found' && !!this.entry.source;
            const message = unavailable ? '当前服务尚未开放好友 PK' : pkMessage(error);
            if (this.invitation.node.active) {
                this.invitation.note.string = message;
                if (unavailable) this.bind(this.invitation.primary, '返回成绩', leavePk);
                else if (!this.actions.size) this.bind(this.invitation.primary, '重试', fn);
                return;
            }
            this.info.string = '';
            this.notice.string = message;
            if (!this.actions.size) {
                this.bind(this.buttons[0], '重试', fn);
            }
        } finally {
            if (!isValid(this, true)) return;
            this.busy = false;
            this.close.interactable = true;
            this.openIncoming();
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
        this.actions.clear();
        for (const b of [...this.buttons, ...this.items]) b.node.active = false;
        this.portraits.forEach((p) => (p.node.active = false));
        this.nicknames.forEach((n) => (n.node.active = false));
        this.duelReport.active = false;
        this.duelReport.setParent(this.resultHome);
        this.scorecard.active = false;
        this.recordDialog.active = false;
        this.clock.string = this.notice.string = this.info.string = this.intro.string = '';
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
            this.intro.string = '本场好友';
            this.bind(this.buttons[0], '返回邀请', () => this.detail(invite));
        } else {
            this.title.string = '好友 PK';
            this.intro.string = '对战记录';
            this.bind(this.buttons[0], '闯关邀好友', () => playCurrentGardenLevel(() => isValid(this, true)));
            const resume = this.cached();
            if (resume) this.bind(this.buttons[1], '继续本机对局', () => this.detail(resume.id));
        }
        const path = (invite ? '/' + encodeURIComponent(invite) + '/challengers/' : '/history/') + this.offset;
        const history = await pkRequest<{ records: PkMatch[]; hasMore: boolean }>(path, undefined, this.owner);
        if (!isValid(this, true)) return;
        this.moreHistory = history.hasMore;
        this.history = history.records;
        if (invite && this.history.length)
            this.intro.string = pkLevelTitle(this.history[0].level);
        this.showHistory();
    }
    private showHistory(): void {
        const pageSize = this.items.length;
        this.items.forEach((button, index) => {
            const m = this.history[this.page * pageSize + index];
            button.node.active = !!m;
            if (!m) return;
            const opponent = m.role === 'guest' ? m.host : m.guest;
            this.rowLevels[index].string = '第 ' + Number(m.level.split('.').pop()) + ' 关';
            this.rowOutcomes[index].string = m.winner ? this.outcome(m) : names[m.status];
            const caption = opponent?.name || '我的邀请 · ' + (m.acceptedCount || 0) + ' 人接招';
            this.rowScores[index].string =
                m.status === 'finished' || m.status === 'forfeit'
                    ? scoreText(m.hostResult) + '  /  ' + scoreText(m.guestResult, m.status === 'forfeit')
                    : m.status === 'uncleared'
                      ? ''
                      : m.status === 'playing'
                        ? '正在对局'
                        : m.hostResult
                          ? '出题成绩 ' + m.hostResult.score + ' 分'
                          : '同盘挑战';
            this.bind(
                button,
                caption,
                () => {
                    if (m.winner) return this.showRecord(m);
                    return this.detail(m.id);
                },
                this.historyNicknames[index]
            );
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
    private outcome(m: PkMatch): string {
        const own = m.role === 'guest' ? m.guestResult : m.hostResult;
        if (own?.won === false || (m.status === 'forfeit' && m.role === 'guest')) return '挑战失败';
        return m.winner === 'draw' ? '平局' : m.role === m.winner ? '你赢了' : '好友胜出';
    }
    private async showRecord(m: PkMatch): Promise<void> {
        this.recordTitle.string = this.outcome(m);
        this.recordDialog.active = true;
        await this.showDuel(m, this.detailHome);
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
        if (this.mapHost && !m.opening && m.role !== 'visitor') {
            await openFriendPk(this.mapHost, { level: m.level, result: m, owner: this.owner, invite: this.entry.invite });
            return;
        }
        this.clear(m.status === 'open');
        if (this.mapHost && m.role === 'visitor' && m.status !== 'open') {
            this.match = m;
            this.envelope('这封邀请已结束');
            this.bind(this.invitation.primary, '返回地图', () => { this.node.destroy(); });
            return;
        }
        this.match = m;
        this.title.string = '好友 PK · ' + names[m.status];
        const cached = this.cached();
        if (m.opening) {
            if (m.rules !== FRIEND_PK_VERSION) throw Error('请更新游戏后继续本场挑战');
            this.clockDelta = (m as PkMatch & { delta?: number }).delta ?? m.now - Date.now();
            sys.localStorage.setItem(this.cacheKey(), JSON.stringify({ ...m, delta: this.clockDelta }));
            await enterPkBattle(m, this.owner, this.clockDelta, this.mapHost);
            return;
        }
        if (cached?.id === m.id) sys.localStorage.removeItem(this.cacheKey());
        if (m.role !== 'visitor' && !m.otherDevice)
            sys.localStorage.removeItem(FriendPkJournal.storageKey(this.owner, m.id));
        this.clockDelta = m.now - Date.now();
        this.tick();
        if (m.status === 'uncleared' && m.hostResult) {
            this.title.string = '挑战失败';
            this.intro.string = pkLevelTitle(m.level);
            this.bind(this.buttons[0], '返回活动', () => this.lobby());
            return;
        }
        if (m.status === 'open') {
            await this.showInvitation(m);
            return;
        }
        const participant = m.role !== 'visitor',
            done = m.status === 'finished' || m.status === 'forfeit';
        this.title.string = participant && done ? '同盘战报' : '好友 PK · ' + names[m.status];
        const lines: string[] = m.otherDevice ? ['请回到开局设备继续这盘挑战。'] : [];
        const invitation = m.role === 'host' && !m.inviteId && !!m.hostResult;
        if (invitation) lines.push('已有 ' + (m.acceptedCount || 0) + ' 位好友接招');
        if (m.status === 'expired')
            lines.push(m.hostResult || m.role === 'visitor' ? '接招时间已结束。' : '发起挑战已超时。');
        if (m.status === 'forfeit') lines.push('接招方未在规定时间内完成。');
        if (participant && done) {
            this.title.string = this.outcome(m);
            await this.showDuel(m, this.resultHome);
            if (!isValid(this, true)) return;
        } else if (m.hostResult) lines.push(m.hostResult.score + ' 分 · ' + m.hostResult.steps + ' 步');
        this.info.string = done ? '' : lines.filter(Boolean).join('\n');
        if (invitation) this.bind(this.buttons[1], '本场接招记录', () => this.lobby(m.id));
        if (participant && done)
            this.bind(this.buttons[0], '再来一局', () => playCurrentGardenLevel(() => isValid(this, true)));
        if (m.role === 'host' && m.inviteId) this.bind(this.buttons[2], '本场接招记录', () => this.lobby(m.inviteId));
        else this.bind(this.buttons[2], '挑战记录', () => this.lobby());
        if (done && participant && m.inviteId && canSendPk(m)) {
            const share = async () => {
                if (usesPkWechatShare() && !this.shareImage)
                    this.shareImage = await this.invitation.snapshot(this.scorecard);
                await sharePk({ ...m, now: Date.now() + this.clockDelta }, this.shareImage);
            };
            this.bind(this.buttons[1], '分享战报', share);
            if (usesPkWechatShare()) {
                await this.refreshScorecard(m);
            }
        } else if (!done) this.bind(this.buttons[3], '刷新', () => this.detail(m.id));
    }
    private async showDuel(m: PkMatch, parent: Node): Promise<void> {
        this.duelReport.setParent(parent);
        this.duelReport.active = this.scorecard.active = true;
        this.resultLevel.string = pkLevelTitle(m.level);
        const gap = Math.abs((m.hostResult?.score || 0) - (m.guestResult?.score || 0));
        const victor = m.winner === 'host' ? m.host : m.guest;
        const bothCleared = m.hostResult?.won && m.guestResult?.won;
        if (m.status === 'forfeit') this.reason.string = '接招超时';
        else if (bothCleared) this.reason.string = gap ? (victor?.name || '胜者') + ' 领先 ' + gap + ' 分' : '双方同分';
        else this.reason.string = '';
        this.reason.node.parent!.active = !!this.reason.string;
        const starter = await avatarSprite('boy').catch(() => undefined);
        if (!isValid(this, true) || !parent.activeInHierarchy || this.duelReport.parent !== parent) return;
        [m.host, m.guest].forEach((p, i) => {
            const side = i === 0 ? 'host' : 'guest';
            this.sides[i].show(m.winner, side);
            this.roles[i].string = (i === 0 ? '发起方' : '接招方') + (m.winner === side ? ' · 胜出' : '');
            this.portraits[i].node.active = this.nicknames[i].node.active = true;
            this.portraits[i].showPublic('boy', p?.avatar || '', starter, () => {
                if (parent === this.resultHome && usesPkWechatShare()) void this.refreshScorecard(m);
            });
            this.nicknames[i].string = p?.name || '接招好友';
            const score = i ? m.guestResult : m.hostResult;
            this.totals[i].string = scoreText(score, side === 'guest' && m.status === 'forfeit');
            this.resultStats[i].show(score);
        });
    }
    private async refreshScorecard(m: PkMatch): Promise<void> {
        if (this.match !== m || !this.scorecard.activeInHierarchy) return;
        const image = await this.invitation.snapshot(this.scorecard).catch(() => '');
        if (!image || !isValid(this, true) || this.match !== m) return;
        this.clearShare?.();
        this.shareImage = image;
        this.clearShare = useInvitationShare(pkShareCard(m, image));
    }
    private async showInvitation(m: PkMatch): Promise<void> {
        const view = this.invitation;
        this.envelope('正在准备棋盘…');
        if (m.rules !== FRIEND_PK_VERSION) throw Error('请更新游戏后查看挑战');
        if (!m.preview) throw Error('邀请棋盘暂时无法读取');
        const [notice] = await Promise.all([
            pkNotice(m, this.owner).catch(() => undefined),
            view.showBoard(m.preview, m.host.name, this.audio, m.hostResult?.score)
        ]);
        if (!isValid(this, true)) return;
        const host = m.role === 'host';
        view.heading.string = host ? '好友挑战书' : '你收到来自' + m.host.name + '的挑战';
        const readyNote = host ? '好友可在 24 小时内接招' : '限玩一次 · 30 分钟 · 仅计 PK 战绩';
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
            try {
                await this.prepareShare(m);
            } catch {
                view.note.string = '邀请图片暂未就绪，点击可重试';
            }
        }
    }
    private hostInvitation(m: PkMatch, note: string, notify?: Awaited<ReturnType<typeof pkNotice>>): void {
        const view = this.invitation;
        view.heading.string = '好友挑战信';
        view.note.string = note;
        this.bind(view.secondary, m.acceptedCount ? '已有 ' + m.acceptedCount + ' 位好友接招' : '查看接招记录', () =>
            this.lobby(m.id)
        );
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
                    view.note.string =
                        status === 'registered'
                            ? '已订阅本次挑战的一条战报'
                            : status === 'retry'
                              ? '战报提醒登记失败，可再次点发给好友'
                              : note;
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
    private tick = (): void => {
        const m = this.match;
        if (!m || this.historyScreen) return;
        if (m.status === 'open' && this.invitation.node.active) {
            if (Date.now() + this.clockDelta >= m.inviteUntil && !this.busy && this.invitation.primary.node.active) {
                this.clearShare?.();
                this.invitation.primary.node.active = false;
                this.invitation.note.string = '接招时间已结束';
            }
            return;
        }
    };
    protected onDestroy(): void {
        this.stopInvites?.();
        this.clearShare?.();
        view.off('canvas-resize', this.layout, this);
    }
}
