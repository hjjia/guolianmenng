import { _decorator, AudioSource, Button, Component, isValid, Label, Node, sys, Vec3, view } from 'cc';
import { FriendPkJournal, InvalidPkMoveError } from '../../gameplay/application/FriendPkJournal';
import type { PkMove, PkTool } from '../../gameplay/application/FriendPkRules';
import { BOOSTER_OFFERS } from '../../gameplay/application/LocalPlaySession';
import { localLevel, type LocalLevel } from '../../gameplay/levels/LocalLevelCatalog';
import type { MoveResult } from '../../gameplay/model/BoardState';
import type { ThemeId } from '../../themes/ThemeCatalog';
import { touchHaptics } from '../../gameplay/platform/TouchHaptics';
import { BoardView } from './BoardView';
import { markEditorUI } from './EditorUI';
import { type PkMatch, pkMessage, pkRequest } from './FriendPkData';
import { returnToPk } from './FriendPkNavigation';
import { installGameSkin } from './GameUI';
import { GameplayHud } from './GameplayHud';
import type { GameplayTheme } from './GameplayAssets';
import { watchPkExtra } from './PlatformAds';
import { adventureAssets } from './SceneNavigation';
import { loadPreferences } from './controllers/AdventurePreferences';

const { ccclass, property } = _decorator;
const toolNames = { hint: '换位手套', hammer: '锤子', shuffle: '重排' };
type Action = () => void | Promise<void>;
type Choice = [string, Action];

