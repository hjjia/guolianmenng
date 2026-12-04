import { AnimationClip, Asset, AssetManager, AudioClip, Font, Material, Prefab, SpriteFrame, Texture2D } from 'cc';
import { PieceKind } from '../../gameplay/model/BoardState';
import { ThemeDefinition, ThemeId, THEME_CATALOG, PiecePalette, themeForPalette } from '../../themes/ThemeCatalog';
import { PresentationStyle, PRESENTATION_STYLES } from '../../themes/PresentationCatalog';
import { AuthoredFeedback, FeedbackSound, SpecialSound } from './BoardFeedback';
import { installEditorTemplate, installTitleFont } from './EditorUI';
import type { GardenMechanicDefinition } from '../../gameplay/mechanics/MechanicTypes';
import type { BrookWaterShape } from '../../gameplay/mechanics/fruit/BrookWater';
import { loadAssetBundle } from './AssetBundleLoader';

export interface GameplayTheme {
    definition: ThemeDefinition;
    background: SpriteFrame;
    pieces: Record<PieceKind, { normal: SpriteFrame; selected: SpriteFrame }>;
}
export interface GameplayUIArt {
    brook?: Record<'channel_ready' | 'channel_dry' | 'channel_wet' | 'spring_ground' | 'tree_ground' | 'spring' | 'tree' | 'rock', SpriteFrame>;
    brookWater?: Record<BrookWaterShape, Material>;
    brookView?: { spring: Prefab; tree: Prefab; rock: Prefab; waterFront: Prefab; guide: Prefab };
    oceanShellOne?: SpriteFrame; oceanShellTwo?: SpriteFrame;
    oceanCoralDormant?: SpriteFrame; oceanCoralGrowing?: SpriteFrame; oceanCoralBloom?: SpriteFrame;
    tidalCrystal?: SpriteFrame;
    oceanReefOne?: SpriteFrame; oceanReefTwo?: SpriteFrame; oceanReefThree?: SpriteFrame; oceanBubbleConch?: SpriteFrame;
    oceanTideCounter?: SpriteFrame;
    oceanFlow?: Material;
    oceanCurve?: Material;
    oceanDryFlow?: Material; oceanDryCurve?: Material;
    oceanPearl?: SpriteFrame; oceanRoute?: SpriteFrame; oceanTideClosed?: SpriteFrame; oceanTideOpen?: SpriteFrame; oceanPort?: SpriteFrame;
    forestCamp?: SpriteFrame; forestEmblem?: SpriteFrame;
    forestRescueActor?:Prefab;
    forestBoardArt?: Prefab;
    forestFenceOne?: SpriteFrame; forestFenceTwo?: SpriteFrame; forestMushroom?: SpriteFrame; forestGateOpen?: SpriteFrame; forestGateClosed?: SpriteFrame; forestSwitch?: SpriteFrame; forestLog?: SpriteFrame; forestTreasure?: SpriteFrame; forestTreasureOpen?: SpriteFrame;
    frostReinforced?: SpriteFrame;
    iceCover: Prefab;
    routeGuidance: Prefab;
    boardLayers: Prefab;
    autoReshuffleNotice: Prefab;
    forestGrassOne?: SpriteFrame; forestGrassTwo?: SpriteFrame; forestPath?: SpriteFrame; forestRescued?: SpriteFrame; forestWaterGap?: SpriteFrame; forestBridgeDeck?: SpriteFrame; forestRescueFrame?: SpriteFrame;
    forestDeviceGround?: SpriteFrame; forestSwitchTile?: SpriteFrame;
    fruitDew: SpriteFrame; crate: SpriteFrame; crateReinforced: SpriteFrame;
    plantSeedling: SpriteFrame; plantGrowing: SpriteFrame; plantMature: SpriteFrame;
    cell: SpriteFrame; battleHeader:SpriteFrame; battleTray:SpriteFrame; victory: SpriteFrame; coin: SpriteFrame; hammer: SpriteFrame; shuffle: SpriteFrame;
    hint: SpriteFrame; panel: SpriteFrame; plaque: SpriteFrame; primary: SpriteFrame; secondary: SpriteFrame; starEmpty:SpriteFrame;
    presentation:PresentationStyle; energy:SpriteFrame; emblem:SpriteFrame; node:SpriteFrame; experience: SpriteFrame; badge: SpriteFrame; frost: SpriteFrame; star: SpriteFrame; bridge: SpriteFrame; modal: SpriteFrame;
    mapLeaf:SpriteFrame;mapPrimary:SpriteFrame;profileCrest:SpriteFrame;experienceBand:SpriteFrame;rewardShelf:SpriteFrame;rankRibbon:SpriteFrame;
}

