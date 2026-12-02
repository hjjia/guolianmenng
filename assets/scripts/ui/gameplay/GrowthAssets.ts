import { AssetManager, director, Director, Prefab, SpriteFrame, TTFFont } from 'cc';
import { COLLECTION_AVATARS, REGIONAL_MATERIALS } from '../../gameplay/application/GrowthCatalog';
import { loadAssetBundle } from './AssetBundleLoader';
const pending=new Map<string,Promise<unknown>>();
const frames=new Map<string,SpriteFrame>();
export function growthBundle(name:string):Promise<AssetManager.Bundle>{return loadAssetBundle(name);}
export function growthSprite(id:string):Promise<SpriteFrame>{const gift=id==='IC-07'||id==='IC-07-green',mapIcon=id.startsWith('map-icon:')||gift;
    const sharedNavigation:Record<string,{bundle:string;path:string}>={'PAV-camp':{bundle:'map-hud-ui',path:'art/map-album'},'PAV-shop':{bundle:'map-hud-ui',path:'art/shop'},'PAV-backpack':{bundle:'map-features',path:'icons/backpack'},'PAV-world':{bundle:'world-map-ui',path:'ui/nav_world_v2'}};
    const species=/^species:(fruit|pet|ocean)\/([a-z_]+)$/.exec(id);
    const navigation=species?{bundle:'growth-portraits',path:`album/${species[1]}/${species[2]}`}:sharedNavigation[id];
    const currencyPath=id==='CU-01'?'art/coin':id==='CU-02'?'art/stamina':undefined;
    const name=navigation?navigation.bundle:id.startsWith('VS-')?'dialog-ui':currencyPath?'map-hud-ui':mapIcon?'map-features':id.startsWith('avatar:')?'map-marker-fx':/^(AV|XF)-/.test(id)?'growth-portraits':'growth-ui',key=name+':'+id;
    const path=navigation?.path|| (id.startsWith('VS-')?'pavilion-corrections/'+id.slice(3):currencyPath|| (gift?'icons/gifts':mapIcon?'icons/'+id.slice(9):id.startsWith('avatar:')?'avatars/'+id.slice(7):'art/'+id));let ready=pending.get(key);
    if(!ready){ready=growthBundle(name).then(b=>new Promise<SpriteFrame>((resolve,reject)=>b.load(path+'/spriteFrame',SpriteFrame,(e,a)=>{
        if(e||!a){reject(e||Error(id));return;}
        frames.set(id,a.addRef() as SpriteFrame);resolve(a);
    })));pending.set(key,ready);ready.catch(()=>pending.delete(key));}return ready as Promise<SpriteFrame>;}
export function growthFont():Promise<TTFFont>{const key='font:title';let ready=pending.get(key);if(!ready){ready=growthBundle('gameplay-ui').then(b=>new Promise<TTFFont>((resolve,reject)=>b.load('fonts/title',TTFFont,(e,a)=>e||!a?reject(e||Error('title font')):resolve(a.addRef() as TTFFont))));pending.set(key,ready);ready.catch(()=>pending.delete(key));}return ready as Promise<TTFFont>;}
export function growthPrefab(id:string):Promise<Prefab>{const key='prefab:'+id;let ready=pending.get(key);if(!ready){ready=growthBundle('growth-ui').then(b=>new Promise<Prefab>((resolve,reject)=>b.load('prefabs/'+id,Prefab,(e,a)=>e||!a?reject(e||Error(id)):resolve(a.addRef() as Prefab))));pending.set(key,ready);ready.catch(()=>pending.delete(key));}return ready as Promise<Prefab>;}
export const materialArtId=(id:string):string=>REGIONAL_MATERIALS.find(m=>m.id===id)?.art||({fruitDew:'MT-01',harvestBadge:'BD-01',forestEmblem:'LG-01',forestSeal:'BD-02',tidalCrystal:'LG-02',tideBadge:'BD-03',hint:'BT-01',hammer:'BT-02',shuffle:'BT-03',coins:'CU-01',spinTickets:'CU-04'} as Record<string,string>)[id]||id;
export const avatarArtId=(id:string):string|undefined=>COLLECTION_AVATARS.find(a=>a.id===id)?.art;
/** Reuse successful loads across scene changes; failed loads remain retryable. */
export function loadGrowthArt(ids: readonly string[]): Promise<{ frames: Map<string, SpriteFrame>; font: TTFFont }> {
    // Keep this as ordinary promises. SWC lowers the generators emitted by official code protection.
    const textures = ids.filter(id => !frames.has(id)).map(growthSprite);
    return Promise.all([growthFont(), ...textures]).then(([font]) => ({ font, frames }));
}

interface ThumbnailRequest { id: string; active: () => boolean; show: (frame: SpriteFrame) => void; }
const thumbnails: ThumbnailRequest[] = [];
let loadingThumbnails = 0;
let background: { ids: string[]; active: () => boolean } | undefined;
let backgroundLoading = false;
let queuedFrame = false;

function scheduleArt(): void {
    if (queuedFrame) return;
    queuedFrame = true;
    director.once(Director.EVENT_AFTER_DRAW, () => {
        queuedFrame = false;
        while (thumbnails.length && loadingThumbnails < 3) {
            const request = thumbnails.shift()!;
            if (!request.active()) continue;
            loadingThumbnails++;
            void growthSprite(request.id).then(frame => { if (request.active()) request.show(frame); })
                .catch(error => { if (request.active()) console.warn('[GrowthAssets] 缩略图加载失败', request.id, error); })
                .finally(() => { loadingThumbnails--; scheduleArt(); });
        }
        if (background && (!background.ids.length || !background.active())) background = undefined;
        if (loadingThumbnails || backgroundLoading || !background) return;
        const id = background.ids.shift();
        if (!id) return;
        backgroundLoading = true;
        void growthSprite(id).catch(() => { /* A later visit can retry. */ })
            .finally(() => { backgroundLoading = false; scheduleArt(); });
    });
}

export function queueGrowthThumbnail(request: ThumbnailRequest): void {
    thumbnails.push(request);
    scheduleArt();
}

export function preloadGrowthArt(ids: readonly string[], active: () => boolean): void {
    const remaining = Array.from(new Set(ids)).filter(id => !frames.has(id));
    background = remaining.length ? { ids: remaining, active } : undefined;
    if (background) scheduleArt();
}
