import { Animation, instantiate, Label, Node, Sprite, UITransform } from 'cc';
import { color } from '../GameUI';
import { nextChapterLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import type { BattleDialogContext } from './DialogContext';
import { REGIONAL_MATERIALS,craftedForWorld } from '../../../gameplay/application/GrowthCatalog';
import { MATERIALS } from '../../../gameplay/application/GardenWorkshop';
import { growthSprite,materialArtId } from '../GrowthAssets';
import { journeyGoal } from '../../../gameplay/application/JourneyGoals';
import type { GrowthWorld } from '../../../gameplay/application/GrowthCatalog';
import { DiscoveryCelebrationView } from '../DiscoveryCelebrationView';
import { gardenAlbum } from '../../../gameplay/application/GardenDiscoveries';
export class ResultDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(): void {
        const result = this.host.app.settlement(); if (!result) return;
        const won = result.outcome === 'won', panel = this.host.openDialog('result', won ? 760 : 700, won ? 'win' : 'loss'), ui = this.host.dialogs.content;
        ui.prepare({ rating: won ? result.stars : 0 });
        this.host.dialogs.title(panel, 'ResultTitle', this.host.level.experience&&won?'体验完成':this.host.t(won ? 'win' : 'lose'));
        if(won){ui.visible('ExperienceScenery',!!this.host.level.experience);ui.visible('CollectionIcon',false);}
        if(this.host.level.experience){
            const en=this.host.preferences.language==='en';
            if(won){
                ui.visible('ForestVisit',this.host.level.worldId==='world.pet');
                ui.visible('OceanVisit',this.host.level.worldId==='world.ocean');
                ui.visible('Rewards',false);ui.text('RewardKind',en?'A visit to a new world':'新的风景，等你继续探索');
                ui.text('JourneyGoal',en?'Continue your adventure':'回到主线，继续你的旅途');
                ui.button('Next',en?'Back to adventure':'返回主线',()=>{void this.host.returnToMap(null);},'ReturnFromExperience');
                ui.button('Replay',this.host.t('retry'),()=>{void this.host.startLevel(this.host.level.id);},'ReplayExperience');
                ui.button('ReturnMap',this.host.t('returnMap'),()=>{void this.host.returnToMap(null);},'ExperienceMap');
                ui.text('ScoreValue',result.score);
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
            const goal=journeyGoal(profile,this.host.level.worldId as GrowthWorld,this.host.preferences.language==='en',
                {experienceState:this.host.preferences,stage:this.host.level.side?undefined:this.host.level.order});
            ui.visible('JourneyGoal',goal.kind!=='experience');
            ui.text('JourneyGoal',goal.kind==='collection'?goal.detail:goal.title);
            const level=this.host.level;
            const receipt = result.discoveryReward;
            ui.visible('CollectionIcon', !!receipt);
            if (receipt) {
                const album = gardenAlbum(profile, level.worldId as GrowthWorld);
                const changed = receipt.slots.map(slot => album[slot]), revealed = changed.filter(row => row.owned);
                const discovery = revealed[0] || changed[0];
                const en = this.host.preferences.language === 'en', version = this.host.modalVersion;
                if (revealed.length && this.host.preferences.resultRunId !== result.runId) {
                    const celebration = ui.root.getComponentInChildren(DiscoveryCelebrationView)!;
                    celebration.show(revealed, album.filter(row => row.owned).length, album.length, en);
                }
                const gain = (en ? 'Pieces +' : '碎片 +') + receipt.pieces;
                const label = revealed.length
                    ? (en ? 'Discovered · ' : '图鉴点亮 · ') + revealed.map(row => en ? row.en : row.name).join('、')
                    : (en ? 'Mystery ' : '神秘收藏 ') + discovery.held + '/' + discovery.total;
                const bonusHint = !revealed.length && receipt.bonusStarsNeeded
                    ? (en ? ' · +' + receipt.bonusStarsNeeded + '★ for 1 more' : ' · 再补' + receipt.bonusStarsNeeded + '星得1片') : '';
                ui.text('JourneyGoal', discovery.starter && receipt.pieces === 1 ? label : gain + ' · ' + label + bonusHint);
                const icon=ui.find('CollectionIcon').getComponent(Sprite)!;
                void growthSprite(discovery.art).then(frame=>{
                    if(this.host.alive&&this.host.modalVersion===version){
                        icon.spriteFrame=frame;icon.getComponent(Animation)?.play();
                    }
                }).catch(error=>console.warn('[CollectionReward]',error));
            }
            ui.text('RewardKind',this.host.preferences.language==='en'?'Victory rewards':'本局奖励');
            const side = this.host.level.side, dew = result.fruitDew || 0, en = this.host.preferences.language === 'en';
            if (result.fruitDewJournal) ui.text('RewardKind', en ? `Includes journal bonus +${result.fruitDewJournal} dew` : `已含丰收手册奖励 · 果露${result.fruitDewJournal}`);
            const forest = this.host.level.worldId === 'world.pet' && !!profile.activeRun?.context.forestReward;
            const ocean=this.host.level.worldId==='world.ocean'&&!!profile.activeRun?.context.oceanReward;
            const fruit=this.host.level.worldId==='world.fruit'&&(!!result.fruitDew||!!profile.activeRun?.context.fruitDewScore||!!side);
            const regional=result.growthReward;
            const showDew = regional?!!(regional.amount||regional.welcomeBadge):(fruit || forest || ocean) && !!profile.materials;
            if(ocean&&!result.tidalCrystal)ui.text('RewardKind',en?'This reward tier is already collected; improve your score for the difference':'本关当前档奖励已领取 · 提分可补更高档差额');
            if (forest) ui.text('RewardKind', result.forestTreasure
                ? en ? `Includes chest: +${result.forestTreasure} Forest Emblem` : `本局奖励 · 含宝箱森灵徽记 +${result.forestTreasure}`
                : en ? 'Victory rewards' : '本局奖励');
            ui.visible('DewReward', showDew);
            if (showDew) {
                ui.image('DewIcon', ocean?this.host.art.tidalCrystal!:forest ? this.host.art.forestEmblem! : this.host.art.fruitDew); ui.text('DewValue', this.host.t('earned', { n: ocean?result.tidalCrystal||0:forest ? result.forestEmblem || 0 : dew }));
                if(regional){
                    const m=REGIONAL_MATERIALS.find(m=>m.id===regional.material)!,badge=craftedForWorld(m.world),art=regional.amount?m.art:materialArtId(badge),version=this.host.modalVersion;
                    ui.text('DewValue',this.host.t('earned',{n:regional.amount||regional.welcomeBadge||0}));
                    void growthSprite(art).then(frame=>{if(this.host.alive&&this.host.modalVersion===version)ui.image('DewIcon',frame);}).catch(e=>console.warn('[RegionalReward]',e));
                    ui.text('RewardKind',regional.welcomeBadge?'工坊见面礼 · '+MATERIALS.find(x=>x.id===badge)!.name.zh+'＋1 已存入背包':result.forestTreasure?'本局奖励 · 含宝箱'+m.name+'＋'+result.forestTreasure:'本局奖励 · '+m.name+'已存入背包');
                }
                const rewards = ui.find('Rewards');
                // Ocean's authored two-reward row keeps the coin directly under Rewards.
                let coinColumn = rewards.getChildByName('CoinReward');
                if (!coinColumn) { coinColumn = new Node('CoinReward'); coinColumn.addComponent(UITransform); coinColumn.parent = rewards; }
                const columns = [coinColumn, ui.find('DewReward'), ui.find('ExperienceReward')];
                const icons = ['CoinIcon', 'DewIcon', 'ExperienceIcon'].map(name => ui.find(name));
                const values = ['CoinValue', 'DewValue', 'ExperienceValue'].map(name => ui.find(name));
                const template = ui.find('DewValuePlate');
                columns.forEach((column, i) => {
                    const icon = icons[i], value = values[i];
                    const plate = i === 1 ? template : instantiate(template);
                    if (i !== 1) { plate.name = i ? 'ExperienceValuePlate' : 'CoinValuePlate';
                        for (const child of Array.from(plate.children)) if (child.getComponent(Label)) { child.removeFromParent(); child.destroy(); }
                    }
                    icon.parent = column; value.parent = plate;
                    for (const child of Array.from(column.children)) child.active = false;
                    plate.parent = column; plate.active = icon.active = value.active = true;
                    column.getComponent(UITransform)!.setContentSize(190,170);
                    column.setPosition((i - 1) * 175, 0); column.setScale(.72, .72, 1);
                    icon.setPosition(0, 20); icon.setScale(1,1,1);
                    const size = icon.getComponent(Sprite)!.spriteFrame!.originalSize, fit = Math.min(112 / size.width, 112 / size.height);
                    icon.getComponent(UITransform)!.setContentSize(size.width * fit, size.height * fit);
                    plate.setPosition(0, -58); plate.setScale(1,1,1); value.setPosition(0, 0); value.setScale(1,1,1);
                    value.getComponent(UITransform)!.setContentSize(148, 46); value.getComponent(Label)!.fontSize = 44; value.getComponent(Label)!.lineHeight = 46; value.getComponent(Label)!.color = color('#694124');
                });
                for (const child of rewards.children) child.active = columns.includes(child);
            }
            if(regional&&!showDew)ui.text('RewardKind',profile.activeRun?.context.growthRun?.unlocked?'当前档材料已领取 · 提分可补差额':'本局奖励已结算');
            ui.text('ScoreValue', result.score); ui.text('CoinValue', this.host.t('earned', { n: result.coins }));
            ui.text('ExperienceValue', this.host.t('earned', { n: result.experience }));
            ui.on('ExperienceReward', () => this.host.showProfile(() => this.host.showResult()));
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
}
