import type { ActiveRun, LocalPlayProfile, PlayLevel } from './LocalPlaySession';
import { COLLECTION_AVATARS, REGIONAL_MATERIALS, REGIONAL_CRAFT_COINS, REGIONAL_RECIPE_UNITS, GROWTH_WORLDS, JOURNEY_STAMPS, JOURNEY_STAMP_STEPS, craftedForWorld, growthCosmetics, isCollectionAvatar } from './GrowthCatalog';
import type { CollectionAvatarId, GrowthWorld, RegionalMaterialId, GrowthCosmeticId } from './GrowthCatalog';
import { gardenMaterialClears, gardenMaterialsUnlocked, gardenMaterialDropsUnlocked } from './GardenMaterialAccess';
import { worldRouteNumber, worldContinueId, worldRouteFrontier } from '../levels/WorldRoutes';
import { regionalDrop, nextRegionalDrop } from './RegionalDrops';
import { materialBalance, avatarOwned } from './GardenWorkshop';
import type { MaterialId } from './GardenWorkshop';
import { STAMINA, syncStamina } from './Stamina';
import { FRUIT_WELCOME, claimFruitWelcome } from './OrchardEconomy';
import { grantReward } from './FeatureEconomy';

export interface MaterialCommission { id:string; day:string; garden:string; material:RegionalMaterialId; wins:number; claimed:boolean; }
export interface GrowthState { version:1; sequence:number; target?:CollectionAvatarId; rewardVersions:Record<string,1>; welcome:GrowthWorld[];
    commissions:MaterialCommission[]; commissionDay:string; milestones:string[]; cosmetics:GrowthCosmeticId[];
    coinStamina:{day:string;claims:number}; firstJourneyClaimed?:true; }
