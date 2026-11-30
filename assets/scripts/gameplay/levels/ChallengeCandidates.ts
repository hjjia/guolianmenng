import type { LocalLevel } from './LocalLevelCatalog';
import type { FruitRecipeRef, FruitLesson } from './fruit/FruitCampaign';
import type { OtherGardenRecipe } from './OtherGardenCampaign';
import { fruitLevelV11 } from './fruit/FruitCampaignV11';
import { forestLevelV10 } from './forest/ForestCampaignV10';
import { oceanLevelV9 } from './ocean/OceanCampaignV9';
import { initialFruitVariety, selectFruitVariety } from './fruit/FruitVariety';
import { selectOceanVariety } from './ocean/OceanVariety';
import type { FruitFamily } from './fruit/FruitStagePlanner';
import { FRUIT_PRESSURE } from './fruit/FruitStagePlanner';
import type { ForestMechanic, ForestStagePlan } from './forest/ForestStagePlanner';
import type { OceanFeature, OceanStagePlan } from './ocean/OceanStagePlanner';
import { SeededRandom } from '../../shared/random/SeededRandom';
import { CHALLENGE_CANDIDATES } from './ChallengeCandidateData';
import { generateGardenLevel } from './InfiniteGardenLevels';
import type { PieceKind, LevelDefinition } from '../model/BoardState';
import { FRUIT_APPEARANCE_CATALOG, FRUIT_APPEARANCES } from '../../themes/FruitAppearances';
import { PET_APPEARANCES } from '../../themes/PetAppearances';
import { OCEAN_APPEARANCES } from '../../themes/OceanAppearances';

/** A compact reference to an offline evaluated board. Never edit a published entry in place. */
export interface ChallengeCandidate {
    id: string; world: 'fruit' | 'pet' | 'ocean'; difficulty: 'normal' | 'hard' | 'trial';
    seed: number; shape: number; family: string; route?: string; symmetry: number; pressure: number;
    learned: number; steps: number;
    colors?: 7;
    rescues?: 2;
    focus?: 'dual' | 'reinforced' | 'double-ice';
}
const index = new Map(CHALLENGE_CANDIDATES.map(c => [c.id, c]));
export function challengeCandidate(id: string): ChallengeCandidate | undefined { return index.get(id); }

/** Bijective color renaming preserves every reference action, including refill RNG and deadlock recovery. */
export function varyChallengeColors(definition: LevelDefinition, seed: number, protectedKinds: readonly PieceKind[] = []): LevelDefinition {
    const board: LevelDefinition = JSON.parse(JSON.stringify(definition));
    const mechanic = board.mechanic;
    const nutrients = mechanic?.kind === 'fruit-growth' ? mechanic.plants.map(p => p.nutrient)
        : mechanic?.kind === 'ocean-delivery' ? (mechanic.corals || []).map(c => c.nutrient) : [];
    const movable = board.kinds.filter(k => !protectedKinds.includes(k) && !nutrients.includes(k)), shuffled = [...movable];
    new SeededRandom(seed).shuffle(shuffled);
    const rename = (kind: PieceKind): PieceKind => { const i = movable.indexOf(kind); return i < 0 ? kind : shuffled[i]; };
    board.kinds = board.kinds.map(rename);
    board.objectives = board.objectives.map(goal => ({ ...goal, kind: rename(goal.kind) }));
    if (board.openingPieces) board.openingPieces = board.openingPieces.map(p => ({ ...p, kind: rename(p.kind) }));
    if (board.bridgeTarget) board.bridgeTarget = rename(board.bridgeTarget);
    return board;
}
export function chooseChallengeCandidate(world: ChallengeCandidate['world'], difficulty: ChallengeCandidate['difficulty'], family: string,
    learned: number, seed: number, recent: readonly string[], options: { goal?: PieceKind; unlocked?: number; focus?: FruitLesson; pressure?: number } = {}): ChallengeCandidate | undefined {
    const { goal, focus } = options, unlocked = options.unlocked ?? 6;
    const eligible = CHALLENGE_CANDIDATES.filter(c => c.world === world && c.difficulty === difficulty && (c.learned & learned) === c.learned
        && (world === 'fruit' || c.pressure <= Math.max(1, options.pressure ?? 8))
        && (!c.colors || unlocked >= 7 && seed % 4 === 0)
        && (!focus || !['dual', 'reinforced', 'double-ice'].includes(focus) || c.focus === focus)
        && (!goal || c.family.split('-').length <= 2 && expandChallengeCandidate(generateGardenLevel(`chapter.${world}.intro`, 200), c).board.objectives.some(o => o.kind === goal)));
    const matching = eligible.filter(c => c.family === family);
    const parts = (name: string): number => name ? name.split('-').length : 0;
    const distance = Math.min(...eligible.map(c => Math.abs(parts(c.family) - parts(family))));
    const pool = matching.length ? matching : eligible.filter(c => Math.abs(parts(c.family) - parts(family)) === distance);
    const random = new SeededRandom(seed);
    return pool.map(c => ({ c, rank: recent.includes(c.id) ? 100 + recent.filter(id => id === c.id).length * 10 + random.next() : random.next() }))
        .sort((a, b) => a.rank - b.rank)[0]?.c;
}

