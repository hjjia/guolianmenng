import { _decorator, Component, instantiate, Node, Prefab, UITransform, Size } from 'cc';
import type { BoardState, CellId } from '../../../../gameplay/model/BoardState';

const { ccclass, property } = _decorator;
type RoadShape = 'straight' | 'corner' | 'end' | 'junction' | 'cross';
interface RoadOrientation { shape: RoadShape; angle: number; }

// Bits describe authored neighbors in the board's +Y,+X,-Y,-X directions.
const ROAD_ORIENTATIONS: Record<number, RoadOrientation> = {
    0: { shape: 'end', angle: 0 },
    1: { shape: 'end', angle: 0 }, 2: { shape: 'end', angle: -90 },
    4: { shape: 'end', angle: 180 }, 8: { shape: 'end', angle: 90 },
    5: { shape: 'straight', angle: 0 }, 10: { shape: 'straight', angle: 90 },
    3: { shape: 'corner', angle: 0 }, 9: { shape: 'corner', angle: 90 },
    12: { shape: 'corner', angle: 180 }, 6: { shape: 'corner', angle: 270 },
    7: { shape: 'junction', angle: 0 }, 11: { shape: 'junction', angle: 90 },
    14: { shape: 'junction', angle: 270 }, 13: { shape: 'junction', angle: 180 },
    15: { shape: 'cross', angle: 0 },
};

/** Native cell templates own all geometry and styling; this view only selects and orients them. */
@ccclass('ForestBoardArtView')
export class ForestBoardArtView extends Component {
    @property(Node) ordinary: Node | null = null;
    @property(Node) straight: Node | null = null;
    @property(Node) corner: Node | null = null;
    @property(Node) end: Node | null = null;
    @property(Node) junction: Node | null = null;
    @property(Node) cross: Node | null = null;
    @property(Node) leafSwitch: Node | null = null;
    @property(Node) bridge: Node | null = null;
    @property(Node) waterGap: Node | null = null;
    @property(Node) singleNet: Node | null = null;
    @property(Node) doubleNet: Node | null = null;
    @property(Node) crackedRock: Node | null = null;
    @property(Node) intactRock: Node | null = null;
    @property(Node) camp: Node | null = null;
    @property(UITransform) animalSize: UITransform | null = null;
    @property roadAnimalScale = 1;

    pieceSize(board?: BoardState, id?: CellId): Size {
        if (!this.animalSize) throw Error('ForestBoardArt.prefab 缺少统一动物尺寸绑定。');
        const size = this.animalSize.contentSize;
        const onRoad = board?.mechanic?.kind === 'forest-rescue' && !!id && board.mechanic.trails.includes(id);
        const scale = onRoad ? this.roadAnimalScale : 1;
        return new Size(size.width * scale, size.height * scale);
    }

    terrain(parent: Node, board: BoardState, id: CellId): Node {
        if (board.mechanic?.kind !== 'forest-rescue') throw Error('森林底图需要森林救援状态。');
        const state = board.mechanic;
        if (state.devices?.gates?.button === id) return this.copy(this.leafSwitch, parent);
        if (!state.trails.includes(id)) return this.copy(this.ordinary, parent);
        if (state.deviceProgress?.logFallen && state.devices?.log?.bridge.includes(id)) return this.copy(this.bridge, parent);
        const cell = board.cells.find(cell => cell.id === id);
        if (!cell) throw Error('森林底图缺少格子：' + id);
        // A jump gap interrupts walking, but the painted approaches still lead to its banks.
        // Do not add these visual connections to the saved gameplay trail graph.
        const trails = new Set(state.trails), { row, col } = cell;
        const connects = (id: CellId) => trails.has(id) || this.waterGapAngle(board, id) !== undefined;
        const mask = (connects(`r${row + 1}c${col}`) ? 1 : 0)
            | (connects(`r${row}c${col + 1}`) ? 2 : 0)
            | (connects(`r${row - 1}c${col}`) ? 4 : 0)
            | (connects(`r${row}c${col - 1}`) ? 8 : 0);
        const orientation = ROAD_ORIENTATIONS[mask];
        return this.road(parent, orientation.shape, orientation.angle);
    }

    inactiveTerrain(parent: Node, board: BoardState, id: CellId): Node | undefined {
        const angle = this.waterGapAngle(board, id);
        if (angle === undefined) return undefined;
        const node = this.copy(this.waterGap, parent);
        node.angle += angle;
        return node;
    }

    road(parent: Node, shape: RoadShape = 'straight', angle = 0): Node {
        const node = this.copy(this[shape], parent);
        node.angle += angle;
        return node;
    }

    net(parent: Node, layers: 1 | 2): Node {
        return this.copy(layers === 2 ? this.doubleNet : this.singleNet, parent);
    }

    rock(parent: Node, hp: number): Node {
        if (hp !== 1 && hp !== 2) throw Error('Invalid forest rock durability.');
        return this.copy(hp === 2 ? this.intactRock : this.crackedRock, parent);
    }

    campEntrance(parent: Node): Node {
        return this.copy(this.camp, parent);
    }

    /** Native creek art has road approaches at its top and bottom. */
    private waterGapAngle(board: BoardState, id: CellId): number | undefined {
        if (board.mechanic?.kind !== 'forest-rescue' || board.bridge.cells.includes(id)) return undefined;
        const cell = board.cells.find(cell => cell.id === id);
        if (!cell || cell.active) return undefined;
        const state = board.mechanic, mushroom = state.devices?.mushroom;
        if (mushroom) {
            const takeoff = board.cells.find(cell => cell.id === mushroom.cell)!;
            const landing = board.cells.find(cell => cell.id === mushroom.landing)!;
            if (cell.col === takeoff.col && cell.col === landing.col
                && cell.row > Math.min(takeoff.row, landing.row) && cell.row < Math.max(takeoff.row, landing.row)) return 0;
            if (cell.row === takeoff.row && cell.row === landing.row
                && cell.col > Math.min(takeoff.col, landing.col) && cell.col < Math.max(takeoff.col, landing.col)) return 90;
        }
        if (state.devices?.log?.bridge.includes(id)) {
            const vertical = state.trails.includes(`r${cell.row + 1}c${cell.col}`) || state.trails.includes(`r${cell.row - 1}c${cell.col}`);
            return vertical ? 0 : 90;
        }
        return undefined;
    }

    private copy(template: Node | null, parent: Node): Node {
        if (!template) throw Error('ForestBoardArt.prefab 缺少格子或绳网模板绑定。');
        const node = instantiate(template);
        node.parent = parent;
        return node;
    }
}

export function forestBoardArt(template: Prefab | undefined): ForestBoardArtView {
    const view = template?.data.getComponent(ForestBoardArtView);
    if (!view) throw Error('缺少 ForestBoardArt.prefab 或 ForestBoardArtView。');
    return view;
}