export interface GrowthRun { version:1|2; routeNumber?:number; day:string; material:RegionalMaterialId; regional:boolean; unlocked:boolean; commissions:string[]; }
export interface GrowthReward { material:RegionalMaterialId; amount:number; welcomeBadge?:1; }
const count=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
const day=(s:unknown):s is string=>typeof s==='string'&&(s===''||/^\d{4}-\d{2}-\d{2}$/.test(s));
const main=(id:string)=>/^(fruit|pet|ocean)\.(intro|advanced|master)\.[0-9]+$/.test(id);
const unique=(a:unknown):a is string[]=>Array.isArray(a)&&a.every(v=>typeof v==='string')&&new Set(a).size===a.length;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function ensureGrowth(p:LocalPlayProfile):GrowthState {
    return p.growth ||= {version:1,sequence:1,rewardVersions:{},welcome:p.orchardRewards?.introduced?['world.fruit']:[],commissions:[],commissionDay:'',milestones:[],cosmetics:[],coinStamina:{day:'',claims:0}};
}
function bump(g:GrowthState):void {if(!count(g.sequence+1))throw Error('收藏事务序号超出范围。');g.sequence++;}
function credit(p:LocalPlayProfile,id:MaterialId,n:number):void {
    const next=materialBalance(p,id)+n;if(!count(next))throw Error('物资数量超出有效范围。');p.materials ||= {fruitDew:0};p.materials[id]=next;
}
/** Calendar and assignment are deterministic; merely reading a UI never grants a reward. */
export function prepareGrowthDay(p:LocalPlayProfile,accessible:readonly string[],heldDays:readonly string[]=[]):void {
    const g=ensureGrowth(p),today=p.features.lastDay;if(!today)return;
    const held=new Set([...heldDays,...[p.activeRun,...Object.values(p.suspendedRuns||{})].filter(r=>r?.board.status==='ready').map(r=>r?.context.growthRun?.day)]);
    g.commissions=g.commissions.filter(c=>c.day===today||held.has(c.day)||c.wins>=2&&!c.claimed);
    if(today<g.commissionDay)return;g.commissionDay=today;
    const assigned=g.commissions.filter(c=>c.day===today),available=REGIONAL_MATERIALS.filter(m=>(accessible.includes(m.world)||accessible.includes(m.garden))&&gardenMaterialsUnlocked(p,m.world));
    const target=COLLECTION_AVATARS.find(a=>a.id===g.target)?.world;
    const offset=Number(today.replace(/-/g,''))%Math.max(1,available.length);
    const rotated=[...available.slice(offset),...available.slice(0,offset)];rotated.sort((a,b)=>Number(b.world===target)-Number(a.world===target));
    for(const m of rotated){if(assigned.length>=3)break;if(assigned.some(c=>c.garden===m.garden))continue;
        const c:MaterialCommission={id:today+'#'+m.garden,day:today,garden:m.garden,material:m.id,wins:0,claimed:false};g.commissions.push(c);assigned.push(c);}
    if(today>g.coinStamina.day){g.coinStamina.day=today;g.coinStamina.claims=0;}
}
export function prepareGrowthRun(p:LocalPlayProfile,level:PlayLevel):GrowthRun|undefined {
    if(level.side||!main(level.id))return;
    const g=ensureGrowth(p),number=worldRouteNumber(level.id,p);
    if(number===undefined)return;
    const m=regionalDrop(level.worldId as GrowthWorld,number);
    const regional=!!g.rewardVersions[level.id]||!p.levels[level.id]?.clears;
    if(regional)g.rewardVersions[level.id]=1;
    bump(g);
    return {version:2,routeNumber:number,day:p.features.lastDay,material:m.id,regional,unlocked:gardenMaterialDropsUnlocked(p,level.worldId),
        commissions:g.commissions.filter(c=>c.day===p.features.lastDay&&c.material===m.id&&!c.claimed&&c.wins<2).map(c=>c.id)};
}
/** Existing allowance receipts remain authoritative. Only the credited material identity changes. */
export function awardGrowthSettlement(p:LocalPlayProfile,run:ActiveRun):void {
    const r=run.context.growthRun,s=run.settlement;if(!r||!s||run.board.status!=='won')return;
    const g=ensureGrowth(p),m=REGIONAL_MATERIALS.find(m=>m.id===r.material)!;
    let changed=false;
    for(const id of r.commissions){const c=g.commissions.find(c=>c.id===id);if(c&&!c.claimed&&c.wins<2){c.wins++;changed=true;}}
    if(r.regional){
        const legacy:MaterialId=m.world==='world.fruit'?'fruitDew':m.world==='world.pet'?'forestEmblem':'tidalCrystal';
        const paid=m.world==='world.fruit'?s.fruitDew||0:m.world==='world.pet'?s.forestEmblem||0:s.tidalCrystal||0;
        const welcome=m.world==='world.fruit'&&s.fruitDewWelcome?FRUIT_WELCOME:0;
        const amount=r.unlocked?Math.max(0,paid-welcome):0;
        if(paid)credit(p,legacy,-paid);
        if(amount)credit(p,m.id,amount);
        s.growthReward={material:m.id,amount};
        if(gardenMaterialsUnlocked(p,m.world)&&!g.welcome.includes(m.world)){
            credit(p,craftedForWorld(m.world),1);g.welcome.push(m.world);s.growthReward.welcomeBadge=1;
        }
        changed ||= paid>0||!!s.growthReward.welcomeBadge;
    }
    if(changed)bump(g);
}
export function growthStatus(p:LocalPlayProfile,world:GrowthWorld,accessible:readonly string[]){
    prepareGrowthDay(p,accessible);const g=ensureGrowth(p),materials=REGIONAL_MATERIALS.filter(m=>m.world===world),crafted=craftedForWorld(world);
    const clears = gardenMaterialClears(p, world),number=worldRouteNumber(worldContinueId(world,p),p)??worldRouteFrontier(world,p);
    return {world,sequence:g.sequence,day:p.features.lastDay,clears,unlocked:gardenMaterialsUnlocked(p,world),target:g.target,firstJourney:firstJourneyStatus(p),
        route:{number,material:regionalDrop(world,number)},
        materials:materials.map(m=>({...m,balance:materialBalance(p,m.id),accessible:accessible.includes(m.world)||accessible.includes(m.garden),nextDrop:nextRegionalDrop(world,m.id,number)})),crafted,balance:materialBalance(p,crafted),
        avatars:COLLECTION_AVATARS.filter(a=>a.world===world).map(a=>({...a,owned:avatarOwned(p,a.id)})),
        commissions:g.commissions.filter(c=>c.day===p.features.lastDay||c.wins===2&&!c.claimed),
        milestones:JOURNEY_STAMP_STEPS.map((step, i) => ({ ...JOURNEY_STAMPS[world][i], step, ready:clears>=step, claimed:g.milestones.includes(world+':'+step) })),
        cosmetics:growthCosmetics.map(c=>({...c,owned:g.cosmetics.includes(c.id)})),coinStamina:{...g.coinStamina,price:[900,1200,1800][g.coinStamina.claims]||0,remaining:Math.max(0,3-g.coinStamina.claims)}};
}
export const FIRST_JOURNEY_DAYS = 7;
export function firstJourneyStatus(p:LocalPlayProfile) {
    const days=Math.min(FIRST_JOURNEY_DAYS,p.features.signIn.claimed),claimed=!!p.growth?.firstJourneyClaimed;
    return {days,target:FIRST_JOURNEY_DAYS,claimed,ready:days>=FIRST_JOURNEY_DAYS&&!claimed,
        ownsFrame:!!p.growth?.cosmetics.includes('frame.laurel')};
}
/** A cumulative, one-time gift; missed days and old claimed days remain valid. */
export function claimFirstJourney(p:LocalPlayProfile,expected:number):boolean {
    const g=ensureGrowth(p),status=firstJourneyStatus(p);
    if(g.sequence!==expected||!status.ready)return false;
    if(status.ownsFrame)grantReward(p,{hammer:1,shuffle:1});
    else g.cosmetics.push('frame.laurel');
    g.firstJourneyClaimed=true;bump(g);return true;
}
export function craftRegional(p:LocalPlayProfile,world:GrowthWorld,inputs:RegionalMaterialId[],quantity:number,expected:number):boolean {
    const g=ensureGrowth(p);if(expected!==g.sequence||!GROWTH_WORLDS.includes(world)||!gardenMaterialsUnlocked(p,world)||!count(quantity)||quantity<1||quantity>5
        ||!unique(inputs)||inputs.length<1||inputs.length>3||inputs.some(id=>!REGIONAL_MATERIALS.some(m=>m.id===id&&m.world===world)))return false;
    const unit=REGIONAL_RECIPE_UNITS[inputs.length],coins=REGIONAL_CRAFT_COINS*quantity;
    if(p.wallet.coins<coins||inputs.some(id=>materialBalance(p,id)<unit*quantity))return false;
    const out=craftedForWorld(world);if(!count(materialBalance(p,out)+quantity))throw Error('合成数量超出范围。');
    for(const id of inputs)credit(p,id,-unit*quantity);p.wallet.coins-=coins;credit(p,out,quantity);bump(g);return true;
}
export function redeemCollection(p:LocalPlayProfile,id:CollectionAvatarId,expected:number):boolean {
    const g=ensureGrowth(p),a=COLLECTION_AVATARS.find(a=>a.id===id);if(!a||g.sequence!==expected||avatarOwned(p,id)||!gardenMaterialsUnlocked(p,a.world)||materialBalance(p,craftedForWorld(a.world))<a.cost)return false;
    p.workshop ||= {version:1,sequence:1,ownedAvatars:[]};if(!count(p.workshop.sequence+1))throw Error('工坊序号超出范围。');
    credit(p,craftedForWorld(a.world),-a.cost);p.workshop.ownedAvatars.push(id);p.workshop.sequence++;if(g.target===id)delete g.target;bump(g);return true;
}
export function setCollectionTarget(p:LocalPlayProfile,id:CollectionAvatarId):boolean {
    if(!isCollectionAvatar(id)||avatarOwned(p,id))return false;const g=ensureGrowth(p);g.target=id;bump(g);return true;
}
export function buyGrowthCosmetic(p:LocalPlayProfile,id:GrowthCosmeticId,expected:number):boolean {
    const g=ensureGrowth(p),c=growthCosmetics.find(c=>c.id===id);if(!c||c.coins<=0||g.sequence!==expected||g.cosmetics.includes(id)||p.wallet.coins<c.coins)return false;
    p.wallet.coins-=c.coins;g.cosmetics.push(id);bump(g);return true;
}
export function claimCommission(p:LocalPlayProfile,id:string,expected:number):boolean {
    const g=ensureGrowth(p),c=g.commissions.find(c=>c.id===id);if(g.sequence!==expected||!c||c.claimed||c.wins<2)return false;
    credit(p,c.material,3);c.claimed=true;bump(g);return true;
}
export function claimGrowthMilestone(p:LocalPlayProfile,world:GrowthWorld,n:number,expected:number):boolean {
    const g=ensureGrowth(p),id=world+':'+n;
    if(g.sequence!==expected||!GROWTH_WORLDS.includes(world)||!JOURNEY_STAMP_STEPS.some(step=>step===n)||gardenMaterialClears(p,world)<n||g.milestones.includes(id))return false;
    if(n===30){const cosmetic=('background.'+(world==='world.pet'?'pet':world==='world.ocean'?'ocean':'fruit')) as GrowthCosmeticId;if(!g.cosmetics.includes(cosmetic))g.cosmetics.push(cosmetic);}
    g.milestones.push(id);bump(g);return true;
}
/** Keep the orchard panel's welcome claim separate from the stamp ledger. */
export function claimGrowthOrchardWelcome(p: LocalPlayProfile): boolean {
    const g = ensureGrowth(p);
    if (g.welcome.includes('world.fruit') || !gardenMaterialsUnlocked(p, 'world.fruit') || !claimFruitWelcome(p)) return false;
    credit(p, 'fruitDew', -FRUIT_WELCOME);
    credit(p, 'harvestBadge', 1);
    g.welcome.push('world.fruit');
    bump(g);
    return true;
}
export interface CoinLifeQuote { day:string; sequence:number; price:number; lives:number; }
export function buyCoinLife(p:LocalPlayProfile,quote:CoinLifeQuote,now:number):boolean {
    const g=ensureGrowth(p),s=syncStamina(p.stamina&&{...p.stamina},now),price=[900,1200,1800][g.coinStamina.claims];
    if(!quote||quote.day!==p.features.lastDay||quote.day!==g.coinStamina.day||quote.sequence!==g.sequence||quote.price!==price||quote.lives!==s.lives
        ||s.lives>=STAMINA.maximum||!price||p.wallet.coins<price)return false;
    p.wallet.coins-=price;s.lives++;if(s.lives===STAMINA.maximum)s.recoveryAt=s.lastAt;p.stamina=s;g.coinStamina.claims++;bump(g);return true;
}
export function validGrowth(p:LocalPlayProfile):boolean {
    const g=p.growth;if(g===undefined)return true;
    return !!g&&g.version===1&&count(g.sequence)&&g.sequence>0&&(g.target===undefined||isCollectionAvatar(g.target))&&object(g.rewardVersions)
        &&Object.entries(g.rewardVersions).every(([id,v])=>main(id)&&v===1)&&unique(g.welcome)&&g.welcome.every(id=>GROWTH_WORLDS.includes(id as GrowthWorld))
        &&unique(g.cosmetics)&&g.cosmetics.every(id=>growthCosmetics.some(c=>c.id===id))&&unique(g.milestones)&&g.milestones.every(id=>GROWTH_WORLDS.some(world=>JOURNEY_STAMP_STEPS.some(step=>id===world+':'+step)))
        &&(g.firstJourneyClaimed===undefined||g.firstJourneyClaimed===true)
        &&day(g.commissionDay)&&!!g.coinStamina&&day(g.coinStamina.day)&&count(g.coinStamina.claims)&&g.coinStamina.claims<=3
        &&Array.isArray(g.commissions)&&new Set(g.commissions.map(c=>c?.id)).size===g.commissions.length&&g.commissions.every(c=>!!c&&day(c.day)&&c.day!==''
            &&c.id===c.day+'#'+c.garden&&REGIONAL_MATERIALS.some(m=>m.id===c.material&&m.garden===c.garden)&&count(c.wins)&&c.wins<=2&&typeof c.claimed==='boolean'&&(!c.claimed||c.wins===2));
}
export function validGrowthRun(p:LocalPlayProfile,run:ActiveRun):boolean {
    const r=run.context.growthRun;if(r===undefined)return run.settlement?.growthReward===undefined;
    const m=REGIONAL_MATERIALS.find(m=>m.id===r.material);if(!p.growth||!m||m.world!==run.context.worldId||!main(run.context.levelId)||run.context.side
        ||![1,2].includes(r.version)||r.version===1&&m.garden!==run.context.chapterId
        ||r.version===2&&(!Number.isSafeInteger(r.routeNumber)||r.routeNumber!<1||worldRouteNumber(run.context.levelId,p)!==r.routeNumber||regionalDrop(m.world,r.routeNumber!).id!==m.id)
        ||!day(r.day)||r.day===''||typeof r.regional!=='boolean'||typeof r.unlocked!=='boolean'||!unique(r.commissions)||r.commissions.some(id=>!id.startsWith(r.day+'#'+m.garden))
        ||r.regional&&!p.growth.rewardVersions[run.context.levelId])return false;
    const reward=run.settlement?.growthReward;if(!run.settlement||run.board.status!=='won'||!r.regional)return reward===undefined;
    const s=run.settlement,paid=m.world==='world.fruit'?s.fruitDew||0:m.world==='world.pet'?s.forestEmblem||0:s.tidalCrystal||0;
    const expected=r.unlocked?Math.max(0,paid-(m.world==='world.fruit'&&s.fruitDewWelcome?FRUIT_WELCOME:0)):0;
    return !!reward&&reward.material===m.id&&reward.amount===expected&&(reward.welcomeBadge===undefined||reward.welcomeBadge===1&&p.growth.welcome.includes(m.world));
}
