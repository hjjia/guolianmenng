import type { BoardState, CellId } from '../model/BoardState';
import { forestNeighbors } from './forest/ForestDevices';
import { forestTrailOpen } from './forest/ForestTrailGraph';
import { pearlRoute, oceanRouteStepOpen } from './ocean/OceanRoutes';
import { brookNeighbors, brookWaterRoutes, brookTreeInlets } from './fruit/BrookWater';

export interface BoardRouteGuide {
    id: string;
    style: 'forest' | 'ocean' | 'brook';
    cells: CellId[];
    /** One flag per edge. A planned direction must not imply that its obstacle is already cleared. */
    open: boolean[];
}

/** Prefer fewer closed connections, then the shorter path. This query never changes the board. */
function plannedPath(from: CellId, to: CellId, neighbors: (id: CellId) => CellId[], closed: (from: CellId, to: CellId) => boolean, size: number): CellId[] {
    const distance=new Map<CellId,number>([[from,0]]),parent=new Map<CellId,CellId>(),queue=[from],visited=new Set<CellId>();
    while(queue.length){
        queue.sort((a,b)=>distance.get(a)!-distance.get(b)!);
        const id=queue.shift()!;if(visited.has(id))continue;visited.add(id);
        if(id===to){const path=[to];while(parent.has(path[path.length-1]))path.push(parent.get(path[path.length-1])!);return path.reverse();}
        for(const next of neighbors(id)){
            const cost=distance.get(id)!+1+Number(closed(id,next))*(size+1);
            if(cost<(distance.get(next)??Infinity)){distance.set(next,cost);parent.set(next,id);queue.push(next);}
        }
    }
    return [];
}

function forestGuides(board: BoardState): BoardRouteGuide[] {
    if(board.mechanic?.kind!=='forest-rescue')return [];
    const s=board.mechanic,cells=new Map(board.cells.map(c=>[c.id,c])),trails=new Set(s.trails);
    const future={...s,...(s.deviceProgress?{deviceProgress:{...s.deviceProgress,charge:s.devices?.mushroom?.required||0}}:{})};
    const possible=(id:CellId)=>{const c=cells.get(id);return !!c&&trails.has(id)&&(c.active||board.bridge.cells.includes(id)||!!s.devices?.log?.bridge.includes(id));};
    const passable=(id:CellId)=>forestTrailOpen(s,cells.get(id));
    const open=(a:CellId,b:CellId)=>{
        const m=s.devices?.mushroom,hop=!!m&&(a===m.cell&&b===m.landing||b===m.cell&&a===m.landing);
        return passable(a)&&passable(b)&&(!hop||s.deviceProgress!.charge===m!.required);
    };
    return s.animals.filter(a=>!s.rescued.includes(a.id)).flatMap(animal=>{
        const path=plannedPath(animal.cell,s.camp,id=>forestNeighbors(future,cells.get(id)!).filter(possible),(a,b)=>!open(a,b),cells.size);
        return path.length>1?[{id:animal.id,style:'forest' as const,cells:path,open:path.slice(1).map((id,i)=>open(path[i],id))}]:[];
    });
}

function oceanGuides(board: BoardState): BoardRouteGuide[] {
    if(board.mechanic?.kind!=='ocean-delivery')return [];
    const s=board.mechanic,cells=new Map(board.cells.map(c=>[c.id,c]));
    return s.pearls.filter(p=>!s.delivered.includes(p.id)).flatMap(pearl=>{
        const current=board.cells.find(c=>c.cargo===pearl.id),route=pearlRoute(s,pearl.id),index=current?route.indexOf(current.id):-1;
        if(index<0)return [];
        const path=route.slice(index);
        return path.length>1?[{id:pearl.id,style:'ocean' as const,cells:path,open:path.slice(1).map((id,i)=>oceanRouteStepOpen(s,path[i],cells.get(id)!))}]:[];
    });
}

function brookGuides(board: BoardState): BoardRouteGuide[] {
    if(board.mechanic?.kind!=='brook-irrigation')return [];
    const s=board.mechanic,wet=brookWaterRoutes(s.source,s.opened),done=brookTreeInlets(s,wet),channels=new Set([s.source,...s.channels]);
    return s.trees.filter(tree=>!done.has(tree)).flatMap(tree=>{
        const path=plannedPath(s.source,tree,id=>brookNeighbors(id).filter(next=>next===tree||channels.has(next)),(_a,b)=>b!==tree&&!wet.has(b),board.cells.length);
        return path.length>1?[{id:tree,style:'brook' as const,cells:path,open:path.slice(1).map((id,i)=>wet.has(path[i])&&wet.has(id))}]:[];
    });
}

/** Direction only: no moves, random draws, progress or reward state are written. */
export function boardRouteGuides(board: BoardState): BoardRouteGuide[] {
    if(board.status!=='ready')return [];
    return board.mechanic?.kind==='forest-rescue'?forestGuides(board)
        :board.mechanic?.kind==='ocean-delivery'?oceanGuides(board)
        :board.mechanic?.kind==='brook-irrigation'?brookGuides(board):[];
}
