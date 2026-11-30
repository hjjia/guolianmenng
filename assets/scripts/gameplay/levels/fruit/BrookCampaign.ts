import { SeededRandom } from '../../../shared/random/SeededRandom';
import { cellId } from '../../model/BoardState';
import type { CellId, LevelDefinition, PieceKind } from '../../model/BoardState';
import { challengeRhythm } from '../CampaignRhythm';
import type { LocalLevel } from '../LocalLevelCatalog';

export const BROOK_CHAPTER = 'chapter.fruit.advanced';

interface BrookCandidate {
    layout: number;
    mirror: boolean;
    seed: number;
    colors: number;
    steps: number;
}

const colors: PieceKind[] = ['red', 'pink', 'yellow', 'green', 'orange', 'purple'];
const opening = ['.s.a.y.', 'Syasayy', 'syaa.ay', 'ayaaaas', 'aa.saaa', 'aayaasT', 'y.s.a.a'];
const openingRoute = ['r5c1', 'r5c2', 'r4c2', 'r3c2', 'r3c3', 'r3c4', 'r2c4', 'r1c4', 'r1c5'];
const fruit: Record<string, PieceKind> = { a: 'red', s: 'pink', y: 'yellow' };

// Rows are authored top to bottom. X is a channel, C/B a one/two-layer crate, I/F one/two layers of ice.
const layouts = [
    { title: ['泉畔回环', 'Around the Spring'], rows: ['#######', '#XXXX##', 'SX..XT#', '#X..X##', '#XXXX##', '#######', '#######'] },
    { title: ['两岸分流', 'Split Stream'], rows: ['##S####', '#XXXXX#', '#X###X#', '.X...X.', 'XX###X#', 'T####T#', '.#####.'] },
    { title: ['曲水绕石', 'Around the Rocks'], rows: ['.#####.', 'SXX####', '##XR###', '##XXX##', '####C##', '####XXT', '.#####.'] },
    { title: ['霜径双渠', 'Frosted Fork'], rows: ['##S####', '#XXXXX#', '#I###C#', '.X...X.', 'XX#R#X#', 'T####T#', '.#####.'] },
    { title: ['落花石涧', 'Blossom Gully'], rows: ['#######', '#XXXX##', 'SX..XT#', '#F..B##', '#XIXC##', '##R####', '#######'] },
    { title: ['双树石阶', 'Twin Terraces'], rows: ['.T###T.', '#X###X#', '#C#R#I#', '#XXXFX#', '##.X.##', '###S###', '.#####.'] },
] as const;

function cellAt(rows: readonly string[], row: number, col: number, mirror: boolean): CellId {
    return cellId(rows.length - 1 - row, mirror ? rows[row].length - 1 - col : col);
}

/** Render and validate the same authored geometry in either orientation. No live profile or attempt number affects it. */
export function brookCandidateBoard(id: string, candidate: BrookCandidate): LevelDefinition {
    const { layout, mirror, colors: count, steps } = candidate;
    const rows = layout < 0 ? opening : layouts[layout].rows;
    let source = '';
    const channels: CellId[] = [];
    const trees: CellId[] = [];
    const rocks: CellId[] = [];
    const inactiveCells: CellId[] = [];
    const obstacles: NonNullable<LevelDefinition['obstacles']> = [];
    const covers: NonNullable<LevelDefinition['covers']> = [];
    const openingPieces: NonNullable<LevelDefinition['openingPieces']> = [];
    rows.forEach((line, row) => Array.from(line).forEach((symbol, col) => {
        const id = cellAt(rows, row, col, mirror);
        switch (symbol) {
            case '.': inactiveCells.push(id); break;
            case 'S': source = id; break;
            case 'T': trees.push(id); break;
            case 'R': rocks.push(id); break;
            case 'X': channels.push(id); break;
            case 'C': case 'B': channels.push(id); obstacles.push({ cell: id, hp: symbol === 'C' ? 1 : 2 }); break;
            case 'I': case 'F': channels.push(id); covers.push({ cell: id, hp: symbol === 'I' ? 1 : 2 }); break;
            case 'a': case 's': case 'y': openingPieces.push({ cell: id, kind: fruit[symbol] }); break;
        }
    }));
    return { id, rulesVersion: 'local-v7', freezeIce: true, rows: rows.length, cols: rows[0].length,
        steps, kinds: colors.slice(0, count), inactiveCells, bridgeCells: [], bridgeThreshold: 99, objectives: [], targetAssist: 0,
        mechanic: { kind: 'brook-irrigation', source, trees, channels: layout < 0 ? [...openingRoute] : channels,
            ...(rocks.length ? { rocks } : {}) },
        ...(obstacles.length ? { obstacles } : {}), ...(covers.length ? { covers } : {}),
        ...(openingPieces.length ? { openingPieces } : {}),
    };
}

