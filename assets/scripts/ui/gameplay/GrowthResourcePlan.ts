import { COLLECTION_AVATARS, GROWTH_WORLDS, JOURNEY_STAMPS, REGIONAL_MATERIALS, growthCosmetics } from '../../gameplay/application/GrowthCatalog';
import type { LocalPlayProfile } from '../../gameplay/application/LocalPlaySession';
import type { AvatarId } from '../../gameplay/application/GardenWorkshop';
import type { HubPage, HubState } from './GrowthHubState';
import { filterGrowthItems, ownedGrowthItems } from './GrowthInventoryData';

/** Small shared reward set; decorations remain dependencies of the authored prefabs. */
export const HUB_REWARD_ART = ['CU-01', 'CU-02', 'CU-04', 'BT-01', 'BT-02', 'BT-03', 'AT-GIFT-CLOSED'] as const;
interface Catalog { categories: readonly { id:string; icon:string }[]; products: readonly { id:string; categoryId:string; icon:string; world?:string }[]; }
interface Preferences { avatar:AvatarId; avatarFrame?:string; profileBackground?:string; }
const badge = (world:string):string => world==='world.pet'?'BD-02':world==='world.ocean'?'BD-03':'BD-01';
const suffix = (world:string):string => world==='world.pet'?'pet':world==='world.ocean'?'ocean':'fruit';

/** Plan only dynamically bound art for the visible page, without changing the archive. */
export function growthPageArt(state:HubState, profile:LocalPlayProfile, preferences:Preferences, catalog?:Catalog, page:HubPage=state.page, includeThumbnails=true):string[] {
    const ids = new Set<string>(HUB_REWARD_ART);
    const add = (art:string):void => { ids.add(art); };
    switch(page) {
        case 'supply': {
            if(!catalog) break;
            catalog.categories.forEach(c=>add(c.icon));
            const category=catalog.categories.some(c=>c.id===state.shopCategory)?state.shopCategory:catalog.categories[0]?.id;
            const world=GROWTH_WORLDS.includes(state.shopWorld as typeof state.world)?state.shopWorld:'all';
            catalog.products.filter(p=>p.categoryId===category&&(category!=='avatars'||world==='all'||p.world===world)).forEach(p=>{
                const avatar=COLLECTION_AVATARS.find(a=>a.id===p.id),cosmetic=growthCosmetics.find(c=>c.id===p.id);
                if(includeThumbnails||category!=='avatars')add(avatar?.art||cosmetic?.art||p.icon);
                if(avatar)add(badge(avatar.world));
            });
            break;
        }
        case 'workshop':
            add(badge(state.world));REGIONAL_MATERIALS.filter(m=>m.world===state.world).forEach(m=>add(m.art));
            { const target=COLLECTION_AVATARS.find(a=>a.id===profile.growth?.target);if(target)add(target.art); }
            break;
        case 'collection':
            if(!includeThumbnails)break;
            if(state.collectionTab==='avatars')COLLECTION_AVATARS.filter(a=>a.world===state.world).forEach(a=>add(a.art));
            else growthCosmetics.filter(c=>state.collectionTab==='frames'?c.kind==='frame':c.kind==='background'&&(c.coins>0||c.id==='background.'+suffix(state.world))).forEach(c=>add(c.art));
            break;
        case 'backpack':
            if(includeThumbnails)filterGrowthItems(ownedGrowthItems(profile,preferences),state).forEach(i=>add(i.art));
            break;
        case 'commissions':REGIONAL_MATERIALS.forEach(m=>{add(m.art);add(badge(m.world));});break;
        case 'gifts':add('map-icon:gifts');break;
        case 'milestones':add('POST-'+suffix(state.world));JOURNEY_STAMPS[state.world].forEach(stamp=>add(stamp.art));break;
    }
    return Array.from(ids);
}

/** Queue alternate tabs after the current page has rendered. */
export function growthPrefetchArt(scene:string, state:HubState, profile:LocalPlayProfile, preferences:Preferences, catalog?:Catalog):string[] {
    const art = (page:HubPage, options:Partial<HubState> = {}):string[] =>
        growthPageArt({ ...state, ...options }, profile, preferences, catalog, page);
    if(scene==='Shop' && catalog) {
        const categories = catalog.categories.filter(category => category.id !== 'avatars').map(category => category.id);
        return [...categories, 'avatars'].flatMap(shopCategory => art('supply', { shopCategory, shopWorld: 'all' }));
    }
    if(scene==='Backpack')return art('backpack', { bagTab: 'all', bagWorld: 'all', bagCosmetic: 'all' });
    if(scene==='Camp') {
        // Optional pages load on demand; their portraits must not compete with camp interaction.
        return [];
    }
    return [];
}
