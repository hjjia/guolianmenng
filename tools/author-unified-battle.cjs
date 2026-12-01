#!/usr/bin/env node
/** Stage four: author static battle chrome and mechanic state bindings in the native HUD. */
const fs=require('node:fs');
const {edit,save,write,imageFile,ink,muted}=require('./lib/unified-ui-authoring.cjs');
const {ref,script,frame,color,vec}=require('./lib/cocos-ui-authoring.cjs');
const marker='art-handoff/unified-ui-implementation-2026-11-30/native-battle.json';
if(fs.existsSync(marker)||require('./lib/unified-ui-authoring.cjs').read('assets/bundles/gameplay-ui/layouts/BattleHUD.prefab').some(o=>o.__type__===script('BattleGoalListView')))throw Error('战斗原生资产已制作，请保留 Creator 调整。');
const a=edit('assets/bundles/gameplay-ui/layouts/BattleHUD.prefab'),{p,d,find,child,component,pose,widget,label}=a;
const node=(name,parent,w,h,x=0,y=0)=>p.u.node(name,parent,w,h,x,y);
function text(name,parent,value,x,y,w,h,size=24,hex=ink){const n=p.u.label(name,parent,value,w,h,x,y,size,hex).n;return n;}
function image(name,parent,key,x,y,w,h,sliced=false){return p.u.image(name,parent,imageFile(key),w,h,x,y,'#FFFFFF',sliced).n;}
const nativeSprite=(name,parent,x,y,w,h)=>image(name,parent,'orders',x,y,w,h);
const nativeButton=(n)=>{if(!component(n,'cc.Button'))p.u.button(n);};
const header=find('Header'),frameNode=find('BattleFrame'),goals=find('GoalCard'),bridge=find('BridgeDevice'),tray=find('BoosterTray');
widget(header,17,{_top:12});pose(frameNode,0,202,700,380);widget(frameNode,17,{_top:12});component(frameNode,'cc.Sprite')._spriteFrame=frame(imageFile('panel'));component(frameNode,'cc.Sprite')._type=1;
pose(goals,0,262,688,232);widget(goals,17,{_top:146});
const sign=find('LevelSign');pose(sign,0,-4,310,90);const wood=find('WoodSign');pose(wood,0,0,310,90);component(wood,'cc.Sprite')._spriteFrame=frame(imageFile('title'));
pose(find('ParkTitle'),0,0,268,65);label(find('ParkTitle'),36);pose(find('ChapterTitle'),0,50,330,35);label(find('ChapterTitle'),26,1,'#526E31');
const wallet=find('CoinWallet');image('WalletFace',wallet,'panel',0,0,154,48,true);d[wallet]._children.unshift(d[wallet]._children.pop());label(find('CoinValue'),27);a.remove(find('CoinValue'),'cc.LabelShadow');
component(find('Coin'),'cc.Sprite')._spriteFrame=frame(imageFile('coin'));component(find('SettingsGear'),'cc.Sprite')._spriteFrame=frame(imageFile('map-gear'));nativeButton(find('PauseButton'));
// The entire goal matrix is native. Its Layout owns reflow when goals become inactive.
const items=find('GoalItems');d[items]._children=[];pose(items,-219,-20,194,126);
p.u.comp(items,'cc.Layout',{_layoutType:3,_resizeMode:0,_cellSize:{__type__:'cc.Size',width:62,height:58},_startAxis:0,_paddingLeft:0,_paddingRight:0,_paddingTop:0,_paddingBottom:0,_spacingX:3,_spacingY:3,_verticalDirection:1,_horizontalDirection:0,_constraint:1,_constraintNum:3,_affectedByScale:false});
const slots=[],icons=[],counts=[],completed=[];
for(let i=0;i<6;i++){
 const slot=node('GoalSlot_'+i,items,62,58),icon=nativeSprite('Fruit',slot,0,10,37,37),count=text('Remaining',slot,'8',0,-19,60,27,27),done=image('Completed',slot,'selected',22,-15,20,20);d[done]._active=false;
 slots.push(ref(slot));icons.push(a.reference(icon,'cc.Sprite'));counts.push(a.reference(count,'cc.Label'));completed.push(ref(done));
}
p.u.comp(items,script('BattleGoalListView'),{slots,icons,counts,completed});
pose(find('ScoreStars'),-219,69,150,34);pose(find('ScoreShelf'),-219,96,170,32);label(find('ScoreValue'),27);
for(const n of d.filter(o=>o.__type__==='cc.Node'&&o._name.startsWith('PreviewScoreStar_')))n._name=n._name.replace('PreviewScoreStar_','ScoreStar_');
const gc=find('GoalsCaption');pose(gc,-219,-94,196,31);label(gc,25);
const mc=text('MechanicGoalCaption',goals,'关卡目标',-219,94,196,31,24);d[mc]._active=false;
const moves=find('MovesCard');a.remove(find('PetalRim'),'cc.Sprite');pose(find('MoveTitle'),0,-66,130,32);label(find('MoveTitle'),25);label(find('MoveValue'),70);
p.u.comp(moves,script('BattleMovesView'),{value:a.reference(find('MoveValue'),'cc.Label'),normal:color(ink),low:color('#BE3B25'),won:color('#4C7A35'),lowThreshold:3});
// Primitive bridge illustration + independently bound progress bar and count.
const art=find('BridgeArtwork');for(const name of ['BridgePlan','GrowingBridge']){const n=find(name);if(d[n]._parent.__id__!==art)a.reparent(n,art);pose(n,0,0,196,76);}
const fill=component(find('GrowingBridge'),'cc.Sprite');Object.assign(fill,{_type:3,_fillType:0,_fillStart:0,_fillRange:.33});component(find('BridgePlan'),'cc.Sprite')._useGrayscale=true;
const meter=node('BridgeMeter',bridge,208,18,0,-27);image('Track',meter,'secondary',0,0,208,18,true);const meterFill=image('Fill',meter,'primary',0,0,202,12,true);Object.assign(component(meterFill,'cc.Sprite'),{_type:3,_fillType:0,_fillRange:.33});
const bv=component(bridge,script('BattleBridgeView'));bv.useAuthoredLayout=true;bv.progressFill=a.reference(meterFill,'cc.Sprite');
for(const name of ['BridgeEnergy','BridgeCaption'])label(find(name),name==='BridgeEnergy'?26:24);
// Shared native center variants; rendering activates existing names and binds values only.
const crate=node('CrateGuide',bridge,218,184),collect=node('CollectionGuide',bridge,218,184),mechanic=node('MechanicGuide',bridge,218,184);d[crate]._active=d[collect]._active=d[mechanic]._active=false;
for(const [name,x]of [['SingleCrate',-40],['DoubleCrate',40]])nativeSprite(name,crate,x,27,64,64);
for(const [name,y,size,h]of [['CrateTitle',80,28,34],['CrateRule',-28,23,43],['CrateHelp',-69,20,30]])text(name,crate,'清除冰层',0,y,218,h,size);
nativeSprite('CollectionArtwork',collect,0,12,95,75);text('CollectionTitle',collect,'水果采收',0,76,218,36,29);text('CollectionRule',collect,'连接三个或更多同类水果',0,-42,218,45,23);text('CollectionNote',collect,'完成左侧的收集目标',0,-78,218,31,21);
const rows=[['GrowthTitle',83,30,36],['CombinedBridgeProgress',-45,23,33],['GrowthHelp',-79,20,32],['RescueTitle',76,28,34],['RescueProgress',31,34,43],['RescueHelp',-15,23,52],['RescueTap',-70,20,37],['DeviceTitle',84,29,34],['DeviceProgress',-35,25,34],['DeviceTap',-75,21,38],['DeliveryTitle',85,30,34],['DeliveryProgress',54,29,34],['TideForecast',-37,23,42],['DeliveryHelp',-79,20,35],['OptionalTitle',68,28,38],['OptionalNote',19,23,40]];
for(const[name,y,size,h]of rows){const n=text(name,mechanic,'状态说明',0,y,218,h,size);component(n,'cc.Label')._enableWrapText=true;d[n]._active=false;}
for(let i=0;i<2;i++){const r=node('PlantRow_'+i,mechanic,218,39,0,31-i*44);nativeSprite('Plant',r,-78,0,38,38);nativeSprite('Nutrient',r,-30,0,30,30);text('Progress',r,'1 / 3',41,0,100,36,28);d[r]._active=false;}
for(const[name,x,y,w,h]of [['DeviceIcon',0,25,100,64],['Gate_0',-55,25,66,58],['Gate_1',55,25,66,58],['ButtonMeaning',0,25,36,36],['PearlGoalIcon',-90,85,29,29],['OceanDevice',0,9,104,68]]){const n=nativeSprite(name,mechanic,x,y,w,h);d[n]._active=false;}
const dm=node('DeviceMeter',mechanic,190,12,0,-12);d[dm]._active=false;
for(let i=0;i<3;i++){const seg=node('Segment_'+i,dm,56,12,(i-1)*62,0);image('Track',seg,'secondary',0,0,56,12,true);image('Fill',seg,'primary',0,0,52,8,true);}
const finish=node('FinishExploration',mechanic,204,48,0,-48);image('Face',finish,'primary',0,0,204,48,true);text('FinishText',finish,'完成本关',0,0,192,44,27);nativeButton(finish);d[finish]._active=false;
// The warm tray, native stock badges and glows preserve all three tool actions.
component(find('TrayArtwork'),'cc.Sprite')._spriteFrame=frame(imageFile('panel'));component(find('TrayArtwork'),'cc.Sprite')._type=1;
widget(tray,20,{_bottom:22});
for(const name of ['HintTool','HammerTool','ShuffleTool']){
 const n=find(name),v=component(n,script('BattleBoosterView'));v.useAuthoredLayout=true;nativeButton(n);
 for(const key of ['SelectionGlow','StockBadge']){const item=child(n,key);a.remove(item,'cc.Graphics');image('Face',item,key==='SelectionGlow'?'selected':'round',0,0,key==='SelectionGlow'?116:43,key==='SelectionGlow'?116:43);d[item]._children.unshift(d[item]._children.pop());}
 const stock=child(child(n,'StockBadge'),'ToolStock');label(stock,25);a.remove(stock,'cc.LabelOutline');pose(stock,0,-1,70,34);
}
const toast=find('TransientMessage');image('Paper',toast,'panel',0,0,610,50,true);d[toast]._children.unshift(d[toast]._children.pop());label(find('GameplayMessage'),24);d[toast]._active=false;
save(a);write(marker,{nativeHud:a.file,goalSlots:6,mechanicStates:['collection','crate','ice','plants','plants+bridge','irrigation','rescue','enclosure','mushroom','gates','log','treasure','pearl','tide','coral','bubble'],rulesChanged:false});
console.log('Saved native battle chrome, goals and independent mechanic variants.');
