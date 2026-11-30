import { SeededRandom } from '../../../shared/random/SeededRandom';
import { campaignRhythm, challengeDifficulty } from '../CampaignRhythm';
import type { CampaignDifficulty } from '../CampaignRhythm';
export type OceanFeature = 'reef'|'shell'|'tide'|'bubble'|'coral';
export interface OceanStagePlan {
    difficulty: Exclude<CampaignDifficulty,'teaching'>; route:'short'|'bend'|'long'|'dual';
    symmetry:number; mechanics:OceanFeature[]; pressure:number;
}
export const OCEAN_FEATURES:readonly OceanFeature[]=['reef','shell','tide','bubble','coral'];
/** Same ten-stage difficulty schedule as fruit/forest; ocean owns routes, load and move budgets. */
export function planOceanStage(ordinal:number,seed:number,recent:readonly OceanStagePlan[]=[]):OceanStagePlan {
    const random=new SeededRandom((seed^Math.imul(ordinal,7919)^0x0CE7)>>>0);
    let difficulty=campaignRhythm(Math.floor((ordinal-1)/10))[(ordinal-1)%10] as OceanStagePlan['difficulty'];
    if(ordinal<21&&(difficulty==='hard'||difficulty==='trial'))difficulty='normal';
    const last=recent[recent.length-1],high=(d?:string)=>d==='hard'||d==='trial';
    if(last?.difficulty==='trial')difficulty='rest';else if(high(last?.difficulty)&&high(difficulty))difficulty='normal';
    else if(last?.difficulty==='rest'&&difficulty==='rest')difficulty='normal';
    const count=difficulty==='rest'?1:ordinal<21?1:high(difficulty)?ordinal>=81&&difficulty==='trial'?4:3:2;
    const candidates:OceanFeature[][]=[];
    const choose=(start:number,picked:OceanFeature[])=>{
        if(picked.length===count){if(!(picked.includes('bubble')&&picked.includes('coral')))candidates.push(picked);return;}
        for(let i=start;i<OCEAN_FEATURES.length;i++)choose(i+1,[...picked,OCEAN_FEATURES[i]]);
    };choose(0,[]);
    // Relief uses a short, readable route; precise-feeding and upward-lift lessons remain in normal stages.
    const pool=difficulty==='rest'?candidates.filter(c=>!c.includes('coral')&&!c.includes('bubble')):candidates;
    const ranked=pool.map(mechanics=>{
        const age=mechanics.reduce((sum,m)=>sum+Math.min(12,recent.length-(recent.map(p=>p.mechanics.includes(m)).lastIndexOf(true))),0)/mechanics.length;
        return {mechanics,score:age*5-recent.filter(p=>p.mechanics.join()===mechanics.join()).length*8-Number(last?.mechanics.join()===mechanics.join())*18+random.next()};
    }).sort((a,b)=>b.score-a.score);
    const mechanics=ranked[0].mechanics;
    const routes:OceanStagePlan['route'][]=difficulty==='rest'?['short']:mechanics.includes('bubble')?['long']
        :mechanics.includes('coral')?high(difficulty)&&ordinal>=31?['bend','dual']:['bend']
        :difficulty==='trial'?['long','dual']:difficulty==='hard'?['bend','long','dual']:['bend','long'];
    const shapes=routes.flatMap(route=>[0,1,2,3].map(symmetry=>({route,symmetry})));random.shuffle(shapes);
    const shape=shapes.find(s=>!recent.slice(-3).some(p=>p.route===s.route&&p.symmetry===s.symmetry))||shapes[0];
    return {difficulty,...shape,mechanics,pressure:Math.min(8,Math.floor((ordinal-1)/20))};
}
export function validOceanStagePlan(p:OceanStagePlan|undefined):boolean {
    return !!p&&['rest','normal','hard','trial'].includes(p.difficulty)&&['short','bend','long','dual'].includes(p.route)
        &&Number.isInteger(p.symmetry)&&p.symmetry>=0&&p.symmetry<4&&Number.isInteger(p.pressure)&&p.pressure>=0&&p.pressure<=8
        &&Array.isArray(p.mechanics)&&p.mechanics.length>=1&&p.mechanics.length<=4&&new Set(p.mechanics).size===p.mechanics.length
        &&p.mechanics.every(m=>OCEAN_FEATURES.includes(m))&&!(p.mechanics.includes('coral')&&p.mechanics.includes('bubble'))
        &&(!p.mechanics.includes('bubble')||p.route==='long')&&(!p.mechanics.includes('coral')||['bend','dual'].includes(p.route));
}

export function planOceanStageV9(ordinal:number,seed:number,recent:readonly OceanStagePlan[]=[],stage=ordinal):OceanStagePlan {
    const plan=planOceanStage(ordinal,seed,recent), difficulty=challengeDifficulty(stage);
    const random=new SeededRandom((seed^Math.imul(stage,7919)^0x0CE9)>>>0);
    const count=difficulty==='normal'?2:ordinal>=81&&difficulty==='trial'?4:3;
    const pool:OceanFeature[][]=[];
    const choose=(from:number,items:OceanFeature[])=>{
        if(items.length===count){if(!(items.includes('bubble')&&items.includes('coral')))pool.push(items);return;}
        for(let i=from;i<OCEAN_FEATURES.length;i++)choose(i+1,[...items,OCEAN_FEATURES[i]]);
    };choose(0,[]);
    const mechanics=pool.map(items=>({items,rank:recent.filter(p=>p.mechanics.join()===items.join()).length*4
        +Number(recent[recent.length-1]?.mechanics.join()===items.join())*12+random.next()})).sort((a,b)=>a.rank-b.rank)[0].items;
    const routes:OceanStagePlan['route'][]=mechanics.includes('bubble')?['long']:mechanics.includes('coral')
        ?difficulty==='normal'?['bend']:['bend','dual']:difficulty==='trial'?['long','dual']:['bend','long','dual'];
    return {...plan,difficulty,mechanics,route:routes[random.index(routes.length)]};
}
