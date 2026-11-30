import type { GrowthWorld, RegionalMaterialId } from '../../gameplay/application/GrowthCatalog';
import type { AvatarId } from '../../gameplay/application/GardenWorkshop';
export type HubPage='supply'|'workshop'|'collection'|'backpack'|'camp'|'services'|'wheel'|'quests'|'commissions'|'gifts'|'milestones';
export interface HubState {version:1;page:HubPage;world:GrowthWorld;bagTab:'all'|'avatars'|'tools'|'materials'|'cosmetics'|'special';bagWorld?:'all'|GrowthWorld;bagCosmetic?:'all'|'avatars'|'frames'|'backgrounds';bagSort?:'type'|'quantity';selected:string;avatar:AvatarId;
    recipe:1|2|3;inputs:RegionalMaterialId[];quantity:number;scrolls:Record<string,number>;parents:HubPage[];collectionTab:'avatars'|'frames'|'backgrounds';worlds:Partial<Record<HubPage,GrowthWorld>>;shopCategory?:string;shopWorld?:string;layoutRevision?:number;}
export const freshHubState=(page:HubPage,world:GrowthWorld):HubState=>({version:1,page,world,bagTab:'all',bagWorld:'all',bagCosmetic:'all',bagSort:'type',selected:'',avatar:'portrait.healer',recipe:3,inputs:[],quantity:1,scrolls:{},parents:[],collectionTab:'avatars',worlds:{}});
