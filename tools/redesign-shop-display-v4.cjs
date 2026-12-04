#!/usr/bin/env node
/** One-time UI refinement; subsequent maintenance happens in Cocos, never at build time. */
const A=require('./lib/growth-ui-editor.cjs');
const {EditorUI:P,folder,ref,asset,script,metaUuid,fs,path,root}=A;
const {UI}=require('./lib/cocos-ui-authoring.cjs');
const marker=folder+'/shop-layout-v4.json';
if(fs.existsSync(path.join(root,marker)))throw Error('本轮商品展示已完成，请在Cocos中编辑，禁止覆盖。');
const read=file=>JSON.parse(fs.readFileSync(path.join(root,file)));
const write=(file,data)=>fs.writeFileSync(path.join(root,file),JSON.stringify(data,null,2)+'\n');
const backup=path.join(root,'temp/shop-display-v4-before');fs.mkdirSync(backup,{recursive:true});
for(const name of ['ShopProductItem','ShopCatalog','PurchaseDialog','LegacyDialog','CraftDialog','CraftSuccessDialog','AvatarDialog','RedeemDialog','SourceDialog','CosmeticDialog','StaminaDialog','CoinLifeDialog'])fs.copyFileSync(path.join(root,folder,'prefabs',name+'.prefab'),path.join(backup,name+'.prefab'));
function component(p,n,type){return p.u.d[n]._components.find(r=>p.u.d[r.__id__].__type__===type);}
function native(file){const a=read(file),s=720/390;const multiply=(o,keys)=>{for(const k of keys)if(typeof o[k]==='number')o[k]=Math.round(o[k]*s*1000)/1000;};for(const o of a){if(o.__type__==='cc.Node'&&o._lpos)multiply(o._lpos,['x','y']);if(o.__type__==='cc.UITransform')multiply(o._contentSize,['width','height']);if(o.__type__==='cc.Label')multiply(o,['_fontSize','_actualFontSize','_lineHeight']);if(o.__type__==='cc.LabelOutline')multiply(o,['_width']);if(o.__type__==='cc.Widget')for(const k of ['left','right','top','bottom','horizontalCenter','verticalCenter'])multiply(o,['_'+k]);}write(file,a);}
function compact(a){const used=new Set();function visit(v){if(Array.isArray(v))return v.forEach(visit);if(!v||typeof v!=='object')return;if('__id__'in v){if(!a[v.__id__])throw Error('Bad prefab reference '+v.__id__);if(!used.has(v.__id__)){used.add(v.__id__);visit(a[v.__id__]);}}else Object.values(v).forEach(visit);}visit(ref(0));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((v,i)=>[v,i]));const remap=v=>Array.isArray(v)?v.map(remap):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)])):v;return ids.map(i=>remap(a[i]));}
function product(avatar){
 const p=new P(avatar?'ShopAvatarItem':'ShopProductItem',142,176),r=p.root;
 if(avatar)p.image('Background',r,'SHOP-AVATAR-CARD',0,0,142,176);
 else p.image('Background',r,'SHOP-OPEN-TRAY',14,58,114,65);
 const icon=p.image('Icon',r,avatar?'AV-01':'BT-01',avatar?22:40,avatar?13:16,avatar?98:62,avatar?98:62);
 const detail=p.hit('Details',r,8,4,126,110);
 const name=p.text('Name',r,avatar?'花灵药师':'换位手套',9,117,124,22,14.5,avatar);
 if(!avatar)p.u.outline(name,'#593719',.7);
 let quantity=null,quantityBadge=null;
 if(!avatar){quantityBadge=p.node('QuantityBadge',r,99,83,28,17);p.image('QuantityFace',quantityBadge,'UI-R02',0,0,28,17,'sliced');quantity=p.text('Quantity',quantityBadge,'×1',1,0,26,17,10,true);}
 const tag=p.node('PermanentTag',r,avatar?91:88,12,40,17);p.image('Face',tag,'UI-R01',0,0,40,17,'sliced');p.text('TagText',tag,'永久',3,0,34,17,10);p.u.d[tag]._active=avatar;
 const buy=p.priceButton('Buy',r,'90',18,144,106,28,18),currency=p.u.d[buy]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name==='CurrencyIcon'),price=p.u.d[buy]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name==='Caption');
 p.u.comp(r,script('ShopProductItem'),{productName:component(p,name,'cc.Label'),productIcon:component(p,icon,script('GrowthImageSlot')),quantity:quantity===null?null:component(p,quantity,'cc.Label'),quantityBadge:quantityBadge===null?null:ref(quantityBadge),permanentTag:ref(tag),currencyIcon:component(p,currency,script('GrowthImageSlot')),price:component(p,price,'cc.Label'),buyButton:component(p,buy,'cc.Button'),detailButton:component(p,detail,'cc.Button')});native(p.save());
}
product(false);product(true);
{
 const file=folder+'/prefabs/ShopCatalog.prefab',a=read(file),view=a.find(o=>o.__type__===script('ShopCatalogView'));view.avatarItemTemplate=asset(metaUuid(folder+'/prefabs/ShopAvatarItem.prefab'),'cc.Prefab');write(file,a);
 const file2=folder+'/shop-catalog.json',data=read(file2);for(const p of data.products)p.permanent=['avatar','frame','scenery'].includes(p.kind);write(file2,data);
}
// Every commerce body mounts into the existing DialogShell, with its native source UUID.
const shellFile='assets/bundles/dialog-ui/layouts/DialogShell.prefab',shell=read(shellFile),shellRoot=shell[0].data.__id__;
const shellFrame=shell.find(o=>o.__type__===script('DialogSkinFrame'));
const fileId=o=>shell[o._prefab?.__id__??o.__prefab?.__id__].fileId;
for(const key of ['PurchaseDialog','LegacyDialog','CraftDialog','CraftSuccessDialog','AvatarDialog','RedeemDialog','SourceDialog','CosmeticDialog','StaminaDialog','CoinLifeDialog']){
 const file=folder+'/prefabs/'+key+'.prefab',a=read(file),rootNode=a[0].data.__id__,ui=new UI(key,720,1558);ui.d=a;
 const find=name=>a.findIndex(o=>o.__type__==='cc.Node'&&o._name===name),box=n=>a[n]._components.map(r=>a[r.__id__]).find(o=>o.__type__==='cc.UITransform');
 const panel=find('ModalPanel'),scroll=find('ModalScroll'),content=find('ModalContent'),dim=find('Dim');
 const titleNode=find('ModalTitle'),previewTitle=a[titleNode]._components.map(r=>a[r.__id__]).find(o=>o.__type__==='cc.Label')._string;
 const bodyHeight=box(content)._contentSize.height+32;
 // Retain the viewport/body nodes and their bindings; discard only the superseded paper chrome.
 a[rootNode]._components=a[rootNode]._components.filter(r=>a[r.__id__].__type__!==script('GrowthModalFit'));
 const animation=a[panel]._components.find(r=>a[r.__id__].__type__==='cc.Animation');a[panel]._components=a[panel]._components.filter(r=>r!==animation);
 a[panel]._children=[];const motion=ui.node('DialogMotion',panel,700,1100);if(animation){a[animation.__id__].node=ref(motion);a[motion]._components.push(animation);}
 a[dim]._components.map(r=>a[r.__id__]).find(o=>o.__type__==='cc.Sprite')._color=A.color('#101D28',175);
 const nested=ui.add({__type__:'cc.Node',_objFlags:0,__editorExtras__:{},_parent:ref(motion),_prefab:null});a[motion]._children.push(ref(nested));
 a[scroll]._parent=ref(nested);
 const widget=a[scroll]._components.map(r=>a[r.__id__]).find(o=>o.__type__==='cc.Widget');Object.assign(widget,{_alignFlags:21,_top:16,_bottom:16,_horizontalCenter:0});
 const target=ui.add({__type__:'cc.TargetInfo',localID:[fileId(shell.find(o=>o._name==='ContentRoot'))]}),mount=ui.add({__type__:'cc.MountedChildrenInfo',targetInfo:ref(target),nodes:[ref(scroll)]});
 const overrides=[];
 for(const [targetId,propertyPath,value]of [[fileId(shellFrame),['skin'],0],[fileId(shellFrame),['bodyHeight'],bodyHeight],[fileId(shell[shellFrame.titleLabel.__id__]),['_string'],previewTitle],[fileId(shell.find(o=>o._name==='Backdrop')),['_active'],false]]){
  const target=ui.add({__type__:'cc.TargetInfo',localID:[targetId]});overrides.push(ref(ui.add({__type__:'CCPropertyOverrideInfo',targetInfo:ref(target),propertyPath,value})));
 }
 const instance=ui.add({__type__:'cc.PrefabInstance',fileId:'commerceWorldShellV4'+key,prefabRootNode:ref(rootNode),mountedChildren:[ref(mount)],mountedComponents:[],propertyOverrides:overrides,removedComponents:[]});
 const info=ui.add({__type__:'cc.PrefabInfo',root:ref(nested),asset:asset(metaUuid(shellFile),'cc.Prefab'),fileId:fileId(shell[shellRoot]),instance:ref(instance),targetOverrides:null,nestedPrefabInstanceRoots:null});a[nested]._prefab=ref(info);
 a[a[rootNode]._prefab.__id__].nestedPrefabInstanceRoots=[ref(nested)];
 ui.comp(rootNode,script('GrowthDialogShell'),{shell:ref(nested),panel:ref(panel),bodyHeight,edgeMargin:20});
 const finished=ui.finish();write(file,compact(finished));
}
write(marker,{version:4,normalItem:'ShopProductItem',avatarItem:'ShopAvatarItem',shellPrefab:shellFile,permanentTag:true,ownedTextOnCards:false});A.meta(marker,'json',{ver:'1.0.0'});
console.log('Authored open trays, independent portrait cards and inherited map-style modal shells.');
