#!/usr/bin/env node
/** Native shop redesign and an inherited header shared with both map types. */
const fs=require('node:fs'),crypto=require('node:crypto');
const {edit,save,read,write}=require('./lib/unified-ui-authoring.cjs');
const {mountPrefab}=require('./lib/unified-prefab-composition.cjs');
const {script,ref,frame,metaUuid,color}=require('./lib/cocos-ui-authoring.cjs');
const base='art-handoff/shop-redesign-2026-12-01',receipt=base+'/native-changes.json';
if(fs.existsSync(receipt))throw Error('Shop redesign already applied; preserve editor changes.');
const art=key=>'assets/bundles/growth-ui/shop-redesign/'+key+'.webp';
const growth=key=>'assets/bundles/growth-ui/unified/'+key+'.webp';
const paint=key=>'assets/bundles/growth-ui/repainted/'+key+'.webp';
const changed=[];
function finish(a){save(a);changed.push(a.file);}
function skin(a,n,file,{sliced=false,vertical=false,cover=false,corners=false}={}){
 const slot=a.component(n,script('GrowthImageSlot'));
 const sprite=slot?a.d[slot.artwork.__id__]:a.component(n,'cc.Sprite');
 if(!sprite)throw Error('Missing native image '+a.d[n]._name);
 Object.assign(sprite,{_spriteFrame:frame(file),_color:color(),_type:sliced||vertical?1:0});
 if(slot)Object.assign(slot,{sliced,vertical,cover,fitSlicedCorners:corners,tiled:false});
}
function picture(a,name,parent,file,x,y,w,h,options={}){
 const n=a.p.node(name,parent,x,y,w,h),image=a.p.u.image('Artwork',n,file,w,h,w/2,-h/2);
 a.widget(image.n,18);a.p.u.comp(n,script('GrowthImageSlot'),{artwork:ref(image.c),sliced:false,vertical:false,cover:false});skin(a,n,file,options);return n;
}
function font(a,n,size,align=1){a.label(n,size,align);Object.assign(a.component(n,'cc.Label'),{_fontFamily:'GuolianmengPlayfulUI',_font:{__uuid__:metaUuid('assets/bundles/gameplay-ui/fonts/title.ttf'),__expectedType__:'cc.TTFFont'},_isSystemFontUsed:false,_isBold:false});}
function button(a,n,x,y,w,h){
 a.pose(n,x,y,w,h);const face=a.child(n,'Face');a.pose(face,0,0,w,h);skin(a,face,paint('painted-continue-button'),{sliced:true});a.widget(face,45);
 const label=a.child(n,'Caption');a.pose(label,44,0,w-52,h);a.widget(label,45,{_left:44,_right:8});font(a,label,29);
 const coin=a.child(n,'CurrencyIcon');if(coin!==undefined){a.pose(coin,10,(h-34)/2,34,34);skin(a,coin,growth('coin'));}
 return label;
}
function itemPanel(a,w,h){
 a.pose(1,0,0,w,h);const panel=a.find('Panel'),card=a.child(panel,'Card');a.pose(panel,0,0,w,h);a.pose(card,0,0,w,h);a.widget(card,45);skin(a,card,art('shop-product-card-v2'),{sliced:true,corners:true});
}
function stateCaption(a,buy){
 const box=a.component(buy,'cc.UITransform')._contentSize,n=a.text('StateCaption',buy,'解锁条件',8,0,box.width-16,box.height,27);
 a.widget(n,45,{_left:8,_right:8});font(a,n,27);a.d[n]._active=false;
 const view=a.component(1,script('ShopProductItem'));view.stateCaption=a.reference(n,'cc.Label');view.coinCurrencyFrame=frame(growth('coin'));
}
{
 const a=edit('UnifiedPageHeader');a.pose(1,0,0,720,112);
 const back=a.find('Return');a.pose(back,16,29,76,76);const face=a.child(back,'Face');a.pose(face,0,0,76,76);
 skin(a,face,'assets/bundles/garden-map-ui/common/solid.png');a.d[a.component(face,script('GrowthImageSlot')).artwork.__id__]._customMaterial={__uuid__:metaUuid('assets/bundles/growth-ui/RoundPaperButton.mtl'),__expectedType__:'cc.Material'};
 a.d[a.child(back,'Caption')]._active=false;picture(a,'BackArrow',back,art('shop-back-arrow-v2'),17,18.5,42,36);
 const title=a.find('TitlePlaque');a.pose(title,103,20,247,97);a.remove(title,'cc.Sprite');
 const titleArt=a.p.u.image('Artwork',title,paint('painted-header-title'),247,97,123.5,-48.5);a.widget(titleArt.n,18);a.p.u.comp(title,script('GrowthImageSlot'),{artwork:ref(titleArt.c),sliced:false});
 const text=a.find('PageTitle');a.pose(text,135,41,184,62);font(a,text,35);
 const stamina=a.find('Stamina'),entry=a.p.node('StaminaEntry',1,382,45,132,50);a.reparent(stamina,entry);a.pose(stamina,0,0,132,50);
 a.pose(a.child(stamina,'Face'),0,0,132,50);skin(a,a.child(stamina,'Face'),paint('painted-resource-pill'),{sliced:true});
 a.pose(a.child(stamina,'LifeIcon'),-9,-5,43,60);skin(a,a.child(stamina,'LifeIcon'),growth('energy'));
 const count=a.child(stamina,'Caption');a.pose(count,27,0,100,50);a.widget(count,45,{_left:27,_right:5});font(a,count,30);
 a.pose(a.find('WalletFace'),546,45,154,50);skin(a,a.find('WalletFace'),paint('painted-resource-pill'),{sliced:true});
 a.pose(a.find('WalletCoin'),527,38,60,60);skin(a,a.find('WalletCoin'),growth('coin'));
 a.pose(a.find('Coins'),580,45,109,50);font(a,a.find('Coins'),30);
 a.p.u.comp(1,script('SharedPageHeaderView'),{title:a.reference(text,'cc.Label'),coins:a.reference(a.find('Coins'),'cc.Label'),staminaCount:a.reference(count,'cc.Label'),returnButton:a.reference(back,'cc.Button'),staminaButton:a.reference(stamina,'cc.Button')});
 finish(a);
}
for(const file of ['assets/bundles/atlas-map-ui/AtlasHeader.prefab','assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab']){
 const a=edit(file),world=file.includes('AtlasHeader'),view=a.component(1,script('MapHeaderView'));
 for(const name of ['TitlePlaque','PageTitle','WalletFace','Coin','Coins',...(world?[]:['BackToWorld'])])a.detach(a.find(name));
 Object.assign(view,{levelLabel:null,coinsLabel:null,coinIcon:null,pageTitle:null,backButton:null,backLabel:null,alignCoinToText:false,sharedTitleShowsLevel:world});
 const root=mountPrefab(a,1,'UnifiedPageHeader','SharedHeader');view.sharedHeaderRoot=ref(root);
 if(!world)Object.assign(a.component(1,script('GardenMapNavigationView')),{sharedHeaderRoot:ref(root),titleLabel:null,worldButton:null});
 const info=a.d[a.d[root]._prefab.__id__],instance=a.d[info.instance.__id__],source=edit('UnifiedPageHeader');
 function override(id,type,property,value){const object=type?source.component(id,type):source.d[id],prefab=type?object.__prefab:object._prefab,target=a.p.u.add({__type__:'cc.TargetInfo',localID:[source.d[prefab.__id__].fileId]});instance.propertyOverrides.push(ref(a.p.u.add({__type__:'CCPropertyOverrideInfo',targetInfo:ref(target),propertyPath:[property],value})));}
 override(1,'cc.Widget','_top',35);
 if(world)override(source.find('Return'),null,'_active',false);else override(source.find('Return'),null,'_name','BackToWorld');
 a.d[1]._children=[ref(root),...a.d[1]._children.filter(r=>r.__id__!==root)];finish(a);
}
{
 const a=edit('assets/bundles/atlas-map-ui/AtlasCommonUI.prefab'),side=a.component(1,script('MapSideActionsView')),old=a.find('StaminaEntry');
 side.legacyStaminaRoot=ref(old);a.d[old]._active=false;finish(a);
}
{
 const a=edit('ShopUI'),slot=a.find('GardenBackdrop');skin(a,slot,art('shop-landscape-v2'),{cover:true});
 const hero=a.find('ShopHero');a.pose(hero,0,114,720,260);skin(a,hero,art('shop-counter-v2'));
 a.component(1,script('GrowthEditorView')).layoutRevision=5;finish(a);
}
{
 const a=edit('ShopCategoryTab');a.pose(1,0,0,216,80);
 a.pose(a.find('Normal'),0,0,216,70);skin(a,a.find('Normal'),art('shop-category-normal-v2'));
 a.pose(a.find('Selected'),0,0,216,80);skin(a,a.find('Selected'),art('shop-category-selected-v2'));
 a.pose(a.find('Caption'),0,4,216,62);font(a,a.find('Caption'),32);a.d[a.find('Icon')]._active=false;finish(a);
}
{
 const a=edit('ShopCatalog');a.pose(1,0,360,720,1000);a.widget(1,45,{_left:0,_right:0,_top:360,_bottom:176});
 const board=a.find('CatalogPaper');a.pose(board,0,40,720,960);a.widget(board,45,{_left:0,_right:0,_top:40,_bottom:0});skin(a,board,art('shop-cabinet-v2'),{vertical:true});
 const rail=picture(a,'CategoryShelf',1,art('shop-category-shelf-v2'),0,0,720,84);a.d[1]._children=[ref(board),ref(rail),...a.d[1]._children.filter(r=>![board,rail].includes(r.__id__))];
 const category=a.find('CategoryScroll');a.pose(category,20,0,680,88);a.widget(category,41,{_left:20,_right:20,_top:0});
 const categoryContent=a.child(category,'Content');a.pose(categoryContent,0,0,1356,88);a.component(categoryContent,'cc.Layout')._spacingX=12;
 const content=a.find('CatalogContent');a.pose(content,24,104,672,876);a.widget(content,45,{_left:24,_right:24,_top:104,_bottom:20});
 for(const name of ['CatalogHeaders','ProductScroll','Content','Products','WorldFilters','StaminaStatus','CatalogMeta','EmptyState']){
  const n=name==='Content'?a.child(a.find('ProductScroll'),'Content'):a.find(name);const box=a.component(n,'cc.UITransform');box._contentSize.width=672;
 }
 a.d[a.find('CatalogMeta')]._active=false;
 const headers=a.find('CatalogHeaders'),layout=a.component(headers,'cc.Layout');Object.assign(layout,{_spacingY:0,_paddingTop:0,_paddingBottom:0});
 a.component(headers,'cc.UITransform')._contentSize.height=0;
 a.component(content,script('GrowthViewportFit')).gap=10;
 const scroll=a.find('ProductScroll');a.widget(scroll,45,{_left:0,_right:0,_top:10,_bottom:0});
 const list=a.find('Products');Object.assign(a.component(list,'cc.Layout'),{_constraint:0,_constraintNum:2,_spacingX:16,_spacingY:18,_paddingTop:0,_paddingBottom:0});
 const status=a.find('StaminaStatus');a.pose(status,0,0,672,88);const statusCard=a.child(a.find('StatusCard'),'Card');a.pose(a.find('StatusCard'),0,0,672,88);a.pose(statusCard,0,0,672,88);skin(a,statusCard,art('shop-product-card-v2'),{sliced:true,corners:true});
 a.pose(a.find('StaminaHeading'),14,10,128,38);font(a,a.find('StaminaHeading'),27);
 for(let i=0;i<5;i++)a.pose(a.find('Life_'+i),154+i*36,14,26,34);
 a.pose(a.find('CountPill'),348,14,108,38);skin(a,a.find('CountPill'),paint('painted-resource-pill'),{sliced:true});
 a.pose(a.find('StaminaCount'),350,14,104,38);font(a,a.find('StaminaCount'),27);a.pose(a.find('Recovery'),470,15,188,38);font(a,a.find('Recovery'),23);
 for(const[i,key]of ['all','world.fruit','world.pet','world.ocean'].entries())a.pose(a.find('Filter_'+key),i*170,0,162,50);
 finish(a);
}
{
 const a=edit('ShopProductItem');itemPanel(a,328,190);a.pose(a.find('Icon'),16,26,112,156);a.pose(a.find('Name'),140,28,176,54);font(a,a.find('Name'),30);
 button(a,a.find('Buy'),140,124,174,58);stateCaption(a,a.find('Buy'));finish(a);
}
{
 const a=edit('ShopStaminaItem');itemPanel(a,328,218);
 for(const name of ['ItemDish','ArtDivider','RemainingCapsule'])a.d[a.find(name)]._active=false;
 for(const key of ['coins','video']){
  const root=a.find('Illustration_'+key),image=a.child(root,'OfferArt');a.pose(root,12,32,120,144);a.pose(image,0,0,120,144);skin(a,image,art('shop-stamina-'+key+'-v2'));a.d[a.child(root,'OfferNote')]._active=false;
 }
 a.pose(a.find('Name'),140,24,176,48);font(a,a.find('Name'),29);
 a.pose(a.find('RecoveryAmount'),140,77,176,30);font(a,a.find('RecoveryAmount'),23);
 a.pose(a.find('Summary'),14,184,300,25);font(a,a.find('Summary'),21);
 button(a,a.find('Buy'),140,120,174,58);stateCaption(a,a.find('Buy'));a.pose(a.find('Details'),0,0,136,218);finish(a);
}
for(const name of ['ShopAvatarItem','ShopCosmeticItem']){
 const a=edit(name),box=a.component(1,'cc.UITransform')._contentSize;itemPanel(a,Math.min(box.width,672),box.height);a.component(1,script('ShopProductItem')).coinCurrencyFrame=frame(growth('coin'));finish(a);
}
const baseline=read(base+'/baseline.json');
for(const item of baseline.files.filter(x=>x.file.endsWith('.meta')||x.file.endsWith('shop-catalog.json'))){if(crypto.createHash('sha256').update(fs.readFileSync(item.file)).digest('hex')!==item.sha256)throw Error('Protected source changed: '+item.file);}
write(receipt,{modified:changed,sharedHeader:'UnifiedPageHeader.prefab',retainedCategories:6,pricesAndUnlocksUnchanged:true,geometryOwnedBy:'native scene/prefab/Widget/Layout',artManifest:'art-manifest.json'});
console.log('Updated '+changed.length+' native assets.');
