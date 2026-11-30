import { SeededRandom } from '../../../shared/random/SeededRandom';
import type { LevelDefinition, PieceKind } from '../../model/BoardState';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { FruitRecipeRef } from './FruitCampaign';
import { brookCandidateBoard } from './BrookCampaign';
import { FRUIT_IRRIGATION_CANDIDATES } from './FruitIrrigationCandidateData';

export type IrrigationFamily = 'irrigation' | 'irrigation-crate' | 'irrigation-ice' | 'irrigation-crate-ice';
export interface FruitIrrigationCandidate {
    id: string; family: IrrigationFamily; difficulty: 'teaching'|'normal'|'hard'|'trial';
    layout: number; mirror: boolean; seed: number; colors: number; steps: number; amount: number;
    practice?:true;
}
export function irrigationCandidate(id: string): FruitIrrigationCandidate | undefined {
    return FRUIT_IRRIGATION_CANDIDATES.find(candidate => candidate.id === id);
}
/** Irrigation is an extra mechanic on a harvest level, with the same frozen turn engine and obstacle rules. */
export function irrigationBoard(id: string, candidate: FruitIrrigationCandidate): LevelDefinition {
    const board = brookCandidateBoard(id, candidate);
    const channels = board.mechanic?.kind === 'brook-irrigation' ? board.mechanic.channels : [];
    board.openingPieces = undefined;
    board.obstacles = candidate.family.includes('crate')
        ? (board.obstacles?.length ? board.obstacles : [{ cell: channels[2], hp: 1 }, { cell: channels[5], hp: 2 }]) : undefined;
    const blocked = new Set((board.obstacles || []).map(item => item.cell));
    const iceCells = channels.filter(cell => !blocked.has(cell));
    board.covers = candidate.family.includes('ice')
        ? (board.covers?.filter(item => !blocked.has(item.cell)).length ? board.covers.filter(item => !blocked.has(item.cell))
            : [{ cell: iceCells[1], hp: 1 }, { cell: iceCells[3], hp: 2 }]) : undefined;
    board.clearCrates = false; board.clearIce = false;
    const high = candidate.difficulty === 'hard' || candidate.difficulty === 'trial';
    board.objectives = board.kinds.slice(0, high ? 3 : 2).map(kind => ({ kind, count: candidate.amount }));
    board.targetAssist = candidate.difficulty === 'teaching' ? .08 : candidate.difficulty === 'normal' ? .04 : candidate.difficulty === 'hard' ? .02 : 0;
    return board;
}
export function selectIrrigationCandidate(family:IrrigationFamily,difficulty:FruitIrrigationCandidate['difficulty'],seed:number,recent:readonly string[]=[],practice=false):FruitIrrigationCandidate {
    const pool = FRUIT_IRRIGATION_CANDIDATES.filter(candidate => candidate.family === family && candidate.difficulty === difficulty && !!candidate.practice===practice);
    const random = new SeededRandom(seed);
    const selected = pool.map(candidate=>({candidate,rank:Number(recent.includes(candidate.id))*10+random.next()})).sort((a,b)=>a.rank-b.rank)[0]?.candidate;
    if (!selected) throw new Error('缺少已验证的灌溉采收关卡。');
    return selected;
}
export function fruitIrrigationLevel(base:LocalLevel,ref:FruitRecipeRef):LocalLevel {
    const candidate = irrigationCandidate(ref.irrigation!)!;
    const board=irrigationBoard(base.id,candidate),before=[...board.kinds],after=[...before];
    new SeededRandom(ref.colorSeed!).shuffle(after);
    const rename=(kind:PieceKind)=>after[before.indexOf(kind)];
    board.kinds=board.kinds.map(rename);board.objectives=board.objectives.map(goal=>({...goal,kind:rename(goal.kind)}));
    return {...base,generationSeed:base.generationSeed??base.seed,seed:candidate.seed,board,
        piecePalette:ref.variety?{...ref.variety.state.palette}:undefined,
        title:{zh:ref.lesson?'连线灌溉':candidate.family==='irrigation'?'采果引泉':candidate.family.includes('crate')&&candidate.family.includes('ice')?'霜箱引泉':candidate.family.includes('ice')?'破冰引泉':'开箱引泉',en:'Harvest and Irrigate'},
        fruit:{recipe:ref,difficulty:candidate.difficulty,family:candidate.family,shape:candidate.layout}};
}
