import type { LegacyCampGardenState } from './CampGarden';
import type { LocalPlayProfile } from './LocalPlaySession';
import { campMainClearCount } from './CampHome';
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const duration = (sequence: number): number => sequence === 1 ? 300_000 : 1_800_000;
/** Validate the released v1 contract before projecting it. A malformed archive is never repaired. */
export function validLegacyCampGarden(p: LocalPlayProfile, s: LegacyCampGardenState): boolean {
    if (!s || !p.campHome?.invited || s.version !== 1 || ![s.revision, s.baselineClears, s.claimedClears,
        s.seeds, s.flowers, s.plantedCount, s.harvestedCount, s.ordersCompleted, s.lastActionAt, s.fertilizer, s.fertilizedCount].every(count)
        || s.revision < 1 || s.claimedClears < s.baselineClears || s.claimedClears > campMainClearCount(p)
        || !Array.isArray(s.plots) || s.plots.length !== 18) return false;
    if (!Array.isArray(s.opened) || s.opened.length < 3 || s.opened.length > 18
        || ![0, 1, 2].every(i => s.opened.includes(i)) || new Set(s.opened).size !== s.opened.length
        || s.opened.some(i => !count(i) || i >= 18) || s.plots.some((c, i) => c && !s.opened.includes(i))
        || s.fertilizer !== s.ordersCompleted - s.fertilizedCount || s.fertilizedCount > s.plantedCount
        || s.plots.filter(c => c?.fertilizedAt !== undefined).length > s.fertilizedCount) return false;
    const delivered = s.ordersCompleted ? 1 + 3 * (s.ordersCompleted - 1) : 0;
    if (s.seeds !== 3 + s.claimedClears - s.baselineClears + s.harvestedCount - s.plantedCount
        || s.flowers !== s.harvestedCount - delivered || s.plots.filter(Boolean).length !== s.plantedCount - s.harvestedCount) return false;
    const sequences = new Set<number>();
    return s.plots.every(c => {
        if (c === null) return true;
        if (!c || !count(c.sequence) || c.sequence < 1 || c.sequence > s.plantedCount || sequences.has(c.sequence)
            || !count(c.plantedAt) || c.plantedAt > s.lastActionAt) return false;
        sequences.add(c.sequence);
        if (c.wateredAt === undefined) return c.readyAt === undefined && c.fertilizedAt === undefined;
        if (c.fertilizedAt !== undefined && (!count(c.fertilizedAt) || c.fertilizedAt < c.wateredAt
            || c.fertilizedAt > s.lastActionAt || c.fertilizedAt >= c.wateredAt + duration(c.sequence))) return false;
        return count(c.wateredAt) && c.wateredAt >= c.plantedAt && c.wateredAt <= s.lastActionAt
            && count(c.readyAt) && c.readyAt === c.wateredAt + duration(c.sequence) - (c.fertilizedAt === undefined ? 0 : duration(c.sequence) / 3);
    });
}
