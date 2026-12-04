import { gameStorage, reconcileGameAccount } from './GameAccountRuntime';
import { assetManager, Director, director, sys } from 'cc';
import type { AssetManager, Prefab, SceneAsset } from 'cc';
import { DEBUG } from 'cc/env';
import { GameplayAssets } from './GameplayAssets';
import type { ParkTheme } from './ParkMapThemes';
import { gardenArtKey, gardenRouteRoot } from './GardenMapModel';
import { gardenDistrict, gardenWorld } from '../../gameplay/levels/WorldCatalog';
import { localLevel } from '../../gameplay/levels/LocalLevelCatalog';
import type { PlayLevel } from '../../gameplay/application/LocalPlaySession';
import { loadGrowthArt } from './GrowthAssets';
import { HUB_REWARD_ART } from './GrowthResourcePlan';
import type { HubState } from './GrowthHubState';
import type { GardenMapController } from './GardenMapController';
import { returningGarden } from './MapPageModel';
import { worldContinueId } from '../../gameplay/levels/WorldRoutes';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { activeCampaign } from '../../gameplay/levels/LocalLevelCatalog';
import { loadPreferences } from './controllers/AdventurePreferences';
import { enterBattle } from './BattleEntry';
import { campPageForScene, campSceneForPage, CAMP_SCENE_BUNDLE } from './CampSceneRoutes';
import type { CampScene } from './CampSceneRoutes';
import type { CollectionAvatarId } from '../../gameplay/application/GrowthCatalog';
import { COLLECTION_AVATARS } from '../../gameplay/application/GrowthCatalog';
import { loadAssetBundle } from './AssetBundleLoader';

export type AdventureScene = 'Launch' | 'AtlasMap' | 'GardenMap' | 'Battle' | 'Shop' | 'Backpack' | 'GardenRanking' | 'FriendPk' | 'Camp' | CampScene;
type AdventureSceneAsset = Exclude<AdventureScene, 'AtlasMap' | 'GardenMap' | 'Camp'> | 'AtlasMapV4' | 'GardenMapOrchard' | 'GardenMapForest' | 'GardenMapOcean';

export function atlasPreviewMode(): 'progress' | 'all' | null {
    if (!DEBUG) return null;
    if (sys.isBrowser && typeof location !== 'undefined'
        && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
        const mode = new URLSearchParams(location.search).get('atlasTest');
        if (mode === 'all') return 'all';
        if (mode === '1') return 'progress';
    }
    return null;
}

function preferredGarden(): string {
    return returningGarden(loadPreferences(sys.localStorage));
}
function gardenScene(gardenId: string): AdventureSceneAsset {
    const theme = gardenWorld(gardenDistrict(gardenId).worldId).themeId;
    return theme === 'fruit' ? 'GardenMapOrchard' : theme === 'pet' ? 'GardenMapForest' : 'GardenMapOcean';
}
function sceneAsset(scene: AdventureScene): AdventureSceneAsset {
    if (scene === 'Camp') return 'CampCollection';
    if (scene === 'GardenMap' || scene === 'AtlasMap' && !atlasPreviewMode()) {
        return gardenScene(selectedGarden?.gardenId || preferredGarden());
    }
    return scene === 'AtlasMap' ? 'AtlasMapV4' : scene;
}
export function gardenRoutePreview(gardenId?: string): boolean {
    return !!gardenId && !!gardenDistrict(gardenId);
}
let atlasFocus: string | null = null;
export function selectAtlasFocus(gardenId: string): void { atlasFocus = gardenId; }
export function takeAtlasFocus(): string | null { const value = atlasFocus; atlasFocus = null; return value; }
export interface GardenMapArt { loop: Prefab; frontier: Prefab; }
export interface GardenMapSelection { gardenId: string; art?: GardenMapArt; beforeSwitch?: () => void; }
let selectedGarden: GardenMapSelection | null = null;
export function selectGardenMap(gardenId: string, beforeSwitch?: () => void): void { selectedGarden = { gardenId, beforeSwitch }; }
export function takeGardenMapSelection(): GardenMapSelection | null { const value=selectedGarden;selectedGarden=null;return value; }
// Theme textures are reused across level palettes. Scene changes dispose views, never textures
// already referenced by the next scene's serialized Prefab instances.
export const adventureAssets = new GameplayAssets();
const pendingScenes = new Map<AdventureSceneAsset, Promise<void>>();

