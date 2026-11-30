import type { CellId, PieceKind } from '../../model/BoardState';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { infiniteCampaignProgression } from '../InfiniteCampaignProgression';
import { oceanLevelV4 } from './OceanCampaignV4';

/** New routes opt into anchored currents; historical recipes keep ordinary cargo gravity. */
export function oceanLevelV5(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const level = oceanLevelV4(base, { ...ref, version: 4 });
    const n = ref.ordinal;
    if (n <= 3 || n === 7) return level;
    const rank = ['intro', 'advanced', 'master'].indexOf(base.tier), pacing = infiniteCampaignProgression(n);
    const variant = (ref.layout || 0) % 3, rest = n % 10 === 1 || n % 10 === 6;
    const bubble = n === 6 || n > 9 && !rest && variant === 2;
    const dual = !bubble && (n === 5 || n > 9 && !rest && variant === 1);
    const reef = n === 8 || n >= 9 && !rest && variant !== 0;
    const shell = n === 9 || n > 9 && !rest && variant !== 1;
    const tide = n >= 9 && !rest;
    const single = variant === 1
        ? ['r5c5','r4c5','r4c4','r4c3','r3c3','r2c3','r2c2','r2c1','r1c1','r0c1']
        : ['r5c1','r4c1','r4c2','r4c3','r3c3','r2c3','r2c4','r2c5','r1c5','r0c5'];
    let paths: CellId[][] = bubble
        ? [['r3c1','r2c1','r1c1','r1c2','r3c2','r3c3','r2c3','r1c3','r0c3']]
        : dual ? [['r5c1','r4c1','r3c1','r3c2','r2c2','r1c2','r0c2'], ['r5c5','r4c5','r3c5','r3c4','r2c4','r1c4','r0c4']]
        : [n === 4 ? ['r5c1','r4c1','r3c1','r3c2','r3c3','r2c3','r1c3','r0c3'] : single];
    if ((ref.layout || 0) % 6 >= 3) paths = paths.map(path => path.map(id => {
        const [row, col] = id.slice(1).split('c').map(Number); return `r${row}c${6 - col}`;
    }));
    const pearls = paths.map((cells, i) => ({ id: 'pearl-' + (i + 1), cell: cells[0] }));
    const tides = tide ? paths.map((cells, i) => ({ id: 'tide-' + (i + 1), turn: 3 + i, cells: [cells[cells.length - 3]] })) : [];
    const gates = tides.flatMap(t => t.cells);
    const bubbleGap = bubble ? `r2c${paths[0][3].split('c')[1]}` : '';
    const obstacles = reef ? paths.map(cells => ({ cell: cells[bubble ? 5 : 2], hp: (n === 8 || pacing.pressure >= 2 ? 3 : 2) as 1 | 2 | 3 })) : [];
    const covers = shell ? paths.flatMap(cells => [cells[cells.length - 2], cells[cells.length - 1]])
        .map((cell, i) => ({ kind: 'shell' as const, cell, hp: (i % 2 === 0 ? 2 : 1) as 1 | 2 })) : [];
    const [nextRow, nextCol] = paths[0][1].slice(1).split('c').map(Number);
    const openingPieces = [-1, 0, 1].map(offset => ({ cell: `r${nextRow}c${nextCol + offset}`, kind: 'red' as const }))
        .filter(p => p.cell !== bubbleGap && !gates.includes(p.cell) && !obstacles.some(o => o.cell === p.cell) && !pearls.some(o => o.cell === p.cell));
    const kinds: PieceKind[] = ['red', 'pink', 'yellow', 'green', ...(n > 9 ? ['purple' as const] : []),
        ...(rank > 0 && pacing.pressure >= 3 ? ['orange' as const] : [])];
    return { ...level, title: { zh: bubble ? '气泡送珠' : n === 8 ? '珊瑚礁清障' : dual ? '双湾归航' : '转弯的海流',
        en: bubble ? 'Bubble Lift' : n === 8 ? 'Coral Reef' : dual ? 'Twin Currents' : 'Turning Currents' },
        board: { ...level.board, kinds, steps: (n <= 9 ? 26 : rest ? 30 : pacing.hard ? 27 : 29) - Math.min(3, pacing.pressure)
                + Number(dual) * 4 + covers.length,
            inactiveCells: ['r0c0','r0c6','r6c0','r6c6', ...gates, ...(bubble ? [bubbleGap] : [])],
            obstacles, covers, clearCrates: reef || undefined, clearIce: shell || undefined, openingPieces,
            mechanic: { kind: 'ocean-delivery', pearls, exits: paths.map(cells => cells[cells.length - 1]), tides,
                routes: paths.map((cells, i) => ({ pearl: pearls[i].id, cells })),
                ...(bubble ? { bubbles: [{ id: 'bubble-1', cell: paths[0][3], landing: paths[0][4], required: (pacing.pressure >= 2 ? 3 : 2) as 2 | 3 }] } : {}) } } };
}
