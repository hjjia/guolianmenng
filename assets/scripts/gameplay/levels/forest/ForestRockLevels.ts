import type { LocalLevel } from '../LocalLevelCatalog';
import type { ForestStagePlan } from './ForestStagePlanner';
import { forestLayoutLevelV1 } from './ForestBoardGenerator';
import { cellId } from '../../model/BoardState';
import { SeededRandom } from '../../../shared/random/SeededRandom';

/** Add occupying rocks only to a new candidate family; published layout1 boards remain immutable. */
export function forestRockLevelV1(base: LocalLevel, plan: ForestStagePlan, shape: number): LocalLevel {
    const level = forestLayoutLevelV1(base, plan, shape), board = level.board;
    if (board.mechanic?.kind !== 'forest-rescue') throw Error('Rock levels require forest geometry.');
    // Net locations already avoid camp, friends, bridges and every device's critical footprint.
    // Require two playable neighbors so the occupying obstacle has room for adjacent matches.
    const blocked = new Set([...board.inactiveCells, ...(board.obstacles || []).map(item => item.cell),
        board.mechanic.camp, ...board.mechanic.animals.map(animal => animal.cell)]);
    const candidates = (board.covers || []).filter(cover => {
        const [row, col] = cover.cell.slice(1).split('c').map(Number);
        return [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]]
            .filter(([r, c]) => r >= 0 && c >= 0 && r < board.rows && c < board.cols && !blocked.has(cellId(r, c))).length >= 2;
    });
    new SeededRandom(base.seed ^ 0x570ce).shuffle(candidates);
    if (!candidates.length) throw Error('Forest geometry has no accessible rock location.');
    const high = plan.difficulty !== 'normal';
    // Keep at least one net, and retain the existing fences as a distinct obstacle.
    const count = Math.min(candidates.length, Math.max(1, (board.covers?.length || 0) - 1), high && plan.pressure ? 2 : 1);
    const rocks = candidates.slice(0, count).map(item => ({ cell: item.cell, kind: 'rock' as const, hp: high ? 2 as const : 1 as const }));
    const occupied = new Set(rocks.map(rock => rock.cell));
    board.covers = board.covers!.filter(cover => !occupied.has(cover.cell));
    board.obstacles = [...(board.obstacles || []), ...rocks];
    return level;
}
