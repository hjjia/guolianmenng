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
import { FriendPkJournal } from '../../gameplay/application/FriendPkJournal';
import { BOOSTER_OFFERS } from '../../gameplay/application/LocalPlaySession';
import type { PkMove, PkScore, PkTool } from '../../gameplay/application/FriendPkRules';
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
import { createPk, pkMessage, pkRequest, sharePk } from './FriendPkData';
import type { PkMatch, PkSource } from './FriendPkData';
import type { GameplayTheme, GameplayUIArt } from './GameplayAssets';
import type { ThemeId } from '../../themes/ThemeCatalog';

const { ccclass, property } = _decorator;
const names = {
    draft: '待完成',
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
        for (const button of [...this.buttons, ...this.items])
            button.node.on(
                Button.EventType.CLICK,
                () => {
                    const fn = this.actions.get(button);
                    if (fn) this.run(fn);
                },
                this
            );
        this.close.node.on(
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
        this.title.string = '好友 PK';
        this.info.string = '正在读取挑战…';
        this.run(() => this.initialize());
    }
    private async initialize(): Promise<void> {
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
    private run(fn: Click): void {
        if (this.busy) return;
        this.busy = true;
        this.notice.string = '';
        this.board?.setEnabled(false);
        this.close.interactable = false;
        void Promise.resolve()
            .then(fn)
            .catch((error) => {
                if (!isValid(this, true)) return;
                this.notice.string = pkMessage(error);
                if (this.journal?.pending) this.battleButtons();
                else if (!this.actions.size) {
                    this.bind(this.buttons[0], '重试', fn);
                }
            })
            .finally(() => {
                if (!isValid(this, true)) return;
                this.busy = false;
                this.close.interactable = true;
                this.board?.setEnabled(
                    !!this.journal &&
                        !this.journal.pending &&
                        this.journal.game.snapshot().status === 'ready' &&
                        !this.timedOut()
                );
            });
    }
    private bind(button: Button, text: string, fn: Click, label = button.node.getComponentInChildren(Label)!): void {
        button.node.active = true;
        label.string = text;
        this.actions.set(button, fn);
    }
    private clear(): void {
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
                if (!m.guest && m.hostResult) label += ' · ' + (m.acceptedCount || 0) + ' 人接招';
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
        this.clear();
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
        if (m.status === 'open') {
            if (m.targeted) lines.push('本次再战限原对手接招一次。');
            else lines.push('可邀请多位好友，每人限接一次。');
            lines.push('接招后有 30 分钟完成，超时判负。', '可使用道具，额外加步限一次。');
        }
        if (m.status === 'expired') lines.push(m.hostResult || m.role === 'visitor' ? '接招时间已结束。' : '发起挑战已超时。');
        if (m.status === 'forfeit') lines.push('接招方未在规定时间内完成。');
        if (m.hostResult) lines.push(this.report('发起方', m.hostResult));
        if (m.guestResult) lines.push(this.report('接招方', m.guestResult));
        this.info.string = lines.filter(Boolean).join('\n');
        if (invitation) this.bind(this.buttons[1], '本场接招记录', () => this.lobby(m.id));
        if (invitation && m.status === 'open' && !(m.targeted && m.acceptedCount)) this.bind(this.buttons[0], '分享给好友', () => sharePk(m));
        if (m.role === 'visitor' && m.status === 'open')
            this.bind(this.buttons[0], '授权并接受挑战', async () => {
                if (await confirmRankingProfile(this.node, 'pk'))
                    await this.present(await pkRequest('/' + m.id + '/accept', {}, this.owner));
            });
        if (participant && done)
            this.bind(this.buttons[0], '再来一盘', () =>
                this.create({ level: m.level.replace(/\d+$/, (n) => String(Number(n) + 1).padStart(3, '0')), rematch: m.id })
            );
        if (m.role === 'host' && m.inviteId) this.bind(this.buttons[2], '本场接招记录', () => this.lobby(m.inviteId));
        else this.bind(this.buttons[2], '挑战记录', () => this.lobby());
        this.bind(this.buttons[3], '刷新', () => this.detail(m.id));
    }
    private report(who: string, s: PkScore): string {
        return (
            who +
            ' · ' +
            (s.won ? '通关' : '未通关') +
            '  ' +
            s.score +
            ' 分\n用步 ' +
            s.steps +
            '　额外加步 +' +
            s.extra +
            '（用 ' +
            s.extraUsed +
            '）\n' +
            tools.map((t) => toolNames[t] + ' ' + s.tools[t]).join('　')
        );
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
        view.off('canvas-resize', this.layout, this);
        this.board?.dispose();
        reconcileIdleMapProgress();
        this.closed?.();
    }
}
