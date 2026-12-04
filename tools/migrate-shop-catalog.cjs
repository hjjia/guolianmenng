#!/usr/bin/env node
/** One-time targeted migration. Normal builds never generate or overwrite Cocos UI. */
const A=require('./lib/growth-ui-editor.cjs');
const {EditorUI:P,folder,ref,asset,frame,script,metaUuid,fs,path,root}=A;
const marker=folder+'/shop-layout-v2.json';
if(fs.existsSync(path.join(root,marker)))throw Error('商店迁移已完成；请在Cocos中编辑，禁止重新生成覆盖。');
for(const name of ['ShopProductItem','ShopCategoryTab','ShopCatalog'])if(fs.existsSync(path.join(root,folder,'prefabs',name+'.prefab')))throw Error('保留已存在的Prefab：'+name);
const backup=path.join(root,'temp/shop-layout-v2-before');fs.mkdirSync(backup,{recursive:true});
fs.copyFileSync(path.join(root,folder,'prefabs/ShopUI.prefab'),path.join(backup,'ShopUI.prefab'));
fs.copyFileSync(path.join(root,'assets/scenes/Shop.scene'),path.join(backup,'Shop.scene'));
function component(p,n,type){return p.u.d[n]._components.find(r=>p.u.d[r.__id__].__type__===type);}
function native(file){const data=JSON.parse(fs.readFileSync(path.join(root,file))),scale=720/390;
 const multiply=(o,keys)=>{for(const k of keys)if(typeof o[k]==='number')o[k]=Math.round(o[k]*scale*1000)/1000;};
 for(const o of data){
  if(o.__type__==='cc.Node'&&o._lpos)multiply(o._lpos,['x','y']);
  if(o.__type__==='cc.UITransform')multiply(o._contentSize,['width','height']);
  if(o.__type__==='cc.Label')multiply(o,['_fontSize','_actualFontSize','_lineHeight']);
  if(o.__type__==='cc.Widget')for(const k of ['left','right','top','bottom','horizontalCenter','verticalCenter'])multiply(o,['_'+k]);
  if(o.__type__==='cc.Layout'){multiply(o,['_paddingLeft','_paddingRight','_paddingTop','_paddingBottom','_spacingX','_spacingY']);for(const k of ['_cellSize','_layoutSize'])if(o[k])multiply(o[k],['width','height']);}
 }
 fs.writeFileSync(path.join(root,file),JSON.stringify(data,null,2)+'\n');return data;
}
// The background and all overlay fields belong to this SAME item prefab.
{
 const p=new P('ShopProductItem',142,142*1491/1055),h=p.box(p.root)._contentSize.height;
 const bg=p.image('Background',p.root,'SHOP-ITEM',0,0,142,h);p.widget(bg,45);
 const name=p.text('Name',p.root,'换位手套',142*.16,h*.11,142*.68,h*.12,17,true);
 const icon=p.image('Icon',p.root,'BT-01',142*.17,h*.28,142*.66,h*.39);
 const detail=p.hit('Details',p.root,142*.14,h*.26,142*.72,h*.43);
 const quantity=p.text('Quantity',p.root,'×1',142*.69,h*.61,142*.19,h*.09,14);
 const summary=p.text('Summary',p.root,'已有0个',142*.13,h*.75,142*.74,h*.065,10,true);
 const buy=p.priceButton('Buy',p.root,'90',142*.16,h*.80,142*.68,h*.13,18);
 const currency=p.u.d[buy]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name==='CurrencyIcon');
 const price=p.u.d[buy]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name==='Caption');
 p.u.comp(p.root,script('ShopProductItem'),{productName:component(p,name,'cc.Label'),productIcon:component(p,icon,script('GrowthImageSlot')),quantity:component(p,quantity,'cc.Label'),summary:component(p,summary,'cc.Label'),currencyIcon:component(p,currency,script('GrowthImageSlot')),price:component(p,price,'cc.Label'),buyButton:component(p,buy,'cc.Button'),detailButton:component(p,detail,'cc.Button')});
 native(p.save());
}
{
 const p=new P('ShopCategoryTab',54,72);
 // Plain tinted Sprite panels are authored here; they are never drawn by business code.
 for(const [name,hex]of [['Normal','#69401E'],['Selected','#C9943F']]){
  const n=p.u.image(name,p.root,'assets/bundles/garden-map-ui/common/solid.png',54,72,0,0,hex).n;p.u.anchor(n,0,1);
  for(const [i,x,y,w,h]of [[0,0,0,54,1],[1,0,71,54,1],[2,0,0,1,72],[3,53,0,1,72]]){const border=p.u.image('GoldEdge'+i,n,'assets/bundles/garden-map-ui/common/solid.png',w,h,x,-y,'#D4AA5D').n;p.u.anchor(border,0,1);}
  if(name==='Selected')p.u.d[n]._active=false;
 }
 p.image('Icon',p.root,'BT-01',13,7,28,28);p.text('Caption',p.root,'道具',1,39,52,25,16);p.u.button(p.root);native(p.save());
}
{
 const p=new P('ShopCatalog',361,653),r=p.root;p.u.d[r]._lpos=A.vec(14,-169);p.widget(r,45,{_left:14,_right:15,_top:169,_bottom:22});
 const rail=p.scroll('CategoryScroll',r,0,0,61,653,405);p.widget(rail.node,13);
 p.layout(rail.content,2,9,{_paddingRight:7,_paddingBottom:10});p.u.comp(rail.content,script('GrowthList'),{itemTemplate:asset(metaUuid(folder+'/prefabs/ShopCategoryTab.prefab'),'cc.Prefab'),minimumItems:0});p.preview(rail.content,'ShopCategoryTab',5);
 const area=p.node('CatalogArea',r,70,0,291,653);p.widget(area,45,{_left:70});
 const heading=p.text('Heading',area,'道具补给',3,0,232,29,19);p.widget(heading,41,{_left:3,_right:55});
 const count=p.text('Count',area,'7件',240,0,48,29,11);p.widget(count,33,{_right:3});
 const sc=p.scroll('ProductScroll',area,0,33,291,620,700);p.widget(sc.node,45,{_top:33});p.layout(sc.content,2,5,{_paddingBottom:15});
 const filters=p.node('WorldFilters',sc.content,0,0,291,31);p.layout(filters,1,3);for(const [id,label]of [['all','全部'],['world.fruit','果园'],['world.pet','森林'],['world.ocean','海洋']]){const n=p.button('Filter_'+id,filters,label,0,0,70,30,true,14);p.choice(n);}p.u.d[filters]._active=false;
 const list=p.list('Products',sc.content,'ShopProductItem',291,0,2,4);p.preview(list,'ShopProductItem',7);
 const empty=p.text('EmptyState',sc.content,'好物正在准备中\n可以先逛逛其他分类',4,0,283,120,21,false,true);p.u.d[empty]._active=false;
 const defs=JSON.parse(fs.readFileSync(path.join(root,folder,'shop-catalog.json'))),ids=[...new Set([...defs.categories.map(c=>c.icon),...defs.products.flatMap(p=>[p.icon,p.price?.icon].filter(Boolean))])];
 p.u.comp(r,script('ShopCatalogView'),{catalog:asset(metaUuid(folder+'/shop-catalog.json'),'cc.JsonAsset'),categoryList:component(p,rail.content,script('GrowthList')),productList:component(p,list,script('GrowthList')),productScroll:component(p,sc.node,'cc.ScrollView'),heading:component(p,heading,'cc.Label'),count:component(p,count,'cc.Label'),worldFilters:ref(filters),emptyState:ref(empty),previewCategory:'tools',previewIconKeys:ids,previewIcons:ids.map(id=>frame(A.art(id)))});
 native(p.save());
}
// Replace only the old supply subtree. Keep the user's header and other pages intact.
const file=folder+'/prefabs/ShopUI.prefab',data=JSON.parse(fs.readFileSync(path.join(root,file))),page=data.findIndex(o=>o._name==='Page_supply'),nested=JSON.parse(fs.readFileSync(path.join(root,folder,'prefabs/ShopCatalog.prefab')));
const n=data.length,info=n+1,instance=n+2;
data.push({__type__:'cc.Node',_objFlags:0,__editorExtras__:{},_parent:ref(page),_prefab:ref(info)},
 {__type__:'cc.PrefabInfo',root:ref(n),asset:asset(metaUuid(folder+'/prefabs/ShopCatalog.prefab'),'cc.Prefab'),fileId:nested[nested[1]._prefab.__id__].fileId,instance:ref(instance),targetOverrides:null,nestedPrefabInstanceRoots:null},
 {__type__:'cc.PrefabInstance',fileId:'shopCatalogV2Instance',prefabRootNode:ref(1),mountedChildren:[],mountedComponents:[],propertyOverrides:[],removedComponents:[]});
