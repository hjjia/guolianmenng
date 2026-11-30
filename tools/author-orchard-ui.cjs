#!/usr/bin/env node
/** Targeted, idempotent orchard additions; existing map art and user layouts stay untouched. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {UI,ref,script,vec}=require('./lib/cocos-ui-authoring.cjs');
const {meta}=require('./lib/map-feature-authoring.cjs');
const folder='assets/bundles/map-features/prefabs/';
const cream='assets/bundles/map-features/art/product.webp',dew='assets/bundles/gameplay-ui/global/fruit_dew.webp';
const primary='assets/bundles/theme-fruit/ui/primary.webp';
function bind(ui,fields,images,actions,parts){ui.comp(ui.root,script('FeaturePanelView'),{fields,images,imageBounds:images.map(r=>{const s=ui.d[r.__id__],n=ui.d[s.node.__id__],b=ui.d[n._components[0].__id__]._contentSize;return{__type__:'cc.Vec2',x:b.width,y:b.height};}),actions,parts});}
function appendFinish(ui,start){const end=ui.d.length;for(let i=start;i<end;i++){const o=ui.d[i],fileId=crypto.createHash('sha256').update('orchard-ui-v1:'+ui.name+':'+i).digest('hex').slice(0,22);
 if(o.__type__==='cc.Node')o._prefab=ref(ui.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));
 else if(o.node)o.__prefab=ref(ui.add({__type__:'cc.CompPrefabInfo',fileId}));}}
function panel(){
 const ui=new UI('OrchardPanel',720,1280),fields=[],images=[],actions=[],parts=[];
 const label=(name,value,x,y,w=500,h=46,size=25,ink='#79502D')=>{const l=ui.label(name,ui.root,value,w,h,x,y,size,ink);fields.push(ref(l.c));return l;};
 const image=(name,file,w,h,x,y,sliced=false)=>{const v=ui.image(name,ui.root,file,w,h,x,y,'#FFFFFF',sliced);images.push(ref(v.c));return v;};
 const button=(name,caption,x,y,w=300)=>{const n=ui.node(name,ui.root,w,60,x,y);parts.push(ref(n));actions.push(ref(ui.button(n)));
  const frame=ui.image(name+'Face',n,primary,598,120,0,0,'#FFFFFF',true);ui.d[frame.n]._lscale=vec(w/598,w/598,1);
  const l=ui.label(name+'Text',n,caption,w-30,50,0,0,25);fields.push(ref(l.c));return n;};
 const scrim=ui.image('Scrim',ui.root,'assets/bundles/garden-map-ui/common/solid.png',720,1280,0,0,'#173928');ui.d[scrim.c]._color.a=224;ui.comp(scrim.n,'cc.BlockInputEvents');
 image('Paper',cream,616,1000,0,0,true);
 label('Title','果园收获',0,421,500,72,43,'#65401D');
 const close=ui.node('Close',ui.root,58,58,278,425);actions.push(ref(ui.button(close)));ui.image('CloseFace',close,cream,58,58,0,0,'#FFFFFF',true);ui.label('CloseText',close,'×',54,54,0,0,40,'#9D2D21');
 image('FruitDewIcon',dew,50,50,-222,333);label('Balance','果露 0',-115,333,168,50,29);
 button('ClaimDew','领取果露 ×3',150,333,230);
 for(const [name,y,h]of[['HarvestCard',180,190],['DailyCard',-36,190],['ExchangeCard',-235,156]])image(name,cream,548,h,0,y,true);
 label('HarvestTitle','丰收采收',0,248,490,46,30);label('HarvestStatus','继续探索，开启丰收采收',0,203,500,46,22);
 button('HarvestStart','开始丰收',0,125);
 label('DailyTitle','每日果园委托',0,30,490,46,30);label('DailyStatus','完成更多主线与丰收后开放',0,-12,500,40,21);
 label('Journal','丰收手册 0 / 3 · 累计完成另得果露3',0,-48,500,34,18);button('DailyStart','每日委托 · 果露2～4',0,-94);
 label('ExchangeTitle','果露兑换',0,-190,480,42,29);label('ExchangeNote','提示、重排与锤子，兑换后加入背包',0,-228,500,36,21);
 button('ExchangeMaterials','查看物资兑换',0,-277);
 label('Footer','未完成的主线可以随时继续',0,-367,520,42,21);
 button('Continue','返回地图',0,-465,350);
 bind(ui,fields,images,actions,parts);fs.writeFileSync(folder+'OrchardPanel.prefab',JSON.stringify(ui.finish(),null,2)+'\n');meta(folder+'OrchardPanel.prefab','prefab');
}
function extend(file,work){const data=JSON.parse(fs.readFileSync(file)),ui=new UI(path.basename(file,'.prefab'),720,1280);ui.d=data;ui.root=1;const start=data.length;
 if(!work(ui))return;appendFinish(ui,start);fs.writeFileSync(file,JSON.stringify(ui.d,null,2)+'\n');}
function shop(){extend(folder+'ShopContent.prefab',ui=>{
 if(ui.d.some(o=>o._name==='TabMaterials')){
  const view=ui.d.find(o=>Array.isArray(o.imageBounds)),tab=ui.d.findIndex(o=>o._name==='TabMaterials'),label=ui.d.findIndex(o=>o._name==='TabMaterialsLabel'),balance=ui.d.findIndex(o=>o._name==='DewBalance');let changed=false;
  if(!view.parts.some(r=>r.__id__===label)){view.parts.push(ref(label));changed=true;}
  if(!ui.d[tab]._components.some(r=>ui.d[r.__id__].__type__==='cc.Widget')){ui.widget(tab,17,{_top:515,_horizontalCenter:205});changed=true;}
  if(!ui.d[balance]._components.some(r=>ui.d[r.__id__].__type__==='cc.Widget')){ui.widget(balance,33,{_top:112,_right:30});ui.outline(balance,'#51321C',1);changed=true;}
  return changed;
 }
 const view=ui.d.find(o=>Array.isArray(o.imageBounds)),tab=ui.node('TabMaterials',1,190,58,205,96);view.parts.push(ref(tab));view.actions.push(ref(ui.button(tab)));
 const face=ui.image('TabFaceMaterials',tab,cream,190,58,0,0,'#FFFFFF',true);view.parts.push(ref(face.n));view.images.push(ref(face.c));view.imageBounds.push({__type__:'cc.Vec2',x:190,y:58});
 const selected=ui.image('MaterialsSelected',tab,primary,598,120,0,0,'#FFFFFF',true);ui.d[selected.n]._lscale=vec(190/598,190/598,1);view.parts.push(ref(selected.n));
 const l=ui.label('TabMaterialsLabel',tab,'物资兑换',180,45,0,0,26,'#79572C');view.fields.push(ref(l.c));
 view.parts.push(ref(l.n));ui.widget(tab,17,{_top:515,_horizontalCenter:205});
 const balance=ui.label('DewBalance',1,'果露 0',200,40,230,530,25);view.fields.push(ref(balance.c));ui.widget(balance.n,33,{_top:112,_right:30});ui.outline(balance.n,'#51321C',1);return true;
 });}
function camp(){extend('assets/bundles/atlas-map-ui/AtlasCommonUI.prefab',ui=>{
 const side=ui.d.find(o=>'campButton'in o);if(side.orchardButton)return false;
 const menu=side.menu.__id__,n=ui.node('OrchardEntry',menu,300,60,0,-100);side.orchardButton=ref(ui.button(n));
 const face=ui.image('OrchardEntryFace',n,primary,598,120,0,0,'#FFFFFF',true);ui.d[face.n]._lscale=vec(300/598,300/598,1);
 ui.image('OrchardEntryIcon',n,dew,38,38,-89,0);ui.label('OrchardEntryText',n,'丰收果园',198,46,22,0,27);return true;
 });}
panel();shop();camp();require('./author-feature-dialog-shells.cjs').authorFeatureDialogs(['OrchardPanel']);console.log('Orchard panel, material tab and camp entry authored');
