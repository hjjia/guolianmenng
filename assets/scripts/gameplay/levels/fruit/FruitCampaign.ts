import { FRUIT_FAMILIES, FRUIT_PRESSURE, FRUIT_GARDEN_DIFFICULTY, fruitLessonFamily, fruitMoveBudget, planFruitStage, validFruitStagePlan } from './FruitStagePlanner';
import type { FruitFamily, LegacyFruitFamily } from './FruitStagePlanner';
import type { FruitRecentStage, FruitStagePlan } from './FruitStagePlanner';
import type { LocalPlayProfile, PlayLevel } from '../../application/LocalPlaySession';
import type { LocalLevel } from '../LocalLevelCatalog';
import { gardenDistrict } from '../WorldCatalog';
import { worldRouteClears, isWorldRouteLevel } from '../WorldRoutes';
import { cellId, CellId, PieceKind } from '../../model/BoardState';
import { SeededRandom } from '../../../shared/random/SeededRandom';
import { FRUIT_APPEARANCE_CATALOG } from '../../../themes/FruitAppearances';
import { selectFruitVariety, validFruitVariety, validFruitVarietySelection } from './FruitVariety';
import type { FruitVarietyState, FruitVarietySelection } from './FruitVariety';
import { planFruitStageV10 } from './FruitStagePlannerV10';
import { fruitLevelV10 } from './FruitCampaignV10';
import { fruitLevelV11, planFruitStageV11 } from './FruitCampaignV11';
import { challengeCandidate, chooseChallengeCandidate, expandChallengeCandidate } from '../ChallengeCandidates';
import { fruitIrrigationLevel, irrigationCandidate, selectIrrigationCandidate } from './FruitIrrigationCampaign';
import type { IrrigationFamily } from './FruitIrrigationCampaign';

import { applyOrchardOpening, orchardOpeningStage } from './OrchardOpening';

export const FRUIT_LESSONS = [
    { id: 'crate', minimum: 8 }, { id: 'bridge', minimum: 20 }, { id: 'plant', minimum: 40 },
    { id: 'dual', minimum: 70 }, { id: 'reinforced', minimum: 80 }, { id: 'ice', minimum: 110 }, { id: 'double-ice', minimum: 160 },
    { id: 'irrigation', minimum: 170 },
] as const;
export type FruitLesson = typeof FRUIT_LESSONS[number]['id'];
export interface FruitRecipeRef { version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12; openingCourse?: 1; irrigation?:string; candidate?: string; colorSeed?: number; calibration?: 1; plan?: FruitStagePlan; variety?: FruitVarietySelection; ordinal: number; learned: number; lesson?: FruitLesson; practice?: FruitLesson; practiceIndex?: number; }
export const CURRENT_FRUIT_RECIPE = 12;
export interface FruitCampaignState { version: 1; learned: number; variety?: FruitVarietyState; recent?: FruitRecentStage[]; lessonAt?: number; lastLesson?: FruitLesson; recipes: Record<string, FruitRecipeRef>; }
export type FruitDifficulty = 'teaching' | 'rest' | 'normal' | 'hard' | 'trial';
export interface FruitLevelInfo { recipe: FruitRecipeRef; difficulty: FruitDifficulty; family: string; shape?: number; }
export const isFruitMain = (id: string): boolean => /^fruit\.(intro|advanced|master)\.[0-9]+$/.test(id);
export const fruitClears = (profile?: Pick<LocalPlayProfile, 'levels'>): number => profile
    ? worldRouteClears('world.fruit', profile) : 0;
