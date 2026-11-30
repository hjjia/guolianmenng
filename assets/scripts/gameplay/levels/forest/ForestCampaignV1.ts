import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { cellId, PieceKind } from '../../model/BoardState';

/** Immutable version-one trail recipes. Ordinary colors never stand in for the rescue goal. */
export function forestLevelV1(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const n = ref.ordinal, teaching = n <= 3, rank = ['intro', 'advanced', 'master'].indexOf(base.tier);
    const variant = teaching ? n - 1 : (base.stage + Math.floor(base.stage / 6) + rank) % 6;
    const dual = variant === 2 || variant === 5, choice = variant === 1 || variant === 4;
    const rest = !teaching && (n % 10 === 1 || n % 10 === 6), trial = !teaching && n % 10 === 0;
    const hard = !rest && !teaching && (trial || base.stage % 4 === 0);
    const bridge = !teaching && n >= 9 && variant >= 3;
    const trails = new Set<string>(), add = (r: number, c: number) => trails.add(cellId(r, c));
    const camp = 'r0c3';
    const animals = dual ? [{ id: 'fox', cell: 'r5c1', appearance: 'red' as PieceKind }, { id: 'rabbit', cell: 'r5c5', appearance: 'pink' as PieceKind }]
        : [{ id: 'fox', cell: 'r5c3', appearance: 'red' as PieceKind }];
    const fences: string[] = [];
    if (choice) {
        add(0, 3); for (let c = 1; c <= 5; c++) { add(1, c); add(4, c); }
        for (let r = 1; r <= 4; r++) { add(r, 1); add(r, 5); }
        add(5, 3); fences.push('r2c1', 'r2c5');
    } else if (dual) {
        for (let r = 0; r <= 2; r++) add(r, 3);
        for (let c = 1; c <= 5; c++) add(2, c);
        for (let r = 2; r <= 5; r++) { add(r, 1); add(r, 5); }
        fences.push('r3c1', 'r3c5');
    } else {
        for (let r = 0; r <= 5; r++) add(r, 3);
        fences.push('r2c3'); if (hard) fences.push('r4c3');
    }
    const bridgeCells = bridge ? [choice ? 'r4c3' : dual ? 'r1c3' : 'r3c3'] : [];
    const silhouettes = [[], ['r2c0', 'r3c0'], ['r3c6', 'r4c6'], ['r6c2', 'r6c4'], ['r0c1', 'r0c5'], ['r3c0', 'r3c6', 'r6c3']];
    const holes = silhouettes[variant].filter(id => !trails.has(id));
    const kinds: PieceKind[] = teaching ? ['red', 'pink', 'yellow'] : ['red', 'pink', 'yellow', 'green', 'purple', ...(hard && rank > 0 ? ['orange' as const] : [])];
    const title = teaching ? ['林间求救', '岔路营救', '伙伴一起回家'][n - 1] : bridge ? '吊桥救援' : dual ? '双线护送' : choice ? '林间选路' : '拆栏归营';
    const opening = n === 1 ? ['r1c2', 'r1c3', 'r1c4'].map(cell => ({ cell, kind: 'red' as const })) : undefined;
    return { ...base, title: { zh: title, en: teaching ? ['Forest SOS', 'Choose a Route', 'Bring Both Home'][n - 1] : 'Camp Rescue' },
        board: { id: base.id, rulesVersion: 'local-v6', rows: 7, cols: 7, steps: teaching ? 15 : rest ? 14 : trial ? 8 : hard ? 9 : 11,
            kinds, inactiveCells: ['r0c0', 'r0c6', 'r6c0', 'r6c6', ...holes, ...bridgeCells], bridgeCells, requireBridge: bridge || undefined,
            bridgeThreshold: 99, energyMode: 'connection-bands', bridgeChargeThreshold: hard ? 6 : 4,
            objectives: [{ kind: kinds[(base.stage - 1) % kinds.length], count: teaching ? 10 : rest ? 16 : hard ? 24 : 20 }],
            obstacles: fences.map((cell, i) => ({ kind: 'fence' as const, cell, hp: (n >= 9 && rank > 0 && (i === 0 || hard) ? 2 : 1) as 1 | 2 })),
            openingPieces: opening, mechanic: { kind: 'forest-rescue', camp, trails: Array.from(trails), animals } } };
}