// Each entry is a fixed opening. Its move budget is measured against the shared turn engine.
const lessons: BrookCandidate[] = [
    { layout: -1, mirror: false, seed: 20263154, colors: 3, steps: 8 },
    { layout: 0, mirror: false, seed: 41423, colors: 4, steps: 6 },
    { layout: 2, mirror: false, seed: 1577, colors: 4, steps: 8 },
];

const candidates: Record<'normal' | 'hard' | 'trial', readonly BrookCandidate[]> = {
    normal: [
        { layout: 0, mirror: false, seed: 1032133349, colors: 4, steps: 8 },
        { layout: 0, mirror: true, seed: 3210430381, colors: 4, steps: 8 },
        { layout: 1, mirror: false, seed: 2661709957, colors: 3, steps: 10 },
        { layout: 1, mirror: true, seed: 2093763568, colors: 3, steps: 9 },
        { layout: 2, mirror: false, seed: 2601543894, colors: 4, steps: 9 },
        { layout: 2, mirror: true, seed: 3912882147, colors: 4, steps: 9 },
        { layout: 5, mirror: false, seed: 2789042344, colors: 4, steps: 10 },
        { layout: 5, mirror: true, seed: 2485658861, colors: 4, steps: 9 },
    ],
    hard: [
        { layout: 0, mirror: false, seed: 3443659407, colors: 5, steps: 12 },
        { layout: 0, mirror: true, seed: 1359442485, colors: 5, steps: 11 },
        { layout: 1, mirror: false, seed: 2113354934, colors: 4, steps: 10 },
        { layout: 1, mirror: true, seed: 62481357, colors: 4, steps: 10 },
        { layout: 2, mirror: false, seed: 928030631, colors: 5, steps: 9 },
        { layout: 2, mirror: true, seed: 796525962, colors: 5, steps: 9 },
        { layout: 3, mirror: false, seed: 3215249287, colors: 4, steps: 10 },
        { layout: 3, mirror: true, seed: 3858919049, colors: 4, steps: 11 },
        { layout: 4, mirror: false, seed: 1419717079, colors: 5, steps: 11 },
        { layout: 4, mirror: true, seed: 3593575929, colors: 5, steps: 13 },
        { layout: 5, mirror: false, seed: 2197659432, colors: 4, steps: 10 },
        { layout: 5, mirror: true, seed: 1925330436, colors: 4, steps: 10 },
    ],
    trial: [
        { layout: 1, mirror: false, seed: 2582651874, colors: 5, steps: 10 },
        { layout: 1, mirror: true, seed: 3126217900, colors: 5, steps: 9 },
        { layout: 3, mirror: false, seed: 3380167351, colors: 5, steps: 11 },
        { layout: 3, mirror: true, seed: 4036162067, colors: 5, steps: 11 },
        { layout: 4, mirror: false, seed: 2694182313, colors: 5, steps: 11 },
        { layout: 4, mirror: true, seed: 1604608227, colors: 5, steps: 13 },
        { layout: 5, mirror: false, seed: 149473861, colors: 5, steps: 10 },
        { layout: 5, mirror: true, seed: 3692210077, colors: 5, steps: 12 },
    ],
};

export function brookLevel(level: LocalLevel): LocalLevel {
    const lesson = lessons[level.stage - 1];
    const random = new SeededRandom((level.seed ^ 0xB7004) >>> 0);
    const block = Math.floor((level.stage - 1) / 10), slot = (level.stage - 1) % 10;
    const rhythm = challengeRhythm(block), difficulty = rhythm[slot];
    const pool = [...candidates[difficulty]];
    new SeededRandom((Math.imul(block + 1, 2809) ^ 0xB7004) >>> 0).shuffle(pool);
    const index = rhythm.slice(0, slot).filter(item => item === difficulty).length;
    const candidate = lesson || pool[index];
    const board = brookCandidateBoard(level.id, candidate);
    if (!lesson) {
        // Bijective palette rotation keeps the certified match sequence and refill stream intact.
        const palette = [...colors];
        random.shuffle(palette);
        board.kinds = palette.slice(0, candidate.colors);
    }
    const [zh, en] = candidate.layout < 0 ? ['连线开渠', 'Open the Brook'] : layouts[candidate.layout].title;
    return { ...level, generationSeed: level.generationSeed ?? level.seed, seed: candidate.seed,
        brookDifficulty: lesson ? 'teaching' : difficulty, title: { zh, en }, board };
}