async function getAdventureSceneBundle(scene: AdventureSceneAsset): Promise<AssetManager.Bundle> {
    const loaded = assetManager.bundles.find(bundle => !!bundle.getSceneInfo(scene));
    if (loaded) return loadAssetBundle(loaded.name);
    if (scene === 'Launch') throw new Error('Scene unavailable: ' + scene);

    const name = scene.startsWith('GardenMap') ? 'garden-route-' + scene.slice('GardenMap'.length).toLowerCase()
        : campPageForScene(scene) ? CAMP_SCENE_BUNDLE : 'adventure-scenes';
    const bundle = await loadAssetBundle(name);
    if (!bundle.getSceneInfo(scene)) throw new Error('Scene unavailable: ' + scene);
    return bundle;
}

/** Release maps carry their district templates. Editor and Web builds keep the authored art bundle. */
export async function acquireGardenLoop(gardenId: string): Promise<Prefab> {
    const scene = await getAdventureSceneBundle(gardenScene(gardenId));
    const owner = scene.name.startsWith('garden-route-') ? scene.name : 'garden-map-art';
    return adventureAssets.acquirePrefab(owner, 'layouts/' + gardenArtKey(gardenId) + '/LoopA');
}

export function preloadAdventureScene(name: AdventureScene): Promise<void> {
    const scene = sceneAsset(name);
    const pending = pendingScenes.get(scene);
    if (pending) return pending;
    let timeout: ReturnType<typeof setTimeout>;
    const ready = getAdventureSceneBundle(scene).then(bundle => new Promise<void>((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Scene preload timed out: ' + scene)), 20000);
        // A player is waiting. Use the same request budget and priority as Cocos's scene loader.
        // The default background preload permits only two new requests per frame.
        bundle.preloadScene(scene, { maxConcurrency: 20, maxRequestsPerFrame: 20, priority: 1 },
            error => error ? reject(error) : resolve());
    })).finally(() => {
        clearTimeout(timeout);
        pendingScenes.delete(scene);
    });
    pendingScenes.set(scene, ready);
    return ready;
}
/** Keep the outgoing page visible while the destination's map prefabs are decoded. */
async function prepareGarden(gardenId: string): Promise<GardenMapArt> {
    const artGarden = gardenRoutePreview(gardenId) ? gardenRouteRoot(gardenId) : gardenId;
    const held: Prefab[] = [];
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;
    const acquire = async (request: Promise<Prefab>): Promise<Prefab> => {
        const prefab = await request;
        if (cancelled) prefab.decRef();
        else held.push(prefab);
        return prefab;
    };
    try {
        const [loop, frontier] = await Promise.race([
            Promise.all([
                acquire(acquireGardenLoop(artGarden)),
                acquire(adventureAssets.acquirePrefab('garden-map-ui', 'layouts/GardenFrontier')),
            ]),
            new Promise<never>((_, reject) => {
                timeout = setTimeout(() => reject(new Error('Garden artwork load timed out: ' + gardenId)), 20000);
            }),
        ]);
        return { loop, frontier };
    } catch (error) {
        cancelled = true;
        held.forEach(prefab => prefab.decRef());
        throw error;
    } finally {
        clearTimeout(timeout!);
    }
}
export function releaseGardenArt(art: GardenMapArt | undefined): void {
    art?.loop.decRef();
    art?.frontier.decRef();
}
let retainedGarden: { gardenId: string; ready: Promise<GardenMapArt | undefined> } | null = null;
function retainGardenArt(gardenId: string): void {
    if (retainedGarden?.gardenId === gardenId) return;
    releaseGardenReturnAssets();
    retainedGarden = { gardenId, ready: prepareGarden(gardenId).catch(() => undefined) };
}
/** Start the native package download and the two map templates after login's first frame.
 * The button joins the same work, without waiting behind a low-priority scene preload. */
