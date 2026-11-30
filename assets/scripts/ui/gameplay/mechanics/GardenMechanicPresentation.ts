import type { Material, Node, SpriteFrame, Vec3, Size } from 'cc';
import type { BoardState, CellId } from '../../../gameplay/model/BoardState';
import type { GardenMechanicDefinition, MechanicProgress } from '../../../gameplay/mechanics/MechanicTypes';
import type { GameplayTheme, GameplayUIArt } from '../GameplayAssets';
import type { GameLanguage } from '../GameText';
import type { BoardFeedback } from '../BoardFeedback';
import { forestRescuePresentation } from './forest/ForestRescuePresentation';
import { oceanDeliveryPresentation } from './ocean/OceanDeliveryPresentation';
import { fruitGrowthPresentation } from './fruit/FruitGrowthPresentation';
import { brookIrrigationPresentation } from './fruit/BrookIrrigationPresentation';

export interface MechanicGoal { id: string; icon: SpriteFrame; remaining: number; progressText?: string; }
export interface MechanicHelp {
    title: string; purpose: string; note: string; goal: string; rules: string[];
    device: SpriteFrame; before: SpriteFrame; after: SpriteFrame;
}
export interface MechanicTerrainPlayback {
    tiles: Node;
    effects: Node;
    fixtures: ReadonlyMap<string, Node>;
    feedback: Pick<BoardFeedback, 'play'>;
    position(id: CellId): Vec3;
}
export interface MechanicCompletionPlayback {
    pieces: ReadonlyMap<CellId, Node>;
    effects: Node;
    feedback: Pick<BoardFeedback, 'play'>;
    position(id: CellId): Vec3;
}
/** Garden presentation is separate from both the shared board view and pure gameplay rules. */
export interface GardenMechanicPresentation {
    stableFixtures?: boolean;
    terrainUnderFixtures?: boolean;
    instantiateTerrain?(parent: Node, board: BoardState, cell: CellId, art: GameplayUIArt): Node;
    instantiateInactiveTerrain?(parent: Node, board: BoardState, cell: CellId, art: GameplayUIArt): Node | undefined;
    instantiateCover?(parent: Node, board: BoardState, cell: CellId, art: GameplayUIArt): Node | undefined;
    instantiateObstacle?(parent: Node, board: BoardState, cell: CellId, art: GameplayUIArt): Node | undefined;
    obstacleFrame?(board: BoardState, cell: CellId, art: GameplayUIArt): SpriteFrame | undefined;
    coverFrame?(board: BoardState, cell: CellId, art: GameplayUIArt): SpriteFrame | undefined;
    terrainTransform?(board: BoardState, cell: CellId): { angle: number; mirrorX: boolean } | undefined;
    cargoPath?(board: BoardState, id: string, from: CellId, to: CellId): CellId[];
    playCargoMotion?(actor: Node, board: BoardState, cells: CellId[], points: Vec3[]): Promise<void> | undefined;
    decorationProgressNode?(root: Node, board: BoardState, cell: CellId): { id: string; node: Node } | undefined;
    playProgress?(node: Node, before: BoardState, next: BoardState, change: MechanicProgress, sources: Vec3[]): Promise<void> | undefined;
    terrainFrame?(board: BoardState, cell: CellId, art: GameplayUIArt): SpriteFrame | undefined;
    /** Animate changes on existing terrain and fixtures while the pieces refill. */
    playTerrainChange?(before: BoardState, next: BoardState, target: MechanicTerrainPlayback, art: GameplayUIArt): Promise<void>;
    terrainMaterial?(board: BoardState, cell: CellId, art: GameplayUIArt): Material | undefined;
    pieceScale?(board: BoardState, cell: CellId): number;
    pieceSize?(art: GameplayUIArt, board: BoardState, cell: CellId): Size;
    completionPath?(board: BoardState, id: string): CellId[] | null;
    completionActor?(root:Node,board:BoardState,id:string):Node;
    /** Runs after obstacle hits and before the completion actor moves. Never changes gameplay data. */
    prepareCompletion?(board: BoardState, id: string, target: MechanicCompletionPlayback, art: GameplayUIArt): Promise<void>;
    pieceVisible?(board: BoardState, cell: CellId): boolean;
    renderHelpExample?(root: Node, board: BoardState, theme: GameplayTheme, art: GameplayUIArt, language: GameLanguage, completed: boolean): void;
    completionMotion?(board: BoardState, id: string): 'roll' | undefined;
    completionTarget?(board: BoardState, id: string): CellId | null;
    decorations?(board: BoardState): CellId[];
    renderDecoration?(root: Node, board: BoardState, id: CellId, art: GameplayUIArt, language?: GameLanguage): void;
    renderCargo?(root: Node, art: GameplayUIArt): void;
    playCargoArrival?(actor: Node, parent: Node, art: GameplayUIArt, port?: Node): Promise<void>;
    goals(board: BoardState, art: GameplayUIArt, theme?: GameplayTheme): MechanicGoal[];
    fixtureFrame(board: BoardState, id: string, art: GameplayUIArt): SpriteFrame;
    region(board: BoardState, cell: CellId, theme: GameplayTheme, art: GameplayUIArt): { color: string; icon: SpriteFrame } | null;
    renderFixture(root: Node, board: BoardState, id: string, theme: GameplayTheme, art: GameplayUIArt, language?: GameLanguage): void;
    renderHeader(root: Node, board: BoardState, theme: GameplayTheme, art: GameplayUIArt, language: GameLanguage): void;
    help(art: GameplayUIArt, language: GameLanguage, board?: BoardState): MechanicHelp;
    intro(language: GameLanguage, board?: BoardState): string;
}
const presentations: Record<GardenMechanicDefinition['kind'], GardenMechanicPresentation> = { 'fruit-growth': fruitGrowthPresentation,
    'brook-irrigation': brookIrrigationPresentation, 'forest-rescue': forestRescuePresentation, 'ocean-delivery': oceanDeliveryPresentation };
export function mechanicPresentation(kind: unknown): GardenMechanicPresentation | undefined {
    return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(presentations, kind)
        ? presentations[kind as GardenMechanicDefinition['kind']] : undefined;
}