/** Shared resources are reused across scenes; failed requests remain retryable. */
export class GameplayAssets {
    private bundles = new Map<string, AssetManager.Bundle>();
    private retained=new Set<Asset>();
    private pendingBundles = new Map<string, Promise<AssetManager.Bundle>>();
    private themes = new Map<string, Promise<GameplayTheme>>();
    private disposed = false;
    private skins=new Map<ThemeId,Promise<GameplayUIArt>>();
    private frames=new Map<string,Promise<SpriteFrame>>();
    private editorReady:Promise<void>|null=null;
    private dialogTemplates=new Map<string,Promise<void>>();
    private readyDialogs=new Set<string>();
    private effectsReady:Promise<{feedback:AuthoredFeedback;sounds:Record<FeedbackSound|SpecialSound,AudioClip>}>|null=null;

    dialogsReady(names:readonly string[]):boolean{return names.every(name=>this.readyDialogs.has(name));}
    editorUI(scope:'map'|'battle'='battle',requested?:readonly string[]):Promise<void>{
        if(!this.editorReady)this.editorReady=(async()=>{
            const bundle=await this.bundle('gameplay-ui');
            const font=await new Promise<Font>((resolve,reject)=>bundle.load('fonts/title',Font,(error,value)=>error||!value?reject(error||new Error('title font')):resolve(value)));
            installTitleFont(this.retain(font));
        })().catch(error=>{this.editorReady=null;throw error;});
        const names=requested||(scope==='map'?['Settings','Profile','Reset','Locked','Switch','LoadError']
            :['Settings','Profile','Intro','BattleGuide','Win','Loss','Continue','Restart','Switch','Shop','Chapter','Locked','Bridge','Reset','LoadError','Restore']);
        return Promise.all([this.editorReady,...names.map(name=>this.dialogTemplate(name))]).then(()=>{});
    }
    private dialogTemplate(name:string):Promise<void>{
        let ready=this.dialogTemplates.get(name);
        if(!ready){
            ready=this.bundle('dialog-ui').then(bundle=>new Promise<void>((resolve,reject)=>bundle.load('dialogs/Dialog'+name,Prefab,(error,prefab)=>{
                if(error||!prefab){reject(error||new Error(name));return;}
                installEditorTemplate('Business/Dialog'+name,this.retain(prefab));this.readyDialogs.add(name);resolve();
            }))).catch(error=>{this.dialogTemplates.delete(name);throw error;});
            this.dialogTemplates.set(name,ready);
        }
        return ready;
    }

    private async bundle(name: string): Promise<AssetManager.Bundle> {
        if (this.disposed) throw new Error('Screen disposed');
        const existing = this.bundles.get(name);
        if (existing) { this.bundles.set(name, existing); return existing; }
        let pending=this.pendingBundles.get(name);
        if(!pending){
            pending=loadAssetBundle(name).then(bundle=>{
                    if(this.disposed)throw new Error('Screen disposed');
                    this.bundles.set(name,bundle);return bundle;
                }).finally(()=>this.pendingBundles.delete(name));
            this.pendingBundles.set(name,pending);
        }
        return pending;
    }
    private retain<T extends Asset>(asset:T):T{
        if(this.disposed)throw new Error('Screen disposed');
        if(!this.retained.has(asset)){asset.addRef();this.retained.add(asset);}
        return asset;
    }

    async acquirePrefab(bundleName:string,path:string):Promise<Prefab>{
        const bundle=await this.bundle(bundleName);
        return new Promise((resolve,reject)=>bundle.load(path,Prefab,(error,prefab)=>{
            if(error||!prefab){reject(error||new Error(path));return;}prefab.addRef();resolve(prefab);
        }));
    }

    private loadFrame(bundle: AssetManager.Bundle, path: string): Promise<SpriteFrame> {
        return new Promise((resolve, reject) => bundle.load(path + '/spriteFrame', SpriteFrame, (error, frame) => {
            if (!error && frame) { resolve(frame); return; }
            bundle.load(path + '/texture', Texture2D, (textureError, texture) => {
                if (textureError || !texture) { reject(error || textureError); return; }
                const fallback = new SpriteFrame(); fallback.texture = texture; resolve(fallback);
            });
        }));
    }

