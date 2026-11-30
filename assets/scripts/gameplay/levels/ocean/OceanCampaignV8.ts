import type { PieceKind } from '../../model/BoardState';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { OCEAN_APPEARANCES } from '../../../themes/OceanAppearances';
import { GARDEN_APPEARANCE_RULES } from '../AppearanceVariety';
import { oceanLevelV7 } from './OceanCampaignV7';

export const OCEAN_OPENING_MOVES = [10, 10, 10, 16, 20, 23, 11, 20, 24, 24, 23, 26] as const;
const slots: PieceKind[] = ['red', 'pink', 'yellow', 'green', 'purple', 'orange'];
/** V7 is frozen. New attempts tighten the opening and always put a discovered species into the live pool. */
export function oceanLevelV8(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const level = oceanLevelV7(base, { ...ref, version: 7 }), board = level.board, n = ref.ordinal;
    const mechanic = board.mechanic;
    if (mechanic?.kind !== 'ocean-delivery') return level;
    const coral = !!mechanic.corals?.length, bubble = !!mechanic.bubbles?.length;
    const plan = ref.oceanPlan, rest = plan?.difficulty === 'rest', high = plan?.difficulty === 'hard' || plan?.difficulty === 'trial';
    const variety = ref.variety, palette = variety ? { ...variety.state.palette } : undefined;
    const held = variety && n - variety.state.lastChangedAt < GARDEN_APPEARANCE_RULES.hold
        ? OCEAN_APPEARANCES[variety.state.unlocked - 1]?.id : undefined;
    const required: PieceKind[] = Array.from(new Set([...(mechanic.corals || []).map(c => c.nutrient),
        ...(variety?.discovery ? [variety.discovery.slot] : []),
        ...Object.entries(palette || {}).filter(([, id]) => id === held).map(([kind]) => kind as PieceKind)]));
    const count = n <= 12 && coral ? 4 : n <= 12 || coral || rest ? 5 : 6;
    const kinds = slots.slice(0, count);
    for (const kind of required) if (!kinds.includes(kind)) {
        const replace = [...kinds].reverse().find(k => !required.includes(k))!;
        kinds[kinds.indexOf(replace)] = kind;
    }
    // As in fruit, a seventh category needs a distinct, already-known appearance.
    const spare = palette && OCEAN_APPEARANCES.slice(0, variety!.state.unlocked).find(a => !Object.values(palette).includes(a.id));
    if (n >= 27 && high && !coral && !bubble && spare) { kinds.push('blue'); palette!.blue = spare.id; }
    const extraKinds = Math.max(0, kinds.length - board.kinds.length);
    const liftAllowance = bubble && kinds.length >= 6 && mechanic.bubbles!.some(b => b.required === 3) ? 4 : 0;
    const steps = n <= 12 ? OCEAN_OPENING_MOVES[n - 1] : board.steps + (rest ? 0 : extraKinds * (bubble ? 4 : 3)) + liftAllowance;
    const discovered = variety?.discovery && OCEAN_APPEARANCES.find(a => a.id === variety.discovery!.id);
    return { ...level, ...(palette ? { piecePalette: palette } : {}),
        ...(discovered ? { title: { zh: discovered.name + '初见', en: 'Meet ' + discovered.english } } : {}),
        board: { ...board, steps, kinds } };
}
