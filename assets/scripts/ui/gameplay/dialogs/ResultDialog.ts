import { openFriendPk } from '../FriendPkNavigation';
import { isWorldRouteLevel } from '../../../gameplay/levels/WorldRoutes';
import { reportOrchardBalance } from '../OrchardOpeningMetrics';
import type { DialogRuntime } from '../DialogRuntime';
import type { LocalPlayProfile, RunSettlement } from '../../../gameplay/application/LocalPlaySession';
import { nextChapterLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import type { BattleDialogContext } from './DialogContext';
import { craftedForWorld } from '../../../gameplay/application/GrowthCatalog';
import { MATERIALS } from '../../../gameplay/application/GardenWorkshop';
import { growthSprite,materialArtId } from '../GrowthAssets';
import type { MaterialId } from '../../../gameplay/application/GardenWorkshop';
export class ResultDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(): void {
        const result = this.host.app.settlement(); if (!result) return;
        const run = this.host.app.snapshot().activeRun;
        if (run) reportOrchardBalance(run);
        const won = result.outcome === 'won', panel = this.host.openDialog('result', won ? 760 : 700, won ? 'win' : 'loss'), ui = this.host.dialogs.content;
        ui.prepare({ rating: won ? result.stars : 0 });
        this.host.dialogs.title(panel, 'ResultTitle', this.host.level.experience&&won?'体验完成':this.host.t(won ? 'win' : 'lose'));
        if (won) {
            const level = this.host.level;
            const canInvite = !!run && !level.experience && !level.side && isWorldRouteLevel(level.id);
            ui.visible('FriendPk', canInvite);
            if (run && canInvite) {
                ui.button('FriendPk', this.host.preferences.language === 'en' ? 'Invite friends' : '邀好友挑战', () => {
                    const opening = { level: level.id, seed: run.context.seed, definition: level.board };
                    void openFriendPk(this.host.node, {
                        level: level.id,
                        source: { ...opening, run: run.context.syncId || run.context.runId },
                        preview: { ...opening, palette: level.piecePalette }
                    }).catch(() => this.host.message('挑战资源暂未加载，请重试'));
                });
            }
            ui.visible('ExperienceScenery', !!this.host.level.experience);
            ui.text('ScoreHeading', this.host.preferences.language === 'en' ? 'Your score' : '本局得分');
            ui.text('ScoreValue', result.score);
        }
        if(this.host.level.experience){
            const en=this.host.preferences.language==='en';
            if(won){
                ui.visible('ForestVisit',this.host.level.worldId==='world.pet');
                ui.visible('OceanVisit',this.host.level.worldId==='world.ocean');
                ui.visible('Rewards', false);
                ui.text('RewardKind', en ? 'A visit to a new world' : '新的风景，等你继续探索');
                ui.button('Next',en?'Back to adventure':'返回主线',()=>{void this.host.returnToMap(null);},'ReturnFromExperience');
                ui.button('Replay',this.host.t('retry'),()=>{void this.host.startLevel(this.host.level.id);},'ReplayExperience');
                ui.button('ReturnMap',this.host.t('returnMap'),()=>{void this.host.returnToMap(null);},'ExperienceMap');
            }else{
                ui.goals(this.host.app.snapshot().activeRun!.board,this.host.theme,this.host.art);
                ui.text('LossNote',en?'Try again; visits cost no lives':'换条路线再试试，体验不消耗主线体力');
                ui.button('Retry',this.host.t('retry'),()=>{void this.host.startLevel(this.host.level.id);},'RetryExperience');
                ui.button('ReturnMap',en?'Back to adventure':'返回主线',()=>{void this.host.returnToMap(null);},'ExperienceMap');
                ui.visible('Settings',false);
            }
            return;
        }
        if (won) {
            const profile=this.host.app.snapshot();
            const side = this.host.level.side, en = this.host.preferences.language === 'en';
            this.showRewards(ui, result, profile, en);
            const proposedNext = side ? undefined : nextChapterLevel(this.host.level,profile);
            const next = proposedNext && this.host.app.canEnter(proposedNext.id) ? proposedNext : undefined;
            const continueAdventure=():void=>{
                if (side) void this.host.returnToMap(); else if (next) void this.host.startLevel(next.id); else this.host.showChapterComplete();
            };
            ui.button('Next', side ? (en ? 'Return to orchard' : '返回果园') : this.host.t(next ? 'next' : 'chapterReady'),
                ()=>this.host.offerWorldExperience(continueAdventure), 'NextLevel');
            ui.button('Replay', this.host.t('retry'), () => { void this.host.startLevel(this.host.level.id); }, 'ReplayLevel');
            ui.button('ReturnMap', this.host.t('returnMap'), () => { void this.host.returnToMap(); }, 'ResultMap');
            this.host.rewardAnimation(result);
        } else {
            ui.visible('RetainedNote', false);
            ui.goals(this.host.app.snapshot().activeRun!.board, this.host.theme, this.host.art);
            ui.text('LossNote', this.host.preferences.language === 'en' ? 'Try a different connection order.' : '换个连接顺序，再试一次。');
            ui.text('RemainingHeading', this.host.preferences.language === 'en' ? 'Remaining goals' : '剩余目标');
            ui.button('Retry', this.host.t('retry'), () => { void this.host.startLevel(this.host.level.id); }, 'RetryLevel');
            ui.on('Settings', () => this.host.openPause(), 'LossSettings');
            ui.button('ReturnMap', this.host.t('returnMap'), () => { void this.host.returnToMap(); }, 'LossMap');
        }
    }

    private showRewards(ui: DialogRuntime, result: RunSettlement, profile: LocalPlayProfile, en: boolean): void {
        const world = this.host.level.worldId;
        const regional = result.growthReward;
        const legacyMaterial = world === 'world.pet' ? 'forestEmblem' : world === 'world.ocean' ? 'tidalCrystal' : 'fruitDew';
        const badge = craftedForWorld(world);
        const material = regional ? (regional.amount ? regional.material : badge) : legacyMaterial;
        const amount = regional ? regional.amount || regional.welcomeBadge || 0 : result[legacyMaterial] || 0;
        const hasRewards = result.coins > 0 || result.experience > 0 || amount > 0;

        ui.visible('Rewards', hasRewards);
        ui.visible('BestScore', !hasRewards);
        if (!hasRewards) {
            const best = Math.max(result.score, profile.levels[result.levelId]?.bestScore ?? profile.orchardRewards?.challenges[result.levelId]?.bestScore ?? 0);
            ui.text('RewardKind', '');
            ui.text('BestScore', best === result.score ? (en ? 'Personal best!' : '已达个人最高分')
                : (en ? 'Best score  ' : '本关最高分  ') + best);
            return;
        }

        ui.text('RewardKind', en ? 'Rewards' : '本局奖励');
        ui.visible('CoinReward', result.coins > 0);
        ui.visible('ExperienceReward', result.experience > 0);
        ui.visible('DewReward', amount > 0);
        ui.text('CoinCaption', en ? 'Coins' : '金币');
        ui.text('ExperienceCaption', en ? 'XP' : '经验');
        ui.text('CoinValue', this.host.t('earned', { n: result.coins }));
        ui.text('ExperienceValue', this.host.t('earned', { n: result.experience }));
        ui.on('ExperienceReward', () => this.host.showProfile(() => this.host.showResult()));
        if (!amount) return;

        const materialName = (id: MaterialId) => MATERIALS.find(entry => entry.id === id)!.name[en ? 'en' : 'zh'];
        ui.text('DewCaption', materialName(material));
        ui.text('DewValue', this.host.t('earned', { n: amount }));
        if (regional) {
            const version = this.host.modalVersion;
            void growthSprite(materialArtId(material)).then(frame => {
                if (this.host.alive && this.host.modalVersion === version) ui.image('DewIcon', frame);
            }).catch(error => console.warn('[RegionalReward]', error));
        } else {
            ui.image('DewIcon', this.host.art[legacyMaterial]!);
        }

        let note = '';
        if (regional?.welcomeBadge) {
            note = en ? 'Workshop welcome gift' : '工坊见面礼';
            if (regional.amount) note += ' · ' + materialName(badge) + ' +1';
        } else if (result.fruitDewJournal) {
            note = (en ? 'Includes journal bonus +' : '含手册奖励 +') + result.fruitDewJournal;
        } else if (result.forestTreasure) {
            note = (en ? 'Includes chest bonus +' : '含宝箱奖励 +') + result.forestTreasure;
        }
        ui.visible('RewardNote', !!note);
        ui.text('RewardNote', note);
    }
}