    private frame(bundle:AssetManager.Bundle,path:string):Promise<SpriteFrame>{
        const key=bundle.name+'/'+path;let frame=this.frames.get(key);
        if(!frame){frame=this.loadFrame(bundle,path).then(value=>this.retain(value));this.frames.set(key,frame);frame.catch(()=>this.frames.delete(key));}return frame;
    }
    skin(id:ThemeId):Promise<GameplayUIArt>{
        let result=this.skins.get(id);if(result)return result;
        result=(async()=>{
            const [common,bundle]=await Promise.all([this.bundle('gameplay-ui'),this.bundle(THEME_CATALOG[id].bundleName)]);
            const keys=['panel','modal','plaque','primary','secondary','cell','star','star_empty','device','hint','hammer','shuffle','badge','energy','emblem','node','battle_header'];
            const [frames,globals,battleTray,iceCover,routeGuidance,boardLayers,autoReshuffleNotice]=await Promise.all([
                Promise.all(keys.map(key=>this.frame(bundle,'ui/'+key))),
                Promise.all(['coin','experience','frost_one','map_leaf','map_primary','profile_crest','experience_band','reward_shelf','rank_ribbon','crate','crate_reinforced','plant_seedling','plant_growing','plant_mature','fruit_dew','frost_two'].map(key=>this.frame(common,'global/'+key))),
                this.frame(common,'battle/'+(id==='ocean'?'pearl-tray':'wood-tray')),
                new Promise<Prefab>((resolve,reject)=>common.load('battle/IceCover',Prefab,(error,value)=>
                    error||!value?reject(error||new Error('IceCover')):resolve(value))).then(value=>this.retain(value)),
                new Promise<Prefab>((resolve,reject)=>common.load('route-guidance/RouteGuidance',Prefab,(error,value)=>
                    error||!value?reject(error||new Error('RouteGuidance')):resolve(value))).then(value=>this.retain(value)),
                new Promise<Prefab>((resolve,reject)=>common.load('battle/GameBoardLayers',Prefab,(error,value)=>
                    error||!value?reject(error||new Error('GameBoardLayers')):resolve(value))).then(value=>this.retain(value)),
                new Promise<Prefab>((resolve,reject)=>common.load('battle/AutoReshuffleNotice',Prefab,(error,value)=>
                    error||!value?reject(error||new Error('AutoReshuffleNotice')):resolve(value))).then(value=>this.retain(value))
            ]);
            const parts={} as Record<string,SpriteFrame>;keys.forEach((key,index)=>parts[key]=frames[index]);
            // These frames are shared by SIMPLE, FILLED, SLICED and grayscale renderers. Keep
            // their UVs stable; repacking a shared frame can leave another assembler's UVs stale.
            frames.forEach(frame=>frame.packable=false);
            for(const frame of [parts.panel,parts.modal]){
                frame.insetLeft=frame.insetRight=frame.originalSize.width*.22;
                frame.insetTop=frame.insetBottom=frame.originalSize.height*.24;
            }
            for(const frame of [parts.primary,parts.secondary]){
                frame.insetLeft=frame.insetRight=frame.originalSize.height*.45;
                frame.insetTop=frame.insetBottom=frame.originalSize.height*.32;
            }
            parts.plaque.insetLeft=parts.plaque.insetRight=parts.plaque.originalSize.height*.52;
            parts.plaque.insetTop=parts.plaque.insetBottom=parts.plaque.originalSize.height*.28;
            const [coin,experience,frost,mapLeaf,mapPrimary,profileCrest,experienceBand,rewardShelf,rankRibbon,crate,crateReinforced,plantSeedling,plantGrowing,plantMature,fruitDew,frostReinforced]=globals;
            mapPrimary.packable=false;mapPrimary.insetLeft=mapPrimary.insetRight=mapPrimary.originalSize.height*.47;mapPrimary.insetTop=mapPrimary.insetBottom=mapPrimary.originalSize.height*.32;
            rewardShelf.packable=false;rewardShelf.insetLeft=rewardShelf.insetRight=rewardShelf.originalSize.width*.25;rewardShelf.insetTop=rewardShelf.insetBottom=rewardShelf.originalSize.height*.2;
            battleTray.packable=false;
            const forestCamp = id === 'pet' ? await this.frame(await this.bundle('map-hud-ui'), 'art/camp') : undefined;
            if (forestCamp) forestCamp.packable = false;
            const [forestGrassOne, forestGrassTwo, forestPath, forestRescueFrame, forestFenceOne, forestFenceTwo, forestMushroom, forestGateOpen, forestGateClosed, forestSwitch, forestLog, forestTreasure, forestRescued, forestWaterGap, forestBridgeDeck, forestTreasureOpen, forestDeviceGround, forestSwitchTile] = id === 'pet'
                ? await Promise.all(['forest_grass_one_v2', 'forest_grass_two_v2', 'forest_route_v2', 'forest_waiting_v2', 'forest_fence_one', 'forest_fence_two', 'forest_mushroom', 'forest_gate_open', 'forest_gate_closed', 'forest_switch', 'forest_long_log', 'forest_treasure', 'forest_rescued_v2', 'forest_water_gap', 'forest_bridge_deck', 'forest_treasure_open', 'forest_device_ground', 'forest_switch_tile'].map(key => this.frame(bundle, 'ui/' + key))) : [];
            for (const frame of [forestGrassOne, forestGrassTwo, forestPath, forestRescueFrame, forestFenceOne, forestFenceTwo, forestMushroom, forestGateOpen, forestGateClosed, forestSwitch, forestLog, forestTreasure, forestRescued, forestWaterGap, forestBridgeDeck, forestTreasureOpen, forestDeviceGround, forestSwitchTile, frost, frostReinforced]) if (frame) frame.packable = false;
            let oceanFlow: Material | undefined, oceanCurve: Material | undefined, oceanDryFlow: Material | undefined, oceanDryCurve: Material | undefined;
            if (id === 'ocean') {
                const names = ['oceanPearl', 'oceanRoute', 'oceanTideClosed', 'oceanTideOpen', 'oceanPort', 'oceanTideCounter',
                    'oceanShellOne', 'oceanShellTwo', 'oceanReefOne', 'oceanReefTwo', 'oceanReefThree', 'oceanBubbleConch',
                    'oceanCoralDormant', 'oceanCoralGrowing', 'oceanCoralBloom'];
                const oceanFrames = await Promise.all(['pearl_v1', 'route_v2', 'tide_closed_v1', 'tide_open_v1', 'port_v1', 'tide_counter_v1',
                    'shell_one_v2', 'shell_two_v2', 'reef_one_v1', 'reef_two_v1', 'reef_three_v1', 'bubble_conch_v1',
                    'coral_dormant_v1', 'coral_growing_v1', 'coral_bloom_v1']
                    .map(key => this.frame(bundle, 'ui/ocean_' + key)));
                oceanFrames.forEach((frame, index) => { frame.packable = false; parts[names[index]] = frame; });
                oceanFlow = await new Promise<Material>((resolve, reject) => bundle.load('ui/OceanWaterFlow', Material,
                    (error, value) => error || !value ? reject(error || new Error('OceanWaterFlow')) : resolve(this.retain(value))));
                oceanCurve = await new Promise<Material>((resolve, reject) => bundle.load('ui/OceanWaterCurve', Material,
                    (error, value) => error || !value ? reject(error || new Error('OceanWaterCurve')) : resolve(this.retain(value))));
                [oceanDryFlow, oceanDryCurve] = await Promise.all(['OceanDryFlow','OceanDryCurve'].map(name => new Promise<Material>((resolve,reject) =>
                    bundle.load('ui/'+name,Material,(error,value) => error || !value ? reject(error || new Error(name)) : resolve(this.retain(value))))));
            }
            const forestEmblem = id === 'pet' ? await this.frame(common, 'global/forest_emblem') : undefined;
            const forestRescueActor=id==='pet'?await new Promise<Prefab>((resolve,reject)=>bundle.load('rescue/ForestRescueActor',Prefab,
                (error,value)=>error||!value?reject(error||new Error('ForestRescueActor')):resolve(this.retain(value)))):undefined;
            const [forestBoardArt, forestBoardLayers] = id === 'pet' ? await Promise.all(['ForestBoardArt', 'ForestBoardLayers'].map(name =>
                new Promise<Prefab>((resolve, reject) => bundle.load('board/' + name, Prefab,
                    (error, value) => error || !value ? reject(error || new Error(name)) : resolve(this.retain(value)))))) : [];
            if(id==='ocean')parts.tidalCrystal=await this.frame(common,'global/tidal_crystal');
            return {...parts,iceCover,routeGuidance,autoReshuffleNotice,boardLayers:forestBoardLayers||boardLayers,forestBoardArt,oceanFlow,oceanCurve,oceanDryFlow,oceanDryCurve,forestCamp,forestEmblem,forestRescueActor,forestFenceOne,forestFenceTwo,forestMushroom,forestGateOpen,forestGateClosed,forestSwitch,forestLog,forestTreasure,forestTreasureOpen,forestRescued,forestWaterGap,forestBridgeDeck,forestDeviceGround,forestSwitchTile,frostReinforced,forestGrassOne,forestGrassTwo,forestPath,forestRescueFrame,battleHeader:parts.battle_header,battleTray,starEmpty:parts.star_empty,bridge:parts.device,victory:parts.badge,fruitDew,coin,experience,frost,mapLeaf,mapPrimary,profileCrest,experienceBand,rewardShelf,rankRibbon,crate,crateReinforced,plantSeedling,plantGrowing,plantMature,presentation:PRESENTATION_STYLES[id]} as unknown as GameplayUIArt;
        })();this.skins.set(id,result);result.catch(()=>this.skins.delete(id));return result;
    }
    async battleSkin(id: ThemeId, mechanic?: GardenMechanicDefinition['kind']): Promise<GameplayUIArt> {
        if (mechanic !== 'brook-irrigation') return this.skin(id);
        const paths = ['channel_ready', 'channel_dry', 'channel_wet', 'spring_ground', 'tree_ground', 'spring', 'tree', 'rock'] as const;
        const [art, bundle] = await Promise.all([this.skin(id), this.bundle(THEME_CATALOG.fruit.bundleName)]);
        const load = <T extends Asset>(name: string, type: new (...args: any[]) => T): Promise<T> => new Promise((resolve, reject) =>
            bundle.load('brook/' + name, type, (error, value) => error || !value ? reject(error || new Error(name)) : resolve(this.retain(value))));
        const [frames, straight, curve, fork, tee, cross, spring, tree, rock, waterFront, guide] = await Promise.all([
            Promise.all(paths.map(path => this.frame(bundle, 'brook/' + path))),
            load('BrookWaterFlow', Material),
            load('BrookWaterCurve', Material),
            load('BrookWaterFork', Material),
            load('BrookWaterTee', Material),
            load('BrookWaterCross', Material),
            load('BrookSpring', Prefab),
            load('BrookTree', Prefab),
            load('BrookRock', Prefab),
            load('BrookWaterFront', Prefab),
            load('BrookGoalGuide', Prefab),
        ]);
        frames.forEach(frame => { frame.packable = false; });
        const brook = Object.fromEntries(paths.map((name, index) => [name, frames[index]])) as NonNullable<GameplayUIArt['brook']>;
        return { ...art, brook, brookWater: { straight, curve, fork, tee, cross }, brookView: { spring, tree, rock, waterFront, guide } };
    }
    async loadCommon(themeId: ThemeId = 'fruit', mechanic?: GardenMechanicDefinition['kind']): Promise<{ art:GameplayUIArt; feedback:AuthoredFeedback; sounds:Record<FeedbackSound|SpecialSound,AudioClip> }> {
        const [art,effects]=await Promise.all([this.battleSkin(themeId, mechanic),this.loadEffects()]);
        return {art,...effects};
    }
    private loadEffects():NonNullable<GameplayAssets['effectsReady']>{
        if(!this.effectsReady)this.effectsReady=this.readEffects().catch(error=>{this.effectsReady=null;throw error;});
        return this.effectsReady;
    }
    private async readEffects():Promise<{feedback:AuthoredFeedback;sounds:Record<FeedbackSound|SpecialSound,AudioClip>}>{
        const effects=await this.bundle('gameplay-effects');
        const prefab = (path: string): Promise<Prefab> => new Promise((resolve, reject) => effects.load(path, Prefab,
            (error, value) => error || !value ? reject(error || new Error(path)) : resolve(this.retain(value))));
        const clip = (path: string): Promise<AnimationClip> => new Promise((resolve, reject) => effects.load(path, AnimationClip,
            (error, value) => error || !value ? reject(error || new Error(path)) : resolve(this.retain(value))));
        const audio = (path: string): Promise<AudioClip> => new Promise((resolve, reject) => effects.load(path, AudioClip,
            (error, value) => error || !value ? reject(error || new Error(path)) : resolve(this.retain(value))));
        const normal = Promise.all([
            prefab('effects/connection/connection'), prefab('effects/clear/clear'), prefab('effects/collection/collection'), prefab('effects/score/score'),
            clip('effects/piece/selected'), clip('effects/piece/hide'), clip('effects/piece/landing'),
            audio('audio/select_piece'), audio('audio/clear_chain'), audio('audio/reveal_bridge'), prefab('effects/score/MoveRating'),
        ] as const);
        const special = Promise.all([
            prefab('effects/special/star/star'), clip('effects/special/star/star_preview'),
            clip('effects/special/star/star_fly'), clip('effects/special/star/star_arrive'), clip('effects/piece/special_idle'),
            prefab('effects/special/markers/line_marker'), prefab('effects/special/markers/cross_marker'), prefab('effects/special/markers/burst_marker'),
            prefab('effects/special/line/line_trigger'), prefab('effects/special/burst/burst_trigger'), prefab('effects/guide/hand'),
            new Promise<Font>((resolve,reject) => effects.load('effects/score/bonus_digits', Font,
                (error,value) => error || !value ? reject(error || new Error('bonus font')) : resolve(this.retain(value)))),
            audio('audio/special_star'), audio('audio/special_line'), audio('audio/special_cross'), audio('audio/special_burst'),
            clip('effects/victory/harvest_intro'), prefab('effects/victory/board_celebration'), clip('effects/special/star/star_bonus'),
            audio('audio/harvest_intro'), audio('audio/harvest_step'),
        ] as const);
        const [[connection, clear, collection, score, selected, hide, landing, selectSound, clearSound, bridgeSound, rating],
            [specialStar, preview, fly, arrive, idle, lineMarker, crossMarker, burstMarker, line, burst, hand,
            bonusFont, starSound, lineSound, crossSound, burstSound, harvestIntro, celebration, harvestLaunch, harvestSound, stepSound]] = await Promise.all([normal,special]);
        return {
            feedback: { rating, connection, clear, collection, score, selected, hide, landing,
                victory: { intro: harvestIntro, celebration, launch: harvestLaunch },
                special: { star: specialStar, preview, fly, arrive, idle, lineMarker, crossMarker, burstMarker, line, burst, hand, bonusFont } },
            sounds: { select: selectSound, clear: clearSound, bridge: bridgeSound, star: starSound,
                line: lineSound, cross: crossSound, burst: burstSound, harvest: harvestSound, step: stepSound } };
    }

