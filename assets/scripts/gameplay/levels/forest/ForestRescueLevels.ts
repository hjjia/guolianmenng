import type { LocalLevel } from '../LocalLevelCatalog';
import type { ForestStagePlan } from './ForestStagePlanner';
import { forestRockLevelV1 } from './ForestRockLevels';
import { cellId } from '../../model/BoardState';
import { forestPlacements } from '../../mechanics/forest/ForestDevices';

/** New immutable candidate family: enclose friends without occupying any device's working cells. */
export function forestRescueLevelV1(base: LocalLevel, plan: ForestStagePlan, shape: number): LocalLevel {
    const level = forestRockLevelV1(base, plan, shape), board = level.board;
    if (board.mechanic?.kind !== 'forest-rescue') throw Error('Forest rescue requires forest geometry.');
    const state = board.mechanic, devices = state.devices;
    const protectedCells = new Set([...board.inactiveCells, ...board.bridgeCells, ...forestPlacements(state).map(item => item.cell),
        ...(devices?.mushroom ? [devices.mushroom.landing] : []), ...(devices?.gates ? [devices.gates.button] : []),
        ...(devices?.log ? [...devices.log.supports, ...devices.log.bridge, ...(devices.log.vacatedCells || [])] : [])]);
    const enclosed = new Set<string>();
    for (const animal of state.animals) {
        const [row, col] = animal.cell.slice(1).split('c').map(Number);
        const neighbors = [[row-1,col],[row+1,col],[row,col-1],[row,col+1]]
            .filter(([r,c]) => r >= 0 && r < board.rows && c >= 0 && c < board.cols)
            .map(([r,c]) => cellId(r,c)).filter(id => !protectedCells.has(id));
        if (!neighbors.length) throw Error('Forest companion has no safe enclosure cells.');
        animal.enclosure = neighbors; animal.vines = 1;
        for (const id of neighbors) {
            enclosed.add(id);
            if (!board.obstacles!.some(obstacle => obstacle.cell === id)) board.obstacles!.push({cell:id,kind:'fence',hp:1});
        }
    }
    board.covers = board.covers!.filter(cover => !enclosed.has(cover.cell));
    return level;
}
