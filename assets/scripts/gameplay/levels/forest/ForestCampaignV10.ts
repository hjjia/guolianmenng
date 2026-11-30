import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { forestLevelV9, forestRouteMetrics } from './ForestCampaignV9';

/** Distances, mandatory coordination and destructive work share actions; optional treasure adds no budget. */
export function forestLevelV10(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const level = forestLevelV9(base, { ...ref, version: 9 });
    const b = level.board, plan = ref.forestPlan!;
    if (plan.practice) return level;
    const rescue = b.mechanic!;
    if (rescue.kind !== 'forest-rescue') return level;
    if (plan.rescues === 2 && rescue.animals.length === 1) {
        const map = (row: number, col: number): string => `r${plan.symmetry & 2 ? 6 - row : row}c${plan.symmetry & 1 ? 6 - col : col}`;
        const end = plan.route === 'short' ? 5 : plan.route === 'bend' ? 3 : 1;
        const branch = [map(6, 2), ...Array.from({ length: 7 - end }, (_, i) => map(end + i, 1))];
        const animal = map(end, 1);
        rescue.trails = Array.from(new Set([...rescue.trails, ...branch]));
        rescue.animals.push({ id: 'rabbit', cell: animal, appearance: 'pink' });
        b.inactiveCells = b.inactiveCells.filter(id => !branch.includes(id));
        b.covers = (b.covers || []).filter(c => c.cell !== animal);
        b.obstacles = (b.obstacles || []).filter(c => c.cell !== animal);
        const occupied = new Set([animal, ...rescue.animals.map(a => a.cell), ...(b.covers || []).map(c => c.cell),
            ...(b.obstacles || []).map(c => c.cell), ...(rescue.devices?.treasure ? [rescue.devices.treasure.cell] : [])]);
        for (const cell of branch.filter(id => !occupied.has(id)).slice(0, 2)) b.covers.push({ cell, kind: 'bramble', hp: 1 });
    }
    const metrics = forestRouteMetrics(rescue), d = rescue.devices;
    const damage = (b.covers || []).reduce((s, c) => s + c.hp, 0) + (b.obstacles || []).reduce((s, o) => s + o.hp * 2, 0);
    const devices = Math.max(d?.mushroom?.required || 0, d?.log ? 2 : 0, b.requireBridge ? Math.ceil((b.bridgeChargeThreshold || 4) / 2) : 0);
    const margin = plan.difficulty === 'normal' ? 5 : plan.difficulty === 'hard' ? 3 : 2;
    b.steps = Math.max(12, Math.min(28, Math.ceil(metrics.longest / 1.8 + damage / 2.5 + devices + (rescue.animals.length - 1) * 2 + margin)));
    return level;
}
