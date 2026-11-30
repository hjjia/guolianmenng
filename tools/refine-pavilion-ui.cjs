#!/usr/bin/env node
/** One-time optical corrections after comparing the first running build with the approved art. */
const fs=require('fs'),{script,ref,vec,frame}=require('./lib/cocos-ui-authoring.cjs');
const dir='assets/bundles/growth-ui/prefabs',marker='art-handoff/fairyland-shared-ui-implementation-2026-11-26/native-refinement.json';
if(fs.existsSync(marker))throw Error('已完成，保留编辑器中的调整。');
const skins=new Map(['primary','secondary','tab','tab-selected','quantity','status'].map(name=>{const meta=JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/pavilion/'+name+'.webp.meta'));return[meta.uuid+'@f9941',meta.subMetas.f9941.userData];}));
const widget=(node,flags,extra={})=>({__type__:'cc.Widget',node:ref(node),_enabled:true,__prefab:null,_alignFlags:flags,_target:null,_left:0,_right:0,_top:0,_bottom:0,_horizontalCenter:0,_verticalCenter:0,_isAbsLeft:true,_isAbsRight:true,_isAbsTop:true,_isAbsBottom:true,_isAbsHorizontalCenter:true,_isAbsVerticalCenter:true,_originalWidth:0,_originalHeight:0,_alignMode:2,_lockFlags:0,...extra});
let changed=0;
for(const file of fs.readdirSync(dir).filter(n=>n.endsWith('.prefab'))){const d=JSON.parse(fs.readFileSync(dir+'/'+file));const component=(n,t)=>d[n]._components.map(r=>d[r.__id__]).find(o=>o.__type__===t);let dirty=false;
 if(file==='ShopProductItem.prefab'){
  component(1,'cc.UITransform')._contentSize.height=346;
  for(const node of d.filter(n=>n.__type__==='cc.Node')){
   if(node._name==='Panel')component(d.indexOf(node),'cc.UITransform')._contentSize.height=346;
   if(node._name==='Name')node._lpos.y=-218;
   if(node._name==='Buy'){node._lpos.y=-272;component(d.indexOf(node),'cc.UITransform')._contentSize.height=62;}
  }
 }
 const len=d.length;
 for(let i=1;i<len;i++){const n=d[i];if(n.__type__!=='cc.Node'||!n._components)continue;const spriteRef=n._components.find(r=>d[r.__id__].__type__==='cc.Sprite');if(!spriteRef)continue;const sprite=d[spriteRef.__id__],meta=skins.get(sprite._spriteFrame?.__uuid__);if(!meta||sprite._type!==1)continue;
  if(component(i,script('GrowthImageSlot'))||n._parent&&component(n._parent.__id__,script('GrowthImageSlot')))continue;
  const box=component(i,'cc.UITransform'),parent=n._parent&&d[n._parent.__id__];
  if(n._name==='Face'&&parent){const pb=component(n._parent.__id__,'cc.UITransform');box._contentSize={...pb._contentSize};if(!component(i,'cc.Widget')){n._components.push(ref(d.length));d.push(widget(i,45));}}
  const b=box._contentSize,k=b.height/meta.rawHeight,child=d.length,transform=child+1,align=child+2,slot=child+3;
  n._components=n._components.filter(r=>r!==spriteRef);n._children.push(ref(child));
  d.push({__type__:'cc.Node',_name:'Artwork',_objFlags:0,__editorExtras__:{},_parent:ref(i),_children:[],_active:true,_components:[ref(transform),spriteRef,ref(align)],_prefab:null,_lpos:vec(b.width/2,-b.height/2),_lrot:{__type__:'cc.Quat',x:0,y:0,z:0,w:1},_lscale:vec(k,k,1),_mobility:0,_layer:33554432,_euler:vec(),_id:''},{__type__:'cc.UITransform',node:ref(child),_enabled:true,__prefab:null,_contentSize:{__type__:'cc.Size',width:b.width/k,height:meta.rawHeight},_anchorPoint:{__type__:'cc.Vec2',x:.5,y:.5}},widget(child,18),{__type__:script('GrowthImageSlot'),node:ref(i),_enabled:true,__prefab:null,artwork:spriteRef,sliced:true,tiled:false,vertical:false,cover:false});
  n._components.push(ref(slot));sprite.node=ref(child);dirty=true;
 }
 if(dirty){fs.writeFileSync(dir+'/'+file,JSON.stringify(d,null,2)+'\n');changed++;}
}
fs.writeFileSync(marker,JSON.stringify({changed,corrections:['Protect leaf button caps with proportional sliced image slots','Increase tool purchase button height','Fit cosmetic purchase artwork to the authored button bounds']},null,2)+'\n');
console.log('Refined native capsule proportions in',changed,'prefabs.');
