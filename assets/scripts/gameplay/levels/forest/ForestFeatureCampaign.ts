import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import type { ForestDevices, ForestFeature } from '../../mechanics/forest/ForestRescueTypes';
import { cellId, PieceKind } from '../../model/BoardState';

export function forestFeatureLevel(base: LocalLevel, ref: OtherGardenRecipe, feature: ForestFeature): LocalLevel {
    const teaching = !!ref.lesson, hard = !teaching && (ref.ordinal % 10 === 0 || base.stage % 4 === 0);
    const trails = new Set<string>(), add = (r: number, c: number) => trails.add(cellId(r, c));
    const devices: ForestDevices = {}, inactive = ['r0c0', 'r0c6', 'r6c0', 'r6c6'];
    let brush: string[] = [], guide: string[] = [], animals = [{ id: 'fox', cell: 'r6c3', appearance: 'red' as PieceKind }];
    if (feature === 'gates') {
        for (let r = 0; r <= 2; r++) add(r, 3);
        for (let c = 1; c <= 5; c++) add(2, c);
        for (let r = 2; r <= 6; r++) { add(r, 1); add(r, 5); }
        animals = [{ id: 'fox', cell: 'r6c1', appearance: 'red' }, { id: 'rabbit', cell: 'r6c5', appearance: 'pink' }];
        devices.gates = { button: 'r1c3', doors: ['r3c1', 'r3c5'], initial: 1 };
        brush = ['r4c1', 'r4c5']; guide = ['r1c2', 'r1c3', 'r1c4'];
    } else {
        for (let r = 0; r <= 6; r++) add(r, 3);
        if (feature === 'mushroom') {
            trails.delete('r3c3'); inactive.push('r3c3');
            devices.mushroom = { id: 'mushroom', cell: 'r4c3', landing: 'r2c3', required: teaching ? 2 : hard ? 3 : 2 };
            brush = ['r1c3', 'r5c3']; guide = ['r5c1', 'r5c2', 'r5c3'];
        } else if (feature === 'log') {
            inactive.push('r2c3', 'r4c2', 'r4c4'); devices.log = { id: 'log', cell: 'r4c3', span: 3, supports: ['r3c2', 'r3c3', 'r3c4'], bridge: ['r2c3'] };
            brush = ['r1c3', 'r5c3']; guide = [...devices.log.supports];
        } else {
            brush = ['r1c3', 'r3c3', 'r5c3']; guide = ['r1c1', 'r1c2', 'r1c3'];
        }
    }
    const obstacles: Array<{ cell: string; kind: 'fence'; hp: 1 | 2 }> = [];
    if (!teaching) {
        if (feature === 'mushroom') {
            for (const [r, c] of [[2, 4], [2, 5], [3, 5], [4, 5], [4, 4]]) add(r, c);
            brush.push('r2c3', 'r2c4', 'r3c5', 'r4c4');
            obstacles.push({ cell: 'r2c5', kind: 'fence', hp: hard ? 2 : 1 });
        } else if (feature === 'gates') {
            brush.push('r2c3', 'r5c1', 'r5c5');
            for (const cell of ['r2c1', 'r2c5']) obstacles.push({ cell, kind: 'fence', hp: hard ? 2 : 1 });
        } else if (feature === 'log') {
            for (const cell of devices.log!.supports) { trails.add(cell); brush.push(cell); }
        } else obstacles.push({ cell: 'r4c3', kind: 'fence', hp: hard ? 2 : 1 });
    }
    const treasure = feature === 'treasure' || !teaching && !!((ref.featureReady || 0) & 8) && (ref.layout || 0) >= 8;
    if (treasure) {
        if (feature === 'gates') {
            add(3, 3); add(4, 3); brush.push('r3c3'); devices.treasure = { id: 'treasure', cell: 'r4c3', mode: 'adjacent', required: 2 };
        } else {
            for (let c = 3; c <= 5; c++) add(1, c);
            for (let r = 1; r <= 4; r++) add(r, 5);
            brush.push('r1c4', 'r3c5'); devices.treasure = { id: 'treasure', cell: 'r4c5', mode: 'adjacent', required: 2 };
        }
    }
    const kinds: PieceKind[] = ['red', 'pink', 'yellow', 'green', 'purple', ...(!teaching && base.tier === 'master' ? ['orange' as const] : [])];
    const covers = Array.from(new Set(brush)).map((cell, i) => ({ kind: 'bramble' as const, cell, hp: (!teaching && hard && i === 0 ? 2 : 1) as 1 | 2 }));
    const extra = teaching ? 0 : covers.reduce((n, c) => n + c.hp - 1, 0) + obstacles.reduce((n, o) => n + o.hp - 1, 0) + Number(kinds.length === 6) + Number(treasure);
    const titles = { mushroom: ['蘑菇飞跃', 'Mushroom Hop'], gates: ['双门救援', 'Twin Gate Rescue'], log: ['滚木搭桥', 'Rolling Log Bridge'], treasure: ['岔路藏礼', 'A Treasure Detour'] };
    return { ...base, ...(teaching ? { forestLesson: feature } : {}), title: { zh: titles[feature][0], en: titles[feature][1] },
        board: { id: base.id, rulesVersion: 'local-v7', rows: 7, cols: 7, steps: (teaching ? feature === 'gates' ? 17 : 16 : hard ? 15 : 18) + extra,
            kinds,
            inactiveCells: inactive, bridgeCells: [], bridgeThreshold: 99, targetAssist: 0, objectives: [], obstacles,
            covers,
            openingPieces: teaching ? [...guide.map(cell => ({ cell, kind: feature === 'gates' ? 'green' as const : 'red' as const }))] : undefined,
            mechanic: { kind: 'forest-rescue', clearTrails: true, camp: 'r0c3', trails: Array.from(trails), animals, devices, ...(teaching ? { guide } : {}) } } };
}
