import { historicalOtherGardens, prepareOtherGardenSample, otherGardenRecipe } from './OtherGardenCampaign';
import { forestLevel } from './forest/ForestCampaign';
import { oceanLevel } from './ocean/OceanCampaign';
import { PlayLevel, PlayLevelSource, LocalPlayProfile } from '../application/LocalPlaySession';
import { BoardState, cellId, PieceKind } from '../model/BoardState';
import { validateSnapshot } from '../LevelSession';
import { GardenTier, GardenWorld, GARDEN_WORLDS, GARDEN_PLAYTEST, GARDEN_PLAYTEST_SAVE_KEY, BROOK_PREVIEW_SAVE_KEY, ATLAS_PREVIEW_SAVE_KEY, gardenDistrict, TIERS, parseGardenLevelId, gardenLevelId, gardenFrontier, earnedGardenAccess, earnedWorldAccess } from './WorldCatalog';

import { balanceGardenLevel, generateGardenLevel, generateLegacyGardenLevel } from './InfiniteGardenLevels';
import { isOrchardChallengeId } from '../application/OrchardEconomy';
import { formalFruitRecipe, fruitRef, knowsFruit } from './fruit/FruitCampaign';
import { BROOK_CHAPTER } from './fruit/BrookCampaign';
import { worldRouteFrontier, worldRouteGarden, worldRouteLevelId, worldRouteNumber, prepareWorldRoutes, isWorldRouteLevel } from './WorldRoutes';
import { migrateIntroWorldRoutes } from '../application/IntroWorldRouteMigration';
import { migrateCurrentWorldRoutes, restoredForestRescueLevel } from '../application/ForestRescueMigration';
import { worldRoutePreviewRecipe, migrateWorldRoutePreview } from './WorldRoutePreview';
import type { FruitLevelInfo } from './fruit/FruitCampaign';
import { formalGardenLevelRecipe, prepareGardenLevelRecipe, gardenLevelRecipe } from './GardenLevelRecipes';
import { forestRescuePreviewLevel, legacyForestRescuePreviewLevel, migrateForestRescuePreview, FOREST_RESCUE_PREVIEW_SAVE_KEY } from './forest/ForestRescuePreview';

export interface LocalLevel extends PlayLevel { order: number; tier: GardenTier; stage: number; title: { zh: string; en: string }; fruit?: FruitLevelInfo; }

const middle = Array.from({ length: 6 }, (_, row) => cellId(row, 3));
const shapes = [
    { holes: middle, bridge: ['r1c3', 'r2c3', 'r3c3'], title: ['露芽小径', 'First Sprouts'] },
    { holes: middle, bridge: ['r2c3', 'r3c3', 'r4c3'], title: ['双岛相逢', 'Island Reunion'] },
    { holes: ['r2c2', 'r2c3', 'r3c2', 'r3c3'], bridge: ['r2c2', 'r3c2'], title: ['花环回廊', 'Garden Loop'] },
    { holes: ['r0c0', 'r5c5', 'r1c3', 'r2c3', 'r3c3'], bridge: ['r1c3', 'r2c3', 'r3c3'], title: ['溪畔石桥', 'Brookside Bridge'] },
    { holes: ['r0c0', 'r0c5', 'r5c0', 'r5c5', 'r2c2', 'r3c3'], bridge: ['r2c2', 'r3c3'], title: ['叶影庭院', 'Leaflight Court'] },
    { holes: middle, bridge: ['r1c3', 'r2c3', 'r3c3', 'r4c3'], title: ['果园初试', 'Orchard Trial'] },
];

