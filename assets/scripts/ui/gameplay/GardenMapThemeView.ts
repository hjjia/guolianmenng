import { _decorator, assetManager, CCFloat, CCInteger, CCObject, Component, Director, director, Enum, instantiate, Material, Node, Prefab, ScrollView, Sprite, SpriteFrame, UITransform, UIOpacity, Vec2, Vec3, isValid, view } from 'cc';
import { EDITOR } from 'cc/env';
import { gardenArtKey, GardenMapModel, gardenLoopWindow } from './GardenMapModel';
import { GardenLevelPointView } from './GardenLevelPointView';
import { GardenSegmentView, GARDEN_POINT_CLICK } from './GardenSegmentView';
import { GardenFrontierView, GardenFogTheme } from './GardenFrontierView';
import { GardenBackgroundLoop } from './GardenBackgroundLoop';
import { GardenMapContentView } from './GardenMapContentView';
import { acquireGardenLoop, adventureAssets } from './SceneNavigation';
import type { GardenMapArt } from './SceneNavigation';
import { currentHudInsets } from './SafeAreaLayout';

declare const Editor:{Message:{request(channel:string,message:string,...args:unknown[]):Promise<unknown>}};
const {ccclass,executeInEditMode,menu,property}=_decorator;
interface Lease {node:Node;prefabs:Prefab[];}
export const GARDEN_WINDOW_CHANGED='garden-window-changed';
/** Level node pools and viewport-driven background images are independent. */
@ccclass('GardenMapThemeView')
@executeInEditMode
@menu('UI/GardenMapThemeView')
export class GardenMapThemeView extends Component {
    @property({tooltip:'直接预览时的小园ID。运行时由入口导航传入。'}) previewGardenId='chapter.fruit.intro';
    @property previewInEditor=true;
    @property([SpriteFrame]) routeScenery:SpriteFrame[]=[];
    @property({type:[CCFloat],tooltip:'从下到上的各段背景高度，最后一张按原比例循环。'})
    routeSceneryHeights:number[]=[];
    @property(Material) routeTransition:Material|null=null;
    @property({type:[CCInteger],tooltip:'使用渐变的背景索引，从 0 开始。'})
    routeCrossfadeTiles:number[]=[];
    @property(Prefab) routeLandmarks:Prefab|null=null;
    @property({type:Prefab,tooltip:'原生滚动容器，根节点宽度和图层布局在此 Prefab 中调整。'}) contentTemplate:Prefab|null=null;
    @property({tooltip:'顶部固定界面的遮挡范围，另叠加设备安全区。'}) topInset=96;
    @property({tooltip:'底部固定界面的遮挡范围，另叠加设备安全区。'}) bottomInset=136;
    @property({tooltip:'关卡进入固定界面附近时的渐隐距离。'}) tokenFadeDistance=56;
    @property({tooltip:'渐隐区向固定界面内部延伸的距离。'}) tokenFadePadding=24;
    @property({tooltip:'定位关卡在视口中的高度比例，从底部计算。',range:[0,1]}) focusHeightRatio=.35;
    @property({tooltip:'切换后段迷雾的起始关号，0 表示不切换。'}) routeEndFogStart=0;
    @property({type:Enum(GardenFogTheme),tooltip:'后段背景对应的迷雾主题。'}) routeEndFogTheme=GardenFogTheme.Fruit;
    currentGardenId='';loading=false;lastError='';
    private version=0;private signature='';private current:Lease|null=null;
    private model:GardenMapModel|null=null;
    private boundModel:GardenMapModel|null=null;
    private boundHeight=-1;
    private hudViewport:{width:number;height:number;top:number;bottom:number}|null=null;
    private loops:GardenSegmentView[]=[];private frontier:Node|null=null;private loopCount=0;
    private loopStep=0;private loopLevels=0;private startHeight=0;
    private scenery:Node|null=null;
    private landmarks:Node|null=null;
    private background:GardenBackgroundLoop|null=null;
    private contentView:GardenMapContentView|null=null;
    private readonly authoredOpacity=new WeakMap<Node,number>();
    private route:{depth:number;x:number}[]=[];
    private original:{scroll:ScrollView;content:Node|null;active:boolean}|null=null;
    private readonly scrolling=():void=>this.bindWindow();
    private readonly resized=():void=>{this.hudViewport=null;};
    private readonly clicked=(number:string):void=>this.node.emit(GARDEN_POINT_CLICK,number);
    get currentContent():Node|null{return this.current?.node||null;}
    get portraitLayer():Node|null{return this.contentView?.portraits||null;}
    get segment():GardenSegmentView|null{return this.loops[0]||null;}
    get segments():GardenSegmentView[]{return this.loops;}
    get continuousRoute():boolean{return this.routeScenery.length>0;}
    protected onEnable():void{this.getComponent(ScrollView)?.node.on(ScrollView.EventType.SCROLLING,this.scrolling,this);view.on('canvas-resize',this.resized,this);if(EDITOR)this.refreshEditor();}
    protected update():void{if(EDITOR&&this.signature!==this.editorKey())this.refreshEditor();}
    protected onDisable():void{const scroll=this.getComponent(ScrollView);if(scroll?.node)scroll.node.off(ScrollView.EventType.SCROLLING,this.scrolling,this);view.off('canvas-resize',this.resized,this);this.clear();}
    protected onDestroy():void{this.clear();}
    private editorKey():string{return JSON.stringify([this.previewGardenId,this.previewInEditor,this.routeScenery.map(f=>f?.uuid),this.routeSceneryHeights,
        this.routeTransition?.uuid,this.routeCrossfadeTiles,this.routeLandmarks?.uuid,this.contentTemplate?.uuid,
        this.topInset,this.bottomInset,this.tokenFadeDistance,this.tokenFadePadding,this.focusHeightRatio,this.routeEndFogStart,this.routeEndFogTheme]);}
    private refreshEditor():void{this.signature=this.editorKey();if(!this.previewInEditor){this.clear();return;}void this.showGarden(this.previewGardenId);}
    async showGarden(id:string, prepared?:GardenMapArt):Promise<boolean>{
        const version=++this.version,prefabs:Prefab[]=[];let candidate:Node|null=null;
        this.loading=true;this.lastError='';
        try{
            const scroll=this.getComponent(ScrollView),parent=this.node.getChildByName('view');
            if(!scroll||!parent?.getComponent(UITransform))throw new Error('GardenMapThemeView需要放在带view的MapScroll节点。');
            if (prepared) {
                prepared.loop.addRef();
                prepared.frontier.addRef();
                prefabs.push(prepared.loop, prepared.frontier);
            }
            else {
                const loaded = await Promise.all([
                    EDITOR ? this.loadPrefab('layouts/' + gardenArtKey(id) + '/LoopA') : acquireGardenLoop(id),
                    this.loadPrefab('layouts/GardenFrontier', 'garden-map-ui'),
                ].map(request => request.then(prefab => ({ prefab, error: null }), error => ({ prefab: null, error }))));
                for (const item of loaded) if (item.prefab) prefabs.push(item.prefab);
                const failed = loaded.find(item => !item.prefab);
                if (failed) throw failed.error;
            }
            const [loopPrefab, fogPrefab] = prefabs;
            if(version!==this.version||!isValid(this,true)||!this.enabledInHierarchy)return false;
            if(!this.contentTemplate)throw new Error('地图未绑定 GardenMapContent.prefab。');
            candidate=instantiate(this.contentTemplate);candidate.active=false;
            const content=candidate.getComponent(GardenMapContentView);
            if(!content)throw new Error('地图容器缺少 GardenMapContentView。');
            content.validate();
            const templates=EDITOR?[loopPrefab]:[loopPrefab,loopPrefab,loopPrefab];
            const segments=templates.map((r,index)=>{
                const node=instantiate(r!),segment=node.getComponent(GardenSegmentView);node.parent=content.levels;
                if(!segment||segment.gardenId!==id||!segment.anchors.length||segment.anchors.some(a=>!a||!a.getComponentInChildren('GardenLevelPointView')))throw new Error('小园模板或关卡锚点不完整。');
                node.name='LoopA'+index;
                segment.firstNumber=1+index*segment.anchors.length;
                node.on(GARDEN_POINT_CLICK,this.clicked,this);return segment;
            });
            if(!(segments[0].loopStep>0))throw new Error('关卡模板的循环步长必须大于零。');
            const scenery=content.scenery!;
            const loop=segments[0],repeatSource=loop.node.getChildByName('Background')!;
            const background=new GardenBackgroundLoop(scenery,repeatSource,null,this.routeScenery,this.routeTransition,
                this.routeSceneryHeights,this.routeCrossfadeTiles);
            for(const segment of segments)for(const source of segment.node.children.filter(n=>['Background','EntryCap'].includes(n.name)))source.active=false;
            const landmarks=this.routeLandmarks?instantiate(this.routeLandmarks):null;
            if(landmarks)landmarks.parent=content.landmarks;
            const frontier=instantiate(fogPrefab);
            if(!frontier?.getComponent(GardenFrontierView))throw new Error('地图需要迷雾Prefab。');
            frontier.parent=content.frontier;frontier.active=false;
            if(EDITOR)candidate.hideFlags|=CCObject.Flags.DontSave|CCObject.Flags.LockedInEditor;
            if(!this.original){const node=scroll.content;const valid=node&&isValid(node,true)&&node.parent===parent?node:null;this.original={scroll,content:valid,active:valid?.active||false};}
            candidate.parent=parent;candidate.setPosition(0,parent.getComponent(UITransform)!.height/2);
            const old=this.current;
            if(this.original.content&&isValid(this.original.content,true))this.original.content.active=false;
            scroll.stopAutoScroll();scroll.content=candidate;candidate.active=true;
            this.current={node:candidate,prefabs:[...prefabs]};prefabs.length=0;candidate=null;
            this.scenery=scenery;this.background=background;this.landmarks=landmarks;this.contentView=content;
            this.currentGardenId=id;this.model=null;this.boundModel=null;this.boundHeight=-1;this.hudViewport=null;this.loops=segments;
            this.loopStep=this.loops[0].loopStep;this.loopLevels=this.loops[0].anchors.length;
            this.startHeight=Math.max(0,this.loops[0].getComponent(UITransform)!.height-this.loopStep);
            this.route=this.roadRoute(loop,background.tileHeight);
            this.frontier=frontier;this.frontier.active=false;
            content.setHeight(Math.max(this.startHeight,background.tileHeight));scroll.scrollToBottom(0);background.update();
            if(old)this.retire(old);return true;
        }catch(error){if(version===this.version){this.lastError=error instanceof Error?error.message:String(error);console.warn('[GardenMapThemeView]',this.lastError);}return false;}
        finally{if(candidate)this.retire({node:candidate,prefabs});else {for(const p of prefabs)p.decRef();}if(version===this.version)this.loading=false;}
    }
    render(model:GardenMapModel, initial?: { offset: number } | { stage: number }):void {
        if(model.gardenId!==this.currentGardenId||!this.current)return;
        this.model=model;this.boundModel=null;this.hudViewport=null;this.loopCount=Math.max(0,Math.ceil(model.maxPreview/this.loopLevels));
        // Playable preview endpoints need room to scroll below the fixed header.
        const height=this.startHeight+this.loopCount*this.loopStep+(model.unlockAll?this.loopStep:0);
        this.contentView!.setHeight(height);
        if (!initial) this.bindWindow();
        else if ('offset' in initial) this.restoreOffset(initial.offset);
        else this.focus(initial.stage);
    }
    private bindWindow():void {
        this.background?.update();
        if(!this.model||!this.current)return;
        const root=this.current.node,box=root.getComponent(UITransform)!,viewport=root.parent!.getComponent(UITransform)!;
        const center=box.height+box.convertToNodeSpaceAR(viewport.node.worldPosition).y;
        const indices=gardenLoopWindow(center,this.loopCount,this.loopStep,this.startHeight);
        const changedModel=this.boundModel!==this.model||this.boundHeight!==box.height;
        let changed=changedModel;
        this.loops.forEach((segment,slot)=>{
            const index=indices.find(i=>i%3===slot),active=index!==undefined,wasActive=segment.node.active;
            if(wasActive!==active){segment.node.active=active;changed=true;}if(index===undefined)return;
            const firstNumber=1+index*this.loopLevels;
            if(changedModel||!wasActive||segment.firstNumber!==firstNumber){
                changed=true;segment.firstNumber=firstNumber;
                segment.node.setPosition(0,-box.height+this.startHeight+(index+1)*this.loopStep);segment.render(this.model!);
            }
        });
        // Tokens, fog and marker move with content. Only rebind a recycled slot or new progress.
        if(changed){
            this.placeLevelAnchors();
            for(const index of indices)this.loops[index%3].node.setSiblingIndex(this.contentView!.levels!.children.length-1);
            if(this.frontier){
                const anchor=this.levelAnchor(this.model.maxPreview);this.frontier.active=!!anchor;
                if(anchor){
                    const fog=this.frontier.getComponent(GardenFrontierView)!;
                    const theme=this.continuousRoute&&this.routeEndFogStart>0&&this.model.maxPreview>=this.routeEndFogStart
                        ? this.routeEndFogTheme : this.segment!.frontierTheme;
                    fog.applyTheme(theme);fog.placeAfter(anchor);
                }
            }
            this.boundModel=this.model;this.boundHeight=box.height;
            this.node.emit(GARDEN_WINDOW_CHANGED);
        }
        this.fadeTokensAtHud();
    }
    /** Authored road coordinates guide tokens; they never control background recycling. */
    private roadRoute(segment:GardenSegmentView,height:number):{depth:number;x:number}[] {
        const width=this.background!.width,center=this.background!.roadCenterX;
        if(segment.roadPath.length)return segment.roadPath.map(point=>({depth:point.y*height,x:center+(point.x-.5)*width}));
        const points=segment.anchors.map(anchor=>({depth:-anchor.position.y,x:anchor.position.x}));
        const band=segment.getComponent(UITransform)!.height-segment.loopStep;
        for(const [samples,offset]of [[segment.roadTop,0],[segment.roadBottom,height-band]] as const){
            samples.forEach((sample,i)=>{
                const denominator=Math.max(1,samples.length*2-1);
                points.push({depth:offset+(i*2)*band/denominator,x:center+(sample.x-.5)*width});
                points.push({depth:offset+(i*2+1)*band/denominator,x:center+(sample.z-.5)*width});
            });
        }
        return points.sort((a,b)=>a.depth-b.depth);
    }
    private placeLevelAnchors():void {
        const background=this.background,root=this.currentContent;if(!background||!root||!this.route.length)return;
        const height=root.getComponent(UITransform)!.height;
        const sceneryBox=this.scenery!.getComponent(UITransform)!;
        for(const segment of this.loops)if(segment.node.activeInHierarchy&&segment.followRoad)for(const [index,anchor]of segment.anchors.entries()){
            const point=sceneryBox.convertToNodeSpaceAR(anchor.worldPosition);
            const y=height+point.y;
            const depth=background.roadDepth(y);
            let right=this.route.findIndex(point=>point.depth>=depth);if(right<0)right=this.route.length-1;
            const b=this.route[right],a=this.route[Math.max(0,right-1)],mix=Math.max(0,Math.min(1,(depth-a.depth)/Math.max(.001,b.depth-a.depth)));
            const x=a.x+(b.x-a.x)*mix+(segment.roadOffsetsX[index]||0);
            const world=sceneryBox.convertToWorldSpaceAR(new Vec3(x,point.y));
            const target=segment.getComponent(UITransform)!.convertToNodeSpaceAR(world);
            anchor.setPosition(target.x,anchor.position.y,anchor.position.z);
        }
    }
    levelAnchor(number:number):Node|null {
        for(const segment of this.segments)if(segment.node.activeInHierarchy){const anchor=segment.levelAnchor(number);if(anchor?.active)return anchor;}
        return null;
    }
    playCompletion(number:number):void { this.levelAnchor(number)?.getComponentInChildren(GardenLevelPointView)?.effect?.playCompletion(); }
    focus(number:number):void {
        const scroll=this.getComponent(ScrollView),root=this.currentContent;if(!scroll||!root)return;
        const box=root.getComponent(UITransform)!,viewport=root.parent!.getComponent(UITransform)!;
        const index=Math.floor((number-1)/this.loopLevels),template=this.loops[index%3];
        const anchor=template?.anchors[(number-1)%this.loopLevels];if(!anchor)return;
        const bottom=this.startHeight+(index+1)*this.loopStep+anchor.position.y;
        const max=scroll.getMaxScrollOffset().y,fromBottom=Math.max(0,Math.min(max,bottom-viewport.height*this.focusHeightRatio));
        scroll.stopAutoScroll();scroll.scrollToOffset(new Vec2(0,max-fromBottom),0);this.bindWindow();
    }
    restoreOffset(value:number):void {const scroll=this.getComponent(ScrollView);if(scroll){scroll.stopAutoScroll();scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(value,scroll.getMaxScrollOffset().y))),0);this.bindWindow();}}
    protected lateUpdate():void { if(this.current&&this.model)this.ensureCoverage();this.background?.update(); }
    private fadeTokensAtHud():void {
        const viewport=this.currentContent?.parent?.getComponent(UITransform);if(!viewport)return;
        // WeChat window/capsule queries are synchronous; refresh on model/viewport changes only.
        let insets=this.hudViewport;
        if(!insets||insets.width!==viewport.width||insets.height!==viewport.height){
            const hud=currentHudInsets();insets=this.hudViewport={width:viewport.width,height:viewport.height,top:hud.top,bottom:hud.bottom};
        }
        const bottom=viewport.convertToWorldSpaceAR(new Vec3(0,-viewport.height*viewport.anchorY)).y+this.bottomInset+insets.bottom;
        const top=viewport.convertToWorldSpaceAR(new Vec3(0,viewport.height*(1-viewport.anchorY))).y-this.topInset-insets.top;
        for(const segment of this.segments)if(segment.node.activeInHierarchy)for(const anchor of segment.anchors)if(anchor.active){
            const point=anchor.getComponentInChildren(GardenLevelPointView),opacity=point?.node.getComponent(UIOpacity);if(!opacity)continue;
            const distance=Math.min(anchor.worldPosition.y-bottom,top-anchor.worldPosition.y);
            if(!this.authoredOpacity.has(opacity.node))this.authoredOpacity.set(opacity.node,opacity.opacity);
            const alpha=this.authoredOpacity.get(opacity.node)!;
            const value=Math.round(alpha*Math.max(0,Math.min(1,(distance+this.tokenFadePadding)/Math.max(1,this.tokenFadeDistance))));
            if(opacity.opacity!==value)opacity.opacity=value;
            if(point?.effect)point.effect.enabled=value>0;
        }
    }
    /** Correct resized or stale scroll positions against the real viewport before a frame is drawn. */
    private ensureCoverage():void {
        const scroll=this.getComponent(ScrollView),root=this.currentContent,box=root?.getComponent(UITransform),viewport=root?.parent?.getComponent(UITransform);
        if(!scroll||!root||!box||!viewport)return;
        const minY=viewport.height*(1-viewport.anchorY)-box.height*(1-box.anchorY),maxY=-viewport.height*viewport.anchorY+box.height*box.anchorY;
        const y=Math.max(minY,Math.min(maxY,root.position.y)),x=viewport.width*(.5-viewport.anchorX)-box.width*(.5-box.anchorX);
        if(Math.abs(root.position.x-x)>.1||Math.abs(root.position.y-y)>.1){
            scroll.stopAutoScroll();root.setPosition(x,y,root.position.z);
            const offset=Math.max(0,Math.min(scroll.getMaxScrollOffset().y,y+box.height*(1-box.anchorY)-viewport.height*(1-viewport.anchorY)));
            scroll.scrollToOffset(new Vec2(0,offset),0);this.bindWindow();
        }
    }
    private async loadPrefab(path:string,bundleName='garden-map-art'):Promise<Prefab>{
        if(EDITOR){
            const uuid=await Editor.Message.request('asset-db','query-uuid','db://assets/bundles/'+bundleName+'/'+path+'.prefab');
            if(typeof uuid!=='string'||!uuid)throw new Error('请导入关卡地图模板。');
            return new Promise((resolve,reject)=>assetManager.loadAny<Prefab>(uuid,(e,p)=>{if(e||!p)reject(e||new Error(path));else{p.addRef();resolve(p);}}));
        }
        return adventureAssets.acquirePrefab(bundleName,path);
    }
    private clear():void {
        this.version++;this.loading=false;
        if(this.original&&isValid(this.original.scroll,true)){const node=this.original.content&&isValid(this.original.content,true)?this.original.content:null;this.original.scroll.content=node;if(node)node.active=this.original.active;}
        this.original=null;if(this.current)this.retire(this.current);this.current=null;this.contentView=null;this.scenery=null;this.background=null;this.landmarks=null;this.route=[];this.currentGardenId='';this.model=null;this.boundModel=null;this.boundHeight=-1;this.hudViewport=null;this.loops=[];this.frontier=null;
    }
    private retire(lease:Lease):void {if(isValid(lease.node,true)){lease.node.active=false;lease.node.removeFromParent();lease.node.destroy();}director.once(Director.EVENT_AFTER_DRAW,()=>{lease.prefabs.forEach(p=>p.decRef());});}
}
