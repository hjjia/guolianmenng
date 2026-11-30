import type { CellId, PieceKind } from '../../model/BoardState';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { oceanLevelV6 } from './OceanCampaignV6';
import { planOceanStage } from './OceanStagePlanner';

/** Shared rhythm, ocean-specific work allowances. Existing recipes V1–V6 remain immutable. */
export function oceanLevelV7(base:LocalLevel,ref:OtherGardenRecipe):LocalLevel {
    if(ref.ordinal<=12)return oceanLevelV6(base,{...ref,version:6});
    const legacy=oceanLevelV6(base,{...ref,version:6}),plan=ref.oceanPlan||planOceanStage(ref.ordinal,base.seed);
    const has=(m:typeof plan.mechanics[number])=>plan.mechanics.includes(m),coral=has('coral'),bubble=has('bubble'),dual=plan.route==='dual';
    let paths:CellId[][];
    if(bubble)paths=[['r3c1','r2c1','r1c1','r1c2','r3c2','r3c3','r2c3','r1c3','r0c3']];
    else if(dual)paths=[['r5c1','r4c1','r3c1','r3c2','r2c2','r1c2','r0c2'],['r5c5','r4c5','r3c5','r3c4','r2c4','r1c4','r0c4']];
    else if(plan.route==='short')paths=[['r4c3','r3c3','r2c3','r1c3','r0c3']];
    else if(plan.route==='long'&&!coral)paths=[['r5c1','r4c1','r4c2','r4c3','r3c3','r2c3','r2c4','r2c5','r1c5','r0c5']];
    else paths=[['r5c1','r4c1','r3c1','r3c2','r3c3','r2c3','r1c3','r0c3']];
    if(!coral&&!bubble&&!dual&&plan.route==='bend'&&plan.symmetry>=2)paths=[['r5c1','r4c1','r4c2','r4c3','r3c3','r2c3','r1c3','r0c3']];
    if(!coral&&!bubble&&plan.route==='long'&&plan.symmetry>=2)paths=[['r5c1','r4c1','r3c1','r3c2','r3c3','r3c4','r3c5','r2c5','r1c5','r0c5']];
    if(!coral&&dual&&plan.symmetry>=2)paths=[['r5c1','r4c1','r4c2','r3c2','r2c2','r1c2','r0c2'],['r5c5','r4c5','r4c4','r3c4','r2c4','r1c4','r0c4']];
    const flip=(id:CellId)=>{const[r,c]=id.slice(1).split('c').map(Number);return `r${r}c${plan.symmetry%2?6-c:c}`;};
    const corals=coral?(dual?[{cell:'r2c1',opens:paths[0].slice(1,4),nutrient:'red' as const},{cell:'r2c5',opens:paths[1].slice(1,4),nutrient:'yellow' as const}]
        :[{cell:'r2c2',opens:['r3c1','r3c2','r3c3'],nutrient:'red' as const}]).map((c,i)=>({...c,id:'coral-'+(i+1),cell:flip(c.cell),opens:c.opens.map(flip)})):[];
    paths=paths.map(p=>p.map(flip));
    const pearls=paths.map((p,i)=>({id:'pearl-'+(i+1),cell:p[0]}));
    const tides=has('tide')?paths.map((p,i)=>({id:'tide-'+(i+1),turn:3+i,cells:[p[p.length-3]]})):[];
    const bubbles=bubble?[{id:'bubble-1',cell:flip('r1c2'),landing:flip('r3c2'),required:(plan.pressure>=2?3:2) as 2|3}]:[];
    const reserved=new Set([...pearls.map(p=>p.cell),...corals.flatMap(c=>[c.cell,...c.opens]),...tides.flatMap(t=>t.cells),...bubbles.flatMap(b=>[b.cell,b.landing])]);
    const obstacles=has('reef')?paths.map(p=>({cell:p.slice(1,-1).find(id=>!reserved.has(id))!,hp:(plan.difficulty==='rest'?1:plan.pressure>=2?3:2) as 1|2|3})):[];
    const covers=has('shell')?paths.map(p=>({kind:'shell' as const,cell:p[p.length-1],hp:(plan.difficulty==='rest'?1:2) as 1|2})):[];
    const kinds:PieceKind[]=['red','pink','yellow','green',...(plan.difficulty==='rest'?[]:['purple' as const]),
        ...(!coral&&plan.pressure>=3&&['hard','trial'].includes(plan.difficulty)?['orange' as const]:[])];
    const baseMoves=bubble?29:coral?dual?38:29:({short:20,bend:25,long:28,dual:31})[plan.route];
    const steps=baseMoves+(plan.difficulty==='rest'?4:plan.difficulty==='normal'?1:0)+obstacles.reduce((n,o)=>n+o.hp-1,0)
        +covers.reduce((n,c)=>n+c.hp,0)-Math.min(3,plan.pressure);
    const labels={rest:'潮间小憩',normal:'海流归航',hard:'深海挑战',trial:'海潮试炼'};
    return {...legacy,title:{zh:labels[plan.difficulty],en:plan.difficulty==='rest'?'Gentle Current':'Ocean Expedition'},board:{...legacy.board,steps,kinds,
        inactiveCells:['r0c0','r0c6','r6c0','r6c6',...tides.flatMap(t=>t.cells),...corals.flatMap(c=>c.opens),...(bubble?[flip('r2c2')]:[])],
        obstacles,covers,clearCrates:!!obstacles.length||undefined,clearIce:!!covers.length||undefined,openingPieces:undefined,
        mechanic:{kind:'ocean-delivery',pearls,exits:paths.map(p=>p[p.length-1]),routes:paths.map((cells,i)=>({pearl:pearls[i].id,cells})),tides,
            ...(coral?{corals}:{}),...(bubble?{bubbles}:{})}}};
}
