import type { AvatarId } from '../../gameplay/application/GardenWorkshop';
import { Prefab, SpriteFrame } from 'cc';
import { growthSprite, materialArtId, avatarArtId } from './GrowthAssets';
import { REGIONAL_MATERIALS } from '../../gameplay/application/GrowthCatalog';
import { loadAssetBundle } from './AssetBundleLoader';
const pending = new Map<string, Promise<Prefab | SpriteFrame>>();
const bundle = loadAssetBundle;
export async function featurePrefab(name: string): Promise<Prefab> {
    const key = 'prefab:' + name; let ready = pending.get(key);
    if (!ready) { ready = bundle('map-features').then(b => new Promise<Prefab>((resolve, reject) => b.load('prefabs/' + name, Prefab, (e, p) => e || !p ? reject(e || new Error(name)) : resolve(p)))); pending.set(key, ready); ready.catch(() => pending.delete(key)); }
    return ready as Promise<Prefab>;
}
export async function featureSprite(theme: string, name: string): Promise<SpriteFrame> {
    if(name==='coins')return growthSprite('CU-01');
    if(REGIONAL_MATERIALS.some(m=>m.id===name))return growthSprite(materialArtId(name));
    const globalPaths:Record<string,string>={coins:'coin',fruitDew:'fruit_dew',harvestBadge:'harvest_badge',forestEmblem:'forest_emblem',forestSeal:'forest_seal',tidalCrystal:'tidal_crystal',tideBadge:'tide_badge'};
    const group=name==='spinTickets'?'map-features':globalPaths[name]?'gameplay-ui':'theme-'+theme;
    const path=name==='spinTickets'?'icons/ticket':globalPaths[name]?'global/'+globalPaths[name]:'ui/'+name,key=group+':'+path;
    let ready = pending.get(key);
    if (!ready) { ready = bundle(group).then(b => new Promise<SpriteFrame>((resolve, reject) => b.load(path + '/spriteFrame', SpriteFrame, (e, p) => e || !p ? reject(e || new Error(path)) : resolve(p)))); pending.set(key, ready); ready.catch(() => pending.delete(key)); }
    return ready as Promise<SpriteFrame>;
}

export async function avatarSprite(id: AvatarId): Promise<SpriteFrame> {
    return growthSprite(avatarArtId(id)||'avatar:'+id);
}