/** Original six-stage opening; retain its geometry, IDs and reward values for existing saves. */
const originalIntro: LocalLevel[] = shapes.map((shape, index) => {
    const id = `fruit.intro.${String(index + 1).padStart(3, '0')}`;
    const kinds: PieceKind[] = index === 0 ? ['red', 'yellow', 'pink']
        : index < 3 ? ['red', 'yellow', 'pink', 'green'] : ['red', 'yellow', 'pink', 'green', 'purple'];
    return { id, order: index + 1, tier: 'intro', stage: index+1, title: { zh: shape.title[0], en: shape.title[1] },
        worldId: 'world.fruit', chapterId: 'chapter.fruit.intro',
        prerequisiteLevelId: index > 0 ? `fruit.intro.${String(index).padStart(3, '0')}` : undefined,
        defaultThemeId: 'fruit', seed: 20261105 + index * 137,
        rewards: { firstClearCoins: 100 + index * 20, replayCoins: 20, firstClearExperience: 30 },
        starScores: [index === 0 ? 600 : 900 + index * 50, index === 0 ? 1000 : 1400 + index * 100],
        board: { id, rulesVersion: 'local-v2', energyMode: 'connection-bands', bridgeChargeThreshold: 6, requireBridge: true, rows: 6, cols: 6, steps: index === 0 ? 16 : 20,
            kinds, inactiveCells: [...shape.holes], bridgeCells: [...shape.bridge], bridgeThreshold: index < 2 ? 6 : 8,
            objectives: index === 0 ? [{ kind: 'red', count: 12 }]
                : [{ kind: 'red', count: 10 + index }, { kind: 'pink', count: 10 + index }] },
    };
});


const stageNames = {
    fruit: {advanced:['花溪双岸','风铃果径','缠枝回廊','林间长桥','繁花环岛','花林试炼'],master:['古根迷径','叶脉双环','晨露断桥','金叶庭阶','灵树之环','古树试炼']},
    pet: {intro:['苔径初遇','溪边足迹','蘑菇回廊','木桥来信','树影庭院','林地初试'],advanced:['松果小径','树屋双桥','铃兰回廊','林溪聚落','花藤栈道','伙伴试炼'],master:['月光小径','萤火双岛','银叶回廊','月溪石桥','夜花庭院','月林试炼']},
    ocean: {intro:['贝壳浅滩','潮间双岛','海星回廊','珊瑚石桥','珍珠庭院','浅湾初试'],advanced:['珊瑚小径','碧波双环','粉礁回廊','水晶栈桥','珍珠花园','珊瑚试炼'],master:['星潮小径','流光双岛','蓝晶回廊','星河长桥','深蓝庭院','星潮试炼']},
};

/** Three actual gardens × three progressing districts × six authored-layout stages. No empty tier menus. */
export function buildLocalLevels(worlds:GardenWorld[]):LocalLevel[]{ return worlds.flatMap((world,worldIndex)=>world.districts.flatMap((district,districtIndex)=>
    district.levelIds.map((id,index)=>{
        const tierIndex=TIERS.indexOf(district.tier);
        if(world.themeId==='fruit'&&district.id==='chapter.fruit.intro')return originalIntro[index];
        const previous=index?district.levelIds[index-1]:undefined;
        const layout=shapes[(index+worldIndex+tierIndex)%shapes.length];
        const kinds:PieceKind[]=tierIndex===0&&index===0?['red','yellow','pink']
            :tierIndex===0?['red','yellow','pink','green']:tierIndex===1?['red','yellow','pink','green','purple']:['red','yellow','orange','pink','green','purple'];
        const required=tierIndex===0?11+index: tierIndex===1?15+index:19+index;
        const titles=(district.id===`chapter.${world.themeId}.${district.tier}`?stageNames[world.themeId]:{}) as Partial<Record<GardenTier,string[]>>;
        const english=['Meadow Crossing','Twin Islands','Winding Grove','Brookside Bridge','Hidden Court','Garden Trial'][index];
        return {id,worldId:world.id,chapterId:district.id,order:world.districts.slice(0,districtIndex).reduce((n,item)=>n+item.levelIds.length,0)+index+1,tier:district.tier,stage:index+1,
            title:district.stageTitles?.[index]||{zh:titles[district.tier]?.[index]||`${district.name.zh} ${index+1}`,en:titles[district.tier]?english:`${district.name.en} ${index+1}`},prerequisiteLevelId:previous,
            defaultThemeId:world.themeId,seed:20261106+worldIndex*100003+district.seedOffset+index*137,
            rewards:{firstClearCoins:120+tierIndex*60+index*20,replayCoins:20,firstClearExperience:30+tierIndex*15},
            starScores:[1200+tierIndex*600+index*100,2300+tierIndex*900+index*150],
            board:{id,rulesVersion:'local-v2',energyMode:'connection-bands',bridgeChargeThreshold:6+tierIndex*2,requireBridge:true,rows:6,cols:6,steps:tierIndex===0?20:tierIndex===1?21:22,kinds,
                inactiveCells:[...layout.holes],bridgeCells:[...layout.bridge],bridgeThreshold:tierIndex===0?10: tierIndex===1?16:22,
                objectives:[{kind:'red',count:required},{kind:'pink',count:required}]},
        } as LocalLevel;
    })
)); }
export const LOCAL_LEVELS:LocalLevel[]=buildLocalLevels(GARDEN_WORLDS);

