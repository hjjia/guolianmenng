import type { ActiveRun, LocalPlayProfile, PlayLevel } from './LocalPlaySession';
import { materialScoreReward } from './MaterialScoreReward';
import { gardenMaterialDropsUnlocked } from './GardenMaterialAccess';

export interface OceanReward { version: 1; scores: [number,number]; paid: number; }
export interface OceanRewards { version: 1; levels: Record<string,OceanReward>; }
const main = (id: string) => /^ocean\.(intro|advanced|master)\.[0-9]+$/.test(id);
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const valid = (r: OceanReward) => !!r && r.version === 1 && Array.isArray(r.scores) && r.scores.length === 2
    && r.scores.every(count) && r.scores[0] <= r.scores[1] && [0,1,2].includes(r.paid);
const entitlement = (r: OceanReward, score: number) => materialScoreReward(r.scores,[1,1,2],score);

/** Same per-level allowance as current forest rewards: win 1, highest star tier 2, replay pays only the difference. */
export function prepareOceanReward(p: LocalPlayProfile, level: PlayLevel, scores: [number,number]): OceanReward | undefined {
    if (level.worldId !== 'world.ocean' || level.side || level.experience || !main(level.id) || !gardenMaterialDropsUnlocked(p, level.worldId)) return;
    p.oceanRewards ||= { version:1, levels:{} };
    p.oceanRewards.levels[level.id] ||= { version:1, scores:[...scores], paid:p.levels[level.id]?.clears?2:0 };
    const r=p.oceanRewards.levels[level.id];return {...r,scores:[...r.scores]};
}
export function awardOceanReward(p: LocalPlayProfile, run: ActiveRun): number {
    const r=run.context.oceanReward;if (!r || run.board.status !== 'won') return 0;
    const entry=p.oceanRewards!.levels[run.context.levelId],earned=entitlement(r,run.board.score),amount=Math.max(0,earned-r.paid);
    const balance=(p.materials?.tidalCrystal||0)+amount;if(!count(balance))throw Error('潮晶数量超出有效范围。');
    p.materials ||= {fruitDew:0};p.materials.tidalCrystal=balance;entry.paid=Math.max(entry.paid,earned);return amount;
}
export function validOceanEconomy(p: LocalPlayProfile): boolean {
    if([p.materials?.tidalCrystal,p.materials?.tideBadge].some(n=>n!==undefined&&!count(n)))return false;
    const s=p.oceanRewards;return s===undefined||!!s&&s.version===1&&!!s.levels&&typeof s.levels==='object'&&!Array.isArray(s.levels)
        &&Object.entries(s.levels).every(([id,r])=>main(id)&&valid(r));
}
export function validOceanRun(p: LocalPlayProfile, run: ActiveRun): boolean {
    const r=run.context.oceanReward;if(r===undefined)return !run.settlement?.tidalCrystal;
    const entry=p.oceanRewards?.levels[run.context.levelId];
    if(run.context.worldId!=='world.ocean'||run.context.side||!valid(r)||!entry||JSON.stringify(entry.scores)!==JSON.stringify(r.scores)
        ||JSON.stringify(run.context.starScores)!==JSON.stringify(r.scores)||entry.paid<r.paid)return false;
    if(run.board.status==='ready')return entry.paid===r.paid;
    if(!run.settlement)return run.board.status==='lost';
    const won=run.board.status==='won',amount=won?Math.max(0,entitlement(r,run.board.score)-r.paid):0;
    return (run.settlement.tidalCrystal||0)===amount&&(!won||entry.paid>=entitlement(r,run.board.score));
}