export const lessonBit = (id: FruitLesson): number => 1 << FRUIT_LESSONS.findIndex(item => item.id === id);
export const knowsFruit = (mask: number, id: FruitLesson): boolean => (mask & lessonBit(id)) !== 0;
export function fruitRef(level: PlayLevel, profile?: LocalPlayProfile, newAttempt = false, previewOrdinal?: number): FruitRecipeRef {
    if (level.generationSeed !== undefined) level = { ...level, seed: level.generationSeed };
    const existing = profile?.fruitCampaign?.recipes[level.id];
    if (existing && !(newAttempt && existing.version < 11 && !profile?.levels[level.id]?.clears)) return existing;
    const cleared = previewOrdinal === undefined ? fruitClears(profile) : previewOrdinal - 1, learned = profile?.fruitCampaign?.learned || 0;
    const missing = FRUIT_LESSONS.find(item => !knowsFruit(learned, item.id));
    const ref: FruitRecipeRef = { version: CURRENT_FRUIT_RECIPE, calibration: 1, ordinal: cleared + 1, learned,
        ...(profile?.fruitCampaign?.lastLesson && profile.fruitCampaign.lessonAt !== undefined && cleared - profile.fruitCampaign.lessonAt < 2
            ? { practice: profile.fruitCampaign.lastLesson, practiceIndex: cleared - profile.fruitCampaign.lessonAt + 1 } : {}),
        ...(missing && cleared >= missing.minimum && (profile?.fruitCampaign?.lessonAt === undefined || cleared - profile.fruitCampaign.lessonAt >= 4) && !profile?.levels[level.id] ? { lesson: missing.id } : {}) };
    const opening = orchardOpeningStage(level.id);
    if (opening && ref.ordinal === opening && !profile?.levels[level.id]?.clears) {
        ref.openingCourse = 1;
        if (opening === 3) ref.lesson = 'crate';
    }
    const tier = ['intro', 'advanced', 'master'].indexOf(gardenDistrict(level.chapterId).tier);
    const stage = Number(level.id.split('.').pop());
    const irrigationLesson=ref.lesson==='irrigation'||ref.practice==='irrigation';
    ref.plan = irrigationLesson ? {family:'irrigation',difficulty:ref.lesson?'teaching':'normal',shape:0,pressure:FRUIT_PRESSURE[ref.lesson?'teaching':'normal']}
        : planFruitStageV11(ref, level.seed, profile?.fruitCampaign?.recent, tier, stage);
    ref.variety = selectFruitVariety(profile?.fruitCampaign?.variety, ref.ordinal,
        { familiar: !ref.lesson && !ref.practice && !profile?.levels[level.id], plant: ref.plan.family.includes('plant') });
    if (ref.variety.discovery) {
        const difficulty = ref.plan.difficulty === 'rest' ? 'rest' : 'normal';
        const parts = ref.plan.family.split('-');
        const family = parts.length === 3 ? parts.slice(1).join('-') as FruitFamily : ref.plan.family;
        ref.plan = { ...ref.plan, family, difficulty, pressure: FRUIT_PRESSURE[difficulty] };
    }
    if(irrigationLesson||knowsFruit(learned,'irrigation')&&!ref.lesson&&!ref.practice&&!ref.variety.discovery&&level.seed%5===0){
        const difficulty=ref.lesson?'teaching':ref.plan.difficulty==='rest'?'normal':ref.plan.difficulty as 'normal'|'hard'|'trial';
        const families:IrrigationFamily[]=(irrigationLesson?['irrigation']:difficulty==='normal'?['irrigation','irrigation-crate','irrigation-ice']:['irrigation-crate','irrigation-ice','irrigation-crate-ice']) as IrrigationFamily[];
        const available=families.filter(family=>(!family.includes('crate')||knowsFruit(learned,'crate'))&&(!family.includes('ice')||knowsFruit(learned,'ice')));
        const pool=available.length?available:['irrigation'] as IrrigationFamily[];
        const family=pool[new SeededRandom(level.seed^0xCA9A1).index(pool.length)];
        const recent=Object.entries(profile?.fruitCampaign?.recipes||{}).filter(([id])=>isWorldRouteLevel(id)).slice(-8).map(([,recipe])=>recipe.irrigation||'');
        const candidate=selectIrrigationCandidate(family,difficulty,level.seed,recent,ref.practice==='irrigation');
        ref.irrigation=candidate.id;ref.colorSeed=(level.seed^0x51EED)>>>0;
        ref.plan={family,difficulty,shape:candidate.layout,pressure:FRUIT_PRESSURE[difficulty]};
        return ref;
    }
    if (!ref.lesson && ref.ordinal > 3) {
        const recent = Object.entries(profile?.fruitCampaign?.recipes || {}).filter(([id])=>isWorldRouteLevel(id)).map(([,recipe])=>recipe).sort((a, b) => a.ordinal - b.ordinal).slice(-8).map(r => r.candidate || '');
        const c = chooseChallengeCandidate('fruit', ref.plan.difficulty as 'normal' | 'hard' | 'trial', ref.plan.family, learned, level.seed, recent,
            { goal: ref.variety.discovery?.slot, unlocked: ref.variety.state.unlocked, focus: ref.practice });
        if (!c) throw new Error('缺少符合已学规则的果园验证关卡。');
        ref.candidate = c.id; ref.colorSeed = (level.seed ^ 0x51EED) >>> 0;
        ref.plan = { ...ref.plan, family: c.family as FruitFamily, shape: c.shape, difficulty: c.difficulty, pressure: FRUIT_PRESSURE[c.difficulty] };
    }
    return ref;
}
export function prepareFruitRecipe(profile: LocalPlayProfile, level: PlayLevel): void {
    if (level.worldId !== 'world.fruit' || !isFruitMain(level.id)) return;
    profile.fruitCampaign ||= { version: 1, learned: 0, recipes: {} };
    profile.fruitCampaign.recipes[level.id] = fruitRef(level, profile, true);
}
export function completeFruitLesson(profile: LocalPlayProfile, level: PlayLevel): void {
    const ref = profile.fruitCampaign?.recipes[level.id];
    if (ref?.plan && !profile.levels[level.id]) {
        profile.fruitCampaign!.recent = [...(profile.fruitCampaign!.recent || []), { ...ref.plan, ordinal: ref.ordinal }].slice(-8);
        const next = ref.variety?.state, current = profile.fruitCampaign!.variety;
        if (next && (!current || next.unlocked >= current.unlocked && next.lastChangedAt >= current.lastChangedAt))
            profile.fruitCampaign!.variety = { ...next, palette: { ...next.palette } };
    }
    if (ref?.lesson && !knowsFruit(profile.fruitCampaign!.learned, ref.lesson)) {
        profile.fruitCampaign!.learned |= lessonBit(ref.lesson); profile.fruitCampaign!.lastLesson = ref.lesson;
        profile.fruitCampaign!.lessonAt = fruitClears(profile) + Number(!profile.levels[level.id]);
    }
}
export function validFruitCampaign(value: FruitCampaignState | undefined): boolean {
    if (value === undefined) return true;
    const mask = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < 256;
    return !!value && value.version === 1 && (value.variety === undefined || validFruitVariety(value.variety)) && (value.lessonAt === undefined || Number.isSafeInteger(value.lessonAt) && value.lessonAt >= 0) && (value.lastLesson === undefined || FRUIT_LESSONS.some(item => item.id === value.lastLesson) && knowsFruit(value.learned, value.lastLesson)) && mask(value.learned) && (value.recent === undefined || Array.isArray(value.recent) && value.recent.length <= 8 && value.recent.every(p => validFruitStagePlan(p) && Number.isSafeInteger(p.ordinal) && p.ordinal > 0)) && !!value.recipes && !Array.isArray(value.recipes)
        && Object.entries(value.recipes).every(([id, r]) => isFruitMain(id) && !!r && [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,12].includes(r.version)
            && (r.openingCourse === undefined || r.openingCourse === 1 && r.version === 12 && orchardOpeningStage(id) === r.ordinal
                && !r.candidate && !r.irrigation && (r.ordinal === 3 ? r.lesson === 'crate' : !r.lesson))
            && (r.calibration === undefined || r.version >= 10 && r.calibration === 1)
            && (r.colorSeed === undefined || (!!r.candidate||!!r.irrigation) && Number.isSafeInteger(r.colorSeed) && r.colorSeed >= 0 && r.colorSeed <= 0xFFFFFFFF)
            && (r.irrigation===undefined||r.version===12&&!!irrigationCandidate(r.irrigation)&&!r.candidate&&r.colorSeed!==undefined
                &&irrigationCandidate(r.irrigation)?.family===r.plan?.family&&irrigationCandidate(r.irrigation)?.difficulty===r.plan?.difficulty
                &&irrigationCandidate(r.irrigation)?.layout===r.plan?.shape&&(r.lesson==='irrigation'||knowsFruit(r.learned,'irrigation')))
            && (!r.plan?.family.startsWith('irrigation')||r.version===12&&!!r.irrigation)
            && (r.lesson!=='irrigation'&&r.practice!=='irrigation'||r.version===12&&!!r.irrigation)
            && (r.candidate === undefined || r.version >= 11 && challengeCandidate(r.candidate)?.world === 'fruit'
                && challengeCandidate(r.candidate)?.family === r.plan?.family && challengeCandidate(r.candidate)?.difficulty === r.plan?.difficulty
                && challengeCandidate(r.candidate)?.shape === r.plan?.shape
                && (!challengeCandidate(r.candidate)?.colors || (r.variety?.state.unlocked || 0) >= 7)
                && (challengeCandidate(r.candidate)!.learned & r.learned) === challengeCandidate(r.candidate)!.learned)
            && (r.version < 5 || !!r.plan && validFruitStagePlan(r.plan) && (r.version >= 10 || FRUIT_FAMILIES.includes(r.plan.family as LegacyFruitFamily)))
            && (r.version < 7 || validFruitVarietySelection(r.variety, r.ordinal)
                && (!r.variety?.discovery || !r.lesson && !r.practice && (r.plan?.difficulty === 'normal' || r.plan?.difficulty === 'rest')
                    && (r.version < 10 || r.plan.family.split('-').length < 3)))
            && Number.isSafeInteger(r.ordinal) && r.ordinal > 0 && mask(r.learned)
            && (r.lesson === undefined || FRUIT_LESSONS.some(item => item.id === r.lesson))
            && (r.practiceIndex === undefined || r.version >= 9 && !!r.practice && Number.isInteger(r.practiceIndex) && r.practiceIndex >= 1 && r.practiceIndex <= 4)
            && (r.practice === undefined || FRUIT_LESSONS.some(item => item.id === r.practice) && knowsFruit(r.learned, r.practice)));
}