export function warmLaunchGarden(): () => void {
    retainGardenArt(preferredGarden());
    const lease = retainedGarden;
    return () => { if (retainedGarden === lease) releaseGardenReturnAssets(); };
}
function retainGardenForHub(): void {
    const map = director.getScene()?.getComponentInChildren('GardenMapController') as GardenMapController | null;
    if (map) retainGardenArt(map.gardenId);
}
export function releaseGardenReturnAssets(): void {
    const lease = retainedGarden;
    retainedGarden = null;
    if (lease) void lease.ready.then(releaseGardenArt);
}
export async function prepareBattle(levelId:string, prepared?: PlayLevel, dialogs: readonly string[] = []):Promise<void>{
    const level=prepared||localLevel(levelId);if(!level)return;
    await Promise.all([adventureAssets.loadCommon(level.defaultThemeId, level.board.mechanic?.kind),
        adventureAssets.theme(level.defaultThemeId, level.piecePalette),adventureAssets.editorUI('battle',dialogs)]);
}

export interface ShopReturnContext {
    backpackTab?:HubState['bagTab']; backpackKind?:HubState['bagCosmetic'];
    mapShortcut?: 'daily' | 'events';
    campCollectionAvatar?: CollectionAvatarId;
    scene: 'AtlasMap' | 'GardenMap'; shopCategory?: 'materials' | 'planting'; shopLegacy?:boolean;workshopWorld?: 'world.fruit' | 'world.pet' | 'world.ocean'; returnToBackpack?: boolean;
    theme: ParkTheme; gardenId: string; offset: number; offsetX?: number; mapVersion?: number;
    returnHub?: 'Shop'|'Backpack'|'Camp'; shopPage?:'supply'|'workshop'|'collection';campPage?:'camp'|'services'|'workshop'|'collection'|'wheel'|'quests'|'commissions'|'gifts'|'milestones';
    hubTrail?:{scene:'Shop'|'Backpack'|'Camp';state:HubState}[];
}
const SHOP_RETURN_KEY = 'guolianmeng.shop.return.v1';
const BACKPACK_RETURN_KEY = 'guolianmeng.backpack.return.v1';
const CAMP_RETURN_KEY='guolianmeng.camp.return.v1';
let campSourcePage:ShopReturnContext['campPage'];
export function rememberCampSourcePage(page:ShopReturnContext['campPage']):void{campSourcePage=page;}
export function takeCampSourcePage():ShopReturnContext['campPage']{const value=campSourcePage;campSourcePage=undefined;return value;}
export function saveHubReturn(scene:'Shop'|'Backpack'|'Camp',context:ShopReturnContext):void{sys.localStorage.setItem(scene==='Shop'?SHOP_RETURN_KEY:scene==='Backpack'?BACKPACK_RETURN_KEY:CAMP_RETURN_KEY,JSON.stringify(context));}
let pendingBackpackCategory: 'materials' | null = null;
export function takeBackpackCategory(): 'materials' | null { const category = pendingBackpackCategory; pendingBackpackCategory = null; return category; }
let pendingShopReturn: ShopReturnContext | null = null;
type MapReturnActivity = 'signin' | 'gifts' | 'orchard' | 'events';
let pendingShopActivity: { scene: string; id: MapReturnActivity } | null = null;
export function takeShopActivity(scene: string): MapReturnActivity | null {
    if (pendingShopActivity?.scene !== scene) return null;
    const id = pendingShopActivity.id; pendingShopActivity = null; return id;
}
function readMapReturn(key: string): ShopReturnContext {
    try {
        const v = JSON.parse(sys.localStorage.getItem(key) || 'null');
        if (v && ['WorldMapNew', 'ParkMapNew', 'AtlasMap', 'GardenMap'].includes(v.scene) && ['fruit', 'forest', 'ocean'].includes(v.theme)
            && (v.workshopWorld === undefined || ['world.fruit', 'world.pet','world.ocean'].includes(v.workshopWorld))
            && (v.mapShortcut === undefined || v.mapShortcut === 'daily' || v.mapShortcut === 'events')
            && (v.shopLegacy===undefined||typeof v.shopLegacy==='boolean')
            && (v.backpackTab===undefined||['all','avatars','tools','materials','cosmetics','special'].includes(v.backpackTab))
            && (v.campCollectionAvatar===undefined||COLLECTION_AVATARS.some(a=>a.id===v.campCollectionAvatar))
            && (v.backpackKind===undefined||['all','avatars','frames','backgrounds'].includes(v.backpackKind))
            && (v.returnHub === undefined || ['Shop','Backpack','Camp'].includes(v.returnHub))
            && (v.shopPage === undefined || ['supply','workshop','collection'].includes(v.shopPage))
            && (v.campPage === undefined || ['camp','services','workshop','collection','wheel','quests','commissions','gifts','milestones'].includes(v.campPage))
            && (v.hubTrail === undefined || Array.isArray(v.hubTrail)&&v.hubTrail.length<=3&&v.hubTrail.every((f:{scene:string;state:HubState})=>f&&['Shop','Backpack','Camp'].includes(f.scene)&&f.state?.version===1))
            && typeof v.gardenId === 'string' && Number.isFinite(v.offset) && v.offset >= 0
            && (v.offsetX === undefined || Number.isFinite(v.offsetX) && v.offsetX >= 0)) {
            delete v.shopLegacy;
            // Old UI return preferences may survive the retirement of the old map scenes.
            if (v.scene === 'WorldMapNew') return { ...v, scene: 'AtlasMap', offset: 0, offsetX: 0, mapVersion: undefined };
            if (v.scene === 'ParkMapNew') return { ...v, scene: 'GardenMap', offset: 0, offsetX: 0, mapVersion: undefined };
            return v;
        }
    } catch { /* A UI return preference never replaces the play archive. */ }
    return { scene: 'AtlasMap', theme: 'fruit', gardenId: 'chapter.fruit.intro', offset: 0 };
}
const RANK_RETURN_KEY = 'guolianmeng.ranking.return.v1';
export function rankingOrigin(): ShopReturnContext { return readMapReturn(RANK_RETURN_KEY); }
export function openGardenRanking(context: ShopReturnContext): Promise<void> {
    sys.localStorage.setItem(RANK_RETURN_KEY, JSON.stringify(context));
    return loadAdventureScene('GardenRanking');
}
let returnedFromBattle = false;
export function takeRankBattleReturn(): boolean {
    const value = returnedFromBattle;
    returnedFromBattle = false;
    return value;
}
export function readShopReturn(): ShopReturnContext { return readMapReturn(SHOP_RETURN_KEY); }
export function readBackpackReturn(): ShopReturnContext { return readMapReturn(BACKPACK_RETURN_KEY); }
export function readCampReturn():ShopReturnContext{return readMapReturn(CAMP_RETURN_KEY);}
/** An earning action leaves the shop for the matching garden, even when opened from a backpack. */
export function openWorkshopGarden(worldId: 'world.fruit' | 'world.pet' | 'world.ocean'): Promise<void> {
    return openMaterialGarden(gardenRouteRoot('chapter.' + worldId.slice(6) + '.intro'));
}
export async function openShop(context: ShopReturnContext, isCurrent: () => boolean = () => true): Promise<void> {
    // Keep the current page rendered while its native scene and shared reward resources are prepared.
    await Promise.all([preloadAdventureScene('Shop'), loadGrowthArt(HUB_REWARD_ART)]);
    if (!isCurrent()) return;
    saveHubReturn('Shop', { ...context, shopPage: context.shopPage ?? (context.shopCategory === 'materials' ? 'workshop' : 'supply') });
    await loadAdventureScene('Shop');
}
export async function openBackpack(context: ShopReturnContext): Promise<void> {
    await Promise.all([preloadAdventureScene('Backpack'),loadGrowthArt(HUB_REWARD_ART)]);
    saveHubReturn('Backpack', { ...context, backpackTab: context.backpackTab ?? 'all', backpackKind: context.backpackKind ?? 'all' });
    await loadAdventureScene('Backpack');
}
export async function openCamp(context: ShopReturnContext, isCurrent: () => boolean = () => true): Promise<void> {
    if (!context.campPage || context.campPage === 'camp') context = { ...context, campPage: 'collection' };
    const scene = campSceneForPage(context.campPage);
    await Promise.all([preloadAdventureScene(scene), loadGrowthArt(HUB_REWARD_ART)]);
    if (!isCurrent()) return;
    saveHubReturn('Camp', { ...context, campPage: context.campPage ?? 'camp' });
    await loadAdventureScene(scene);
}
export async function openMaterialGarden(gardenId:string):Promise<void>{
    const app=LocalPlaySession.browse(gameStorage(),activeCampaign()),profile=app.snapshot();
    await enterBattle(app,loadPreferences(sys.localStorage),worldContinueId(gardenId,profile),true,()=>true);
}
function returnToHub(context:ShopReturnContext):Promise<void>|null {
    const trail=context.hubTrail;if(!trail?.length)return null;const parent=trail[trail.length-1],remaining=trail.slice(0,-1);
    let all:Record<string,unknown>={};try{all=JSON.parse(sys.localStorage.getItem('guolianmeng.growth.ui.v1')||'{}')||{};}catch{}
    all[parent.scene]=parent.state;sys.localStorage.setItem('guolianmeng.growth.ui.v1',JSON.stringify(all));
    const next: ShopReturnContext = {...context,hubTrail:remaining,returnHub:remaining[remaining.length-1]?.scene,returnToBackpack:false,workshopWorld:parent.state.world,shopCategory:undefined,shopLegacy:undefined,shopPage:undefined,campPage:parent.scene==='Camp'?parent.state.page as ShopReturnContext['campPage']:undefined,campCollectionAvatar:undefined};
    if(parent.scene==='Camp') return openCamp(next);
    saveHubReturn(parent.scene,next);
    return loadAdventureScene(parent.scene);
}
export function returnFromShop(activity?: 'signin' | 'gifts' | 'orchard'): Promise<void> {
    const context = readShopReturn();
    if(!activity){const hub=returnToHub(context);if(hub)return hub;}
    if(!activity&&context.returnHub==='Camp')return loadAdventureScene('Camp');
    if(!activity&&context.returnHub==='Backpack')return loadAdventureScene('Backpack');
    if (context.returnToBackpack && !activity) {
        pendingBackpackCategory = 'materials';
        return loadAdventureScene('Backpack').catch(error => { pendingBackpackCategory = null; throw error; });
    }
    return returnToMap(context, activity);
}
export function returnFromBackpack(): Promise<void> {const c=readBackpackReturn();return returnToHub(c)||(c.returnHub==='Shop'||c.returnHub==='Camp'?loadAdventureScene(c.returnHub):returnToMap(c));}
export function returnFromCamp(activity?:'orchard'):Promise<void>{const c=readCampReturn();return activity?returnToMap(c,activity):returnToHub(c)||(c.returnHub==='Shop'||c.returnHub==='Backpack'?loadAdventureScene(c.returnHub):returnToMap(c));}
export function returnToHubMap(context: ShopReturnContext, activity?: 'events'): Promise<void> { return returnToMap(context, activity); }
async function returnToMap(context: ShopReturnContext, activity?: MapReturnActivity): Promise<void> {
    if (context.scene === 'AtlasMap' && !atlasPreviewMode()) {
        context = { ...context, scene: 'GardenMap', gardenId: preferredGarden(), offset: 0, mapVersion: undefined };
    }
    pendingShopReturn = context;
    pendingShopActivity = activity ? { scene: context.scene, id: activity } : null;
    if (context.scene === 'GardenMap') selectGardenMap(context.gardenId);
    try { await loadAdventureScene(context.scene); } catch (e) {
        pendingShopReturn = pendingShopActivity = null;
        throw e;
    }
}
/** Consume the saved viewport once; ordinary map entries keep their progress focus. */
export function takeHubMapReturn(scene:string):ShopReturnContext|null {if(pendingShopReturn?.scene!==scene)return null;const value=pendingShopReturn;pendingShopReturn=null;return value;}
export function consumeShopMapReturn(scene: string): boolean {return !!takeHubMapReturn(scene);}

