import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { cellId, PieceKind } from '../../model/BoardState';

/** Version-one downward delivery recipes. Tide openings are forecast, deterministic and permanent. */
export function oceanLevelV1(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const n = ref.ordinal, teaching = n <= 3 || n === 7, rank = ['intro', 'advanced', 'master'].indexOf(base.tier);
    const rest = !teaching && (n % 10 === 1 || n % 10 === 6), trial = !teaching && n % 10 === 0;
    const hard = !teaching && !rest && (trial || base.stage % 4 === 0);
    const variant = n <= 3 ? n - 1 : (base.stage + Math.floor(base.stage / 6) + rank) % 6;
    const tide = n >= 3 && n !== 7 && (teaching || variant >= 2), shells = n === 7 || n > 7 && variant % 2 === 1;
    const columns = teaching || rest ? [3] : hard && rank === 2 && n >= 30 ? [1, 3, 5] : [2, 4];
    const pearls = columns.map((col, i) => ({ id: 'pearl-' + (i + 1), cell: cellId(n === 1 ? 3 : 5, col) }));
    const exits = columns.map(col => cellId(0, col));
    const tides = tide ? columns.map((col, i) => ({ id: 'tide-' + (i + 1), turn: 3 + (rank > 0 ? i * 2 : 0), cells: [cellId(2, col)] })) : [];
    const gates = tides.reduce((all, t) => all.concat(t.cells), [] as string[]);
    const silhouettes = [[], ['r2c0', 'r3c0'], ['r3c6', 'r4c6'], ['r4c0', 'r2c6'], ['r5c0', 'r5c6'], ['r1c0', 'r3c6', 'r4c0']];
    const kinds: PieceKind[] = teaching ? ['red', 'pink', 'yellow'] : ['red', 'pink', 'yellow', 'green', 'purple', ...(hard && rank > 0 ? ['orange' as const] : [])];
    const obstacles = n === 2 || !teaching && variant === 1 ? columns.map(col => ({ cell: cellId(1, col), hp: 1 as const })) : [];
    const covers = shells ? columns.flatMap(col => [0, 3].map(row => ({ kind: 'shell' as const, cell: cellId(row, col), hp: (hard && rank > 0 && n >= 15 ? 2 : 1) as 1 | 2 }))) : [];
    return { ...base, title: { zh: n === 7 ? '贝壳初探' : teaching ? ['珍珠归航', '清障送珠', '等待这一潮'][n - 1] : shells ? '贝壳藏珠' : tide ? '借潮归航' : '双珠入港',
        en: n === 7 ? 'Shell Discovery' : teaching ? ['Pearl Homecoming', 'Clear the Channel', 'Catch the Tide'][n - 1] : 'Pearl Delivery' },
        board: { id: base.id, rulesVersion: 'local-v6', rows: 7, cols: 7, steps: teaching ? 16 : rest ? 18 : hard ? 15 : 17,
            kinds, inactiveCells: ['r0c0', 'r0c6', 'r6c0', 'r6c6', ...silhouettes[variant], ...gates], bridgeCells: [], bridgeThreshold: 99,
            energyMode: 'connection-bands', objectives: [{ kind: kinds[(base.stage - 1) % kinds.length], count: teaching ? 10 : rest ? 14 : hard ? 22 : 18 }],
            obstacles, covers, clearIce: shells || undefined,
            openingPieces: n === 1 ? ['r0c3', 'r1c3', 'r2c3'].map(cell => ({ cell, kind: 'red' as const })) : undefined,
            mechanic: { kind: 'ocean-delivery', pearls, exits, tides } } };
}
