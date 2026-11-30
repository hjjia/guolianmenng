import { SeededRandom } from '../../../shared/random/SeededRandom';
import { campaignRhythm, challengeDifficulty } from '../CampaignRhythm';
import type { CampaignDifficulty } from '../CampaignRhythm';
import type { ForestFeature } from '../../mechanics/forest/ForestRescueTypes';

export type ForestMechanic = ForestFeature | 'bridge';
export type ForestRoute = 'short' | 'bend' | 'long';
export interface ForestStagePlan {
    difficulty: Exclude<CampaignDifficulty, 'teaching'>;
    route: ForestRoute;
    symmetry: number;
    mechanics: ForestMechanic[];
    pressure: number;
    practice?: true;
    rescues?: 2;
}
export const FOREST_MECHANICS: readonly ForestMechanic[] = ['bridge', 'mushroom', 'gates', 'log', 'treasure'];

/** The plan is saved at entry; retries keep the route while piece seeds change. */
export function planForestStage(ordinal: number, seed: number, learned: readonly ForestMechanic[], recent: readonly ForestStagePlan[] = []): ForestStagePlan {
    const random = new SeededRandom((seed ^ Math.imul(ordinal, 7919) ^ 0xF090) >>> 0);
    const practice = ordinal <= 13;
    let difficulty = campaignRhythm(Math.floor((ordinal - 1) / 10))[(ordinal - 1) % 10] as ForestStagePlan['difficulty'];
    if (practice) difficulty = ordinal === 10 ? 'rest' : 'normal';
    else if (ordinal < 21 && (difficulty === 'hard' || difficulty === 'trial')) difficulty = 'normal';
    const last = recent[recent.length - 1];
    if (last?.difficulty === 'trial') difficulty = 'rest';
    else if (last?.difficulty === 'hard' && (difficulty === 'hard' || difficulty === 'trial')) difficulty = 'normal';
    else if (last?.difficulty === 'rest' && difficulty === 'rest') difficulty = 'normal';
    const high = difficulty === 'hard' || difficulty === 'trial';
    const consecutiveTriples = recent.slice(-2).length === 2 && recent.slice(-2).every(plan => plan.mechanics.length >= 3);
    const desired = practice || difficulty === 'rest' ? 1 : ordinal < 21 ? 2
        : difficulty === 'trial' && ordinal >= 81 ? 4 : high && ordinal >= 31 || ordinal >= 61 ? 3 : 2;
    const count = Math.min(learned.length, desired, consecutiveTriples ? 2 : 4);
    const combinations: ForestMechanic[][] = [];
    const choose = (start: number, path: ForestMechanic[]): void => {
        if (path.length === count) { combinations.push(path); return; }
        for (let i = start; i < learned.length; i++) choose(i + 1, [...path, learned[i]]);
    };
    choose(0, []);
    const ranked = combinations.map(mechanics => {
        const age = mechanics.reduce((sum, feature) => {
            const lastSeen = recent.map(plan => plan.mechanics.includes(feature)).lastIndexOf(true);
            return sum + (lastSeen < 0 ? 12 : recent.length - lastSeen);
        }, 0) / Math.max(1, mechanics.length);
        const repeats = recent.filter(plan => plan.mechanics.join() === mechanics.join()).length;
        return { mechanics, score: age * 5 - repeats * 9 - Number(last?.mechanics.join() === mechanics.join()) * 20 + random.next() };
    }).sort((a, b) => b.score - a.score);
    const routes: ForestRoute[] = practice || difficulty === 'rest' ? ['short']
        : difficulty === 'trial' ? ['long'] : difficulty === 'hard' ? ['bend', 'long'] : ['short', 'bend'];
    const shapes = routes.flatMap(route => [0, 1, 2, 3].map(symmetry => ({ route, symmetry })));
    random.shuffle(shapes);
    const shape = shapes.find(shape => !recent.slice(-3).some(plan => plan.route === shape.route && plan.symmetry === shape.symmetry)) || shapes[0];
    return { difficulty, ...shape, mechanics: ranked[0].mechanics,
        pressure: Math.min(8, Math.floor((ordinal - 1) / 20)), ...(practice ? { practice: true as const } : {}) };
}

export function validForestStagePlan(value: ForestStagePlan | undefined): boolean {
    return !!value && ['rest', 'normal', 'hard', 'trial'].includes(value.difficulty)
        && ['short', 'bend', 'long'].includes(value.route) && Number.isInteger(value.symmetry) && value.symmetry >= 0 && value.symmetry < 4
        && Number.isInteger(value.pressure) && value.pressure >= 0 && value.pressure <= 8
        && (value.practice === undefined || value.practice === true) && Array.isArray(value.mechanics)
        && (value.rescues === undefined || value.rescues === 2)
        && value.mechanics.length <= 4 && new Set(value.mechanics).size === value.mechanics.length
        && value.mechanics.every(feature => FOREST_MECHANICS.includes(feature));
}

/** V9 callers retain their schedule and geometry. Only new V10 recipes use local-stage pacing. */
export function planForestStageV10(ordinal: number, seed: number, learned: readonly ForestMechanic[], recent: readonly ForestStagePlan[] = [], stage = ordinal): ForestStagePlan {
    const plan = planForestStage(ordinal, seed, learned, recent);
    const difficulty = ordinal <= 13 ? 'normal' : challengeDifficulty(stage);
    const random = new SeededRandom((seed ^ Math.imul(stage, 7919) ^ 0xF100) >>> 0);
    const count = Math.min(learned.length, ordinal <= 13 ? 1 : difficulty === 'normal' ? 2 : ordinal >= 81 && difficulty === 'trial' ? 4 : 3);
    const combinations: ForestMechanic[][] = [];
    const choose = (from: number, path: ForestMechanic[]): void => {
        if (path.length === count) { combinations.push(path); return; }
        for (let i = from; i < learned.length; i++) choose(i + 1, [...path, learned[i]]);
    };
    choose(0, []);
    const mechanics = combinations.map(items => ({ items, rank: recent.filter(p => p.mechanics.join() === items.join()).length * 4
        + Number(recent[recent.length - 1]?.mechanics.join() === items.join()) * 12 + random.next() })).sort((a, b) => a.rank - b.rank)[0].items;
    const routes: ForestRoute[] = ordinal <= 13 ? ['short'] : difficulty === 'trial' ? ['long'] : difficulty === 'hard' ? ['bend', 'long'] : ['short', 'bend'];
    return { ...plan, difficulty, route: routes[random.index(routes.length)], mechanics };
}
