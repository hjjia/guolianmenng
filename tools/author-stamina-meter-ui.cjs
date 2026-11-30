#!/usr/bin/env node
/** Targeted five-slot energy meters; keep existing layout and references outside the two additions. */
const fs=require('node:fs'),crypto=require('node:crypto');
const {UI,ref,script,frame}=require('./lib/cocos-ui-authoring.cjs');
const full='assets/bundles/gameplay-ui/global/stamina_full.webp',empty='assets/bundles/gameplay-ui/global/stamina_empty.webp';
function finish(ui,start){const end=ui.d.length;for(let i=start;i<end;i++){const o=ui.d[i],fileId=crypto.createHash('sha256').update('stamina-meter:'+ui.name+':'+i).digest('hex').slice(0,22);if(o.__type__==='cc.Node')o._prefab=ref(ui.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));else if(o.node)o.__prefab=ref(ui.add({__type__:'cc.CompPrefabInfo',fileId}));}}
function meter(ui,parent,w,h,spacing,startX){const slots=[];for(let i=0;i<5;i++)slots.push(ref(ui.image('StaminaSlot'+i,parent,full,w,h,startX+spacing*i,0).c));ui.comp(parent,script('StaminaMeterView'),{full:frame(full),empty:frame(empty),slots,previewLives:5});}
for(const[path,name]of[['assets/bundles/atlas-map-ui/AtlasCommonUI.prefab','AtlasCommonUI'],['assets/bundles/map-features/prefabs/StaminaPanel.prefab','StaminaPanel']]){
 const d=JSON.parse(fs.readFileSync(path)),u=new UI(name,720,1280);u.d=d;const start=d.length;
 if(name==='AtlasCommonUI'){
  const entry=d.findIndex(o=>o._name==='StaminaEntry'&&o.__type__==='cc.Node');if(entry<0)throw Error('Missing stamina entry');
  const box=d[d[entry]._components.find(r=>d[r.__id__].__type__==='cc.UITransform').__id__];box._contentSize.width=244;d[entry]._lpos.x=-220;
  d.find(o=>o._name==='StaminaEntryFace'&&o.__type__==='cc.Node')._active=false;
  d.find(o=>o._name==='StaminaEntryText'&&o.__type__==='cc.Node')._active=false;
  if(!d[entry]._components.some(r=>d[r.__id__].__type__===script('StaminaMeterView')))meter(u,entry,28,42,26,-106);
  for(let i=0;i<5;i++)d.find(o=>o._name==='StaminaSlot'+i&&o.__type__==='cc.Node')._lpos.x=-106+26*i;
  let recovery=d.findIndex(o=>o._name==='StaminaRecovery'&&o.__type__==='cc.Node');
  if(recovery<0){const label=u.label('StaminaRecovery',entry,'30:00',92,44,68,0,26);recovery=label.n;u.outline(recovery,'#27533E',1.5);}
  d[recovery]._active=false;
  d[d[entry]._components.find(r=>d[r.__id__].__type__===script('StaminaMeterView')).__id__].recoveryLabel=d[recovery]._components.find(r=>d[r.__id__].__type__==='cc.Label');
  const add=d.find(o=>o._name==='StaminaAdd'&&o.__type__==='cc.Node');if(add){add._active=false;d[add._components.find(r=>d[r.__id__].__type__==='cc.Label').__id__]._string='';}
  const legacy=d.find(o=>o._name==='StaminaEntryText'&&o.__type__==='cc.Node');d[legacy._components.find(r=>d[r.__id__].__type__==='cc.Label').__id__]._string='体力 5/5';
 }else{
  d.find(o=>o._name==='Balance'&&o.__type__==='cc.Node')._active=false;
  if(!d.some(o=>o._name==='StaminaMeter'&&o.__type__==='cc.Node')){const root=u.node('StaminaMeter',1,244,78,0,130);meter(u,root,52,78,48,-96);}
  const root=d.find(o=>o._name==='StaminaMeter'&&o.__type__==='cc.Node');d[root._components.find(r=>d[r.__id__].__type__==='cc.UITransform').__id__]._contentSize.width=244;
  for(let i=0;i<5;i++)d.find(o=>o._name==='StaminaSlot'+i&&o.__type__==='cc.Node')._lpos.x=-96+48*i;
  for(const name of ['Watch','Continue']){
   const button=d.find(o=>o._name===name&&o.__type__==='cc.Node');d[button._components.find(r=>d[r.__id__].__type__==='cc.UITransform').__id__]._contentSize.height=88;
   const face=d.find(o=>o._name===name+'Face'&&o.__type__==='cc.Node');d[face._components.find(r=>d[r.__id__].__type__==='cc.UITransform').__id__]._contentSize.height=176;
   const text=d.find(o=>o._name===name+'Text'&&o.__type__==='cc.Node');d[text._components.find(r=>d[r.__id__].__type__==='cc.UITransform').__id__]._contentSize.height=72;
   const label=d[text._components.find(r=>d[r.__id__].__type__==='cc.Label').__id__];label._fontSize=label._actualFontSize=29;label._lineHeight=37;
  }
  const note=d.find(o=>o._name==='Note'&&o.__type__==='cc.Node');d[note._components.find(r=>d[r.__id__].__type__==='cc.Label').__id__]._string='胜利不扣体力，失败消耗1格';
  const view=d.find(o=>o.__type__===script('FeaturePanelView'));
  for(const name of ['Paper','Title','StaminaMeter','Recovery','Daily','Note']){
   const index=d.findIndex(o=>o._name===name&&o.__type__==='cc.Node');if(!view.parts.some(r=>r.__id__===index))view.parts.push(ref(index));
  }
 }
 finish(u,start);fs.writeFileSync(path,JSON.stringify(d,null,2)+'\n');
}
console.log('Five matched gold/gray stamina slots authored');
require('./author-feature-dialog-shells.cjs').authorFeatureDialogs(['StaminaPanel']);