/** Finite authored archive is retained for legacy snapshots; runtime resolves stages on demand. */
export function localLevel(id:string, profile?: LocalPlayProfile):LocalLevel|undefined {
    if (isOrchardChallengeId(id)) return orchardChallengeLevel(id, profile);
    const level = baseLocalLevel(id);
    if (!level) return;
    const result = formalGardenLevelRecipe(level, profile), number = worldRouteNumber(id, profile);
    return number === undefined ? result : { ...result, order: number,
        prerequisiteLevelId: number > 1 ? worldRouteLevelId(level.chapterId, number - 1, profile) : undefined };
}
/** Resolve the classic fruit campaign when restoring an attempt created before irrigation. */
export function classicFruitLevel(id: string, profile?: LocalPlayProfile): LocalLevel | undefined {
    const level = baseLocalLevel(id);
    return level?.worldId === 'world.fruit' ? formalFruitRecipe(level, fruitRef(level, profile)) : undefined;
}
/** Compact development fixtures retain the previously shipped samples, isolated from the campaign. */
export function sampleLevel(id: string, profile?: LocalPlayProfile): LocalLevel | undefined {
    if (isOrchardChallengeId(id)) return orchardChallengeLevel(id, profile);
    const level = baseLocalLevel(id); if (!level) return;
    const forestRef = profile?.otherGardens?.recipes[id];
    if (forestRef?.candidate) return otherGardenRecipe(level, profile);
    if (level.worldId === 'world.pet' && forestRef?.treasureClaimed) return forestLevel(level, forestRef);
    const ref = profile?.fruitCampaign?.recipes[id];
    if (ref && ref.version >= 5) return formalFruitRecipe(level, ref);
    if (level.chapterId === 'chapter.fruit.intro' && level.stage >= 11 && level.stage <= 14) {
        if (level.stage <= 12) return formalFruitRecipe(level, { version: 1, ordinal: 170, learned: 127, lesson: level.stage === 11 ? 'ice' : 'double-ice' });
        for (let offset = 0; offset < 200; offset++) {
            const candidate = formalFruitRecipe({ ...level, seed: level.seed + offset }, { version: 1, ordinal: 170, learned: 127 });
            if (candidate.fruit?.family === (level.stage === 13 ? 'ice-plant' : 'crate-bridge')) return candidate;
        }
    }
    return gardenLevelRecipe(level);
}
function orchardChallengeLevel(id: string, profile?: LocalPlayProfile): LocalLevel | undefined {
    const c = profile?.orchardRewards?.challenges[id]; if (!c) return;
    const base = baseLocalLevel('fruit.intro.001')!;
    const learned = c.recipe.learned;
    const choices = (['crate', 'bridge', 'plant', 'dual', 'ice', 'double-ice'] as const).filter(name => knowsFruit(learned, name));
    const lesson = c.mode === 'harvest' ? (knowsFruit(learned, 'dual') && Number(c.key) > 1 && c.seed % 2 ? 'dual' : 'plant')
        : choices.length ? choices[c.seed % choices.length] : undefined;
    // Published layouts stay immutable. New dailies practise knowledge frozen at entry;
    // they never teach a rule or borrow later main-route learning on reload.
    const recipe = c.layout === 3 ? { ...c.recipe, ...(lesson ? { practice: lesson } : {}), lesson: undefined }
        : { ...c.recipe, lesson };
    const authored = formalFruitRecipe({ ...base, id, seed: c.seed, stage: c.layout === 2 || c.layout === 3 ? c.seed % 10000 + 1 : 1 }, recipe);
    return { ...authored, stage: 1, order: 1, title: { zh: c.mode === 'harvest' ? '果园丰收' : '每日果园委托', en: c.mode === 'harvest' ? 'Orchard Harvest' : 'Daily Orchard' },
        side: { mode: c.mode, key: c.key, reward: c.reward },
        ...(c.layout === 3 ? { fixedOpening: true } : {}),
        ...(c.scoreReward ? { starScores: c.scoreReward.scores } : {}),
        rewards: { firstClearCoins: 0, replayCoins: 0, firstClearExperience: 0 }, prerequisiteLevelId: undefined,
        board: { ...authored.board, steps: c.mode === 'harvest' ? 22 : 17,
            objectives: [{ kind: 'red', count: c.mode === 'harvest' ? 24 : 20 }] } };
}
/** The pre-assistance recipes are also the immutable restoration baseline. */
function baseLocalLevel(id: string): LocalLevel | undefined {
    const parsed=parseGardenLevelId(id);if(!parsed)return;
    if(parsed.gardenId==='chapter.fruit.intro'&&parsed.stage<=6)return balanceGardenLevel(originalIntro[parsed.stage-1]);
    return generateGardenLevel(parsed.gardenId,parsed.stage);
}
export const LOCAL_CAMPAIGN:PlayLevelSource={stamina:true,opening:LOCAL_LEVELS.filter(level=>isWorldRouteLevel(level.id)).map(level=>localLevel(level.id)!),resolve:localLevel,
    migrateProfile:migrateCurrentWorldRoutes,
    prepare:(profile,level)=>{prepareWorldRoutes(profile);prepareGardenLevelRecipe(profile,level);},
    hasLevel:id=>!!parseGardenLevelId(id),
    legacy:(id,snapshot,profile)=>legacyLocalLevel(id,snapshot,profile),
    gardenAccess:(id,profile)=>!!gardenDistrict(id)&&gardenDistrict(id).tier==='intro'&&earnedGardenAccess(gardenDistrict(id),profile),
    destinations:profile=>GARDEN_WORLDS.flatMap(world=>earnedWorldAccess(world,profile) ? [world.id,worldRouteGarden(world.id)] : [])};
