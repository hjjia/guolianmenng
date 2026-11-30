import type { CellId, PieceKind } from '../../model/BoardState';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { infiniteCampaignProgression } from '../InfiniteCampaignProgression';
import { oceanLevelV5 } from './OceanCampaignV5';

/** Living coral reconnects a current one segment at a time; V5 boards stay frozen. */
export function oceanLevelV6(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const level = oceanLevelV5(base, { ...ref, version: 5 }), n = ref.ordinal, pacing = infiniteCampaignProgression(n);
    const lesson = n === 10, practice = n === 12;
    if (!lesson && !practice && (n <= 12 || pacing.relief || (ref.layout || 0) % 4 !== 0)) return level;
    const rank = ['intro','advanced','master'].indexOf(base.tier), dual = n >= 30 && rank > 0 && (ref.layout || 0) >= 6;
    const mirror = (ref.layout || 0) % 6 >= 3;
    const flip = (id: CellId): CellId => { const [row,col]=id.slice(1).split('c').map(Number); return `r${row}c${mirror?6-col:col}`; };
    const paths: CellId[][] = dual
        ? [['r5c1','r4c1','r3c1','r3c2','r2c2','r1c2','r0c2'], ['r5c5','r4c5','r3c5','r3c4','r2c4','r1c4','r0c4']]
        : [[...(lesson?[]:['r5c1']),'r4c1','r3c1','r3c2','r3c3','r2c3','r1c3','r0c3']];
    // Precise feeding already adds pressure; keep five fish types even on late coral boards.
    const kinds: PieceKind[] = ['red','pink','yellow','green',...(!lesson&&!practice?['purple' as const]:[])];
    const corals = (dual ? [{cell:'r2c1',opens:paths[0].slice(1,4),nutrient:'red' as const},
        {cell:'r2c5',opens:paths[1].slice(1,4),nutrient:'yellow' as const}]
        : [{cell:'r2c2',opens:['r3c1','r3c2','r3c3'],nutrient:lesson||practice?'red' as const:kinds[(ref.layout||0)%kinds.length]}])
        .map((c,i)=>({...c,id:'coral-'+(i+1),cell:flip(c.cell),opens:c.opens.map(flip)}));
    const routes = paths.map((cells,i)=>({pearl:'pearl-'+(i+1),cells:cells.map(flip)}));
    const tides = !lesson&&!practice&&(ref.layout||0)%3===1
        ? routes.map((r,i)=>({id:'tide-'+(i+1),turn:3+i,cells:[r.cells[r.cells.length-3]]})) : [];
    const obstacles = !lesson&&!practice&&pacing.hard
        ? routes.map(r=>({cell:r.cells[r.cells.length-2],hp:(pacing.pressure>=2?3:2) as 2|3})) : [];
    const covers = !lesson&&!practice&&(ref.layout||0)%3===2
        ? routes.map(r=>({kind:'shell' as const,cell:r.cells[r.cells.length-1],hp:2 as const})) : [];
    const openingPieces = (dual
        ? [{cells:['r1c0','r1c1','r2c0'],kind:'red' as const},{cells:['r1c6','r1c5','r2c6'],kind:'yellow' as const}]
        : [{cells:['r1c1','r1c2','r2c1'],kind:corals[0].nutrient}])
        .flatMap(p=>p.cells.map(cell=>({cell:flip(cell),kind:p.kind})));
    return {...level,title:{zh:lesson?'珊瑚苏醒':dual?'双珊瑚接力':'复苏的潮径',en:lesson?'Awaken the Coral':dual?'Coral Relay':'Living Currents'},
        board:{...level.board,kinds,steps:(lesson?24:practice?26:29)+Number(dual)*9+covers.length*2
                +obstacles.reduce((sum,o)=>sum+o.hp-1,0)-Math.min(3,pacing.pressure),
            inactiveCells:['r0c0','r0c6','r6c0','r6c6',...corals.flatMap(c=>c.opens),...tides.flatMap(t=>t.cells)],
            obstacles,covers,clearCrates:obstacles.length>0||undefined,clearIce:covers.length>0||undefined,openingPieces,
            mechanic:{kind:'ocean-delivery',pearls:routes.map(r=>({id:r.pearl,cell:r.cells[0]})),
                exits:routes.map(r=>r.cells[r.cells.length-1]),routes,tides,corals}}};
}
