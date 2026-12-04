#!/usr/bin/env node
/** Targeted, one-time native authoring. Reuse the approved pavilion artwork without new bitmaps. */
const A=require('./lib/growth-ui-editor.cjs');
const {EditorUI,folder,ref,script,frame,asset,metaUuid,color,vec,fs,art,meta}=A;
const marker=folder+'/pavilion-backpack-v1.json';
if(fs.existsSync(marker))throw Error('背包迁移已完成；请在 Cocos 中编辑，保留编辑器调整。');
const file=name=>folder+'/prefabs/'+name+'.prefab';
const read=f=>JSON.parse(fs.readFileSync(f));
const write=(f,d)=>fs.writeFileSync(f,JSON.stringify(d,null,2)+'\n');
const component=(p,n,type)=>p.u.d[n]._components.find(r=>p.u.d[r.__id__].__type__===type);
class BagUI extends EditorUI {
 text(name,parent,text,x,y,w,h,size=26,light=false,wrap=false){const n=super.text(name,parent,text,x,y,w,h,size,!light,wrap);this.u.d[component(this,n,'cc.Label').__id__]._color=color(light?'#FFF5D6':'#234B34');return n;}
 plate(name,parent,key,x,y,w,h){const a=this.u.image(name,parent,art('PAV-'+key),w,h,x,-y,'#FFFFFF',true);this.u.anchor(a.n,0,1);return a.n;}
 capsule(name,parent,key,x,y,w,h){return this.image(name,parent,'PAV-'+key,x,y,w,h,'sliced');}
 card(name,parent,x,y,w,h){const n=this.node(name,parent,x,y,w,h),bg=this.plate('Card',n,'card',0,0,w,h);this.widget(bg,45);return n;}
 button(name,parent,text,x,y,w,h,secondary=true,size=26){const n=this.node(name,parent,x,y,w,h),face=this.capsule('Face',n,secondary?'secondary':'primary',0,0,w,h);this.widget(face,45);const caption=this.text('Caption',n,text,6,0,w-12,h,size,!secondary);this.widget(caption,45,{_left:6,_right:6});this.u.button(n);this.u.comp(n,script('GrowthButtonState'),{grayscaleWhenDisabled:true});return n;}
 tab(name,parent,text,x,w,icon){const n=this.button(name,parent,text,x,0,w,64,true,27),face=this.u.d[n]._children.map(r=>r.__id__).find(i=>this.u.d[i]._name==='Face'),label=this.u.d[n]._children.map(r=>r.__id__).find(i=>this.u.d[i]._name==='Caption');
  this.u.comp(n,script('GrowthSelectionStyle'),{faceSlot:component(this,face,script('GrowthImageSlot')),caption:component(this,label,'cc.Label'),selectedFace:frame(art('PAV-tab-selected')),normalFace:frame(art('PAV-tab')),selectedInk:color('#FFF5D6'),normalInk:color('#234B34')});
  if(icon){this.image('Icon',n,icon,9,17,30,30);Object.assign(this.u.d[component(this,label,'cc.Widget').__id__],{_left:40,_right:7});}return n;
 }
 save(){const old=read(file(this.u.name));const result=super.save(),d=read(result);d[d[1]._prefab.__id__].fileId=old[old[1]._prefab.__id__].fileId;write(result,d);}
}
function item(name,portrait){const p=new BagUI(name,208,274),r=p.root;p.card('Panel',r,0,0,208,274);
 p.image('Icon',r,portrait?'XF-01':'BT-01',portrait?29:34,portrait?18:24,portrait?150:140,portrait?150:140);
 if(portrait)p.image('PortraitRim',r,'PAV-portrait-rim',26,15,156,156);else p.image('Dish',r,'PAV-dish',35,149,138,26);
 const selected=p.capsule('Selected',r,'tab-selected',10,8,68,30);p.text('SelectionLabel',selected,'已选',2,0,64,30,20,true);p.u.d[selected]._active=false;
 const badge=p.capsule('QuantityBadge',r,'quantity',120,145,76,36);p.text('Amount',badge,'3',4,0,68,36,26);
 p.text('Name',r,portrait?'男孩':'换位手套',10,183,188,42,29);
 const equipped=p.capsule('Equipped',r,'primary',40,229,128,32);p.text('EquippedLabel',equipped,'使用中',4,0,120,32,21,true);p.u.d[equipped]._active=false;p.u.button(r);p.save();}