/** Version 1 is retained as an immutable recipe factory for all frozen references. */
function fruitRecipeV1(level: LocalLevel, ref: FruitRecipeRef, shapeOverride?: number, difficultyOverride?: FruitDifficulty, familyOverride?: string, palette?: PieceKind[]): LocalLevel {
    const random = new SeededRandom((level.seed ^ Math.imul(ref.ordinal, 131) ^ 0xF031) >>> 0);
    const known = (id: FruitLesson) => knowsFruit(ref.learned, id) || ref.lesson === id;
    const rank = ['intro', 'advanced', 'master'].indexOf(level.tier);
    const rhythms: Array<Array<FruitDifficulty>> = [
        ['rest', 'normal', 'hard', 'normal', 'normal', 'hard', 'normal', 'trial', 'rest', 'normal'],
        ['rest', 'normal', 'normal', 'hard', 'normal', 'normal', 'hard', 'normal', 'trial', 'rest'],
        ['rest', 'normal', 'hard', 'normal', 'normal', 'rest', 'hard', 'normal', 'normal', 'trial'],
    ];
    const block = new SeededRandom((Math.floor((level.stage - 1) / 10) * 7919 + rank * 1009 + 20261113) >>> 0);
    const rhythm = rhythms[block.index(rhythms.length)][(level.stage - 1) % 10];
    const difficulty: FruitDifficulty = difficultyOverride ?? (ref.lesson || ref.ordinal <= 3 ? 'teaching' : rhythm);
    const hard = difficulty === 'hard' || difficulty === 'trial';
    const choices = ['collect'];
    if (known('crate')) choices.push('crate');
    if (known('bridge')) choices.push('bridge');
    if (known('plant')) choices.push('plant');
    if (known('ice')) choices.push('ice');
    if (known('crate') && known('bridge')) choices.push('crate-bridge');
    if (known('crate') && known('plant')) choices.push('crate-plant');
    if (known('ice') && known('plant')) choices.push('ice-plant');
    if (known('ice') && known('crate')) choices.push('ice-crate');
    const teaching = ref.lesson;
    const family = teaching === 'reinforced' ? 'crate' : teaching === 'dual' ? 'plant' : teaching === 'double-ice' ? 'ice'
        : teaching || familyOverride || (difficulty === 'rest' ? 'collect' : choices[random.index(choices.length)]);
    const plant = family.includes('plant'), crate = family.includes('crate'), ice = family.includes('ice'), bridge = family.includes('bridge');
    const dual = plant && (teaching === 'dual' || ref.version === 4 && ref.practice === 'dual' || !teaching && known('dual') && random.index(3) === 0);
    const rows = 7, cols = 7, rolledShape = random.index(18), shape = shapeOverride ?? rolledShape;
    const holes: CellId[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const edge = r === 0 || c === 0 || r === 6 || c === 6;
        const gap = [edge && (r === 0 || r === 6) && (c === 0 || c === 6),
            r >= 2 && r <= 3 && c >= 2 && c <= 3, c === 3 && r >= 2 && r <= 4,
            (r === 3 && c >= 2 && c <= 4) || (r === 5 && c === 1), r === c && r > 0 && r < 6,
            (r + c === 6 && r > 0 && r < 6) || (r === 2 && c === 1), c === 0 && r % 2 === 0 || c === 6 && r % 2 === 1,
            (r === 2 || r === 4) && (c === 2 || c === 4),
            (r === 0 || r === 6) && c > 1 && c < 5, (c === 0 || c === 6) && r > 1 && r < 5 || (r === 2 && c === 2),
            r === 3 && c !== 1 && c !== 5, (c === 3 && r !== 1 && r !== 5) || (r === 6 && c === 1),
            (r === 1 || r === 5) && (c === 1 || c === 5), (r === 2 && c < 3) || (r === 4 && c > 3),
            (c === 2 && r < 3) || (c === 4 && r > 3) || (r === 3 && c === 3), (r === 6 && c % 2 === 0 || r === 0 && c % 2 === 1) || (r === 2 && c === 2) || (r === 4 && c === 4),
            r > 1 && r < 5 && (c === 0 || c === 6), (c > 1 && c < 5 && (r === 0 || r === 6)) || (r === 3 && c === 3)][shape];
        if (gap) holes.push(cellId(r, c));
    }
    const reserved = ['r1c1', 'r1c2', 'r1c3', 'r1c4', 'r2c4'];
    let inactive = holes.filter(id => !reserved.includes(id));
    const bridgeCells: string[] = [];
    if (bridge) {
        for (const id of ['r2c3', 'r3c3', 'r4c3']) { if (!inactive.includes(id)) inactive.push(id); bridgeCells.push(id); }
    }
    const plants = plant ? (dual ? [
        { id: 'apple', cell: 'r2c2', nutrient: 'red' as const, required: hard ? 4 : 3, opens: ['r5c0', 'r5c1', 'r6c0', 'r6c1'] },
        { id: 'berry', cell: 'r3c4', nutrient: 'pink' as const, required: hard ? 4 : 3, opens: ['r5c5', 'r5c6', 'r6c5', 'r6c6'] },
    ] : [{ id: 'apple', cell: 'r2c3', nutrient: 'red' as const, required: teaching ? 2 : hard ? 4 : 3,
        opens: ['r5c2', 'r5c3', 'r5c4', 'r6c2', 'r6c3', 'r6c4'] }]) : [];
    const anchors = plants.map(p => p.cell), opened = plants.reduce((all, p) => all.concat(p.opens), [] as string[]);
    inactive = Array.from(new Set(inactive.filter(id => !anchors.includes(id) && !plants.some(p => {
        const [r, c] = id.slice(1).split('c').map(Number), [pr, pc] = p.cell.slice(1).split('c').map(Number);
        return Math.abs(pr - r) + Math.abs(pc - c) === 1;
    })).concat(opened)));
    const candidates: string[] = [];
    for (let r = 1; r < 6; r++) for (let c = 1; c < 6; c++) {
        const id = cellId(r, c);
        if (!inactive.includes(id) && !anchors.includes(id) && !reserved.includes(id)
            && !plants.some(p => { const [pr, pc] = p.cell.slice(1).split('c').map(Number); return Math.abs(pr - r) + Math.abs(pc - c) <= 1; })) candidates.push(id);
    }
    random.shuffle(candidates);
    const obstacles = crate ? candidates.splice(0, teaching ? 2 : hard ? 5 : 3).map((cell, i) =>
        ({ cell, hp: (known('reinforced') && (teaching === 'reinforced' || ref.version === 4 && ref.practice === 'reinforced' && i === 0 || i === 0 && hard) ? 2 : 1) as 1 | 2 })) : [];
    if (teaching === 'crate' || teaching === 'reinforced') {
        inactive = inactive.filter(id => id !== 'r2c2');
        obstacles.splice(0, obstacles.length, { cell: 'r2c2', hp: teaching === 'reinforced' ? 2 : 1 });
    }
    const covers = ice ? candidates.splice(0, teaching ? 3 : hard ? 7 : 5).map((cell, i) =>
        ({ cell, hp: (known('double-ice') && (teaching === 'double-ice' || ref.version === 4 && ref.practice === 'double-ice' && i < 2 || i < 2 && hard) ? 2 : 1) as 1 | 2 })) : [];
    if (teaching === 'ice' || teaching === 'double-ice') covers[0] = { cell: 'r1c2', hp: teaching === 'double-ice' ? 2 : 1 };
    const kinds: PieceKind[] = palette ?? (ref.ordinal <= 2 ? ['red', 'pink', 'yellow'] : ref.ordinal <= 8 ? ['red', 'pink', 'yellow', 'green']
        : ['red', 'pink', 'yellow', 'green', 'purple', ...(hard && ref.ordinal > 110 && rank > 0 ? ['orange' as const] : [])]);
    const extras = Number(crate) + Number(ice) + Number(plant);
    const targets = kinds.filter(kind => !plant || !plants.some(p => p.nutrient === kind)); random.shuffle(targets);
    const target: PieceKind = teaching || ref.ordinal <= 3 ? 'red' : targets[0];
    const amount = ref.ordinal <= 3 ? 10 + ref.ordinal * 2 : teaching ? 14 : difficulty === 'rest' ? 20 : hard ? 28 + rank * 2 : 24 + rank;
    const objectives = extras > 0 || ref.ordinal <= 3 ? [{ kind: target, count: amount }]
        : [{ kind: target, count: Math.round(amount * .7) }, { kind: targets[1], count: Math.round(amount * .7) }];
    const steps = ref.ordinal <= 3 ? 7 + ref.ordinal : teaching ? 16 : difficulty === 'rest' ? 16 : difficulty === 'trial' ? 11 : hard ? 12 - rank : 14 - rank;
    const labels: Record<string, [string, string]> = { collect: ['缤纷采收', 'Fruit Harvest'], crate: ['清箱开路', 'Crate Paths'], bridge: ['蓄能连岸', 'Growing Crossings'], plant: [dual ? '双株争春' : '果地萌芽', dual ? 'Twin Seedlings' : 'Growing Orchard'], ice: ['融冰采果', 'Icy Harvest'], 'crate-bridge': ['开路连桥', 'Paths and Bridges'], 'crate-plant': ['清箱育苗', 'Roots Beyond Crates'], 'ice-plant': ['霜地育苗', 'Frosty Seedlings'], 'ice-crate': ['清箱破冰', 'Crates and Ice'] };
    return { ...level, title: { zh: labels[family][0], en: labels[family][1] }, fruit: { recipe: ref, difficulty, family }, board: {
        id: level.id, rulesVersion: 'local-v5', rows, cols, steps, kinds, inactiveCells: inactive, bridgeCells,
        bridgeThreshold: 99, energyMode: 'connection-bands', bridgeChargeThreshold: teaching ? 5 : hard ? 8 : 6,
        requireBridge: bridge, objectives, targetAssist: .25,
        ...(crate ? { obstacles, clearCrates: true } : {}), ...(ice ? { covers, clearIce: true } : {}),
        ...(plant ? { mechanic: { kind: 'fruit-growth', plants } } : {}),
        ...(teaching ? { openingPieces: ['r1c2', 'r1c3', 'r2c4'].map(cell => ({ cell, kind: 'red' as const })) } : {}),
    } };
}