export async function loadAdventureScene(scene: AdventureScene, beforeSwitch?:()=>void): Promise<void> {
    if (switchingScene) throw new Error(`Scene navigation already in progress: ${scene}`);
    if (scene === 'AtlasMap' && !atlasPreviewMode()) {
        selectGardenMap(takeAtlasFocus() || preferredGarden());
        scene = 'GardenMap';
    } else if (scene === 'GardenMap' && !selectedGarden) {
        selectGardenMap(preferredGarden());
    }
    if (scene === 'Camp') scene = 'CampCollection';
    const selection = scene === 'GardenMap' ? selectedGarden : null;
    if (!selection) return switchAdventureScene(scene,beforeSwitch);
    if (selection.art) throw new Error('Garden navigation already in progress');
    let art: GardenMapArt | undefined;
    let closed = false;
    const prepare = async (): Promise<void> => {
        let loaded: GardenMapArt | undefined;
        if (retainedGarden?.gardenId === selection.gardenId) {
            const retained = retainedGarden;
            retainedGarden = null;
            loaded = await retained.ready;
        }
        loaded ??= await prepareGarden(selection.gardenId);
        if (closed) releaseGardenArt(loaded);
        else art = loaded;
    };
    try {
        await switchAdventureScene(scene, () => {
            if (selectedGarden !== selection || !art) throw new Error('Garden navigation was superseded');
            selection.art = art;
            beforeSwitch?.();
            selection.beforeSwitch?.();
        }, prepare);
    } finally {
        // The new map takes its own references during onLoad.
        closed = true;
        if (selectedGarden === selection && (!selection.art || selection.art === art)) selectedGarden = null;
        releaseGardenArt(art);
    }
}

