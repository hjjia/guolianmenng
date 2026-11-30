import type { LocalLevel } from './LocalLevelCatalog';
import type { OtherGardenRecipe } from './OtherGardenCampaign';
import type { PieceKind } from '../model/BoardState';
import type { ForestStagePlan } from './forest/ForestStagePlanner';
import type { OceanStagePlan } from './ocean/OceanStagePlanner';
import { forestLevelV10 } from './forest/ForestCampaignV10';
import { oceanLevelV9 } from './ocean/OceanCampaignV9';
import { generateGardenLevel } from './InfiniteGardenLevels';
import { COMPANION_CANDIDATES } from './CompanionCandidateData';
import { FOREST_LAYOUT_CANDIDATES } from './forest/ForestLayoutCandidateData';
import { forestLayoutLevelV1 } from './forest/ForestBoardGenerator';
import { FOREST_ROCK_CANDIDATES } from './forest/ForestRockCandidateData';
import { forestRockLevelV1 } from './forest/ForestRockLevels';
import { forestRescueLevelV1 } from './forest/ForestRescueLevels';
import { FOREST_RESCUE_CANDIDATES } from './forest/ForestRescueCandidateData';
import { varyChallengeColors } from './ChallengeCandidates';

export type CompanionWorld = 'pet' | 'ocean';
export type CompanionDifficulty = 'normal' | 'hard' | 'trial';
export type CompanionFeature = 'bridge' | 'mushroom' | 'gates' | 'log' | 'treasure' | 'reef' | 'tide' | 'shell' | 'bubble' | 'coral';
export const COMPANION_FEATURES: Record<CompanionWorld, readonly CompanionFeature[]> = {
    pet: ['bridge','mushroom','gates','log','treasure'], ocean: ['reef','tide','shell','bubble','coral'],
};
export interface CompanionCandidate {
    id: string; world: CompanionWorld; difficulty: CompanionDifficulty; features: CompanionFeature[];
    seed: number; colors: 5 | 6 | 7; route: 'short' | 'bend' | 'long' | 'dual'; symmetry: number; pressure: number; steps: number; rescues?: 2;
    forestShape?: number;
    forestRocks?: true;
    forestRescue?: true;
}
export const COMPANION_MAX_STEPS = 24;
export const COMPANION_MARGINS = { normal: 2, hard: 1, trial: 1 } as const;
export const CURRENT_COMPANION_CANDIDATES: readonly CompanionCandidate[] = [...COMPANION_CANDIDATES.filter(c => c.world === 'ocean'), ...FOREST_RESCUE_CANDIDATES];
const index = new Map([...COMPANION_CANDIDATES, ...FOREST_LAYOUT_CANDIDATES, ...FOREST_ROCK_CANDIDATES, ...FOREST_RESCUE_CANDIDATES].map(c => [c.id,c]));
export const companionCandidate = (id: string): CompanionCandidate | undefined => index.get(id);
export const companionFeatureBit = (world: CompanionWorld, feature: CompanionFeature): number => 1 << COMPANION_FEATURES[world].indexOf(feature);
export const companionFeatureMask = (world: CompanionWorld, features: readonly CompanionFeature[]): number => features.reduce((m,f) => m | companionFeatureBit(world,f),0);

/** Canonical inputs are frozen with each new candidate; the old factories remain immutable. */
export function constructCompanionLevel(base: LocalLevel, candidate: CompanionCandidate, palette?: LocalLevel['piecePalette'], colorSeed?: number): LocalLevel {
    const c=candidate,template=generateGardenLevel(`chapter.${c.world}.intro`,200);
    const canonical={...template,id:base.id,board:{...template.board,id:base.id},seed:c.seed,tier:'intro' as const,stage:200};
    const plan={difficulty:c.difficulty,route:c.route,symmetry:c.symmetry,pressure:c.pressure,mechanics:c.features,...(c.rescues?{rescues:c.rescues}:{})};
    const ref: OtherGardenRecipe={version:c.world==='pet'?10:9,ordinal:200,layout:0,bridgeReady:true,featureReady:15,
        ...(c.world==='pet'?{forestPlan:plan as ForestStagePlan}:{oceanPlan:plan as OceanStagePlan})};
    const level=c.world==='pet'?(c.forestShape === undefined ? forestLevelV10(canonical,ref)
        : c.forestRescue ? forestRescueLevelV1(canonical,plan as ForestStagePlan,c.forestShape)
        : c.forestRocks ? forestRockLevelV1(canonical,plan as ForestStagePlan,c.forestShape)
        : forestLayoutLevelV1(canonical,plan as ForestStagePlan,c.forestShape)):oceanLevelV9(canonical,ref);
    // The complete board, including supply colors, is qualified with the shipped palette size.
    const kinds: PieceKind[]=['red','pink','yellow','green','purple','orange','blue'];
    level.board.kinds=kinds.slice(0,c.colors);level.board.steps=c.steps;
    level.board.targetAssist=0;
    level.board.clearCrates=false;level.board.clearIce=false;
    if(colorSeed!==undefined)level.board=varyChallengeColors(level.board,colorSeed);
    return {...base,seed:c.seed,generationSeed:base.generationSeed??base.seed,board:level.board,
        title:{zh:c.world==='pet'?'林间救援':'海流送达',en:c.world==='pet'?'Forest Rescue':'Ocean Delivery'},...(palette?{piecePalette:palette}:{})};
}