/** New attempts use family-specific budgets and an eighteen-layout cycle; v1 remains restorable. */
export function formalFruitRecipe(level: LocalLevel, ref: FruitRecipeRef): LocalLevel {
    if (level.piecePalette) { level = { ...level }; delete level.piecePalette; }
    if (ref.version === 12 && ref.openingCourse === 1) {
        const opening = fruitLevelV11(level, ref);
        applyOrchardOpening(opening.board);
        return opening;
    }
    if (ref.version === 12 && ref.irrigation) return fruitIrrigationLevel(level,ref);
    if (ref.version >= 11) return ref.candidate ? expandChallengeCandidate(level, challengeCandidate(ref.candidate)!, ref) : fruitLevelV11(level, ref);
    // V9 and V10 were development-only iterations of the same unreleased campaign.
    if (ref.version >= 9) return fruitLevelV10(level, ref);
    if (ref.version >= 5) return plannedFruitRecipe(level, ref);
    if (ref.version === 1) return fruitRecipeV1(level, ref);
    const rank = ['intro', 'advanced', 'master'].indexOf(level.tier);
    const order = Array.from({ length: 18 }, (_, i) => i);
    new SeededRandom((20261113 + Math.floor((level.stage - 1) / 18) * 7919 + rank * 101 + ref.learned * 17) >>> 0).shuffle(order);
    const shape = order[(level.stage - 1) % 18];
    const practice = ref.version === 4 && !ref.lesson ? ref.practice : undefined;
    const alias = (lesson: FruitLesson): string => lesson === 'dual' ? 'plant' : lesson === 'reinforced' ? 'crate' : lesson === 'double-ice' ? 'ice' : lesson;
    const early: FruitDifficulty | undefined = ref.version === 4 && !ref.lesson
        ? ref.ordinal <= 3 ? 'teaching' : ref.ordinal <= 8 ? ref.ordinal === 6 ? 'rest' : 'normal' : practice ? 'normal' : undefined : undefined;
    const result = fruitRecipeV1(level, ref, shape, early, practice ? alias(practice) : undefined);
    const info = result.fruit!; info.shape = shape;
    if (ref.version === 4 && ref.ordinal === 3 && !ref.lesson) {
        const opening = Array.from({ length: 6 }, (_, col) => cellId(1, col));
        result.board.inactiveCells = result.board.inactiveCells.filter(id => !opening.includes(id));
        result.board.openingPieces = opening.map(cell => ({ cell, kind: 'red' }));
        result.title = { zh: '长连初试', en: 'Long Connections' };
    }
    if (info.difficulty === 'teaching') return result;
    const normal: Record<string, number> = { collect: 12, crate: 9, bridge: 12, plant: 16, ice: 11,
        'crate-bridge': 11, 'crate-plant': 16, 'ice-plant': 16, 'ice-crate': 11 };
    const hard: Record<string, number> = { collect: 10, crate: 8, bridge: 11, plant: 14, ice: 10,
        'crate-bridge': 10, 'crate-plant': 14, 'ice-plant': 14, 'ice-crate': 10 };
    const dual = result.board.mechanic?.kind === 'fruit-growth' && result.board.mechanic.plants.length === 2;
    const base = info.difficulty === 'rest' ? 14 : info.difficulty === 'normal' ? normal[info.family]
        : hard[info.family] - Number(info.difficulty === 'trial');
    result.board.steps = Math.max(7, base + (dual ? 2 : 0) - Number(rank > 0));
    if ((ref.version === 3 || ref.version === 4) && result.board.mechanic?.kind === 'fruit-growth') {
        const combo = info.family !== 'plant';
        for (const plant of result.board.mechanic.plants) {
            if (info.difficulty === 'normal' && (combo || dual)) plant.required = 2;
            else if (info.difficulty === 'hard') plant.required = 3;
        }
    }
    return result;
}