data[page]._children=[ref(n)];
const shopNav=data.findIndex(o=>o._name==='ShopNavigation'),editor=data.find(o=>o.__type__===script('GrowthEditorView'));
data[shopNav]._active=false;editor.pageNavigation=ref(shopNav);editor.navigationPageKeys=['workshop','legacy','collection'];
const rootInfo=data[data[1]._prefab.__id__];rootInfo.nestedPrefabInstanceRoots=(rootInfo.nestedPrefabInstanceRoots||[]).concat(ref(n));
// Single full-size backdrop, proportional cover. Other scenes retain their own background.
const backdrop=data.find(o=>o._name==='GardenBackdrop'),slot=backdrop._components.map(r=>data[r.__id__]).find(o=>o.__type__===script('GrowthImageSlot'));
slot.vertical=false;slot.sliced=false;slot.cover=true;
const sprite=data[slot.artwork.__id__];sprite._spriteFrame=frame(A.art('SHOP-BG'));sprite._type=0;
data[sprite.node.__id__]._lscale=A.vec(1,1,1);
function compact(a){const seen=new Set();function visit(v){if(Array.isArray(v))return v.forEach(visit);if(!v||typeof v!=='object')return;if('__id__'in v){if(!seen.has(v.__id__)){seen.add(v.__id__);visit(a[v.__id__]);}}else Object.values(v).forEach(visit);}visit(ref(0));const ids=[...seen].sort((a,b)=>a-b),m=new Map(ids.map((v,i)=>[v,i]));const rewrite=v=>Array.isArray(v)?v.map(rewrite):v&&typeof v==='object'?'__id__'in v?ref(m.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rewrite(x)])):v;return ids.map(i=>rewrite(a[i]));}
// Remove old nested sample roots belonging to the discarded supply page.
const hierarchy=new Set();function children(id){hierarchy.add(id);for(const r of data[id]._children||[])children(r.__id__);}children(1);
rootInfo.nestedPrefabInstanceRoots=rootInfo.nestedPrefabInstanceRoots.filter(r=>hierarchy.has(r.__id__));
fs.writeFileSync(path.join(root,file),JSON.stringify(compact(data),null,2)+'\n');
// Keep collection/workshop reachable outside the shop's product categories.
{
 const p=new P('BackpackDestinations',635.077,78);p.layout(p.root,1,14.77);
 p.button('OpenWorkshop',p.root,'合成工坊',0,0,310.15,66.462,false,36);
 p.button('OpenCollection',p.root,'旅途收藏',0,0,310.15,66.462,false,36);
 const target=p.save(),nested=JSON.parse(fs.readFileSync(path.join(root,target)));
 const file=folder+'/prefabs/BackpackUI.prefab',a=JSON.parse(fs.readFileSync(path.join(root,file)));
 fs.copyFileSync(path.join(root,file),path.join(backup,'BackpackUI.prefab'));
 const page=a.find(o=>o._name==='Page_backpack'),scroll=a[page._children[0].__id__],content=scroll._children.map(r=>r.__id__).find(i=>a[i]._name==='Content'),n=a.length;
 a.push({__type__:'cc.Node',_objFlags:0,__editorExtras__:{},_parent:ref(content),_prefab:ref(n+1)},
  {__type__:'cc.PrefabInfo',root:ref(n),asset:asset(metaUuid(target),'cc.Prefab'),fileId:nested[nested[1]._prefab.__id__].fileId,instance:ref(n+2),targetOverrides:null,nestedPrefabInstanceRoots:null},
  {__type__:'cc.PrefabInstance',fileId:'backpackDestinationsV2',prefabRootNode:ref(1),mountedChildren:[],mountedComponents:[],propertyOverrides:[],removedComponents:[]});
 a[content]._children.push(ref(n));a[a[1]._prefab.__id__].nestedPrefabInstanceRoots.push(ref(n));
 fs.writeFileSync(path.join(root,file),JSON.stringify(a,null,2)+'\n');
}
fs.writeFileSync(path.join(root,marker),JSON.stringify({version:2,sharedProductViewport:true,designWidth:720,itemPrefab:'ShopProductItem',categories:5},null,2)+'\n');A.meta(marker,'json',{ver:'1.0.0'});
console.log('Migrated only Shop supply to shared catalog and complete product item prefabs.');