/** Canonical construction inputs are frozen with the candidate; current progress and real map slots are irrelevant. */
export function expandChallengeCandidate(base: LocalLevel, c: ChallengeCandidate, recipe?: FruitRecipeRef | OtherGardenRecipe): LocalLevel {
    const template = generateGardenLevel(`chapter.${c.world}.intro`, 200);
    const canonical = { ...template, id: base.id, board: { ...template.board, id: base.id }, seed: c.seed,
        stage: 181 + c.shape + (c.world === 'fruit' ? c.pressure * 30 : 0), tier: 'intro' as const };
    let level: LocalLevel;
    if (c.world === 'fruit') {
        const ref: FruitRecipeRef = { version: 11, calibration: 1, ordinal: 200, learned: c.learned,
            ...(c.focus ? { practice: c.focus, practiceIndex: 2 } : {}),
            variety: { state: c.colors ? selectFruitVariety(undefined, 200, { familiar: true, plant: false }).state : initialFruitVariety() },
            plan: { family: c.family as FruitFamily, difficulty: c.difficulty, shape: c.shape, pressure: FRUIT_PRESSURE[c.difficulty] } };
        level = fruitLevelV11(canonical, ref);
        if (recipe) { level.fruit!.recipe = recipe as FruitRecipeRef; if (recipe.variety) level.piecePalette = { ...recipe.variety.state.palette }; }
    } else {
        const plan = { difficulty: c.difficulty, route: c.route!, symmetry: c.symmetry, pressure: c.pressure,
            mechanics: c.family ? c.family.split('-') : [], ...(c.rescues ? { rescues: c.rescues } : {}) };
        const ref: OtherGardenRecipe = { version: c.world === 'pet' ? 10 : 9, ordinal: 200, layout: 0, bridgeReady: true, featureReady: 15,
            ...(c.colors ? { variety: { state: selectOceanVariety(undefined, 200, true).state } } : {}),
            ...(c.world === 'pet' ? { forestPlan: plan as ForestStagePlan } : { oceanPlan: plan as OceanStagePlan }) };
        level = c.world === 'pet' ? forestLevelV10(canonical, ref) : oceanLevelV9(canonical, ref);
        if (recipe?.variety) level.piecePalette = { ...recipe.variety.state.palette };
    }
    if (c.colors && recipe?.variety) {
        const palette = recipe.variety.state.palette;
        const appearances = c.world === 'fruit' ? FRUIT_APPEARANCES : OCEAN_APPEARANCES;
        const spare = appearances.slice(0, recipe.variety.state.unlocked).find(a => !Object.values(palette).includes(a.id));
        if (!spare) throw new Error('Seven-color candidate requires a distinct known appearance.');
        level.piecePalette = { ...palette, blue: spare.id };
    }
    level.board.steps = c.steps;
    const discovery = recipe?.variety?.discovery;
    if (recipe?.colorSeed !== undefined) level.board = varyChallengeColors(level.board, recipe.colorSeed, discovery ? [discovery.slot] : []);
    const appearance = discovery && (c.world === 'fruit' ? FRUIT_APPEARANCE_CATALOG[discovery.id]
        : (c.world === 'pet' ? PET_APPEARANCES : OCEAN_APPEARANCES).find(a => a.id === discovery.id));
    return { ...base, generationSeed: base.generationSeed ?? base.seed, seed: c.seed, board: level.board,
        title: appearance ? { zh: appearance.name + '初见', en: 'Meet ' + appearance.english } : level.title,
        ...(level.piecePalette ? { piecePalette: level.piecePalette } : {}),
        ...(level.fruit ? { fruit: level.fruit } : {}) };
}

export function candidateForestMask(mechanics: readonly ForestMechanic[]): number {
    return mechanics.reduce((mask, m) => mask | (1 << ['bridge', 'mushroom', 'gates', 'log', 'treasure'].indexOf(m)), 0);
}
export function candidateOceanPlan(c: ChallengeCandidate): OceanStagePlan {
    return { difficulty: c.difficulty, route: c.route as OceanStagePlan['route'], symmetry: c.symmetry, pressure: c.pressure, mechanics: c.family.split('-') as OceanFeature[] };
}