/** Palette size belongs to the orchard recipe, independently of display art or other worlds. */
function plannedFruitKinds(ref: FruitRecipeRef, plan: FruitStagePlan): PieceKind[] {
    const count = ref.ordinal === 1 ? 4 : plan.difficulty === 'hard' || plan.difficulty === 'trial' ? 6 : 5;
    return (['red', 'pink', 'yellow', 'green', 'purple', 'orange'] as PieceKind[]).slice(0, count);
}

/** Published versions stay frozen; varieties add presentation without changing matching categories. */
function plannedFruitRecipe(level: LocalLevel, ref: FruitRecipeRef): LocalLevel {
    const rank = ['intro', 'advanced', 'master'].indexOf(level.tier);
    const plan = ref.plan || planFruitStage(ref, level.seed, [], rank);
    const variety = ref.version >= 7 ? ref.variety : undefined;
    const palette = ref.version >= 6 ? plannedFruitKinds(ref, plan) : undefined;
    if (ref.ordinal <= 3 && !ref.lesson) {
        const opening = formalFruitRecipe(level, { ...ref, version: 4, ...(palette ? { learned: 0 } : {}) });
        if (palette) opening.board.kinds = palette;
        opening.fruit = { ...opening.fruit!, recipe: ref, shape: plan.shape };
        if (variety) opening.piecePalette = { ...variety.state.palette };
        return opening;
    }
    const focus = ref.lesson || ref.practice;
    const family = focus ? fruitLessonFamily(focus) : plan.family;
    const learned = ref.learned | (ref.lesson ? lessonBit(ref.lesson) : 0);
    const legacyRef: FruitRecipeRef = { ...ref, version: 4, learned, lesson: undefined,
        ...(focus ? { practice: focus } : {}) };
    const difficulty = plan.difficulty, hard = difficulty === 'hard' || difficulty === 'trial';
    const result = fruitRecipeV1(level, legacyRef, plan.shape, difficulty === 'teaching' ? 'normal' : difficulty, family, palette);
    const b = result.board;
    const target = difficulty === 'teaching' ? 24 : difficulty === 'rest' ? 24 : hard ? 30 : 28;
    if (family === 'collect') b.objectives = b.objectives.map(g => ({ ...g, count: ref.ordinal <= 8 ? 18 : hard ? 24 : 21 }));
    else b.objectives = b.objectives.map(g => ({ ...g, count: target }));
    const gardenTier = ref.version >= 8 && (ref.lesson || ref.practice || variety?.discovery) ? 0 : rank;
    if (ref.version >= 8) b.objectives = b.objectives.map(g => ({ ...g, count: Math.ceil(g.count * FRUIT_GARDEN_DIFFICULTY[gardenTier].targetScale) }));
    if (variety?.discovery) {
        const slot = variety.discovery.slot, first = b.objectives.find(g => g.kind === slot);
        if (!first) b.objectives[0].kind = slot;
        const fruit = FRUIT_APPEARANCE_CATALOG[variety.discovery.id];
        result.title = { zh: fruit.name + '初见', en: 'Meet ' + fruit.english };
    }
    if (b.mechanic?.kind === 'fruit-growth') {
        const dual = b.mechanic.plants.length === 2;
        for (const plant of b.mechanic.plants) plant.required = ref.lesson ? 2 : difficulty === 'trial' ? 3 : hard ? 3 : dual || family !== 'plant' ? 2 : 3;
    }
    if (b.obstacles) {
        // Retain the full template during teaching instead of replacing it with one isolated crate.
        if (!hard && difficulty !== 'teaching') {
            const extra = b.covers?.length ? undefined : b.obstacles[0];
            if (extra && knowsFruit(learned, 'reinforced')) extra.hp = 2;
        }
    }
    if (ref.lesson) b.openingPieces = ['r1c2', 'r1c3', 'r2c4'].map(cell => ({ cell, kind: 'red' }));
    if (b.mechanic?.kind === 'fruit-growth' && !hard) {
        // Supply one visible initial opportunity per plant, without changing refill probabilities.
        const unavailable = new Set([...b.inactiveCells, ...b.mechanic.plants.map(p => p.cell), ...(b.obstacles || []).map(c => c.cell)]);
        const used = new Set<string>(); const opening = [...(b.openingPieces || [])];
        for (const plant of b.mechanic.plants) {
            const [r, c] = plant.cell.slice(1).split('c').map(Number);
            const walk = (path: string[]): string[] | undefined => {
                if (path.length === 3) return path;
                const [row, col] = path[path.length - 1].slice(1).split('c').map(Number);
                for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
                    const nr = row + dr, nc = col + dc, id = cellId(nr, nc);
                    if (nr < 0 || nr >= b.rows || nc < 0 || nc >= b.cols || unavailable.has(id) || used.has(id) || path.includes(id)) continue;
                    const result = walk([...path, id]); if (result) return result;
                }
                return undefined;
            };
            for (const id of [cellId(r - 1, c), cellId(r, c - 1), cellId(r + 1, c), cellId(r, c + 1)]) {
                if (unavailable.has(id) || used.has(id)) continue;
                const path = walk([id]); if (!path) continue;
                for (const cell of path) { used.add(cell); opening.push({ cell, kind: plant.nutrient }); }
                break;
            }
        }
        b.openingPieces = Array.from(new Map(opening.map(p => [p.cell, p])).values());
    }
    b.steps = fruitMoveBudget(b, plan, gardenTier, ref.version);
    result.fruit = { recipe: ref, family, difficulty, shape: plan.shape };
    if (variety) result.piecePalette = { ...variety.state.palette };
    return result;
}
