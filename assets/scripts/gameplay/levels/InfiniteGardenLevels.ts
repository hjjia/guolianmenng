import type { LocalLevel } from './LocalLevelCatalog';
import { cellId, PieceKind } from '../model/BoardState';
import { gardenDistrict, gardenWorld, gardenLevelId, TIERS } from './WorldCatalog';

export type GardenRhythm = 'rest' | 'normal' | 'challenge';
export interface GardenChallenge { rating:number; rhythm:GardenRhythm; style:'collect'|'bridge'|'islands'|'current'; }
const bases:Record<string,number> = {
    'chapter.fruit.intro':0, 'chapter.fruit.advanced':1, 'chapter.fruit.master':2,
    'chapter.pet.intro':1, 'chapter.pet.advanced':2, 'chapter.pet.master':3,
    'chapter.ocean.intro':2, 'chapter.ocean.advanced':3, 'chapter.ocean.master':4,
};
/** Slow, capped growth; every ten levels begin with relief and end with a trial. */
export function gardenChallenge(gardenId:string,stage:number):GardenChallenge {
    const phase=(stage-1)%10, rhythm:GardenRhythm=phase===0||phase===5?'rest':phase===9?'challenge':'normal';
    const rating=Math.min(5,bases[gardenId]+Math.min(2,Math.floor((stage-1)/20)*.25));
    const styles:GardenChallenge['style'][]=gardenId.includes('ocean')?['current','islands','bridge']:gardenId.includes('pet')?['bridge','islands','collect']:['collect','bridge','islands'];
    return {rating,rhythm,style:rhythm==='rest'?'collect':styles[Math.floor((stage-1)/2)%styles.length]};
}
/** v1 recipes are deterministic and immutable: stage numbers never depend on the map's recycled slots. */
export function generateLegacyGardenLevel(gardenId:string,stage:number):LocalLevel {
    const district=gardenDistrict(gardenId),world=gardenWorld(district.worldId),id=gardenLevelId(gardenId,stage);
    const challenge=gardenChallenge(gardenId,stage),rating=challenge.rating;
    const relief=challenge.rhythm==='rest',trial=challenge.rhythm==='challenge';
    const rows=6+(stage%4===0?1:0),cols=6+(stage%6===0?1:0),middle=Math.floor(cols/2);
    const inactive:string[]=[],bridge:string[]=[];
    const variant=(stage+TIERS.indexOf(district.tier)*3+(world.themeId==='pet'?2:world.themeId==='ocean'?4:0))%6;
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
        const gap=variant===0?col===middle:variant===1?row===2&&col>0&&col<cols-1
            :variant===2?(row===2||row===3)&&(col===2||col===3)
            :variant===3?col===middle&&row>0&&row<rows-1
            :variant===4?(col===0||col===cols-1)&&(row===0||row===rows-1)
            :row===Math.floor(rows/2)&&col>0&&col<cols-1;
        if(gap)inactive.push(cellId(row,col));
    }
    // Permanent corners vary the outline; every other pattern offers a real staged bridge.
    if(variant!==4)bridge.push(...inactive.filter((_,i)=>i%2===0));
    else {inactive.push(cellId(2,2),cellId(3,2));bridge.push(cellId(2,2),cellId(3,2));}
    const all:PieceKind[]=['red','yellow','pink','green','purple','orange'];
    const kinds=all.slice(0,Math.min(6,4+Math.floor(rating)));
    const count=Math.round(12+rating*3+(trial?3:0)-(relief?2:0));
    const targetKinds:PieceKind[]=challenge.style==='collect'?['red','pink']:challenge.style==='current'?['yellow','green']:['red','yellow'];
    const steps=Math.round(23-rating+(relief?3:0)-(trial?1:0));
    const bridgeRequired=challenge.style!=='collect';
    return {id,worldId:world.id,chapterId:gardenId,defaultThemeId:world.themeId,tier:district.tier,stage,order:stage,
        title:{zh:`${district.name.zh} · ${relief?'轻风小憩':trial?'园心试炼':challenge.style==='collect'?'缤纷采集':challenge.style==='bridge'?'蓄能开径':challenge.style==='islands'?'双岸连线':'潮径回环'}`,
            en:`${district.name.en} · ${relief?'Gentle Breeze':trial?'Garden Trial':challenge.style==='collect'?'Harvest':challenge.style==='bridge'?'Growing Paths':challenge.style==='islands'?'Twin Shores':'Tidal Loop'}`},
        prerequisiteLevelId:stage>1?gardenLevelId(gardenId,stage-1):undefined,
        seed:(20261110+Math.imul(stage,137)+district.seedOffset+(world.themeId==='pet'?100003:world.themeId==='ocean'?200006:0))>>>0,
        rewards:{firstClearCoins:Math.min(320,120+Math.floor(rating)*40+(trial?40:0)),replayCoins:20,firstClearExperience:30+Math.floor(rating)*15},
        starScores:[1200+Math.floor(rating*400),2400+Math.floor(rating*650)],
        board:{id,rulesVersion:'local-v2',rows,cols,steps,kinds,inactiveCells:inactive,bridgeCells:bridge,bridgeThreshold:12+Math.floor(rating)*2,
            energyMode:'connection-bands',bridgeChargeThreshold:Math.round(5+rating+(challenge.style==='bridge'?1:0)),requireBridge:bridgeRequired,
            objectives:targetKinds.map((kind,index)=>({kind,count:count+(index===1&&challenge.style==='collect'?3:0)}))},
    };
}

