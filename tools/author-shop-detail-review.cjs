#!/usr/bin/env node
/** One-time editor asset migration for the numbered shop and purchase-dialog review. */
const fs=require('node:fs');
const {edit,save,write}=require('./lib/unified-ui-authoring.cjs');
const {script,ref,frame,metaUuid,color}=require('./lib/cocos-ui-authoring.cjs');
const base='art-handoff/shop-detail-review-2026-12-01',receipt=base+'/native-changes.json';
if(fs.existsSync(receipt))throw Error('Review already applied; preserve editor-authored assets.');
const art=k=>'assets/bundles/growth-ui/shop-detail-review/'+k+'.webp';
const unified=k=>'assets/bundles/growth-ui/unified/'+k+'.webp';
const paint=k=>'assets/bundles/growth-ui/repainted/'+k+'.webp';
const files=[];
function finish(a){save(a);files.push(a.file);}
function skin(a,n,file,{sliced=false,vertical=false,corners=false}={}){
 const slot=a.component(n,script('GrowthImageSlot')),sprite=slot?a.d[slot.artwork.__id__]:a.component(n,'cc.Sprite');
 if(!sprite)throw Error('Missing artwork '+a.d[n]._name);
 Object.assign(sprite,{_spriteFrame:frame(file),_color:color(),_type:sliced||vertical?1:0});
 if(slot)Object.assign(slot,{sliced,vertical,cover:false,tiled:false,fitSlicedCorners:corners});
}
function picture(a,name,parent,file,x,y,w,h,options={}){
 const n=a.p.node(name,parent,x,y,w,h),image=a.p.u.image('Artwork',n,file,w,h,w/2,-h/2);
 a.widget(image.n,18);a.p.u.comp(n,script('GrowthImageSlot'),{artwork:ref(image.c),sliced:false});skin(a,n,file,options);return n;
}
function font(a,n,size,align=1){a.label(n,size,align);Object.assign(a.component(n,'cc.Label'),{_fontFamily:'GuolianmengPlayfulUI',_font:{__uuid__:metaUuid('assets/bundles/gameplay-ui/fonts/title.ttf'),__expectedType__:'cc.TTFFont'},_isSystemFontUsed:false,_isBold:false});}
function text(a,name,parent,value,x,y,w,h,size,align=1){const n=a.text(name,parent,value,x,y,w,h,size,align);font(a,n,size,align);return n;}
function button(a,n,x,y,w,h,size=29,primary=true){
 a.pose(n,x,y,w,h);const face=a.child(n,'Face'),label=a.child(n,'Caption');
 a.pose(face,0,0,w,h);a.widget(face,45);skin(a,face,primary?paint('painted-continue-button'):art('dialog-secondary-v3'),{sliced:true});
 a.pose(label,8,0,w-16,h);a.widget(label,45,{_left:8,_right:8});font(a,label,size);
}
function itemPanel(a,w,h){for(const n of [1,a.find('Panel'),a.find('Card')]){const box=a.component(n,'cc.UITransform');box._contentSize.width=w;box._contentSize.height=h;}}
function priceButton(a,x,y,w,h){
 const n=a.find('Buy');button(a,n,x,y,w,h,28);skin(a,a.child(n,'Face'),art('price-pill-v3'),{sliced:true});
 const caption=a.child(n,'Caption');a.pose(caption,40,0,w-46,h);a.widget(caption,45,{_left:40,_right:6});
 const coin=a.child(n,'CurrencyIcon');a.pose(coin,9,(h-30)/2,30,30);
 const state=a.child(n,'StateCaption');a.pose(state,6,0,w-12,h);a.widget(state,45,{_left:6,_right:6});font(a,state,25);
}
function circleButton(a,name,parent,glyph,x,y){
 const n=a.button(name,parent,glyph,x,y,64,64,false,40),face=a.child(n,'Face');
 skin(a,face,'assets/bundles/garden-map-ui/common/solid.png');
 a.d[a.component(face,script('GrowthImageSlot')).artwork.__id__]._customMaterial={__uuid__:metaUuid('assets/bundles/growth-ui/RoundPaperButton.mtl'),__expectedType__:'cc.Material'};
 font(a,a.child(n,'Caption'),40);return n;
}
function divider(a,name,parent,x,y,w){const n=a.p.node(name,parent,x,y,w,2);for(let i=0;i<14;i++){const dash=a.p.u.image('Dash'+i,n,'assets/bundles/garden-map-ui/common/solid.png',w/14-3,2,w/14*i+(w/14-3)/2,-1);a.d[dash.c]._color=color('#D9B888');}return n;}
function dialogContent(a,height){const content=a.find('ModalContent');a.pose(content,0,0,600,height);a.component(1,script('GrowthDialogShell')).bodyHeight=height+6;return content;}
{
 const a=edit('ShopUI');a.pose(a.find('ShopHero'),0,102,720,260);a.component(1,script('GrowthEditorView')).layoutRevision=6;finish(a);
}
{
 const a=edit('ShopCategoryTab');a.pose(a.find('Normal'),21,0,174,72);skin(a,a.find('Normal'),art('category-normal-v3'));
 a.pose(a.find('Selected'),21,0,174,82);skin(a,a.find('Selected'),art('category-selected-v3'));
 a.pose(a.find('Caption'),24,0,168,64);font(a,a.find('Caption'),31);finish(a);
}
{
 const a=edit('ShopCatalog');a.pose(1,0,326,720,1000);a.widget(1,45,{_left:0,_right:0,_top:326,_bottom:176});
 skin(a,a.find('CatalogPaper'),art('cabinet-plain-v3'),{vertical:true});
 const content=a.find('CatalogContent');a.pose(content,50,104,620,814);a.widget(content,45,{_left:50,_right:50,_top:104,_bottom:82});
 for(const name of ['CatalogHeaders','ProductScroll','Content','Products','WorldFilters','StaminaStatus','CatalogMeta','EmptyState']){
  const n=name==='Content'?a.child(a.find('ProductScroll'),'Content'):a.find(name);a.component(n,'cc.UITransform')._contentSize.width=620;
 }
 a.component(a.find('Products'),'cc.Layout')._spacingY=14;
 for(const [i,key]of ['all','world.fruit','world.pet','world.ocean'].entries())a.pose(a.find('Filter_'+key),i*157,0,149,50);
 a.pose(a.find('StatusCard'),0,0,620,88);a.pose(a.child(a.find('StatusCard'),'Card'),0,0,620,88);
 a.pose(a.find('StaminaHeading'),12,10,122,38);font(a,a.find('StaminaHeading'),26);
 for(let i=0;i<5;i++)a.pose(a.find('Life_'+i),140+i*33,14,24,34);
 a.pose(a.find('CountPill'),314,14,100,38);a.pose(a.find('StaminaCount'),314,14,100,38);font(a,a.find('StaminaCount'),26);
 a.pose(a.find('Recovery'),422,15,184,38);font(a,a.find('Recovery'),23);
 const leaves=picture(a,'FooterLeaves',1,art('footer-leaves-v3'),10,852,118,118);a.widget(leaves,12,{_left:10,_bottom:15});
 const flowers=picture(a,'FooterFlowers',1,art('footer-flowers-v3'),588,852,122,118);a.widget(flowers,36,{_right:10,_bottom:15});finish(a);
}
{
 const a=edit('ShopProductItem');itemPanel(a,302,178);a.pose(a.find('Icon'),12,14,104,132);
 a.pose(a.find('Name'),124,22,164,54);font(a,a.find('Name'),29);priceButton(a,124,104,164,50);
 const badge=picture(a,'QuantityBadge',1,art('category-normal-v3'),54,134,62,28,{sliced:true});
 const amount=text(a,'Amount',badge,'×1',0,0,62,28,22),view=a.component(1,script('ShopProductItem'));view.quantity=a.reference(amount,'cc.Label');view.quantityBadge=ref(badge);
 const details=a.p.node('Details',1,0,0,302,178);a.p.u.button(details);view.detailButton=a.reference(details,'cc.Button');
 const buy=a.find('Buy');a.d[1]._children=a.d[1]._children.filter(r=>r.__id__!==details&&r.__id__!==buy);a.d[1]._children.push(ref(details),ref(buy));finish(a);
}
{
 const a=edit('ShopStaminaItem');itemPanel(a,302,210);
 for(const key of ['coins','video']){const root=a.find('Illustration_'+key),image=a.child(root,'OfferArt');a.pose(root,12,32,102,132);a.pose(image,0,0,102,132);}
 a.pose(a.find('Name'),126,24,162,44);font(a,a.find('Name'),27);
 a.pose(a.find('RecoveryAmount'),126,72,162,30);font(a,a.find('RecoveryAmount'),22);
 a.pose(a.find('Summary'),12,180,278,24);font(a,a.find('Summary'),21);a.pose(a.find('Details'),0,0,124,210);priceButton(a,126,116,162,50);finish(a);
}
for(const [name,width]of [['ShopAvatarItem',302],['ShopCosmeticItem',620]]){
 const a=edit(name),scale=width/a.component(1,'cc.UITransform')._contentSize.width;
 for(let i=0;i<a.d.length;i++){const n=a.d[i];if(n.__type__!=='cc.Node'||!n._components)continue;n._lpos.x*=scale;const box=a.component(i,'cc.UITransform');if(box)box._contentSize.width*=scale;}
 finish(a);
}
{
 const a=edit('UnifiedDialogShell'),frameView=a.component(1,script('DialogSkinFrame'));
 frameView.contentPaddingTop=112;frameView.contentPaddingBottom=24;
 skin(a,a.find('Paper'),art('dialog-paper-v3'),{sliced:true,corners:true});
 const title=a.find('TitlePlaque');a.pose(title,-220,410,440,104);a.widget(title,17,{_top:-10,_horizontalCenter:0});skin(a,title,art('dialog-title-v3'));
 a.pose(a.find('Title'),50,17,340,66);font(a,a.find('Title'),36);
 const close=a.find('Close');a.widget(close,33,{_top:18,_right:18});
 skin(a,a.child(close,'Face'),'assets/bundles/garden-map-ui/common/solid.png');a.d[a.component(a.child(close,'Face'),script('GrowthImageSlot')).artwork.__id__]._customMaterial={__uuid__:metaUuid('assets/bundles/growth-ui/RoundPaperButton.mtl'),__expectedType__:'cc.Material'};
 font(a,a.child(close,'Caption'),43);a.widget(a.find('Content'),45,{_left:40,_right:40,_top:112,_bottom:24});finish(a);
}
{
 const a=edit('PurchaseDialog'),content=dialogContent(a,470);
 a.pose(a.find('PurchaseArt'),24,4,174,154);a.pose(a.find('PurchaseItems'),222,14,350,76);font(a,a.find('PurchaseItems'),32,0);
 a.pose(a.find('PurchaseCost'),24,274,552,58);font(a,a.find('PurchaseCost'),31);
 a.pose(a.find('PurchaseBalance'),24,334,552,36);font(a,a.find('PurchaseBalance'),23);
 button(a,a.find('CancelPurchase'),24,390,232,70,31,false);button(a,a.find('ConfirmPurchase'),280,390,296,70,31,true);
 const pricing=a.p.node('PurchasePricing',content,0,0,600,332);a.d[pricing]._active=false;
 text(a,'UnitLabel',pricing,'单价：',222,102,96,46,27,0);picture(a,'UnitPriceCoin',pricing,unified('coin'),316,106,36,36);text(a,'UnitPrice',pricing,'90金币',360,102,206,46,27,0);
 divider(a,'PriceDivider',pricing,24,256,552);
 const totalPill=picture(a,'TotalPricePill',pricing,paint('painted-resource-pill'),244,273,248,58,{sliced:true});a.d[a.component(totalPill,script('GrowthImageSlot')).artwork.__id__]._color=color('#FFF0B7');
 text(a,'TotalLabel',pricing,'合计：',132,278,112,50,31,0);picture(a,'TotalPriceCoin',pricing,unified('coin'),250,278,44,44);text(a,'QuotedTotal',pricing,'90金币',304,276,174,54,31,0);
 const row=a.p.node('PurchaseQuantity',content,104,174,392,64);a.d[row]._active=false;
 text(a,'QuantityCaption',row,'数量：',0,0,104,64,28,0);const less=circleButton(a,'PurchaseLess',row,'−',110,0),count=text(a,'PurchaseCount',row,'1',184,0,76,64,34),more=circleButton(a,'PurchaseMore',row,'＋',270,0);
 a.p.u.comp(row,script('PurchaseQuantityView'),{count:a.reference(count,'cc.Label'),decrease:a.reference(less,'cc.Button'),increase:a.reference(more,'cc.Button')});finish(a);
}
{
 const a=edit('StaminaDialog');dialogContent(a,468);
 a.pose(a.find('StaminaHero'),154,0,76,94);skin(a,a.find('StaminaHero'),unified('energy'));
 const plaque=a.find('LifePlaque');a.pose(plaque,202,17,236,66);a.remove(plaque,'cc.Sprite');picture(a,'StaminaPill',plaque,paint('painted-resource-pill'),0,0,236,66,{sliced:true});
 a.pose(a.find('StaminaNow'),242,16,180,66);font(a,a.find('StaminaNow'),38);
 a.pose(a.find('StaminaNote'),124,105,352,48);font(a,a.find('StaminaNote'),27);
 const content=a.find('ModalContent');picture(a,'RecoveryNotePill',content,paint('painted-resource-pill'),124,105,352,48,{sliced:true});for(const [key,x]of [['RecoveryLeafLeft',112],['RecoveryLeafRight',450]])picture(a,key,content,art('footer-leaves-v3'),x,109,38,38);const note=a.find('StaminaNote');a.d[content]._children=a.d[content]._children.filter(r=>r.__id__!==note);a.d[content]._children.push(ref(note));
 const actions=a.find('RecoveryActions');a.pose(actions,16,170,568,234);a.component(actions,'cc.Layout')._spacingY=14;
 const coin=a.find('StaminaCoinRow'),ad=a.find('StaminaAdRow');a.d[actions]._children=[ref(coin),ref(ad)];
 for(const [row,isCoin]of [[coin,true],[ad,false]]){
  a.pose(row,0,0,568,110);const face=a.child(row,'Face');a.pose(face,0,0,568,110);skin(a,face,'assets/bundles/growth-ui/shop-redesign/shop-product-card-v2.webp',{sliced:true,corners:true});
  a.pose(a.child(row,'MethodIcon'),16,23,68,64);skin(a,a.child(row,'MethodIcon'),isCoin?unified('coin'):art('video-clapper-v3'));a.pose(a.child(row,'Method'),100,16,isCoin?170:278,44);font(a,a.child(row,'Method'),27,0);
  a.component(a.child(row,'Method'),'cc.Label')._string=isCoin?'金币补给':'看视频恢复1点';
  const detail=a.find(isCoin?'StaminaCoinDetail':'StaminaAdDetail');a.pose(detail,100,64,282,32);font(a,detail,22,0);
  button(a,a.find(isCoin?'StaminaCoin':'StaminaAd'),392,28,158,60,26,true);
 }
 picture(a,'CoinPriceIcon',coin,unified('coin'),274,22,30,30);text(a,'StaminaCoinPrice',coin,'900',310,18,76,40,25,0);
 a.pose(a.find('CoinLifeLimit'),24,418,552,40);font(a,a.find('CoinLifeLimit'),23);finish(a);
}
{
 const a=edit('SourceDialog'),content=dialogContent(a,466);
 a.pose(a.find('SourceMaterial'),24,4,142,146);a.pose(a.find('SourceGarden'),196,36,352,68);font(a,a.find('SourceGarden'),35);
 picture(a,'SourceNamePill',content,art('dialog-secondary-v3'),190,34,364,76,{sliced:true});
 const label=a.find('SourceGarden');a.d[content]._children=a.d[content]._children.filter(r=>r.__id__!==label);a.d[content]._children.push(ref(label));
 const first=picture(a,'GardenSourceCard',content,'assets/bundles/growth-ui/shop-redesign/shop-product-card-v2.webp',16,176,568,112,{sliced:true,corners:true});
 const second=picture(a,'CommissionSourceCard',content,'assets/bundles/growth-ui/shop-redesign/shop-product-card-v2.webp',16,302,568,112,{sliced:true,corners:true});
 picture(a,'GardenRouteIcon',first,art('source-star-v3'),16,24,62,62);
 picture(a,'CommissionIcon',second,unified('tasks'),16,24,62,62);
 const note=a.find('SourceNote'),go=a.find('GoMaterialGarden');a.reparent(note,first);a.pose(note,96,14,278,84);font(a,note,22,0);a.reparent(go,first);button(a,go,392,28,158,60,27,true);
 text(a,'CommissionSource',second,'完成采集委托获得',96,18,278,76,25,0);const task=a.button('GoSourceCommission',second,'查看任务',392,28,158,60,true,27);skin(a,a.child(task,'Face'),paint('painted-continue-button'),{sliced:true});font(a,a.child(task,'Caption'),27);
 a.pose(a.find('SourceAccess'),24,426,552,32);font(a,a.find('SourceAccess'),21);finish(a);
}
write(receipt,{modified:files,artManifest:'art-manifest.json',nativeOwnership:'Prefab/Widget/Layout/material',independentDecorations:true,purchaseQuantityOwnedBy:'PurchaseQuantityView',retainedCategories:6});
console.log('Updated '+files.length+' native assets.');
