import { gardenWorld, gardenDistrict } from '../../../gameplay/levels/WorldCatalog';
import { battleLessonKey } from '../../../gameplay/application/BattleLessons';
import type { BattleDialogContext } from './DialogContext';
import { Sprite, UITransform } from 'cc';
import { terrainDiorama } from '../GardenDecor';
import { mechanicPresentation } from '../mechanics/GardenMechanicPresentation';
import { hasForestEnclosure } from '../mechanics/forest/ForestEnclosurePresentation';
import { showStaminaEmpty } from './StaminaEmptyDialog';
import type { CompanionFeature } from '../../../gameplay/levels/CompanionCandidates';

const companionInstructions: Record<CompanionFeature, { zh: string; en: string; rescue?: { zh: string; en: string } }> = {
    bridge: { zh: '长连蓄能开桥，清路救伙伴', en: 'Link to charge; open the bridge', rescue: { zh: '长连搭桥，相邻消除解困', en: 'Charge bridge; match beside friends' } },
    mushroom: { zh: '蘑菇旁连线蓄力，弹跳过断路', en: 'Match nearby to charge a hop', rescue: { zh: '蘑菇蓄力，相邻消除解困', en: 'Charge hops; match beside friends' } },
    gates: { zh: '先救一边，消除叶子按钮切门', en: 'Rescue, switch, rescue again', rescue: { zh: '叶子切门，相邻消除解困', en: 'Switch gates; match beside friends' } },
    log: { zh: '清掉三个支撑，滚木搭桥', en: 'Clear three supports to bridge', rescue: { zh: '拆支撑搭桥，相邻消除解困', en: 'Clear supports; match beside friends' } },
    treasure: { zh: '宝箱旁连线两次，救援后可寻宝', en: 'Match twice beside the chest', rescue: { zh: '相邻消除解困，寻宝可选', en: 'Free friends; treasure is optional' } },
    reef: { zh: '四邻消除破礁，清路送珠', en: 'Match beside reefs to break them' },
    tide: { zh: '连线倒数，潮门归零开启', en: 'Link to count down tide gates' },
    shell: { zh: '消除壳内同类鱼，逐层破壳', en: 'Match inside shells to break them' },
    bubble: { zh: '连消4鱼蓄气，清上方托珠', en: 'Link 4+ to charge; clear above' },
    coral: { zh: '四邻消除指定鱼，逐段通水', en: 'Match its fish nearby to revive' },
};
export class LevelIntroDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(): void {
        const panel = this.host.openDialog('intro', 740), ui = this.host.dialogs.content;
        const level = this.host.level, board = this.host.app.snapshot().activeRun!.board;
        const ocean = board.mechanic?.kind === 'ocean-delivery';
        this.host.dialogs.title(panel, 'IntroLevel', this.host.t('start'));
        ui.text('District', `${gardenWorld(level.worldId).name[this.host.preferences.language]} · ${gardenDistrict(level.chapterId).name[this.host.preferences.language]}`);
        if (board.freezeIce && board.cells.some(c => c.cover?.kind === 'ice')) ui.text('District', this.host.preferences.language === 'en'
            ? 'Frozen fruit stays in place. Clear beside it or hit it with a special to thaw one layer.'
            : '冰格水果不能连线或下落 · 四邻消除、特效或锤子逐层破冰');
        if (board.crateObjective) ui.text('District', this.host.preferences.language === 'en'
            ? ocean ? 'Clear coral reefs with adjacent matches or specials' : 'Clear crates with adjacent matches or specials'
            : ocean ? '清除全部珊瑚礁 · 相邻消除或特效命中，受击后逐层变薄' : '清除全部木箱 · 相邻消除或特效命中');
        if (board.iceObjective) ui.text('District', this.host.preferences.language === 'en'
            ? ocean ? 'Match fish inside a shell to break one layer' : board.freezeIce ? 'Lesson: thaw all ice, one layer per action' : 'Clear fruit on ice to break one layer'
            : ocean ? '消除贝壳里的同类鱼 · 厚壳先变薄壳，再破除' : board.freezeIce ? '教学目标：破除全部冰层 · 每次最多一层' : '消除冰格上的水果 · 每步破一层');
        const presentation = mechanicPresentation(board.mechanic?.kind);
        if (presentation) ui.text('District', presentation.intro(this.host.preferences.language, board));
        if (level.fruit && board.bridgeRequired) ui.text('District', this.host.preferences.language === 'en'
            ? `Link fruit to fill ${board.bridge.threshold} bridge energy and open the crossing` : `连线积满 ${board.bridge.threshold} 点能量 · 连通桥梁`);
        const bridgeLesson = level.forestLesson === 'bridge';
        if (bridgeLesson) ui.text('District', this.host.preferences.language === 'en'
            ? 'Bridge lesson · Link matching animals to fill 4 energy' : '生长桥初体验 · 连接同类动物，积满4点能量');
        const companionLesson = level.companion?.recipe.lesson;
        if (companionLesson) {
            const instruction = companionInstructions[companionLesson];
            ui.text('District', (hasForestEnclosure(board) && instruction.rescue ? instruction.rescue : instruction)[this.host.preferences.language]);
        }
        if (board.crateObjective || board.iceObjective || presentation || bridgeLesson) {
            const preview = ui.find('ChapterIllustration');
            preview.getComponent(Sprite)!.enabled = false;
            terrainDiorama(preview, board, this.host.art, this.host.theme, 0, 0, preview.getComponent(UITransform)!.height);
        }
        if (!level.side && level.fruit?.recipe.ordinal === 3) ui.text('District', this.host.preferences.language === 'en'
            ? 'Connect six matching fruits to create a special' : '连接六个同类水果，生成特殊棋子');
        if (level.fruit && level.fruit.recipe.version >= 10) {
            const en = this.host.preferences.language === 'en';
            const tasks = [board.crateObjective ? en ? 'Crates' : '木箱' : '', board.iceObjective ? en ? 'Ice' : '冰层' : '',
                board.mechanic?.kind === 'fruit-growth' ? en ? 'Plants' : '植物' : '', board.bridgeRequired ? en ? 'Bridge' : '桥梁' : ''].filter(Boolean);
            if (tasks.length > 1) ui.text('District', (en ? 'Complete all: ' : '完成全部机关：') + tasks.join(' · '));
        }
        ui.text('LevelName', `${this.host.t('level', { n: level.order })} · ${level.title[this.host.preferences.language]}`);
        if (level.side) ui.text('LevelName', level.title[this.host.preferences.language]);
        ui.goals(board, this.host.theme, this.host.art); ui.text('MovesNumber', board.steps);
        ui.text('MovesUnit', this.host.preferences.language === 'en' ? 'moves' : '步');
        const start = (): void => {
            if (this.host.busy || this.host.dialogs.kind !== 'intro') return;
            const result = this.host.app.settlement();
            if (result) {
                const stamina = this.host.app.staminaStatus();
                if (result.outcome === 'lost' && !this.host.app.canContinueWithAd() && stamina.enabled && !stamina.lives) {
                    this.host.closeDialog();
                    void showStaminaEmpty(this.host, {
                        back: () => { void this.host.returnToLevelMap(); },
                        continueGame: () => { void this.host.startLevel(this.host.level.id, true); },
                    });
                } else this.host.showResult();
                return;
            }
            this.host.preferences.introRunId = this.host.app.snapshot().activeRun!.context.runId;
            const lesson=battleLessonKey(level,this.host.app.snapshot());
            if(lesson&&!this.host.preferences.seenBattleLessons.includes(lesson))this.host.preferences.seenBattleLessons.push(lesson);
            this.host.savePreferences(); this.host.closeDialog();
        };
        ui.button('Start', this.host.t('start'), start, 'StartLevel');
        this.host.dialogs.dismiss(panel, start);
    }
}
