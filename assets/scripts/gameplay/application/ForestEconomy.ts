import type { ActiveRun, LocalPlayProfile, PlayLevel } from './LocalPlaySession';
import { materialScoreReward } from './MaterialScoreReward';
import { gardenMaterialDropsUnlocked } from './GardenMaterialAccess';

export interface ForestReward { version: 1 | 2; scores: [number, number]; paid: number; treasurePaid: boolean; }
export interface ForestRewards { version: 1; levels: Record<string, ForestReward>; }
export interface ForestTreasureContents { amount: number; status: 'pending' | 'awarded' | 'claimed' | 'unavailable'; }
/** Describe the frozen reward receipt without granting anything when the chest UI opens. */
export function forestTreasureContents(run: ActiveRun): ForestTreasureContents | undefined {
    if (run.board.mechanic?.kind !== 'forest-rescue' || !run.board.mechanic.devices?.treasure || !run.board.mechanic.deviceProgress?.treasureFound) return;
    const receipt = run.context.forestReward;
    if (!receipt) return { amount: 0, status: 'unavailable' };
    const amount = receipt.version === 1 ? 2 : 1;
    if (receipt.treasurePaid) return { amount, status: 'claimed' };
    const awarded = run.settlement?.forestTreasure || 0;
    return awarded ? { amount: awarded, status: 'awarded' } : { amount, status: 'pending' };
}
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const valid = (r: ForestReward) => !!r && [1, 2].includes(r.version) && Array.isArray(r.scores) && r.scores.length === 2 && r.scores.every(count)
    && r.scores[0] <= r.scores[1] && count(r.paid) && (r.version === 1 ? [0, 2, 3, 4] : [0, 1, 2, 3, 4]).includes(r.paid) && typeof r.treasurePaid === 'boolean';
const entitlement = (r: ForestReward, score: number) => materialScoreReward(r.scores, r.version === 2 ? [1,1,2] : [2,3,4], score);
export function prepareForestReward(p: LocalPlayProfile, level: PlayLevel, scores: [number, number]): ForestReward | undefined {
    if (level.worldId !== 'world.pet' || level.side || level.experience || !/^pet\.(intro|advanced|master)\.[0-9]+$/.test(level.id) || !gardenMaterialDropsUnlocked(p, level.worldId)) return;
    p.forestRewards ||= { version: 1, levels: {} };
    p.forestRewards.levels[level.id] ||= { version: 2, scores: [...scores], paid: p.levels[level.id]?.clears ? 2 : 0, treasurePaid: !!p.levels[level.id]?.clears };
    p.forestRewards.levels[level.id].version = 2;
    return { ...p.forestRewards.levels[level.id], scores: [...p.forestRewards.levels[level.id].scores] };
}
export function awardForestReward(p: LocalPlayProfile, run: ActiveRun): { amount: number; treasure: number } {
    const receipt = run.context.forestReward;
    if (!receipt || run.board.status !== 'won') return { amount: 0, treasure: 0 };
    const entry = p.forestRewards!.levels[run.context.levelId];
    const earned = entitlement(receipt, run.board.score), treasure = !receipt.treasurePaid
        && run.board.mechanic?.kind === 'forest-rescue' && run.board.mechanic.deviceProgress?.treasureFound ? (receipt.version === 2 ? 1 : 2) : 0;
    const amount = Math.max(0, earned - receipt.paid) + treasure;
    const balance = (p.materials?.forestEmblem || 0) + amount;
    if (!count(balance)) throw Error('森林物资数量超出有效范围。');
    p.materials ||= { fruitDew: 0 }; p.materials.forestEmblem = balance;
    entry.paid = Math.max(entry.paid, earned); entry.treasurePaid ||= treasure > 0;
    return { amount, treasure };
}
export function validForestEconomy(p: LocalPlayProfile): boolean {
    if ([p.materials?.forestEmblem, p.materials?.forestSeal].some(n => n !== undefined && !count(n))) return false;
    const s = p.forestRewards;
    return s === undefined || !!s && s.version === 1 && !!s.levels && !Array.isArray(s.levels)
        && Object.entries(s.levels).every(([id, r]) => /^pet\.(intro|advanced|master)\.[0-9]+$/.test(id) && valid(r));
}
export function validForestRun(p: LocalPlayProfile, run: ActiveRun): boolean {
    const r = run.context.forestReward;
    if (r === undefined) return !run.settlement?.forestEmblem && !run.settlement?.forestTreasure;
    const entry = p.forestRewards?.levels[run.context.levelId];
    if (run.context.worldId !== 'world.pet' || run.context.side || !valid(r) || !entry
        || JSON.stringify(entry.scores) !== JSON.stringify(r.scores) || entry.paid < r.paid || r.treasurePaid && !entry.treasurePaid) return false;
    if (run.board.status === 'ready') return entry.paid === r.paid && entry.treasurePaid === r.treasurePaid;
    if (!run.settlement) return run.board.status === 'lost';
    const won = run.board.status === 'won', treasure = won && !r.treasurePaid && run.board.mechanic?.kind === 'forest-rescue' && run.board.mechanic.deviceProgress?.treasureFound ? (r.version === 2 ? 1 : 2) : 0;
    const amount = won ? Math.max(0, entitlement(r, run.board.score) - r.paid) + treasure : 0;
    return (run.settlement.forestEmblem || 0) === amount && (run.settlement.forestTreasure || 0) === treasure
        && (!won || entry.paid >= entitlement(r, run.board.score) && (!treasure || entry.treasurePaid));
}
