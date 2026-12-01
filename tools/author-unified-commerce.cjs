#!/usr/bin/env node
/** Stage two: preserve catalog/inventory rules, author the approved main-page composition. */
const fs = require('node:fs');
const { edit, save, read, write, ink, muted, imageFile } = require('./lib/unified-ui-authoring.cjs');
const { exportSubtree, mountPrefab } = require('./lib/unified-prefab-composition.cjs');
const { mountUnifiedDialog } = require('./lib/unified-dialog-authoring.cjs');
const { ref, script, frame, color, vec } = require('./lib/cocos-ui-authoring.cjs');
const { art } = require('./lib/growth-ui-editor.cjs');
const marker = 'art-handoff/unified-ui-implementation-2026-11-30/native-commerce.json';
if (fs.existsSync(marker) || read('assets/bundles/growth-ui/prefabs/ShopUI.prefab').some(row => row.__type__ === script('GrowthEditorView') && row.pageHeader))
    throw Error('主页面已迁移；后续请在 Creator 修改原生 Prefab。');
const { reskinSurfaces: reskin } = require('./lib/unified-surface-style.cjs');

function header(a) {
    const { find, child, pose, widget, skin, label, resizeButton, component } = a;
    const head = find('Header'); pose(head, 0, 0, 720, 112);
    const back = child(head, 'Return'); resizeButton(back, 16, 26, 72, 72, 48); skin(child(back,'Face'), 'round'); component(child(back,'Caption'),'cc.Label')._string = '‹';
    const title = child(head, 'TitlePlaque'); pose(title, 96, 22, 272, 86); skin(title,'title');
    const text = child(head, 'PageTitle'); pose(text, 110, 33, 245, 62); label(text,37);
    const stamina = child(head,'Stamina'); resizeButton(stamina,393,36,130,53,31); skin(child(stamina,'Face'),'panel',true);
    const bolt = child(stamina,'LifeIcon'); pose(bolt,-14,-8,41,65); skin(bolt,'energy'); widget(child(stamina,'Caption'),45,{_left:27,_right:5});
    const wallet=child(head,'WalletFace');pose(wallet,548,36,156,53);skin(wallet,'panel',true);
    const coin=child(head,'WalletCoin');pose(coin,535,27,64,64);skin(coin,'coin');
    pose(child(head,'Coins'),591,36,104,53);label(child(head,'Coins'),31);
    return head;
}
// A single inherited header and dock are shared by both main commerce scenes.
{
    const a=edit('ShopUI');reskin(a);exportSubtree(a,header(a),'UnifiedPageHeader');
}
for(const name of ['ShopUI','BackpackUI']) {
    const a=edit(name),{d,find,component,child,picture,widget}=a;reskin(a);
    const editor=component(1,script('GrowthEditorView')),screen=editor.screen.__id__;
    const oldHeader=find('Header'),oldNav=find('GlobalNavigation');
    d[screen]._children=d[screen]._children.filter(r=>r.__id__!==oldHeader&&r.__id__!==oldNav);
    editor.pageHeader=ref(mountPrefab(a,screen,'UnifiedPageHeader','Header'));
    editor.pageNavigation=ref(mountPrefab(a,screen,'UnifiedNavigation','GlobalNavigation'));
    editor.showFullBackCaption=false;editor.layoutRevision=4;
    const backdrop=find('GardenBackdrop'),slot=component(backdrop,script('GrowthImageSlot'));
    d[slot.artwork.__id__]._spriteFrame=frame('assets/bundles/growth-ui/camp-courtyard/background.webp');
    Object.assign(slot,{cover:true,vertical:false,sliced:false,tiled:false});
    const hero=picture(name==='ShopUI'?'ShopHero':'BackpackHero',screen,name==='ShopUI'?'shop-hero':'backpack-hero',10,114,700,284);
    d[screen]._children=[ref(hero),...d[screen]._children.filter(r=>r.__id__!==hero)];
    save(a);
}
{
    const a=edit('ShopCategoryTab'),{d,pose,find,skin,label,component}=a;reskin(a);pose(1,0,0,216,70);
    for(const name of ['Normal','Selected']){const n=find(name);pose(n,0,0,216,70);skin(n,'secondary',true);if(name==='Selected')d[component(n,script('GrowthImageSlot')).artwork.__id__]._color=color('#D2E68F');}
    d[find('Icon')]._active=false;pose(find('Caption'),8,0,200,70);label(find('Caption'),32);save(a);
}
{
    const a=edit('ShopCatalog'),{d,p,find,child,pose,widget,component,picture}=a;reskin(a);
    pose(1,20,400,680,1000);widget(1,45,{_left:20,_right:20,_top:400,_bottom:158});
    const category=find('CategoryScroll');pose(category,0,0,680,74);widget(category,41,{_left:0,_right:0,_top:0});Object.assign(component(category,'cc.ScrollView'),{horizontal:true,vertical:false});
    const categories=child(category,'Content');pose(categories,0,0,1356,74);Object.assign(component(categories,'cc.Layout'),{_layoutType:1,_spacingX:12,_spacingY:0});
    const content=find('CatalogContent');pose(content,0,88,680,912);widget(content,45,{_left:0,_right:0,_top:88,_bottom:0});
    for(const name of ['CatalogHeading','ProductCount'])d[find(name)]._active=false;
    for(const name of ['CatalogHeaders','ProductScroll','Products'])component(find(name),'cc.UITransform')._contentSize.width=680;
    const products=find('Products');Object.assign(component(products,'cc.Layout'),{_constraint:0,_constraintNum:2,_spacingX:18,_spacingY:16});
    const board=picture('CatalogPaper',1,'panel',0,85,680,915,true);widget(board,45,{_top:85,_bottom:0});d[1]._children=[ref(board),...d[1]._children.filter(r=>r.__id__!==board)];
    save(a);
}
{
    const a=edit('ShopProductItem'),{find,child,pose,label,resizeButton,component}=a;reskin(a);pose(1,0,0,326,218);pose(find('Panel'),0,0,326,218);
    pose(find('Icon'),12,25,128,158);pose(find('Name'),145,30,170,52);label(find('Name'),32);
    resizeButton(find('Buy'),145,124,164,58,33,true);a.widget(child(find('Buy'),'Caption'),45,{_left:48,_right:8});pose(find('CurrencyIcon'),8,10,39,39);
    save(a);
}
// Independent product kinds retain their native information and status controls.
for(const name of ['ShopAvatarItem','ShopCosmeticItem','ShopStaminaItem']) {
    const a=edit(name);reskin(a);
    const root=a.component(1,'cc.UITransform'),width=root._contentSize.width;
    const factor=width>400?680/width:326/width;
    for(const n of a.d)if(n.__type__==='cc.Node'&&n._lpos){n._lpos.x*=factor;}
    for(const t of a.d)if(t.__type__==='cc.UITransform')t._contentSize.width*=factor;
    save(a);
}
{
    const a=edit('BackpackPage'),{d,p,find,child,pose,widget,component,picture,skin,label}=a;reskin(a);
    const categories=find('BagCategories');pose(categories,0,0,1128,74);a.remove(categories,'cc.Widget');
    const scroll=p.scroll('BagCategoryScroll',1,20,400,680,74,74);Object.assign(component(scroll.node,'cc.ScrollView'),{horizontal:true,vertical:false});
    const oldContent=scroll.content;a.detach(categories);d[categories]._parent=ref(scroll.node);d[scroll.node]._children=[ref(categories)];component(scroll.node,'cc.ScrollView')._content=ref(categories);
    Object.assign(component(categories,'cc.Layout'),{_layoutType:1,_spacingX:12,_spacingY:0});
    d[categories]._children.forEach(r=>{const n=r.__id__;pose(n,0,0,216,70);const icon=child(n,'Icon');if(icon!==undefined)d[icon]._active=false;const face=child(n,'Face');if(face!==undefined){pose(face,0,0,216,70);skin(face,'secondary',true);}const caption=child(n,'Caption');pose(caption,8,0,200,70);label(caption,32);const style=component(n,script('GrowthSelectionStyle'));if(style){style.faceSlot=null;style.faceSprite=null;style.selectedFace=null;style.normalFace=null;const selected=picture('SelectedPill',n,'secondary',0,0,216,70,true);d[component(selected,script('GrowthImageSlot')).artwork.__id__]._color=color('#D2E68F');d[n]._children=[...(face===undefined?[]:[ref(face)]),ref(selected),...d[n]._children.filter(r=>r.__id__!==selected&&r.__id__!==face)];style.selectedDecoration=ref(selected);}});
    const area=find('InventoryArea');pose(area,20,490,680,910);widget(area,45,{_left:20,_right:20,_top:490,_bottom:158});
    const headers=find('InventoryHeaders');component(headers,'cc.UITransform')._contentSize.width=680;
    const inventory=find('InventoryItems')>=0?find('InventoryItems'):d.findIndex(n=>n.__type__==='cc.Node'&&n._components?.some(r=>d[r.__id__].__type__===script('GrowthList')));
    component(inventory,'cc.UITransform')._contentSize.width=680;Object.assign(component(inventory,'cc.Layout'),{_constraint:2,_constraintNum:4,_spacingX:12,_spacingY:12});
    for(const name of ['CommerceScroll','BagEmpty']){const n=find(name);if(n>=0)component(n,'cc.UITransform')._contentSize.width=680;}
    const board=picture('InventoryPaper',area,'panel',0,0,680,910,true);widget(board,45);d[area]._children=[ref(board),...d[area]._children.filter(r=>r.__id__!==board)];save(a);
}
for(const name of ['BagGridItem','BagAvatarItem']) {
    const a=edit(name);reskin(a);
    const width=a.component(1,'cc.UITransform')._contentSize.width,factor=158/width;
    for(const n of a.d)if(n.__type__==='cc.Node'&&n._lpos){n._lpos.x*=factor;n._lpos.y*=factor;}
    for(const t of a.d)if(t.__type__==='cc.UITransform'){t._contentSize.width*=factor;t._contentSize.height*=factor;}
    const selected=a.find('Selected');if(selected>=0)for(const r of a.d[selected]._children){const sprite=a.component(r.__id__,'cc.Sprite');if(sprite)sprite._color=color('#93B84E');}
    save(a);
}
const dialogs=['PurchaseDialog','SourceDialog','BagItemDialog','StaminaDialog','CoinLifeDialog','RedeemDialog','CosmeticDialog','AvatarDialog','CraftDialog','CraftSuccessDialog'];
for(const name of dialogs) {
    const a=edit(name);reskin(a);
    const binding=a.component(1,script('GrowthDialogShell'));
    const oldShell=a.d[binding.shell.__id__],info=a.d[oldShell._prefab.__id__],instance=a.d[info.instance.__id__];
    const titleOverride=instance.propertyOverrides.map(r=>a.d[r.__id__]).find(o=>o.propertyPath?.[0]==='_string');
    mountUnifiedDialog(a,titleOverride?.value||'旅途小物');save(a);
}
write(marker,{design:'28-main-pages-restored',shared:['UnifiedPageHeader','UnifiedNavigation','UnifiedDialogShell'],pages:['Shop','Backpack'],preserved:'Six shop categories, all inventory filters, original items, prices, rewards and return routes.',dialogs});
console.log('Saved native shop/backpack composition, full category scrollers and inherited commerce dialogs.');
