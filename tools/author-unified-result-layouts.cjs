#!/usr/bin/env node
/** Native multi-goal dialogs and reward columns; controllers bind data without moving them. */
const fs=require('node:fs');
const {edit,save,write,imageFile,ink}=require('./lib/unified-ui-authoring.cjs');
const {ref,script,vec}=require('./lib/cocos-ui-authoring.cjs');
const marker='art-handoff/unified-ui-implementation-2026-11-30/native-result-layouts.json';
if(fs.existsSync(marker)||require('./lib/unified-ui-authoring.cjs').read('assets/bundles/dialog-ui/dialogs/DialogWin.prefab').some(o=>o._name==='RewardColumns'))throw Error('结算与目标布局已制作，请保留 Creator 调整。');
for(const key of ['Intro','Loss','Continue','Win']){
 const a=edit('assets/bundles/dialog-ui/dialogs/Dialog'+key+'.prefab'),{p,d,component}=a,v=d.find(o=>o.__type__===script('DialogContentView'));
 const find=(n,name)=>d[n]._name===name?n:(d[n]._children||[]).map(r=>find(r.__id__,name)).find(i=>i!==undefined);
 for(const row of v.sections){const section=row.__id__;
  if(key!=='Win'){
   const first=find(section,'RedGoal');if(first===undefined||find(section,'NativeGoals')!==undefined)continue;
   const parent=d[first]._parent.__id__,width=key==='Intro'?340:480,x=key==='Intro'?-80:0,group=p.u.node('NativeGoals',parent,width,112,x,d[first]._lpos.y);
   p.u.comp(group,'cc.Layout',{_layoutType:3,_resizeMode:0,_cellSize:{__type__:'cc.Size',width:(width-14)/3,height:52},_startAxis:0,_paddingLeft:0,_paddingRight:0,_paddingTop:0,_paddingBottom:0,_spacingX:7,_spacingY:5,_verticalDirection:1,_horizontalDirection:0,_constraint:2,_constraintNum:3});
   const slots=[],icons=[],counts=[];
   for(let i=0;i<6;i++){const w=(width-14)/3,n=p.u.node('GoalSlot_'+i,group,w,52),icon=p.u.image('Icon',n,imageFile('orders'),46,46,-w*.22,0),count=p.u.label('Count',n,'2',w*.51,50,w*.23,0,31,ink);d[icon.c]._isTrimmedMode=true;slots.push(ref(n));icons.push(ref(icon.c));counts.push(ref(count.c));}
   p.u.comp(group,script('BattleGoalListView'),{slots,icons,counts,completed:[]});
  }else{
   const rewards=find(section,'Rewards'),root=p.u.node('RewardColumns',rewards,516,150,0,0);p.u.comp(root,'cc.Layout',{_layoutType:1,_resizeMode:0,_spacingX:12,_paddingLeft:0,_paddingRight:0,_paddingTop:0,_paddingBottom:0,_horizontalDirection:0,_verticalDirection:1});
   for(const[type,iconName,valueName]of [['Coin','CoinIcon','CoinValue'],['Dew','DewIcon','DewValue'],['Experience','ExperienceIcon','ExperienceValue']]){
    const icon=find(section,iconName),value=find(section,valueName);
    let column=find(section,type+'Reward');if(column===undefined)column=p.u.node(type+'Reward',root,164,150);else a.reparent(column,root);
    d[column]._children=[];d[column]._lpos=vec();d[column]._lscale=vec(1,1,1);component(column,'cc.UITransform')._contentSize={__type__:'cc.Size',width:164,height:150};
    if(icon===undefined||value===undefined)throw Error('Missing reward '+type);
    d[icon]._parent=ref(column);d[column]._children.push(ref(icon));d[icon]._lpos=vec(0,32);d[icon]._lscale=vec(1,1,1);component(icon,'cc.UITransform')._contentSize={__type__:'cc.Size',width:86,height:86};
    const plate=p.u.image(type+'ValuePlate',column,imageFile('secondary'),158,48,0,-45,'#FFFFFF',true);
    d[value]._parent=ref(plate.n);d[plate.n]._children.push(ref(value));d[value]._lpos=vec();d[value]._lscale=vec(1,1,1);component(value,'cc.UITransform')._contentSize={__type__:'cc.Size',width:146,height:48};a.label(value,32);
    const index=v.artTargets.findIndex(r=>r.__id__===a.reference(icon,'cc.Sprite')?.__id__);if(index>=0){v.artBounds[index]={__type__:'cc.Vec2',x:86,y:86};v.artFitModes[index]=0;}
   }
   for(const name of ['CoinIcon','CoinValue','DewIcon','DewValue','ExperienceIcon','ExperienceValue']){const n=find(section,name);if(n===undefined)throw Error('Reward binding lost '+name);}
  }
 }
 save(a);
}
write(marker,{nativeGoals:6,nativeRewardColumns:3,rulesChanged:false});console.log('Saved native multi-goal and reward layouts.');