    theme(id: ThemeId, palette?: PiecePalette): Promise<GameplayTheme> {
        const key = id + (palette ? ':' + Object.keys(palette).sort().map(kind => kind + '=' + palette[kind]).join(',') : '');
        const existing = this.themes.get(key);
        if (existing) { this.themes.delete(key); this.themes.set(key, existing); return existing; }
        const ready=this.readTheme(id, palette).catch(error=>{if (this.themes.get(key) === ready) this.themes.delete(key);throw error;});
        this.themes.set(key,ready);
        // Textures are shared in the frame cache; keep only eight recent palette wrappers.
        if (this.themes.size > 8) this.themes.delete(this.themes.keys().next().value!);
        return ready;
    }
    private async readTheme(id:ThemeId, palette?: PiecePalette):Promise<GameplayTheme>{
        const definition = themeForPalette(id, palette);
        const bundle = await this.bundle(definition.bundleName);
        const backgroundReady = this.frame(bundle, 'ui/battle');
        const pieces = {} as GameplayTheme['pieces'];
        const piecesReady=Promise.all((Object.keys(definition.appearances) as PieceKind[]).map(async kind => {
            const path = definition.appearances[kind].path;
            const [normal, selected] = await Promise.all([this.frame(bundle, path), this.frame(bundle, path + '_selected')]);
            pieces[kind] = { normal, selected };
        }));
        const [background]=await Promise.all([backgroundReady,piecesReady]);
        return { definition, background, pieces };
    }

    dispose(): void {
        this.disposed = true;
        for(const asset of this.retained)asset.decRef();
        this.retained.clear();
        this.bundles.clear(); this.themes.clear(); this.frames.clear(); this.skins.clear();
        this.dialogTemplates.clear();this.readyDialogs.clear();
        this.effectsReady=null;this.editorReady=null;
    }
}
