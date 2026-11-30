import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { cellId, PieceKind } from '../../model/BoardState';
import { forestLevelV1 } from './ForestCampaignV1';

/** Rescue has its own position goal: clear a walkable trail, then bring every companion home. */
export function forestLevelV2(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    if (ref.version === 1) return forestLevelV1(base, ref);
    const n = ref.ordinal, rank = ['intro', 'advanced', 'master'].indexOf(base.tier), layout = ref.layout || 0;
    const teaching = n <= 3, rest = !teaching && (n % 10 === 1 || n % 10 === 6), trial = !teaching && n % 10 === 0;
    const hard = !teaching && !rest && (trial || base.stage % 4 === 0);
    const family = layout % 3, dual = family === 2, choice = family === 1;
    const bridge = n >= 9 && layout >= 6, mirror = layout % 2 === 1;
    const trails = new Set<string>(), add = (r: number, c: number) => trails.add(cellId(r, c));
    const camp = 'r0c3', animals = dual
        ? [{ id: 'fox', cell: 'r6c1', appearance: 'red' as PieceKind }, { id: 'rabbit', cell: 'r6c5', appearance: 'pink' as PieceKind }]
        : [{ id: 'fox', cell: 'r6c3', appearance: 'red' as PieceKind }];
    let fences: Array<{ cell: string; hp: 1 | 2 }> = [], brush: string[] = [];
    if (choice) {
        add(0, 3); add(6, 3);
        for (let c = 2; c <= 5; c++) { add(1, c); add(5, c); }
        for (let r = 1; r <= 5; r++) { add(r, 2); add(r, 5); }
        // A short, sturdy route and a longer, lighter route reward different local matches.
        fences = [{ cell: 'r3c2', hp: 2 }, { cell: 'r3c5', hp: 1 }];
        brush = ['r1c3', 'r5c3', 'r2c2', 'r4c2', 'r2c5', 'r4c5', 'r5c4'];
    } else if (dual) {
        for (let r = 0; r <= 2; r++) add(r, 3);
        for (let c = 1; c <= 5; c++) add(2, c);
        for (let r = 2; r <= 6; r++) { add(r, 1); add(r, 5); }
        fences = [{ cell: 'r3c1', hp: hard && rank > 0 ? 2 : 1 }, { cell: 'r3c5', hp: hard && rank > 0 ? 2 : 1 }];
        brush = ['r1c3', 'r2c3', 'r4c1', 'r5c1', 'r4c5', 'r5c5'];
    } else {
        for (let r = 0; r <= 6; r++) add(r, 3);
        fences = [{ cell: 'r2c3', hp: hard && rank > 0 ? 2 : 1 }];
        brush = ['r1c3', 'r3c3', 'r4c3', 'r5c3'];
    }
    const bridgeCells = bridge ? [dual ? 'r2c3' : choice ? 'r5c3' : 'r3c3'] : [];
    brush = brush.filter(id => !bridgeCells.includes(id));
    if (mirror) {
        const flip = (id: string) => { const [r, c] = id.slice(1).split('c').map(Number); return cellId(r, 6 - c); };
        const flipped = Array.from(trails, flip); trails.clear(); flipped.forEach(id => trails.add(id));
        fences = fences.map(f => ({ ...f, cell: flip(f.cell) })); brush = brush.map(flip);
    }
    const outline = Math.floor(layout / 3), silhouettes = [[], ['r2c0', 'r4c6'], ['r0c1', 'r0c5'], ['r3c0', 'r3c6', 'r6c2', 'r6c4']];
    const holes = silhouettes[outline].filter(id => !trails.has(id));
    const kinds: PieceKind[] = ['red', 'pink', 'yellow', 'green', 'purple', ...(hard && rank > 0 ? ['orange' as const] : [])];
    const guide = n === 1 ? ['r1c1', 'r1c2', 'r1c3'] : undefined;
    const covers = brush.map((cell, i) => ({ kind: 'bramble' as const, cell,
        hp: (n >= 12 && rank > 0 && hard && i % 3 === 0 ? 2 : 1) as 1 | 2 }));
    const extraLayers = covers.reduce((sum, c) => sum + c.hp - 1, 0) + fences.reduce((sum, f) => sum + f.hp - 1, 0) - Number(choice);
    const budget = teaching ? dual ? 17 : choice ? 14 : 12 : rest ? dual ? 18 : choice ? 15 : 14
        : trial ? dual ? 12 : choice ? 9 : 8 : hard ? dual ? 13 : choice ? 10 : 9 : dual ? 15 : choice ? 12 : 11;
    return { ...base, title: { zh: teaching ? ['清路救伙伴', '走哪条路回家', '一起接回营地'][n - 1] : bridge ? '架桥归营' : dual ? '双线救援' : choice ? '林间择路' : '藤蔓小径',
        en: teaching ? ['Clear a Way Home', 'Choose Their Way Home', 'Bring Both Home'][n - 1] : 'Trail Rescue' },
        board: { id: base.id, rulesVersion: 'local-v7', rows: 7, cols: 7,
            steps: budget + extraLayers + Number(!teaching && kinds.length === 6) + Number(bridge),
            kinds, inactiveCells: ['r0c0', 'r0c6', 'r6c0', 'r6c6', ...holes, ...bridgeCells], bridgeCells,
            requireBridge: bridge || undefined, bridgeThreshold: 99, energyMode: 'connection-bands', bridgeChargeThreshold: hard ? 6 : 4,
            targetAssist: 0, objectives: [], covers,
            obstacles: fences.map(f => ({ ...f, kind: 'fence' as const })),
            openingPieces: guide?.map(cell => ({ cell, kind: 'red' as const })),
            mechanic: { kind: 'forest-rescue', clearTrails: true, camp, trails: Array.from(trails), animals, guide } } };
}