let switchingScene = false;
async function switchAdventureScene(name: AdventureScene, beforeSwitch?: () => void, prepare?: () => Promise<void>): Promise<void> {
    switchingScene = true;
    const origin = director.getScene();
    const hub = name === 'GardenRanking' || name === 'Shop' || !!campPageForScene(name) || name === 'Backpack';
    const scene = sceneAsset(name);
    try {
        const bundle = await getAdventureSceneBundle(scene);
        await new Promise<void>((resolve, reject) => {
            let expired = false;
            let activate: (() => void) | undefined;
            const timeout = setTimeout(() => {
                expired = true;
                if (activate) director.off(Director.EVENT_END_FRAME, activate);
                reject(new Error(`Scene load timed out: ${name}`));
            }, 20000);
            const decoded = new Promise<SceneAsset>((done, fail) => bundle.loadScene(scene, (error, asset) => {
                if (error || !asset?.scene) fail(error || new Error(`Scene unavailable: ${name}`));
                else done(asset);
            }));
            // Decode the map and its scrolling templates together, keeping the outgoing scene visible.
            Promise.all([decoded, prepare?.()]).then(([asset]) => {
                if (expired) return;
                // Draw and present the outgoing page before activating the decoded destination.
                activate = () => {
                    clearTimeout(timeout);
                    try {
                        if (origin !== director.getScene()) throw new Error('Scene navigation was superseded');
                        beforeSwitch?.();
                        if (origin?.getComponentInChildren('GardenMapController') && hub) retainGardenForHub();
                        reconcileGameAccount(name);
                        returnedFromBattle = origin?.name === 'Battle' && (name === 'GardenMap' || name === 'AtlasMap');
                        director.runSceneImmediate(asset);
                        resolve();
                    } catch (error) { reject(error); }
                };
                director.once(Director.EVENT_END_FRAME, activate);
            }).catch(error => {
                clearTimeout(timeout);
                reject(error);
            });
        });
        if (!hub && name !== 'GardenMap') releaseGardenReturnAssets();
    } catch (error) {
        if (origin?.getComponentInChildren('GardenMapController') && hub) releaseGardenReturnAssets();
        throw error;
    } finally { switchingScene = false; }
}
