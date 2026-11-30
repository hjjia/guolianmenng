import { _decorator, CCFloat, Component, Enum, Node, UITransform, Vec2, Vec4, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import { GardenLevelPointView, GardenPointState, GardenPointTheme, GARDEN_LEVEL_CLICK } from './GardenLevelPointView';
import { GardenFogTheme, GardenFrontierView } from './GardenFrontierView';
import { GardenMapModel, gardenMapItem, GARDEN_LOOP_STEP } from './GardenMapModel';

const {ccclass,executeInEditMode,menu,property}=_decorator;
export const GARDEN_POINT_CLICK='garden-point-click';
@ccclass('GardenSegmentView')
@executeInEditMode
@menu('UI/GardenSegmentView')
export class GardenSegmentView extends Component {
    @property gardenId='chapter.fruit.intro';
    @property({type:Enum(GardenPointTheme)}) theme=GardenPointTheme.Fruit;
    @property({type:Enum(GardenFogTheme),tooltip:'本模板对应的迷雾主题。'}) frontierTheme=GardenFogTheme.Fruit;
    @property firstNumber=1;
    @property({tooltip:'关卡节点组的纵向步长，仅用于节点复用，不决定背景换位。'}) loopStep=GARDEN_LOOP_STEP;
    @property({type:[Node],tooltip:'按关号从低到高排列。位置直接在Cocos中调整。'}) anchors:Node[]=[];
    @property(Node) frontier:Node|null=null;
    @property({type:[Vec4],tooltip:'上沿道路的八组中心／宽度采样，按图像从上到下排列。'}) roadTop:Vec4[]=[];
    @property({type:[Vec4],tooltip:'下沿道路的八组中心／宽度采样，按图像从上到下排列。'}) roadBottom:Vec4[]=[];
    @property({type:[Vec2],tooltip:'原图道路中心线；x/y为相对图片宽高的坐标，仅用于关卡摆放。'}) roadPath:Vec2[]=[];
    @property({tooltip:'横向位置沿道路自动计算；关闭后直接使用锚点在编辑器中的位置。'}) followRoad=true;
    @property({type:[CCFloat],tooltip:'按锚点顺序排列的道路横向偏移。沿道路模式下在这里调整。'}) roadOffsetsX:number[]=[];
    private signature='';
    private listeners:{view:GardenLevelPointView;click:()=>void}[]=[];
    protected onEnable():void {
        if(EDITOR){this.preview();return;}
        this.anchors.forEach(anchor=>{const view=anchor.getComponentInChildren(GardenLevelPointView);if(!view)return;
            const click=():void=>this.node.emit(GARDEN_POINT_CLICK,view.numberLabel?.string);
            view.node.on(GARDEN_LEVEL_CLICK,click,this);this.listeners.push({view,click});});
    }
    protected onDisable():void{this.listeners.forEach(({view,click})=>{if(isValid(view,true)&&view.node)view.node.off(GARDEN_LEVEL_CLICK,click,this);});this.listeners=[];}
    protected update():void{if(EDITOR&&this.signature!==`${this.theme}:${this.firstNumber}`)this.preview();}
    render(model:GardenMapModel):void {
        if(model.gardenId!==this.gardenId)throw new Error('地图模板与小园不匹配。');
        this.anchors.forEach((anchor,index)=>{
            const item=gardenMapItem(model,this.firstNumber+index),point=anchor.getComponentInChildren(GardenLevelPointView);
            anchor.active=!!item;if(!item||!point)return;
            point.render({theme:this.theme,level:item.number,state:item.state==='passed'?GardenPointState.Passed:item.state==='current'?GardenPointState.Current:item.state==='unlocked'?GardenPointState.Unlocked:GardenPointState.Locked,
                stars:item.stars});
        });
        const last=model.levels[model.levels.length-1],anchor=last?this.anchors[last.number-this.firstNumber]:null;
        if(this.frontier&&this.frontier.parent===this.node){this.frontier.active=!!anchor;if(anchor){
            const fog=this.frontier.getComponent(GardenFrontierView)!;
            fog.applyTheme(this.frontierTheme,this.getComponent(UITransform)!.height);
            fog.placeAfter(anchor);
        }}
    }
    levelAnchor(number:number):Node|null{return this.anchors[number-this.firstNumber]||null;}
    private preview():void {
        this.signature=`${this.theme}:${this.firstNumber}`;
        this.anchors.forEach((anchor,index)=>{anchor.active=true;anchor.getComponentInChildren(GardenLevelPointView)?.render({theme:this.theme,level:this.firstNumber+index,state:index===0?GardenPointState.Current:GardenPointState.Locked,stars:0});});
        if(this.frontier)this.frontier.active=false;
    }
}
