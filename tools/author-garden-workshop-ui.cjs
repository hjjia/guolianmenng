#!/usr/bin/env node
/** Targeted workshop and settlement additions; preserve existing node IDs and unrelated editor work. */
const fs=require('node:fs'),crypto=require('node:crypto');
const {UI,ref,script,vec}=require('./lib/cocos-ui-authoring.cjs');
const {meta}=require('./lib/map-feature-authoring.cjs');
const cream='assets/bundles/map-features/art/product.webp',primary='assets/bundles/theme-fruit/ui/primary.webp';
const badge='assets/bundles/gameplay-ui/global/harvest_badge.webp',dew='assets/bundles/gameplay-ui/global/fruit_dew.webp';
function finishNew(ui,start){const end=ui.d.length;for(let i=start;i<end;i++){const o=ui.d[i],id=crypto.createHash('sha256').update('workshop-ui-v1:'+ui.name+':'+i).digest('hex').slice(0,22);
 if(o.__type__==='cc.Node')o._prefab=ref(ui.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId:id,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));
 else if(o.node)o.__prefab=ref(ui.add({__type__:'cc.CompPrefabInfo',fileId:id}));}}
function extend(file,work){const ui=new UI(file,720,1280);ui.d=JSON.parse(fs.readFileSync(file));ui.root=1;const start=ui.d.length;if(!work(ui))return;finishNew(ui,start);fs.writeFileSync(file,JSON.stringify(ui.d,null,2)+'\n');}
function recipe(){const ui=new UI('WorkshopRecipeCard',594,190),fields=[],images=[],actions=[],parts=[];
 ui.image('Paper',1,cream,594,190,0,0,'#FFFFFF',true);
 for(const [name,file,x,size] of [['BadgeIcon',badge,-224,100],['DewIcon',dew,-90,35]]){const v=ui.image(name,1,file,size,size,x,25);images.push(ref(v.c));}
 for(const [name,value,x,y,w,size] of [['Title','丰收合成',90,57,340,31],['Recipe','30 果露 → 1 枚丰收徽章',100,15,350,24],['Note','徽章只兑换果园限定商品',95,-18,365,21]]){const l=ui.label(name,1,value,w,42,x,y,size,'#79502D');fields.push(ref(l.c));}
 for(const [name,title,x] of [['CraftOne','合成1枚',-95],['CraftFive','合成5枚',150]]){const n=ui.node(name,1,210,50,x,-65);actions.push(ref(ui.button(n)));const f=ui.image(name+'Face',n,primary,504,120,0,0,'#FFFFFF',true);ui.d[f.n]._lscale=vec(50/120,50/120,1);ui.label(name+'Text',n,title,190,42,0,0,25);parts.push(ref(n));}
 ui.comp(1,script('FeaturePanelView'),{fields,images,imageBounds:images.map(r=>{const s=ui.d[r.__id__],n=ui.d[s.node.__id__],b=ui.d[n._components[0].__id__]._contentSize;return{__type__:'cc.Vec2',x:b.width,y:b.height};}),actions,parts});
 const file='assets/bundles/map-features/prefabs/WorkshopRecipeCard.prefab';fs.writeFileSync(file,JSON.stringify(ui.finish(),null,2)+'\n');meta(file,'prefab');}