export const PLAYTEST_CAMPAIGN: PlayLevelSource = { ...LOCAL_CAMPAIGN, opening: LOCAL_LEVELS.map(level => sampleLevel(level.id)!),
    migrateProfile:undefined,resolve: sampleLevel, prepare: prepareOtherGardenSample, saveKey: GARDEN_PLAYTEST_SAVE_KEY, playtest: true };
export const FOREST_RESCUE_PREVIEW_CAMPAIGN: PlayLevelSource = {
    opening: [1, 2, 3].map(stage => forestRescuePreviewLevel('pet.intro.00' + stage)!),
    resolve: forestRescuePreviewLevel, hasLevel: id => !!forestRescuePreviewLevel(id),
    migrateProfile: migrateForestRescuePreview, legacy: legacyForestRescuePreviewLevel,
    saveKey: FOREST_RESCUE_PREVIEW_SAVE_KEY, playtest: true, stamina: false,
};
export const CHALLENGE_PREVIEW_CAMPAIGN: PlayLevelSource = { ...LOCAL_CAMPAIGN, saveKey: GARDEN_PLAYTEST_SAVE_KEY, playtest: true, progression: true, stamina: false };
const BROOK_PREVIEW_CAMPAIGN: PlayLevelSource = { ...CHALLENGE_PREVIEW_CAMPAIGN, migrateProfile:undefined,
    prepare:prepareGardenLevelRecipe,saveKey: BROOK_PREVIEW_SAVE_KEY };
function routePreviewLevel(id: string, profile?: LocalPlayProfile): LocalLevel | undefined {
    if (!isWorldRouteLevel(id)) return localLevel(id, profile);
    const base = baseLocalLevel(id)!;
    const ref = worldRoutePreviewRecipe(base, profile);
    return ref.fruit ? formalFruitRecipe(base, ref.fruit) : base.worldId === 'world.pet'
        ? forestLevel(base, ref.other!) : oceanLevel(base, ref.other!);
}
const ATLAS_PREVIEW_CAMPAIGN: PlayLevelSource = { ...LOCAL_CAMPAIGN, saveKey: ATLAS_PREVIEW_SAVE_KEY,
    resolve:(id,profile)=>GARDEN_PLAYTEST.unlockAll?routePreviewLevel(id,profile):localLevel(id,profile),
    migrateProfile:profile=>GARDEN_PLAYTEST.unlockAll?migrateWorldRoutePreview(profile):migrateIntroWorldRoutes(profile),
    prepare:(profile,level)=>{
        if (!GARDEN_PLAYTEST.unlockAll || !isWorldRouteLevel(level.id)) { LOCAL_CAMPAIGN.prepare!(profile,level); return; }
        const ref=worldRoutePreviewRecipe(baseLocalLevel(level.id)!,profile,true);
        if(ref.fruit){profile.fruitCampaign||={version:1,learned:0,recipes:{}};profile.fruitCampaign.recipes[level.id]=ref.fruit;}
        else{profile.otherGardens||={version:1,recipes:{}};profile.otherGardens.recipes[level.id]=ref.other!;}
    } };
