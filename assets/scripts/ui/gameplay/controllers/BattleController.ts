import { reportOrchardOpening } from '../OrchardOpeningMetrics';
import { inlineAppleLesson, openingAppleLink } from '../../../gameplay/levels/fruit/OrchardOpening';
import { gameTransaction } from '../../../gameplay/application/GameTransactions';
import { platformAds, adNotice } from '../PlatformAds';
import type { RewardedAdService } from '../../../gameplay/application/RewardedAds';
import { boardGoals } from '../BoardGoals';
import { oceanOpeningGuide } from '../../../gameplay/mechanics/ocean/OceanDeliveryGuide';
import { isValid, Node, Vec3, view, sys } from 'cc';
import { BoosterId, HintRequest, RunSettlement, swapGloveUnlocked } from '../../../gameplay/application/LocalPlaySession';
import type { InventoryId } from '../../../gameplay/application/FeatureEconomy';
import { localLevel, LOCAL_LEVELS, LocalLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import { BoardState, CellId, copyBoard, MoveResult } from '../../../gameplay/model/BoardState';
import { GARDEN_PLAYTEST, gardenDistrict, gardenWorld, currentGarden } from '../../../gameplay/levels/WorldCatalog';
import { gardenBattleOrigin, markGardenBattle, gardenRouteNumber } from '../GardenMapModel';
import { loadAdventureScene, preloadAdventureScene, selectGardenMap, selectAtlasFocus, gardenRoutePreview, openCamp } from '../SceneNavigation';
import { BoardView } from '../BoardView';
import { clearGeneratedUI } from '../EditorUI';
import { GameplayTheme, GameplayUIArt } from '../GameplayAssets';
import { GameplayHud } from '../GameplayHud';
import { button, goalToken, installGameSkin } from '../GameUI';
import { SceneController } from './SceneController';
import { RewardPresenter } from './RewardPresenter';
import { LevelIntroDialog } from '../dialogs/LevelIntroDialog';
import { RestartDialog } from '../dialogs/RestartDialog';
import { BoosterShopDialog } from '../dialogs/BoosterShopDialog';
import { ResultDialog } from '../dialogs/ResultDialog';
import { ContinuationDialog } from '../dialogs/ContinuationDialog';
import { ChapterCompleteDialog } from '../dialogs/ChapterCompleteDialog';
import { BridgeHelpDialog } from '../dialogs/BridgeHelpDialog';
import { ForestTreasureDialog } from '../dialogs/ForestTreasureDialog';
import { showStaminaRecovered } from '../dialogs/StaminaEmptyDialog';
import { needsBattleIntro } from '../BattleEntry';
import { BattleGuideDialog } from '../dialogs/BattleGuideDialog';
import { touchHaptics } from '../../../gameplay/platform/TouchHaptics';
import { activeWorldExperience, closeWorldExperience, confirmWorldExperienceStarted } from '../WorldExperienceEntry';
import type { LocalPlaySession } from '../../../gameplay/application/LocalPlaySession';
import { worldExperienceInvitationDue } from '../../../gameplay/application/WorldExperience';
import { WorldExperienceInviteDialog } from '../dialogs/WorldExperienceInviteDialog';
export class BattleController extends SceneController {
    private gardenMapEntry=false;
    private measuredReadyRun = '';
    get level():LocalLevel {
        const id=this.app.snapshot().activeRun!.context.levelId;
        const level=this.app.level(id)! as LocalLevel;
        return {...level,order:level.order ?? level.stage};
    }
    readonly location = 'game' as const;
    get battle(): BattleController { return this; }
    board!: BoardView;
    hud!: GameplayHud;
    theme!: GameplayTheme;
    armedHammer = false;
    private gloveRequest: HintRequest | null = null;
    private presentation: {
        board: BoardState;
        coins: number;
    } | null = null;
    private readonly rewards = new RewardPresenter(this);
    private readonly introDialog = new LevelIntroDialog(this);
    private readonly guideDialog = new BattleGuideDialog(this);
    private readonly restartDialog = new RestartDialog(this);
    private readonly shopDialog = new BoosterShopDialog(this);
    private readonly resultDialog = new ResultDialog(this);
    private readonly experienceInvite = new WorldExperienceInviteDialog(this);
    private readonly continuationDialog = new ContinuationDialog(this);
    private readonly chapterDialog = new ChapterCompleteDialog(this);
    private readonly bridgeDialog = new BridgeHelpDialog(this);
    private readonly treasureDialog = new ForestTreasureDialog(this);
    constructor(node: Node) { super(node, 'Battle'); }
    onLoad(): void {
        // The serialized HUD contains editor-only sample values. Hide it before the first frame.
        this.setBattleVisible(false);
        super.onLoad();
    }
    async start(): Promise<void> {
        this.setBattleVisible(false);
        const experience=activeWorldExperience();if(experience)this.preferences=experience.preferences;
        await super.start();
    }
    protected browseSession():LocalPlaySession {return activeWorldExperience()?.app||super.browseSession();}
    savePreferences():boolean {return this.app&&activeWorldExperience()?.app===this.app?true:super.savePreferences();}
    onDestroy():void {super.onDestroy();closeWorldExperience(this.app);}
    private setBattleVisible(visible: boolean): void {
        const root = this.hud?.root || this.node.getChildByName('GameplayHUD') || this.node.getChildByName('BattleHUD');
        if (root && isValid(root, true)) root.active = visible;
        if (this.board && isValid(this.board.root, true)) this.board.setVisible(visible);
    }
    protected async initializeScene(): Promise<void> {
        const run=this.app.snapshot().activeRun!;
        const directBrook = GARDEN_PLAYTEST.brook && run.board.mechanic?.kind === 'brook-irrigation';
        this.gardenMapEntry=directBrook || !!gardenBattleOrigin(sys.localStorage,this.app.snapshot());
        const initialDialog=this.app.settlement()?(run.board.status==='won'?'Win':'Loss'):
            !directBrook && this.preferences.introRunId!==run.context.runId&&needsBattleIntro(this.level,this.app.snapshot(),this.preferences)?'Intro':null;
        const [common,theme]=await Promise.all([
            this.assets.loadCommon(run.context.themeId, run.board.mechanic?.kind),this.assets.theme(run.context.themeId, this.level.piecePalette),
            this.assets.editorUI('battle',[...(initialDialog?[initialDialog]:[]),...(!directBrook&&!inlineAppleLesson(this.level)&&!this.preferences.battleGuideSeen&&!this.app.settlement()?['BattleGuide']:[])])
        ]);
        if (!this.alive) return;
        if (this.hud) {
            this.disposeScene();
            clearGeneratedUI(this.hud.root);
            this.presentation = null;
        }
        if (!this.alive)
            return;
        this.art = common.art;
        this.theme = theme;
        installGameSkin(this.art);
        this.hud = new GameplayHud(this.node, this.art, {
            pause: () => this.openPause(), swap: () => this.armSwap(), hammer: () => this.armHammer(),
            shuffle: () => this.useBooster('shuffle'), bridge: () => this.showBridgeInfo(), finish: async () => { if (!this.busy && this.dialogs.kind === 'none') { try { this.present(await gameTransaction(this.app, () => this.app.finishExploration())); } catch (error) { this.operationError(error); } } },
        });
        this.hud.root.active = false;
        this.board = new BoardView(this.node, this.art, common.feedback, common.sounds, this.audio, () => new Vec3(this.hud.energyPosition.x, this.hud.energyPosition.y, 0), () => this.hud.bridgeEffectTarget, { submit: path => this.submit(path), hammer: id => this.useBooster('hammer', id),
            swap: (first, second) => this.swapPieces(first, second), mechanicHint: () => this.app.hint(),
            selection: count => this.selectionMessage(count), touchPiece: () => touchHaptics.pulse(this.preferences.vibration) }, () => new Vec3(this.hud.scoreX, this.hud.scoreY, 0), () => this.preferences.language);
        this.board.setVisible(false);
        this.board.feedback.setSound(this.preferences.sound);
        this.board.setArt(this.art);
        await this.board.render(this.app.snapshot().activeRun!.board, this.theme);
        if (!this.alive)
            return;
    }
    protected async afterReady(): Promise<void> {
        this.updateHud();
        this.setBattleVisible(true);
        confirmWorldExperienceStarted(this.app);
        this.enterReadyBattle();
    }
    private enterReadyBattle(): void {
        if (this.app.settlement())
            this.showResult();
        else if (GARDEN_PLAYTEST.brook && this.level.board.mechanic?.kind === 'brook-irrigation')
            this.closeDialog();
        else if (!this.preferences.battleGuideSeen && !inlineAppleLesson(this.level))
            this.prepareDialog(['BattleGuide'],()=>this.guideDialog.show(()=>this.enterReadyBattle()));
        else if (this.preferences.introRunId !== this.app.snapshot().activeRun!.context.runId && needsBattleIntro(this.level,this.app.snapshot(),this.preferences))
            this.showIntro();
        else
            this.closeDialog();
    }
    protected async activateLevel(theme: GameplayTheme, art: GameplayUIArt, directPlay = false): Promise<void> {
        if(this.gardenMapEntry)markGardenBattle(sys.localStorage,this.app.snapshot());
        this.theme = theme;
        this.art = art;
        installGameSkin(art);
        this.hud.setArt(art);
        this.board.setArt(art);
        this.preferences.location = 'game';
        this.savePreferences();
        this.board.setVisible(true);
        this.hud.root.active = true;
        await this.board.render(this.app.snapshot().activeRun!.board, this.theme);
        if (!this.alive)
            return;
        this.busy = false;
        this.updateHud();
        if (!needsBattleIntro(this.level, this.app.snapshot(),this.preferences)) {
            this.preferences.introRunId = this.app.snapshot().activeRun!.context.runId;
            this.savePreferences();
        }
        this.enterReadyBattle();
    }
    refreshView(): void { this.updateHud(); }
    returnToLevelMap(): Promise<void> { return this.returnToMap(this.level.worldId, true); }
    async returnToMap(worldId:string|null=this.level.worldId,forceGarden=false):Promise<void>{
        if (this.busy) return;
        if(this.level.experience){
            this.cancelHammer();this.busy=true;selectAtlasFocus(this.level.chapterId);
            try{await loadAdventureScene('AtlasMap');}
            catch(error){if(this.alive){this.busy=false;this.message(this.t('loadArtError'));}console.warn('[WorldExperienceReturn]',error);}
            return;
        }
        try { await gameTransaction(this.app, () => this.app.finalizeLoss()); } catch { this.message(this.t('savingError')); return; }
        if (this.app.snapshot().activeRun?.context.side) {
            if (this.busy) return; this.cancelHammer(); this.busy = true;
            const p = this.app.snapshot(), target = p.suspendedRuns?.main?.context.chapterId || this.level.chapterId;
            let challengeLeft = false;
            try {
                await preloadAdventureScene('GardenMap');
                selectGardenMap(target, async () => {
                    await gameTransaction(this.app, () => this.app.leaveOrchardChallenge());
                    challengeLeft = true;
                    this.preferences.location = 'map';
                    this.savePreferences();
                });
                await loadAdventureScene('GardenMap');
            } catch (error) {
                this.busy = false;
                if (challengeLeft) {
                    if (!this.app.snapshot().activeRun) await gameTransaction(this.app, () => this.app.start('fruit.intro.001'));
                    await this.start();
                }
                this.message(this.t('loadArtError')); console.warn('[OrchardReturn]', error);
            }
            return;
        }
        if(!this.gardenMapEntry&&!forceGarden){await super.returnToMap(worldId);return;}
        if(this.busy)return;
        this.cancelHammer();this.busy=true;
        const rememberMap = () => { this.preferences.location='map'; this.savePreferences(); };
        if (worldId !== this.level.worldId) rememberMap();
        try{if(worldId===null){selectAtlasFocus(this.level.chapterId);await loadAdventureScene('AtlasMap');}
            else if(worldId!==this.level.worldId){const world=gardenWorld(worldId);selectAtlasFocus(currentGarden(world,this.app.snapshot()).id);await loadAdventureScene('AtlasMap');}
            else{selectGardenMap(this.level.chapterId, rememberMap);await loadAdventureScene('GardenMap');}
        }catch(error){if(this.alive){this.busy=false;this.message(this.t('loadArtError'));}console.warn('[BattleController]',error);}
    }
    setSound(enabled: boolean): void { super.setSound(enabled); this.board?.feedback.setSound(enabled); }
    message(value: string): void { this.hud?.message(value); }
    protected resetScene(): string { return this.gardenMapEntry ? 'AtlasMap' : 'Launch'; }
    showIntro(): void { this.prepareDialog(['Intro'],()=>this.introDialog.show()); }
    confirmRestart(): void { this.prepareDialog(['Restart'],()=>this.restartDialog.show()); }
    showShop(id: InventoryId): void { this.prepareDialog(['Shop'],()=>this.shopDialog.show(id)); }
    async watchRewardedAd(placement: 'continue' | 'stamina'): Promise<void> {
        if (this.busy) return; this.busy = true; this.syncInput();
        this.message('正在准备广告…');
        try {
            const outcome = await (await platformAds()).watch(this.app, placement, this.node.scene?.name);
            if (!this.alive) return;
            if (outcome === 'granted') {
                if (placement === 'continue') await this.board.render(this.app.snapshot().activeRun!.board, this.theme);
                await this.assets.editorUI('battle', ['Restore']).catch(() => {});
                if (!this.alive) return;
                this.busy = false; this.updateHud();
                const run = this.app.snapshot().activeRun!;
                await showStaminaRecovered(this, placement === 'continue' || run.board.status === 'ready' ? {} : {
                    back: () => { void this.returnToLevelMap(); },
                    continueGame: () => { void this.startLevel(run.context.levelId, true); },
                }, placement === 'continue');
                this.syncInput(); return;
            }
            this.busy = false; this.updateHud(); this.syncInput();
            if (this.app.snapshot().activeRun!.board.status === 'lost') {
                if (placement === 'continue' && outcome === 'cancelled') this.showContinuationConfirmation(true);
                else if (this.app.canContinueWithAd()) this.routeContinuation(outcome === 'failed' || outcome === 'unavailable' ? 'fail' : 'offer', false, adNotice(outcome));
                else this.showResult();
            }
            this.message(adNotice(outcome));
        } catch (error) {
            console.warn('[AdReward] 续玩领取或呈现未完成。', error);
            if (this.alive) { this.busy = false; this.syncInput(); if (this.app.canContinueWithAd()) this.routeContinuation('fail'); else this.showResult(); }
        }
    }
    showResult(): void {
        const run = this.app.snapshot().activeRun;
        if (run?.context.levelId === 'fruit.intro.001' && run.board.status !== 'ready')
            reportOrchardOpening(run.board.status === 'won' ? 'win' : 'loss');
        if (this.app.canContinueWithAd()) this.routeContinuation('offer');
        else this.prepareDialog([this.app.settlement()?.outcome === 'won' ? 'Win' : 'Loss'], () => this.resultDialog.show());
    }
    async openCampFromResult(): Promise<void> {
        if (!this.alive || this.busy || this.app.settlement()?.outcome !== 'won' || !this.app.campHomeStatus().unlocked) return;
        this.busy = true;
        try {
            const world = this.level.worldId === 'world.pet' ? 'world.pet' : this.level.worldId === 'world.ocean' ? 'world.ocean' : 'world.fruit';
            await openCamp({ scene: 'GardenMap', theme: world === 'world.pet' ? 'forest' : world === 'world.ocean' ? 'ocean' : 'fruit',
                gardenId: this.level.chapterId, offset: 0, workshopWorld: world, campPage: 'camp' });
        } catch (error) {
            if (this.alive) { this.busy = false; this.operationError(error); }
        }
    }
    offerWorldExperience(continueAdventure:()=>void):void {
        if(!this.alive||this.busy)return;
        if(this.level.experience||this.level.side||this.app.settlement()?.outcome!=='won'
            ||!worldExperienceInvitationDue(this.app.snapshot(),this.preferences,'first')){
            continueAdventure();return;
        }
        this.prepareDialog(['WorldExperience'],()=>this.experienceInvite.show(continueAdventure),continueAdventure);
    }
    showContinuationConfirmation(cancelled = false): void {
        if (this.app.canContinueWithAd()) this.routeContinuation('confirm', cancelled);
        else this.showResult();
    }
    private routeContinuation(mode: 'offer' | 'confirm' | 'fail', cancelled = false, notice = ''): void {
        if (!this.alive || this.busy) return;
        const runId = this.app.snapshot().activeRun!.context.runId, version = ++this.modalVersion;
        const current = (): boolean => this.alive && this.modalVersion === version;
        const pending = (): boolean => this.app.snapshot().activeRun?.context.runId === runId && this.app.canContinueWithAd();
        const release = (): void => { this.busy = false; this.loading.node.active = false; this.syncInput(); };
        this.busy = true; this.dialogs.close(); this.syncInput(); this.loading.node.active = true;
        this.loading.node.setSiblingIndex(this.node.children.length - 1);
        void (async () => {
            // An abandonment decision must not depend on loading another video.
            let service: RewardedAdService | null = null, showContinue = mode === 'confirm';
            if (mode !== 'fail') {
                try {
                    service = await platformAds();
                    if (mode === 'offer') showContinue = await service.prepare('continue', this.app);
                } catch { /* A confirmation still opens when the ad service is unavailable. */ }
            }
            if (!current()) return;
            if (!pending()) { release(); this.showResult(); return; }
            await this.assets.editorUI('battle', [showContinue ? 'Continue' : 'Loss']);
            if (!current()) return;
            if (!pending()) { release(); this.showResult(); return; }
            if (showContinue) {
                const earned = service?.hasEarnedReward('continue', this.app) ?? false;
                release();
                if (mode === 'confirm') this.continuationDialog.confirm(cancelled, earned);
                else this.continuationDialog.show(notice, earned);
            } else {
                let saveFailed = false;
                try { await gameTransaction(this.app, () => this.app.finalizeLoss()); } catch { saveFailed = true; }
                release(); this.updateHud(); this.resultDialog.show();
                if (saveFailed) this.dialogs.content.text('LossNote', '结算尚未保存，请重试或返回地图');
            }
        })().catch(error => {
            if (!current()) return;
            release(); this.message(this.t('loadArtError'));
            console.warn('[Continuation] 结果界面未加载，请重试。', error);
        });
    }
    showChapterComplete(): void { this.prepareDialog(['Chapter'],()=>this.chapterDialog.show()); }
    showBridgeInfo(): void { this.prepareDialog(['Bridge'],()=>this.bridgeDialog.show()); }
    rewardAnimation(result: RunSettlement): void { this.rewards.play(result); }
    protected disposeScene(): void {
        this.rewards.dispose();
        this.board?.dispose();
        this.hud?.dispose();
    }
    public updateHud(): void {
        if (!this.hud || !this.board || !this.theme)
            return;
        const profile = this.app.snapshot();
        if (this.presentation) {
            profile.activeRun!.board = this.presentation.board;
            profile.wallet.coins = this.presentation.coins;
        }
        this.hud.update(profile, this.level, this.theme, this.preferences.language, view.getVisibleSize().height);
        this.board.root.setScale(this.hud.boardScale, this.hud.boardScale, 1);
        this.board.root.setPosition(this.hud.boardX,this.hud.boardY);
        this.hud.hammerMode(this.armedHammer);
        this.hud.swapMode(!!this.gloveRequest);
        this.selectionMessage(0);
    }
    public syncInput(): void {
        const enabled = this.location === 'game' && !this.busy && this.dialogs.kind === 'none' && !this.app.settlement();
        this.board?.setEnabled(enabled);
        this.hud?.setToolAvailability(enabled);
        const run = this.app.snapshot().activeRun;
        const currentBoard = run?.board;
        if (enabled && run && this.measuredReadyRun !== run.context.runId
            && (run.context.levelId === 'fruit.intro.001' || run.context.levelId === 'fruit.intro.002')) {
            this.measuredReadyRun = run.context.runId;
            reportOrchardOpening(run.context.levelId === 'fruit.intro.001' ? 'ready' : 'level_2');
        }
        if (enabled && !this.preferences.gloveSeen && run && swapGloveUnlocked(this.app.snapshot()) && !this.gloveRequest) {
            this.preferences.gloveSeen = true; this.savePreferences();
            this.hud.message(this.preferences.language === 'en' ? 'New tool: tap the glove to swap two neighbors.' : '换位手套已解锁！点下方手套，再点两颗相邻棋子');
        }
        if (enabled && this.level.id === 'ocean.intro.001' && currentBoard?.turn === 0) {
            const path = oceanOpeningGuide(currentBoard); if (path) this.board.showGuide(path);
        }
        if (enabled && this.level.forestLesson && currentBoard?.turn === 0) {
            const path = this.app.hint(); if (path) this.board.showGuide(path);
        }
        if (enabled && currentBoard?.mechanic?.kind === 'forest-rescue' && currentBoard.mechanic.clearTrails && currentBoard.turn === 0 && currentBoard.mechanic.guide) {
            const path = this.app.hint(); if (path) this.board.showGuide(path);
        }
        if (enabled && !(this.app.snapshot().tutorial?.firstConnectionComplete ?? this.preferences.guideSeen) && this.level.id === LOCAL_LEVELS[0].id && this.app.snapshot().activeRun!.board.turn === 0
            && !this.app.snapshot().levels[LOCAL_LEVELS[0].id]) {
            const path = (inlineAppleLesson(this.level) ? openingAppleLink(currentBoard!) : null) || this.app.hint();
            if (path)
                this.board.showGuide(path);
        }
    }
    public selectionMessage(_count: number): void {
        if (!this.hud)
            return;
        this.hud.message(this.gloveRequest ? this.t(this.board?.waitingForSwapNeighbor ? 'swapNext' : 'swapPick') : '');
    }
    public async submit(path: CellId[]): Promise<void> {
        if (this.busy || this.dialogs.kind !== 'none' || this.armedHammer || this.gloveRequest)
            return;
        const opening = this.level.id === 'fruit.intro.001';
        this.lockMove();
        try {
            const result = await gameTransaction(this.app, () => this.app.submit(path));
            if (!this.alive) return;
            if (!result.accepted) { this.releaseMove(); return; }
            if (this.board.showMoveRating(result.score))
                touchHaptics.pulse(this.preferences.vibration);
            if (opening) {
                const count = this.app.snapshot().activeRun!.validConnections;
                if (count === 1 || count === 2) reportOrchardOpening(count === 1 ? 'link_1' : 'link_2');
            }
            if (this.level.worldId === 'world.fruit' && !this.level.side && this.level.order <= 10) {
                if (path.length >= 6) reportOrchardOpening('first_six');
                if (result.triggered?.some(item => path.includes(item.cell))) reportOrchardOpening('special_used');
            }
            if (this.level.id === LOCAL_LEVELS[0].id
                && (!this.preferences.guideSeen || inlineAppleLesson(this.level) && !this.preferences.battleGuideSeen)) {
                this.preferences.guideSeen = true;
                if (inlineAppleLesson(this.level)) this.preferences.battleGuideSeen = true;
                this.savePreferences();
            }
            this.present(result);
        }
        catch (error) {
            this.operationError(error);
        }
    }
    public async useBooster(id: BoosterId, target?: CellId): Promise<void> {
        if (this.busy || this.dialogs.kind !== 'none' || this.app.settlement())
            return;
        const profile = this.app.snapshot();
        if (profile.inventory[id] < 1) {
            this.cancelHammer();
            this.showShop(id);
            return;
        }
        if (this.gloveRequest) this.cancelHammer();
        this.lockMove();
        try {
            const result = await gameTransaction(this.app, () => this.app.useBooster(id, target));
            if (!this.alive) return;
            if (!result.accepted) { this.releaseMove(); return; }
            this.armedHammer = false;
            this.board.setHammer(false);
            this.hud.hammerMode(false);
            this.present(result, id === 'shuffle' ? 'shuffle' : 'move');
        }
        catch (error) {
            this.operationError(error);
        }
    }
    public present(result: MoveResult, source: 'move' | 'shuffle' = 'move'): void {
        if (!result.accepted)
            return;
        const settlement=this.app.settlement();
        if(settlement)void this.assets.editorUI('battle',[settlement.outcome==='won'?'Win':'Loss']).catch(()=>{});
        this.busy = true;
        this.board.setEnabled(false, false);
        this.hud.setToolAvailability(false);
        const profile = this.app.snapshot(), final = profile.activeRun!.board;
        const treasure = final.mechanic?.kind === 'forest-rescue' ? final.mechanic.devices?.treasure : undefined;
        const chestOpened = !!treasure && !!result.mechanicProgress?.some(change => change.id === treasure.id && change.completed);
        const opening = result.victory?.opening || final;
        if (result.victory)
            this.presentation = { board: copyBoard(opening),
                coins: profile.wallet.coins - (profile.activeRun!.settlement?.coins || 0) };
        let recoveryFailed = false;
        void (async () => {
            await this.board.resolve(result, opening, this.theme, result.reshuffled && source !== 'shuffle');
            if (!this.alive || !result.victory)
                return;
            this.updateHud();
            await this.board.playHarvest(result.victory, final, this.theme, new Vec3(this.hud.stepPosition.x, this.hud.stepPosition.y), { title: this.t('harvest'), note: this.t('harvestNote') }, (steps, score) => {
                if (!this.alive || !this.presentation)
                    return;
                this.presentation.board.steps = steps;
                this.presentation.board.score = score;
                this.updateHud();
            });
        })().catch(async (error) => {
            if (!this.alive)
                return;
            console.error('[GameplayScreen] 表现播放失败，恢复稳定棋盘。', error);
            try {
                await this.board.render(this.app.snapshot().activeRun!.board, this.theme);
            }
            catch (restoreError) {
                recoveryFailed = true;
                console.error('[GameplayScreen] 棋盘恢复失败。', restoreError);
            }
        }).finally(() => {
            if (!this.alive)
                return;
            this.presentation = null;
            this.busy = false;
            this.updateHud();
            if (recoveryFailed) {
                const show=():void=>{
                    const panel = this.openDialog('error', 360, 'restore');
                    this.dialogs.title(panel, 'RestoreTitle', this.t('restoreTitle'), 30);
                    const reload=():void=>{void loadAdventureScene('Battle');};
                    if(this.dialogs.current){
                        this.dialogs.content.text('RestoreNote', this.t('restoreNote'));
                        this.dialogs.content.button('ContinueSaved', this.t('restoreSavedGame'),reload,'ReloadSavedGame');
                    }else{
                        this.dialogs.paragraph(panel,'RestoreNote',this.t('restoreNote'),0);
                        button('ReloadSavedGame',panel,this.t('restoreSavedGame'),0,-107,468,92,reload,{primary:true});
                    }
                };
                this.prepareDialog(['Restore'],show,show);
                return;
            }
            if (chestOpened && this.treasureDialog.show()) return;
            if (this.app.settlement())
                this.showResult();
            else
                this.syncInput();
        });
    }
    public operationError(error: unknown): void {
        console.warn('[GameplayScreen] 操作未提交。', error);
        if (!this.alive) return;
        this.releaseMove();
        this.hud.message(this.t('savingError'));
    }
    private lockMove(): void {
        this.busy = true;
        this.board.setEnabled(false, false);
        this.hud.setToolAvailability(false);
    }
    private releaseMove(): void {
        this.busy = false; this.board.cancel(); this.syncInput();
    }
    public armSwap(): void {
        if (this.busy || this.dialogs.kind !== 'none' || this.app.settlement()) return;
        const profile = this.app.snapshot(), run = profile.activeRun;
        const wasArmed = !!this.gloveRequest;
        this.cancelHammer();
        if (wasArmed || !run || !swapGloveUnlocked(profile)) return;
        if (profile.inventory.hint < 1) { this.showShop('hint'); return; }
        this.gloveRequest = { runId: run.context.runId, boardRevision: run.boardRevision, sequence: run.hintSequence };
        this.board.stopGuide();
        this.board.setSwap(true); this.hud.swapMode(true); this.selectionMessage(0);
    }
    private async swapPieces(first: CellId, second: CellId): Promise<void> {
        const request = this.gloveRequest;
        if (!request || this.busy || this.dialogs.kind !== 'none') return;
        this.cancelHammer(); this.lockMove();
        try {
            const result = await gameTransaction(this.app, () => this.app.swapPieces(first, second, request));
            if (!this.alive) return;
            if (result.accepted) this.present(result);
            else {
                this.releaseMove();
                this.hud.message(this.preferences.language === 'en' ? 'Choose two different, movable neighbors.' : result.reason || '这两颗棋子不能换位');
            }
        } catch (error) { this.operationError(error); }
    }
    public armHammer(): void {
        if (this.busy || this.dialogs.kind !== 'none' || this.app.settlement())
            return;
        if (this.armedHammer) {
            this.cancelHammer();
            return;
        }
        this.cancelHammer();
        const profile = this.app.snapshot();
        if (profile.inventory.hammer < 1) {
            this.showShop('hammer');
            return;
        }
        this.board.stopGuide();
        this.armedHammer = true;
        this.board.setHammer(this.armedHammer);
        this.hud.hammerMode(this.armedHammer);
        this.selectionMessage(0);
    }
    public cancelHammer(): void {
        this.gloveRequest = null;
        this.board?.setSwap(false);
        this.hud?.swapMode(false);
        this.armedHammer = false;
        this.board?.setHammer(false);
        this.hud?.hammerMode(false);
        this.selectionMessage(0);
    }
    public goalIcons(parent: Node, y: number): void {
        const goals = boardGoals(this.app.snapshot().activeRun!.board, this.theme, this.art);
        goals.forEach((goal, index) => goalToken('DialogGoal_' + goal.id, parent, goal.icon, goal.remaining, (index - (goals.length - 1) / 2) * 210, y, 164));
    }
    public onHide(): void { if (this.location === 'game' && this.board && !this.busy && this.dialogs.kind === 'none')
        this.openPause(); }
}
