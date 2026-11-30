import { SeededRandom } from '../../../shared/random/SeededRandom';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import type { ForestDevices, ForestFeature, ForestRescueDefinition } from '../../mechanics/forest/ForestRescueTypes';
import { cellId, PieceKind } from '../../model/BoardState';
import { PET_APPEARANCES } from '../../../themes/PetAppearances';
import { forestMechanicTarget, infiniteCampaignProgression } from '../InfiniteCampaignProgression';
import { forestLevelV5 } from './ForestCampaignV5';

const FEATURES: readonly ForestFeature[] = ['mushroom', 'gates', 'log', 'treasure'];
type ForestMechanicFamily = ForestFeature | 'bridge';
const FEATURE_NAMES: Record<ForestMechanicFamily, [string, string]> = {
    bridge: ['生长桥', 'Growing Bridge'],
    mushroom: ['蘑菇', 'Mushroom'], gates: ['双门', 'Twin Gates'], log: ['滚木', 'Rolling Log'], treasure: ['宝箱', 'Treasure'],
};
const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));

/** Current forest recipe. Earlier recipes stay on their original immutable generators. */
export function forestLevelV8(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    // The first nine forest clears teach rescue, bridge, and each device one at a time.
    if (ref.ordinal <= 9 || ref.lesson) return forestLevelV5(base, { ...ref, version: 7 });

    const progress = infiniteCampaignProgression(ref.ordinal);
    const rank = ['intro', 'advanced', 'master'].indexOf(base.tier);
    const learned: ForestMechanicFamily[] = [
        ...(ref.bridgeReady ? ['bridge' as const] : []),
        ...FEATURES.filter((_, i) => !!((ref.featureReady || 0) & (1 << i))),
    ];
    const count = Math.min(forestMechanicTarget(progress), learned.length, 4);
    const first = learned.length ? (ref.ordinal + (ref.layout || 0)) % learned.length : 0;
    const features = Array.from({ length: count }, (_, i) => learned[(first + i) % learned.length]);
    const has = (feature: ForestFeature): boolean => features.includes(feature);
    const hasBridge = features.includes('bridge');

    const trails = new Set<string>();
    const add = (row: number, col: number): void => { trails.add(cellId(row, col)); };
    for (let row = 0; row <= 6; row++) add(row, 3);

    // The growing bridge is one of the five selectable forest mechanics. Its
    // side route stays clear of the mushroom and rolling-log center route.
    if (hasBridge) {
        add(1, 2); add(2, 2);
        for (let row = 2; row <= 6; row++) add(row, 1);
    }

    // Side trails give the two doors distinct rescue routes. The upper connectors
    // keep both routes reachable even when the mushroom occupies the center gap.
    if (has('gates')) {
        add(1, 2); add(1, 4);
        for (let row = 2; row <= 6; row++) { add(row, 1); add(row, 5); }
        for (let col = 1; col <= 5; col++) add(2, col);
    }
    if (!has('gates') && (has('log') || has('treasure'))) {
        add(6, 4); add(6, 5); add(5, 5);
    }
    if (has('treasure') && has('gates')) add(5, 5);

    const inactive = ['r0c0', 'r0c6', 'r6c0', 'r6c6'];
    const bridgeCells = hasBridge ? ['r4c1'] : [];
    inactive.push(...bridgeCells);
    const devices: ForestDevices = {};
    const button = 'r1c2';
    if (has('mushroom')) {
        // Clear next to the mushroom to jump over the missing center tile.
        inactive.push('r2c3');
        devices.mushroom = { id: 'mushroom', cell: 'r1c3', landing: 'r3c3', required: progress.trial ? 3 : 2 };
    }
    if (has('log')) {
        // Three supports release a bridge over the lower center gap. The two
        // inactive side cells are the log's footprint and are reclaimed on roll.
        inactive.push('r4c3', 'r5c2', 'r5c4');
        devices.log = { id: 'log', cell: 'r5c3', span: 3, supports: ['r6c2', 'r6c3', 'r6c4'], bridge: ['r4c3'],
            vacatedCells: ['r5c2', 'r5c3', 'r5c4'] };
    }
    if (has('gates')) devices.gates = { button, doors: ['r3c1', 'r3c5'], initial: 0 };
    if (has('treasure')) devices.treasure = { id: 'treasure', cell: 'r5c5', mode: 'adjacent', required: 2 };

    // Mushroom and log gaps are on the same route, so their progress combines:
    // charge the mushroom, then clear the log supports to reach the lower trail.
    const animals: ForestRescueDefinition['animals'] = has('gates')
        ? [{ id: 'fox', cell: 'r6c1', appearance: 'red' }, { id: 'rabbit', cell: 'r6c5', appearance: 'pink' }]
        : [{ id: 'fox', cell: hasBridge ? 'r6c1' : has('log') || has('treasure') ? 'r6c5' : 'r6c3', appearance: 'red' }];

    const protectedCells = new Set([
        'r0c3', ...animals.map(animal => animal.cell), button,
        ...(devices.mushroom ? [devices.mushroom.cell, devices.mushroom.landing] : []),
        ...(devices.log ? [devices.log.cell, ...devices.log.supports, ...devices.log.bridge, ...devices.log.vacatedCells!] : []),
        ...(devices.gates ? [...devices.gates.doors] : []),
        ...(devices.treasure ? [devices.treasure.cell] : []),
        ...bridgeCells,
    ]);
    const candidates = Array.from(trails).filter(id => !protectedCells.has(id) && !inactive.includes(id));
    const random = new SeededRandom((base.seed ^ Math.imul(ref.ordinal, 7919) ^ Math.imul(ref.layout || 0, 104729)) >>> 0);
    random.shuffle(candidates);
    const coverCount = Math.min(candidates.length, 2 + progress.pressure + Number(progress.hard) + Math.max(0, rank));
    const covers = candidates.slice(0, coverCount).map((cell, i) => ({
        kind: 'bramble' as const, cell,
        hp: (progress.pressure >= 3 && progress.hard && i % 3 === 0 ? 2 : 1) as 1 | 2,
    }));
    const occupied = new Set([...protectedCells, ...covers.map(cover => cover.cell)]);
    const fenceCandidates = candidates.slice(coverCount).filter(cell => !occupied.has(cell));
    const fenceCount = Math.min(fenceCandidates.length, Math.floor(progress.pressure / 2) + Number(progress.trial));
    const obstacles = fenceCandidates.slice(0, fenceCount).map((cell, i) => ({
        kind: 'fence' as const, cell, hp: (progress.pressure >= 4 && progress.trial && i === 0 ? 2 : 1) as 1 | 2,
    }));

    const kinds: PieceKind[] = ['red', 'pink', 'yellow', 'green', 'purple'];
    if (progress.pressure >= 1 || rank > 0) kinds.push('orange');
    const baseSteps = 15 + features.length * 2 + (animals.length - 1) * 2
        + (progress.relief ? 2 : 0) - Number(progress.hard) - progress.pressure;
    const workloadAllowance = Math.min(2, Math.floor(covers.length / 4) + Number(obstacles.length > 0));
    const steps = clamp(baseSteps + workloadAllowance, 12, 24);
    const localized = features.map(feature => FEATURE_NAMES[feature]);
    const discovery = ref.variety?.discovery;
    const newPet = discovery && PET_APPEARANCES.find(item => item.id === discovery.id);
    const titleZh = newPet ? newPet.name + '初见' : localized.length ? localized.map(pair => pair[0]).join('、') + '协同救援' : '林间营救';
    const titleEn = newPet ? 'Meet ' + newPet.english : localized.length ? localized.map(pair => pair[1]).join(' + ') + ' Rescue' : 'Forest Rescue';

    return {
        ...base,
        title: { zh: titleZh, en: titleEn },
        ...(ref.variety ? { piecePalette: { ...ref.variety.state.palette } } : {}),
        board: {
            id: base.id, rulesVersion: 'local-v7', rows: 7, cols: 7, steps, kinds,
            inactiveCells: inactive, bridgeCells, requireBridge: hasBridge || undefined, bridgeThreshold: 99, energyMode: 'connection-bands',
            bridgeChargeThreshold: progress.pressure >= 3 ? 6 : 4, targetAssist: 0, objectives: [],
            covers, obstacles,
            mechanic: { kind: 'forest-rescue', clearTrails: true, camp: 'r0c3', trails: Array.from(trails), animals,
                ...(Object.keys(devices).length ? { devices } : {}) },
        },
    };
}
