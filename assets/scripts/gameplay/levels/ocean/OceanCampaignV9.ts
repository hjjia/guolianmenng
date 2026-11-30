import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { oceanLevelV8 } from './OceanCampaignV8';

export function oceanLevelV9(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const level = oceanLevelV8(base, { ...ref, version: 8 });
    if (ref.ordinal <= 12) return level;
    const b = level.board, m = b.mechanic;
    if (m?.kind !== 'ocean-delivery') return level;
    b.clearCrates = false; b.clearIce = false;
    const plan = ref.oceanPlan!, routes = m.routes || [];
    const routeWork = routes.reduce((sum, route) => sum + route.cells.length - 1, 0);
    const damage = (b.obstacles || []).reduce((s, o) => s + o.hp, 0) + (b.covers || []).reduce((s, c) => s + c.hp, 0);
    const feeding = (m.corals || []).reduce((s, c) => s + c.opens.length, 0);
    const charging = Math.max(0, ...(m.bubbles || []).map(lift => lift.required));
    const margin = plan.difficulty === 'normal' ? 6 : plan.difficulty === 'hard' ? 4 : 3;
    // Charging and gate time can overlap route clearing, so only their additional burden is included.
    b.steps = Math.max(12, Math.min(36, Math.ceil(routeWork * 1.1 + damage * 1.2 + feeding * 2 + charging + margin)));
    for (const tide of m.tides) tide.turn = Math.min(6, Math.max(3, Math.ceil((routes.find(r => r.cells.includes(tide.cells[0]))?.cells.indexOf(tide.cells[0]) || 3) / 2)));
    return level;
}