export const activeCampaign = (): PlayLevelSource => GARDEN_PLAYTEST.rescue ? FOREST_RESCUE_PREVIEW_CAMPAIGN : GARDEN_PLAYTEST.atlas ? ATLAS_PREVIEW_CAMPAIGN : GARDEN_PLAYTEST.brook ? BROOK_PREVIEW_CAMPAIGN
    : GARDEN_PLAYTEST.challenge ? CHALLENGE_PREVIEW_CAMPAIGN : GARDEN_PLAYTEST.samples ? PLAYTEST_CAMPAIGN : LOCAL_CAMPAIGN;

/** Match the complete saved recipe, including the former infinite generator and authored archives. */
function legacyLocalLevel(id:string,snapshot:BoardState,profile?:LocalPlayProfile):LocalLevel|undefined {
    const rescue = restoredForestRescueLevel(id,snapshot,profile);
    if(rescue&&validateSnapshot(snapshot,rescue.board))return rescue;
    const parsed=parseGardenLevelId(id);if(!parsed)return;
    const oldBrook = parsed.gardenId === BROOK_CHAPTER && snapshot.mechanic?.kind !== 'brook-irrigation';
    const authored=LOCAL_LEVELS.find(level=>level.id===id);
    if(authored&&validateSnapshot(snapshot,authored.board))return authored;
    const base = baseLocalLevel(id);
    if (base && ['local-v5', 'local-v6', 'local-v7'].includes(snapshot.rulesVersion)) {
        const frozen = formalGardenLevelRecipe(base, profile);
        if (validateSnapshot(snapshot, frozen.board)) return frozen;
        if (oldBrook) {
            const previous = classicFruitLevel(id, profile);
            if (previous && validateSnapshot(snapshot, previous.board)) return previous;
        }
    }
    if (base && ['local-v6', 'local-v7'].includes(snapshot.rulesVersion)) {
        const old = historicalOtherGardens(base, profile).find(level => validateSnapshot(snapshot, level.board));
        if (old) return old;
    }
    const former = base && gardenLevelRecipe(base, true, snapshot.targetAssist);
    if (former && validateSnapshot(snapshot, former.board)) return former;
    const balanced = generateGardenLevel(parsed.gardenId, parsed.stage);
    if (validateSnapshot(snapshot, balanced.board)) return balanced;
    const generated=generateLegacyGardenLevel(parsed.gardenId,parsed.stage);
    return validateSnapshot(snapshot,generated.board)?generated:undefined;
}
export function nextChapterLevel(level:LocalLevel,profile?:LocalPlayProfile):LocalLevel|undefined {
    const number=worldRouteNumber(level.id,profile);
    return localLevel(number===undefined?gardenLevelId(level.chapterId,level.stage+1):worldRouteLevelId(level.chapterId,number+1,profile),profile);
}
export function recommendedLevel(records:Record<string,{clears:number}>,canEnter:(id:string)=>boolean,currentId?:string,resumeCurrent=false,profile?:LocalPlayProfile):LocalLevel {
    const p=profile||{levels:records} as LocalPlayProfile;
    const current=currentId&&isWorldRouteLevel(currentId)?localLevel(currentId,profile):undefined;
    if(current&&canEnter(current.id)&&(resumeCurrent||!records[current.id]?.clears))return current;
    const last=current||localLevel(Object.keys(records).filter(id=>isWorldRouteLevel(id)&&records[id]?.clears>0).slice(-1)[0]||'');
    const gardenId=worldRouteGarden(last?.chapterId||'chapter.fruit.intro');
    const next=localLevel(worldRouteLevelId(gardenId,worldRouteFrontier(gardenId,p),p),profile)!;
    if(canEnter(next.id))return next;
    return GARDEN_WORLDS.map(world=>localLevel(worldRouteLevelId(world.id,worldRouteFrontier(world.id,p),p),profile)!).find(level=>canEnter(level.id))||localLevel('fruit.intro.001')!;
}