@ccclass('FriendPkBattle')
export class FriendPkBattle extends Component {
    @property(Node) sheet: Node = null!;
    @property(Label) question: Label = null!;
    @property([Button]) buttons: Button[] = [];
    board?: BoardView;
    private hud?: GameplayHud;
    private theme!: GameplayTheme;
    private level!: LocalLevel;
    private journal!: FriendPkJournal;
    private match!: PkMatch;
    private owner = '';
    private delta = 0;
    private armed?: PkTool;
    private busy = false;
    private choices: Choice[] = [];
    private prefs = loadPreferences(sys.localStorage);
    begin(match: PkMatch, owner: string, delta: number): void {
        this.match = match;
        this.owner = owner;
        this.delta = delta;
        this.node.active = true;
        const shell = this.node.parent!.getChildByName('BattleHUD');
        if (shell) shell.active = false;
        this.prompt('正在准备棋盘…');
        this.buttons.forEach((b, i) =>
            b.node.on(
                Button.EventType.CLICK,
                () => {
                    const choice = this.choices[i];
                    if (choice) void this.run(choice[1]);
                },
                this
            )
        );
        view.on('canvas-resize', this.layout, this);
        this.schedule(this.tick, 1);
        void this.run(() => this.load());
    }
    private async load(): Promise<void> {
        const opening = this.match.opening!;
        const id = opening.level.split('.')[0] as ThemeId;
        const level = localLevel(opening.level);
        if (!level) throw Error('本关暂时无法读取');
        this.level = level;
        this.journal = new FriendPkJournal(sys.localStorage, this.owner, this.match.id, opening);
        const [assets, theme] = await Promise.all([
            adventureAssets.loadCommon(id, opening.definition.mechanic?.kind),
            adventureAssets.theme(id, opening.palette),
            adventureAssets.editorUI('battle', [])
        ]);
        if (!isValid(this, true)) return;
        this.theme = theme;
        installGameSkin(assets.art);
        const canvas = this.node.parent!;
        const authoredHud = canvas.getChildByName('BattleHUD') || canvas.getChildByName('GameplayHUD');
        if (!authoredHud) throw Error('关卡界面加载失败');
        authoredHud.name = 'GameplayHUD';
        markEditorUI(authoredHud);
        this.hud = new GameplayHud(canvas, assets.art, {
            pause: () =>
                this.prompt(
                    '离开后可从挑战记录继续本局',
                    ['继续挑战', () => this.resume()],
                    ['暂时离开', () => this.leave()]
                ),
            swap: () => this.tool('hint'),
            hammer: () => this.tool('hammer'),
            shuffle: () => this.tool('shuffle'),
            bridge: () => this.hud?.message('达成本关目标后，再与好友比分数'),
            finish: () => void this.run(() => this.move({ kind: 'explore' }))
        });
        const hud = this.hud;
        this.board = new BoardView(
            canvas,
            assets.art,
            assets.feedback,
            assets.sounds,
            this.getComponent(AudioSource)!,
            () => new Vec3(hud.energyPosition.x, hud.energyPosition.y),
            () => hud.bridgeEffectTarget,
            {
                submit: (cells) => void this.run(() => this.move({ kind: 'link', cells })),
                hammer: (id) => void this.run(() => this.move({ kind: 'hammer', cells: [id] })),
                swap: (a, b) => void this.run(() => this.move({ kind: 'hint', cells: [a, b] })),
                selection: () => {},
                touchPiece: () => touchHaptics.pulse(this.prefs.vibration),
                mechanicHint: () => this.journal.game.hint()
            },
            () => new Vec3(hud.scoreX, hud.scoreY),
            () => this.prefs.language
        );
        this.node.setSiblingIndex(-1);
        this.board.setArt(assets.art);
        this.board.feedback.setSound(this.prefs.sound);
        await this.draw();
    }
    private layout = (): void => {
        if (!this.hud || !this.board) return;
        const state = this.journal.game.snapshot(),
            balance = this.match.balance!;
        this.hud.renderBoard(
            state,
            this.level,
            this.theme,
            this.prefs.language,
            view.getVisibleSize().height,
            balance.coins,
            balance.inventory,
            this.match.id,
            this.level.starScores,
            true,
            false,
            this.caption()
        );
        this.board.root.setScale(this.hud.boardScale, this.hud.boardScale, 1);
        this.board.root.setPosition(this.hud.boardX, this.hud.boardY);
    };
    private caption(): string {
        if (this.match.role === 'host') return '好友 PK · 发起挑战';
        const seconds = Math.max(0, Math.ceil((this.match.playUntil - Date.now() - this.delta) / 1000));
        return '好友 PK · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    }
    private expired(): boolean {
        return this.match.role === 'guest' && Date.now() + this.delta >= this.match.playUntil;
    }
    private tick(): void {
        this.hud?.setChallengeCaption(this.caption());
        if (this.expired() && !this.busy && !this.sheet.active) this.resume();
    }
    private async run(action: Action): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.syncInput();
        try {
            await action();
        } catch (e) {
            if (isValid(this, true) && e instanceof InvalidPkMoveError) {
                this.hud?.message(e.message);
                return;
            }
            if (isValid(this, true))
                this.prompt(
                    pkMessage(e),
                    [
                        '重试',
                        this.journal?.finishing
                            ? () => this.settle()
                            : this.journal?.pending
                              ? () => this.syncAction()
                              : action
                    ],
                    ['返回战绩', () => this.leave()]
                );
        } finally {
            if (isValid(this, true)) {
                this.busy = false;
                this.syncInput();
            }
        }
    }
    private prompt(message: string, ...choices: Choice[]): void {
        this.sheet.active = true;
        this.question.string = message;
        this.choices = choices;
        this.buttons.forEach((b, i) => {
            b.node.active = !!choices[i];
            if (choices[i]) b.node.getComponentInChildren(Label)!.string = choices[i][0];
        });
        this.syncInput();
    }
    private syncInput(): void {
        const enabled =
            !!this.board &&
            !this.sheet.active &&
            !this.busy &&
            !this.expired() &&
            !this.journal.pending &&
            this.journal.game.snapshot().status === 'ready';
        this.board?.setEnabled(enabled);
        this.hud?.setToolAvailability(enabled);
    }
    private resume(): void {
        this.sheet.active = false;
        this.choices = [];
        if (this.expired())
            this.prompt(
                '本场挑战时间已到',
                ['查看战报', async () => this.finishView(await pkRequest('/' + this.match.id, undefined, this.owner))],
                ['返回战绩', () => this.leave()]
            );
        else if (this.journal.pending)
            this.prompt(
                '上一次道具操作等待同步',
                ['继续同步', () => this.syncAction()],
                ['稍后继续', () => this.leave()]
            );
        else if (this.journal.game.snapshot().status === 'lost') {
            const choices: Choice[] = [];
            if (!this.journal.finishing && !this.journal.game.snapshot().adSteps)
                choices.push([
                    '额外加步 +3',
                    async () => {
                        if (!(await watchPkExtra())) {
                            this.resume();
                            return;
                        }
                        this.journal.begin('extra', 'steps', { kind: 'extra' });
                        await this.syncAction();
                    }
                ]);
            choices.push(['结束挑战', () => this.settle()]);
            this.prompt('本局步数已用完', ...choices);
        }
        this.syncInput();
    }
    private async draw(result?: MoveResult): Promise<void> {
        const state = this.journal.game.snapshot();
        this.layout();
        if (result) await this.board!.resolve(result, state, this.theme);
        else await this.board!.render(state, this.theme);
        if (!isValid(this, true)) return;
        const finished = state.status === 'won' || (state.status === 'lost' && !!state.adSteps);
        if (!this.expired() && !this.journal.pending && (finished || this.journal.finishing)) {
            await this.settle();
            return;
        }
        this.resume();
    }
    private tool(tool: PkTool): void {
        void this.run(async () => {
            if (!this.match.balance!.inventory[tool]) {
                const offer = BOOSTER_OFFERS[tool];
                this.prompt(
                    '用 ' + offer.coins + ' 金币购买 ' + offer.amount + ' 个' + toolNames[tool] + '？',
                    [
                        '确认购买',
                        async () => {
                            this.journal.begin('buy', tool);
                            await this.syncAction();
                        }
                    ],
                    ['返回棋盘', () => this.resume()]
                );
                return;
            }
            if (tool === 'shuffle') return this.move({ kind: tool });
            this.armed = this.armed === tool ? undefined : tool;
            this.board!.setSwap(this.armed === 'hint');
            this.board!.setHammer(this.armed === 'hammer');
            this.hud!.swapMode(this.armed === 'hint');
            this.hud!.hammerMode(this.armed === 'hammer');
            this.hud!.message(
                this.armed === 'hint' ? '点选两个相邻棋子' : this.armed === 'hammer' ? '点选要敲碎的棋子' : ''
            );
        });
    }
    private async move(move: PkMove): Promise<void> {
        if (this.expired()) {
            this.resume();
            return;
        }
        if (move.kind === 'hammer' || move.kind === 'hint' || move.kind === 'shuffle') {
            this.journal.begin('use', move.kind, move);
            return this.syncAction();
        }
        const result = this.journal.move(move);
        await this.draw(result);
    }
    private async syncAction(): Promise<void> {
        try {
            this.match.balance = await pkRequest(
                '/' + this.match.id + '/actions',
                this.journal.pending!.action,
                this.owner
            );
        } catch (e) {
            if (['pk_ended', 'pk_balance'].includes((e as { code: string }).code)) {
                this.journal.reject();
                return this.finishView(await pkRequest('/' + this.match.id, undefined, this.owner));
            }
            throw e;
        }
        const result = this.journal.complete();
        this.armed = undefined;
        this.board!.setSwap(false);
        this.board!.setHammer(false);
        this.hud!.swapMode(false);
        this.hud!.hammerMode(false);
        this.hud!.message('');
        await this.draw(result);
    }
    private async settle(): Promise<void> {
        if (!this.journal.finishing) this.journal.finish();
        this.prompt('正在核对本局成绩…');
        const result = await pkRequest<PkMatch>(
            '/' + this.match.id + '/finish',
            { moves: this.journal.moves },
            this.owner
        );
        await this.finishView(result);
    }
    private finishView(result: PkMatch): Promise<void> {
        return returnToPk(this.match.level, result, this.owner);
    }
    private leave(): Promise<void> {
        return returnToPk(this.match.level);
    }
    protected update(dt: number): void {
        if (!this.busy && !this.sheet.active) this.board?.advanceIdle(dt);
    }
    protected onDestroy(): void {
        view.off('canvas-resize', this.layout, this);
        this.board?.dispose();
        this.hud?.dispose();
    }
}