/** Tighter move budgets and varied boards apply to new attempts; saved recipes stay immutable. */
export function balanceGardenLevel(level:LocalLevel):LocalLevel {
    const {stage,chapterId}=level,challenge=gardenChallenge(chapterId,stage),rating=challenge.rating;
    const opening=chapterId==='chapter.fruit.intro'&&stage<=6;
    if(opening){
        const steps=[8,11,11,12,11,11][stage-1];
        const goals=stage===1?[{kind:'red' as const,count:15}]
            :[{kind:'red' as const,count:16+stage},{kind:'pink' as const,count:16+stage}];
        return {...level,board:{...level.board,steps,objectives:goals}};
    }
    const relief=challenge.rhythm==='rest',trial=challenge.rhythm==='challenge';
    const rows=rating>=2&&!relief?8:7,cols=7,middle=3;
    const inactive:string[]=[],bridge:string[]=[];
    const variant=(stage+TIERS.indexOf(level.tier)*3+(level.defaultThemeId==='pet'?2:level.defaultThemeId==='ocean'?4:0))%6;
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
        const gap=variant===0?col===middle
            :variant===1?row===3&&col>0&&col<cols-1
            :variant===2?(row===2||row===4)&&(col===2||col===4)
            :variant===3?col===middle&&row>0&&row<rows-1
            :variant===4?(col===0||col===cols-1)&&(row===0||row===rows-1)
            :(row===2||row===rows-3)&&col>1&&col<cols-2;
        if(gap)inactive.push(cellId(row,col));
    }
    if(variant!==4)bridge.push(...inactive.filter((_,i)=>i%2===0));
    else {inactive.push(cellId(2,2),cellId(4,4));bridge.push(cellId(2,2),cellId(4,4));}
    const kinds:PieceKind[]=['red','yellow','pink','green','purple',...(rating>=1?['orange' as const]:[])];
    const count=Math.round(20+rating+(trial&&rating<1?4:0)-(relief?4:0));
    const targets:PieceKind[]=challenge.style==='current'?['yellow','green']:['red','pink'];
    if(trial)targets.push(challenge.style==='current'?'purple':'yellow');
    return {...level,board:{...level.board,rows,cols,kinds,inactiveCells:inactive,bridgeCells:bridge,
        steps:Math.round(13+rating*.75+(relief?2:0)-(trial?1:0)),
        objectives:targets.map((kind,index)=>({kind,count:index===2?Math.round(count*.45):count}))}};
}

export function generateGardenLevel(gardenId:string,stage:number):LocalLevel {
    return balanceGardenLevel(generateLegacyGardenLevel(gardenId,stage));
}