recipe();
extend('assets/bundles/map-features/prefabs/ShopContent.prefab',ui=>{
 if(ui.d.some(o=>o._name==='WorkshopBalances'))return false;
 const v=ui.d.find(o=>Array.isArray(o.imageBounds)),root=ui.node('WorkshopBalances',1,604,61,0,174.5);ui.widget(root,17,{_top:435,_horizontalCenter:0});v.parts.push(ref(root));
 for(const [id,file,x,title]of[['fruitDew',dew,-157,'果露 0'],['harvestBadge',badge,157,'丰收徽章 0']]){
  const face=ui.image('BalanceFace_'+id,root,cream,770,163,x,0,'#FFFFFF',true);ui.d[face.n]._lscale=vec(58/163,58/163,1);
  const a=ui.image('BalanceIcon_'+id,root,file,42,42,x-105,0);v.images.push(ref(a.c));v.imageBounds.push({__type__:'cc.Vec2',x:42,y:42});
  const l=ui.label('Balance_'+id,root,title,207,45,x+21,0,25,'#79502D');v.fields.push(ref(l.c));
 }
 const d=ui.d.find(o=>o._name==='DewBalance');d._active=false;return true;
});
extend('assets/bundles/dialog-ui/dialogs/DialogWin.prefab',ui=>{
 if(ui.d.some(o=>o._name==='DewReward'))return false;
 const body=ui.d.find(o=>Array.isArray(o.sectionStates));
 const plateNode=ui.d.find(o=>o._name==='CoinValuePlate');const findSprite=node=>node._components.map(r=>ui.d[r.__id__]).find(o=>o.__type__==='cc.Sprite')||node._children.map(r=>findSprite(ui.d[r.__id__])).find(Boolean);const plateSprite=findSprite(plateNode);
 const rewards=ui.d.map((o,i)=>o._name==='Rewards'?i:-1).filter(i=>i>=0);
 for(const parent of rewards){
  const root=ui.node('DewReward',parent,190,170,0,0);ui.d[root]._active=false;
  ui.image('DewIcon',root,dew,108,112,0,20);
  const labelRoot=ui.node('DewValuePlate',root,154,52,0,-58);
  const bg=ui.node('DewValueBackground',labelRoot,154,52);
  const spec=JSON.parse(JSON.stringify(plateSprite));delete spec.node;delete spec.__prefab;delete spec.__type__;delete spec._id;
  const sprite=ui.comp(bg,'cc.Sprite',spec);body.valueButtons.push(ref(sprite));
  const value=ui.label('DewValue',labelRoot,'+4',132,50,0,-1,44,'#79502D');body.bodyLabels.push(ref(value.c));
 }
 return true;
});
// Use the paired button artwork for shallow tabs. Product-card art has the wrong corner proportions.
const {frame}=require('./lib/cocos-ui-authoring.cjs');
for(const [file,tabs,prefix,selectedPrefix,defaultName]of[
 ['assets/bundles/map-features/prefabs/ShopContent.prefab',['Tools','Packs','Materials'],'TabFace','','Packs'],
 ['assets/bundles/map-features/prefabs/BackpackContent.prefab',['avatars','tools','materials'],'TabFace_','TabSelected_','avatars'],
])extend(file,ui=>{
 let changed=false;
 const component=(n,type)=>n._components.map(r=>ui.d[r.__id__]).find(o=>o.__type__===type);
 for(const [index,name]of tabs.entries()){
  const face=ui.d.find(o=>o._name===prefix+name),selected=ui.d.find(o=>o._name===(selectedPrefix?selectedPrefix+name:name+'Selected'));
  if(!face||!selected)throw Error('Missing tab artwork '+name);
  const parent=ui.d[face._parent.__id__],box=component(parent,'cc.UITransform')._contentSize;
  if(!selectedPrefix){box.width=190;parent._lpos.x=(index-1)*205;const w=component(parent,'cc.Widget');if(w)w._horizontalCenter=(index-1)*205;}
  for(const [node,file,nativeHeight]of[[face,'assets/bundles/theme-fruit/ui/secondary.webp',112],[selected,primary,120]]){
   const sprite=component(node,'cc.Sprite'),b=component(node,'cc.UITransform')._contentSize,scale=box.height/nativeHeight;
   const next={sprite:frame(file),width:box.width/scale,height:nativeHeight,scale,active:node===selected?name===defaultName:name!==defaultName};
   if(JSON.stringify(sprite._spriteFrame)!==JSON.stringify(next.sprite)||b.width!==next.width||b.height!==next.height||node._lscale.x!==scale||node._lscale.y!==scale||sprite._type!==1||sprite._sizeMode!==0||node._active!==next.active)changed=true;
   sprite._spriteFrame=next.sprite;sprite._type=1;sprite._sizeMode=0;b.width=next.width;b.height=next.height;node._lscale=vec(scale,scale,1);node._active=next.active;
  }
 }
 return changed;
});

console.log('Workshop, reward column and matching capped tab artwork authored');