item('BagGridItem',false);item('BagAvatarItem',true);
{
 const p=new BagUI('BackpackPage',720,1558),r=p.root;p.widget(r,45);
 const area=p.node('InventoryArea',r,32,244,656,1156);p.widget(area,45,{_left:32,_right:32,_top:244,_bottom:158});
 const headers=p.node('InventoryHeaders',area,0,0,656,260);p.widget(headers,41);p.layout(headers,2,14);
 const intro=p.card('InventoryIntro',headers,0,0,656,112);p.image('Icon',intro,'PAV-backpack',17,18,76,76);p.text('Heading',intro,'每一份收获，都好好收藏',105,12,455,43,32);p.text('Note',intro,'道具、原料与珍藏，随时取用',105,59,455,30,23);p.text('InventoryTotal',intro,'6',566,13,66,49,37);p.text('Unit',intro,'种物品',558,65,82,27,21);
 const tabs=p.node('BagCategories',headers,0,0,656,64);for(const [i,[id,label,icon]]of [['all','全部','PAV-backpack'],['tools','道具','BT-01'],['materials','材料','BD-01'],['cosmetics','装扮','UI-08'],['special','特殊','CU-04']].entries())p.tab('BagTab_'+id,tabs,label,i*133,124,icon);
 const worlds=p.node('BagWorldFilters',headers,0,0,656,64);for(const [i,[id,label]]of [['all','全部'],['world.fruit','果园'],['world.pet','森林'],['world.ocean','海洋']].entries())p.tab('BagWorld_'+id,worlds,label,i*167,155);p.u.d[worlds]._active=false;
 const cosmetics=p.node('BagCosmeticFilters',headers,0,0,656,64);for(const [i,[id,label]]of [['all','全部'],['avatars','头像'],['frames','头像框'],['backgrounds','背景']].entries())p.tab('BagKind_'+id,cosmetics,label,i*167,155);p.u.d[cosmetics]._active=false;
 const controls=p.node('InventoryMeta',headers,0,0,656,54);p.text('InventoryCount',controls,'6 种物品',10,0,360,54,26);p.button('InventorySort',controls,'按类型',470,2,186,50,true,25);
 const scroll=p.scroll('CommerceScroll',area,0,278,656,878,900);p.widget(scroll.node,45,{_top:278});p.layout(scroll.content,2,18,{_paddingBottom:22});
 const list=p.list('BagItems',scroll.content,'BagGridItem',656,0,3,16);p.preview(list,'BagAvatarItem',2);p.preview(list,'BagGridItem',4);
 const empty=p.card('BagEmpty',scroll.content,0,0,656,390);p.image('Icon',empty,'PAV-backpack',228,37,200,180);p.text('Title',empty,'这里还没有收藏',20,238,616,46,32);p.text('Note',empty,'旅途中的收获会保存在这里\n继续探索，带回更多惊喜',28,296,600,70,25,false,true);p.u.d[empty]._active=false;
 p.text('InventoryHint',scroll.content,'点选物品，查看与使用',0,0,656,40,23);
 p.u.comp(area,script('GrowthViewportFit'),{viewport:ref(scroll.node),headers:[ref(headers)],gap:18,topPadding:0});p.save();
}
{
 const f=file('BackpackUI'),d=read(f),backdrop=d.find(n=>n._name==='GardenBackdrop'),slot=backdrop._components.map(r=>d[r.__id__]).find(o=>o.__type__===script('GrowthImageSlot'));
 Object.assign(slot,{cover:false,vertical:true,sliced:false,tiled:false});d[slot.artwork.__id__]._spriteFrame=frame('assets/bundles/growth-ui/camp-fairyland/subpage-background.webp');d[slot.artwork.__id__]._type=1;write(f,d);
}
// Keep caption, entry bounds, Widget anchors, and navigation behavior; tune only the artwork.
for(const name of ['ShopUI','CampUI','BackpackUI']){const f=file(name),d=read(f),world=d.find(n=>n.__type__==='cc.Node'&&n._name==='Nav_world'),icon=world._children.map(r=>d[r.__id__]).find(n=>n._name==='Icon'),box=icon._components.map(r=>d[r.__id__]).find(o=>o.__type__==='cc.UITransform');box._contentSize.width=72;box._contentSize.height=72;icon._lpos.x+=4;icon._lpos.y-=4;write(f,d);}
{
 const f='assets/bundles/world-map-ui/layouts/MapNavigationIcon.prefab',d=read(f);for(const n of d.filter(o=>o.__type__==='cc.Node'&&['Icon','IconShadow'].includes(o._name))){const box=n._components.map(r=>d[r.__id__]).find(o=>o.__type__==='cc.UITransform');box._contentSize.width=box._contentSize.height=n._name==='Icon'?82:94;}write(f,d);
}
{
 const f='assets/scenes/AtlasMapV4.scene',d=read(f),locate=d.find(n=>n.__type__==='cc.Node'&&n._name==='LocateProgress');for(const n of locate._children.map(r=>d[r.__id__]).filter(n=>['Icon','IconShadow','LocateRim'].includes(n._name))){const components=n._components.map(r=>d[r.__id__]),sprite=components.find(o=>o.__type__==='cc.Sprite'),box=components.find(o=>o.__type__==='cc.UITransform');sprite._spriteFrame=frame('assets/bundles/world-map-ui/ui/nav_world_v2.webp');box._contentSize.width=box._contentSize.height=n._name==='Icon'?82:94;}write(f,d);
}
write(marker,{version:1,reusedArtwork:true,addedBitmapBytes:0,backpack:'BackpackPage',sharedWorldFrame:'world-map-ui/ui/nav_world_v2',worldCaptionAndActionsPreserved:true});meta(marker,'json',{ver:'1.0.0'});
console.log('Updated native backpack, shared locate/world artwork, and optical icon sizing.');
