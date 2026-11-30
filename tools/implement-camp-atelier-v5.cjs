#!/usr/bin/env node
/** One-time migration to saved Cocos assets. Never invoked by the build. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),folder='assets/bundles/growth-ui',marker=folder+'/camp-layout-v5.json';
if(fs.existsSync(path.join(root,marker)))throw Error('第五版已接入。请直接编辑Cocos场景和Prefab，迁移工具不会覆盖后续编辑。');
const A0=require('./lib/map-feature-authoring.cjs');
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8')),write=(f,a)=>fs.writeFileSync(path.join(root,f),JSON.stringify(a,null,2)+'\n');
const catalog=read(folder+'/catalog.json'),images=[];
for(const [id,source,width]of [
 ['AT-GIFT-HERO','docs/game-renewal/designs/camp-atelier-v5/assets/daily-gift.webp',600],
 ['AT-CRAFT-ALTAR','docs/game-renewal/designs/camp-atelier-v5/assets/craft-altar.webp',600],
 ['AT-COLLECTION-DESK','docs/game-renewal/designs/camp-garden-v3/assets/collection-facility.webp',280],
 ['AT-INVENTORY-SLOT','docs/game-renewal/designs/camp-gift-v4/assets/inventory-slot.webp',256],
 ['AT-GIFT-CLOSED','docs/game-renewal/designs/camp-gift-v4/assets/gift-closed.webp',256],
]){
 const target=folder+'/art/'+id+'.webp';execFileSync('cwebp',['-quiet','-m','6','-q','92','-alpha_q','100','-exact','-resize',String(width),'0',path.join(root,source),'-o',path.join(root,target)]);
 const pam=execFileSync('dwebp',['-quiet',path.join(root,target),'-pam','-o','-'],{maxBuffer:8*1024*1024}),header=pam.subarray(0,pam.indexOf('ENDHDR')).toString(),w=+header.match(/WIDTH (\d+)/)[1],h=+header.match(/HEIGHT (\d+)/)[1];
 A0.imageMeta(target,w,h);catalog.assets.push({id,bundle:'growth-ui',path:'art/'+id,width:w,height:h});images.push({id,source,target,width:w,height:h,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,target))).digest('hex')});
}
write(folder+'/catalog.json',catalog);
const A=require('./lib/growth-ui-editor.cjs'),{EditorUI:P,ref,asset,script,metaUuid,frame,art,color,vec}=A;
const S=720/390;
function scale(a,k){const mul=(o,keys)=>{for(const key of keys)if(typeof o[key]==='number')o[key]=Math.round(o[key]*k*1000)/1000;};for(const o of a){
 if(o.__type__==='cc.Node'&&o._lpos)mul(o._lpos,['x','y']);if(o.__type__==='cc.UITransform')mul(o._contentSize,['width','height']);
 if(o.__type__==='cc.Label')mul(o,['_fontSize','_actualFontSize','_lineHeight']);if(o.__type__==='cc.LabelOutline')mul(o,['_width']);
 if(o.__type__==='cc.Widget'){for(const key of ['Left','Right','Top','Bottom','HorizontalCenter','VerticalCenter'])if(o['_isAbs'+key]!==false)mul(o,['_'+key[0].toLowerCase()+key.slice(1)]);mul(o,['_originalWidth','_originalHeight']);}
 if(o.__type__==='cc.Layout'){mul(o,['_paddingLeft','_paddingRight','_paddingTop','_paddingBottom','_spacingX','_spacingY']);for(const k of ['_cellSize','_layoutSize'])if(o[k])mul(o[k],['width','height']);}
 if(o.__type__===script('GrowthEditorView'))mul(o,['designWidth']);if(o.__type__===script('GrowthFrameFit'))mul(o,['minimumHeight','paddingTop','paddingBottom']);if(o.__type__===script('GrowthViewportFit'))mul(o,['gap','topPadding']);
}return a;}
function compact(a){const used=new Set();function walk(v){if(Array.isArray(v))return v.forEach(walk);if(!v||typeof v!=='object')return;if('__id__'in v){if(!a[v.__id__])throw Error('Invalid Cocos reference '+v.__id__);if(!used.has(v.__id__)){used.add(v.__id__);walk(a[v.__id__]);}}else Object.values(v).forEach(walk);}walk(ref(0));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((n,i)=>[n,i]));const remap=v=>Array.isArray(v)?v.map(remap):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)])):v;return ids.map(i=>remap(a[i]));}
function save(p){const file=p.save();write(file,scale(read(file),S));return file;}
function left(p,n){const l=p.u.d[n]._components.map(r=>p.u.d[r.__id__]).find(o=>o.__type__==='cc.Label');if(l)l._horizontalAlign=0;}
function text(p,name,parent,value,x,y,w,h,size=16,ink=false){const n=p.text(name,parent,value,x,y,w,h,size,ink);left(p,n);return n;}
function line(p,parent,y,w=344){return p.u.image('Divider',parent,'assets/bundles/garden-map-ui/common/solid.png',w,1,0,-y,'#C89C59').n;}
function chapter(p,parent,value,h=32){const n=p.node('Chapter',parent,0,0,346,h);p.text('Caption',n,value,35,2,276,h-4,20);return n;}
function tabs(p,parent,name,entries,width=342,height=33){const n=p.node(name,parent,0,0,width,height);p.layout(n,1,8);const w=(width-8*(entries.length-1))/entries.length;for(const [id,label]of entries){const b=p.button(id,n,label,0,0,w,height,true,17);p.choice(b);}return n;}
function worlds(p,parent){return tabs(p,parent,'WorldTabs',[['World_world.fruit','果园'],['World_world.pet','森林'],['World_world.ocean','海洋']]);}
function scrollPage(p,key,top=156,bottom=75){const r=p.root;p.u.d[r]._name='Page_'+key;p.widget(r,45);const s=p.scroll('CommerceScroll',r,22,top,346,844-top-bottom,600);p.widget(s.node,45,{_left:22,_right:22,_top:top,_bottom:bottom});p.layout(s.content,2,0,{_paddingTop:0,_paddingBottom:12});return {r,content:s.content,scroll:s.node};}
function target(p,parent){const r=p.node('CollectionTarget',parent,0,0,342,43);const f=p.image('Face',r,'UI-R01',0,0,342,42,'sliced');p.widget(f,45);p.image('CollectionTargetAvatar',r,'XF-01',9,6,30,30);text(p,'CollectionTargetName',r,'收藏目标 · 听雨医仙',48,5,211,18,14);text(p,'CollectionTargetProgress',r,'0 / 2',48,24,120,12,9);const bar=p.progress('CollectionTargetBar',r,170,29,83,4);p.u.d[bar]._active=false;p.button('OpenTarget',r,'查看 ›',267,10,63,24,true,12);return r;}
function gridItem(key,avatar=false){const p=new P(key,87,112),r=p.root;
 if(!avatar)p.image('Slot',r,'AT-INVENTORY-SLOT',0,0,87,87);
 p.image('Icon',r,avatar?'AV-01':'MT-01',avatar?5:17,avatar?3:16,avatar?77:53,avatar?77:53);
 p.image('Selected',r,'MT-03',1,0,14,15);const quantity=p.node('QuantityBadge',r,52,65,33,17);p.image('Face',quantity,'UI-R02',0,0,33,17,'sliced');p.text('Amount',quantity,'14',1,0,31,17,11,true);
 p.text('Name',r,avatar?'花灵药师':'果露',0,88,87,21,13);p.text('LegacyTag',r,'旧',4,7,19,17,11);
 const equipped=p.node('Equipped',r,21,72,46,16);p.image('Face',equipped,'UI-R01',0,0,46,16,'sliced');p.text('Caption',equipped,'使用中',2,0,42,16,9);
 for(const n of ['Selected','LegacyTag','Equipped'])p.u.d[p.u.d[r]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name===n)]._active=false;if(avatar)p.u.d[quantity]._active=false;
 p.u.button(r);save(p);
}
gridItem('BagGridItem');gridItem('BagAvatarItem',true);
{
 const p=new P('AtelierIngredientItem',84,138),r=p.root;p.image('Slot',r,'AT-INVENTORY-SLOT',4,0,76,76);p.image('Icon',r,'MT-01',19,15,46,46);p.image('Selected',r,'MT-03',65,0,13,15);p.text('Name',r,'果露',0,79,84,22,17);p.text('Count',r,'14 / 2',0,101,84,16,11);p.text('SourceCaption',r,'去收集 ›',0,119,84,17,10);p.u.button(r);save(p);
}
{
 const p=new P('CollectionPortraitItem',166,211),r=p.root;p.image('Card',r,'SHOP-AVATAR-CARD',0,0,166,203);p.image('Icon',r,'AV-01',27,12,112,112);p.text('Name',r,'花灵药师',8,129,150,25,18,true);p.text('Kind',r,'果园 · 永久头像',8,157,150,15,10,true);p.text('Status',r,'丰收徽章 ×2',8,178,150,18,11,true);const tag=p.node('Target',r,8,7,31,17);p.image('Face',tag,'UI-R01',0,0,31,17,'sliced');p.text('Caption',tag,'目标',1,0,29,17,9);p.u.d[tag]._active=false;p.hit('Open',r,0,0,166,203);save(p);
}
{
 const p=new P('CampHomePage',390,844),{r,content}=scrollPage(p,'camp');
 const daily=p.node('DailySupply',content,0,0,346,270);p.text('Heading',daily,'今日的小确幸',15,0,316,27,20);
 text(p,'SignInDay',daily,'连续签到 · 第3天',3,42,160,20,11);text(p,'SignInTitle',daily,'一份旅途好礼',3,72,177,31,24);text(p,'SignInStatus',daily,'金币 ×60',4,106,151,23,18);p.button('SignIn',daily,'打开今日礼盒',2,139,147,34,false,17);p.image('GiftHero',daily,'AT-GIFT-HERO',157,30,204,136);
 const week=p.node('SignInWeek',daily,0,179,346,79);p.layout(week,1,5);for(let i=0;i<7;i++){const day=p.node('SignDay_'+i,week,0,0,45.14,79);p.image('Today',day,'UI-R01',1,0,43,16,'sliced');p.text('Day',day,(i+1)+'天',0,0,45,16,11);p.image('Gift',day,'AT-GIFT-CLOSED',-6,12,58,58);const rewards=p.node('ClaimedRewards',day,1,19,43,43);p.layout(rewards,1,1,{_resizeMode:2});for(let j=0;j<2;j++){const slot=p.node('RewardSlot'+j,rewards,0,0,43,43),icon=p.image('Reward'+j,slot,j?'BT-01':'CU-01',0,0,43,28);p.widget(icon,41);const amount=p.text('Amount'+j,slot,j?'2':'60',0,29,43,14,10);p.widget(amount,41,{_top:29});}p.u.d[rewards]._active=false;p.text('DayState',day,'待开启',0,64,45,15,9);p.u.button(day);}
 chapter(p,content,'营地里的慢时光',35);
 const facilities=p.node('CampFacilities',content,0,0,346,150);for(const [key,title,artId,x]of [['OpenWorkshop','合成工坊','AT-CRAFT-ALTAR',0],['OpenCollection','旅途收藏','AT-COLLECTION-DESK',181]]){const b=p.node(key,facilities,x,0,165,150);p.image('FacilityArt',b,artId,0,-1,165,112);if(key==='OpenWorkshop'){const props=p.node('WorkshopProps',b,0,0,165,112);p.image('Dew',props,'MT-01',56,36,25,28);p.image('Honey',props,'MT-02',81,34,25,29);p.image('Leaf',props,'MT-03',105,43,23,24);}p.image('Plaque',b,'UI-09',0,94,165,42);p.text('Name',b,title,19,101,127,27,19,true);p.text(key==='OpenWorkshop'?'WorkshopNote':'CollectionNote',b,key==='OpenWorkshop'?'有原料，可以开工了':'3款头像 · 等你收藏更多',-1,136,167,14,9);p.u.button(b);}
 const services=p.node('CampServices',content,0,0,346,104);for(const [index,[key,icon,title,note]]of [['OpenWheel','CP-02','幸运花轮','CampWheelChances'],['OpenQuests','IC-04','每日任务','QuestNote'],['OpenCommissions','IC-05','采集委托','CommissionNote'],['OpenGifts','IC-07','旅途礼物','GiftNote']].entries()){const b=p.node(key,services,index*88,14,82,83);p.image('Icon',b,icon,21,0,40,40);p.text('Name',b,title,0,45,82,22,16);p.text(note,b,'1份可领取',0,70,82,13,9);p.u.button(b);}
 const memory=p.node('MemoryRow',content,0,0,346,46),b=p.button('OpenMilestones',memory,'旅途纪念',0,4,346,37,true,19);p.image('Icon',b,'IC-06',14,4,28,28);text(p,'MemoryTitle',b,'旅途纪念',51,5,111,27,19,true);const caption=p.u.d[b]._children.find(c=>p.u.d[c.__id__]._name==='Caption');p.u.d[caption.__id__]._active=false;p.text('Note',b,'收好一路的风景  ›',182,7,140,24,11,true);
 const orchard=p.node('OrchardActivitiesRow',content,0,0,346,44);p.button('OrchardActivities',orchard,'果园丰收与每日挑战',52,12,242,30,true,14);save(p);
}
{
 const p=new P('WorkshopPage',390,844),{r,content,scroll}=scrollPage(p,'workshop',196,141);const ws=worlds(p,r);p.u.d[ws]._lpos=vec(24,-156);
 const hero=p.node('CraftShowcase',content,0,0,346,181);p.text('CraftOverline',hero,'果园手作 · 永久收藏的起点',0,3,346,17,10);p.image('CraftAltar',hero,'AT-CRAFT-ALTAR',48,4,250,154);p.image('CraftOutput',hero,'BD-01',143,39,60,60);p.text('CraftOutputCount',hero,'×1',195,87,29,20,13);p.text('CraftOutputName',hero,'丰收徽章',66,153,157,28,23);p.text('CraftOutputOwned',hero,'已拥有1枚',226,161,100,17,10);
 tabs(p,content,'RecipeTabs',[[1,'单园配方'],[2,'双园配方'],[3,'三园配方']].map(([id,t])=>['Recipe_'+id,t]),346,32);p.text('RecipeDescription',content,'三种原料各2份 → 1枚丰收徽章',0,0,346,29,11);
 const ingredients=p.list('Ingredients',content,'AtelierIngredientItem',346,0,0,24);const layout=p.u.d[p.u.d[ingredients]._components.find(c=>p.u.d[c.__id__].__type__==='cc.Layout').__id__];layout._layoutType=1;layout._paddingLeft=23;p.box(ingredients)._contentSize.height=138;p.preview(ingredients,'AtelierIngredientItem',3);
 const fee=p.node('CraftFeeRow',content,0,0,346,49);text(p,'Label',fee,'合成数量',0,10,73,28,13);p.roundButton('CraftMinus',fee,'−',73,10,27);p.text('CraftQuantity',fee,'1',105,9,25,29,20);p.roundButton('CraftPlus',fee,'＋',136,10,27);text(p,'FeeLabel',fee,'加工费',236,12,49,25,12);p.image('FeeCoin',fee,'CU-01',284,14,19,19);p.text('CraftFee',fee,'100',305,10,40,28,17);
 target(p,content);const access=p.node('WorkshopAccessRow',content,0,0,346,26);text(p,'WorkshopAccess',access,'材料与金币在确认后消耗',0,4,243,20,10);p.button('LegacyMaterials',access,'旧藏工坊 ›',257,3,88,22,true,11);
 const foot=p.node('CraftFooter',r,0,0,390,66);p.widget(foot,44,{_bottom:75});text(p,'CraftSummary',foot,'丰收徽章 ×1',23,9,187,27,19);text(p,'CraftHint',foot,'合成后存入背包',24,39,173,15,10);p.button('Craft',foot,'开始合成',218,12,150,41,false,23);save(p);
}
{
 const p=new P('CollectionPage',390,844),r=p.root;p.u.d[r]._name='Page_collection';p.widget(r,45);
 const header=p.node('CollectionHeader',r,23,156,344,111);p.widget(header,41,{_left:23,_right:23,_top:156});p.layout(header,2,8);
 tabs(p,header,'CollectionTabs',[['CollectionTab_avatars','头像'],['CollectionTab_frames','头像框'],['CollectionTab_backgrounds','背景']],344,34);worlds(p,header);
 const summary=p.node('Summary',header,0,0,344,22);text(p,'CollectionSummary',summary,'已收藏1 / 7',0,0,155,22,11);p.button('OwnedCollection',summary,'查看我的装扮 ›',206,0,138,22,true,11);
 const s=p.scroll('CommerceScroll',r,23,273,344,496,800);p.widget(s.node,45,{_left:23,_right:23,_top:273,_bottom:75});p.layout(s.content,2,0,{_paddingBottom:14});const list=p.list('Collections',s.content,'CollectionPortraitItem',344,0,2,12);p.preview(list,'CollectionPortraitItem',4);p.u.comp(r,script('GrowthViewportFit'),{viewport:ref(s.node),headers:[ref(header)],gap:8,topPadding:156});save(p);
}
{
 const p=new P('BackpackPage',390,844),r=p.root;p.u.d[r]._name='Page_backpack';p.widget(r,45);
 const intro=p.node('InventoryIntro',r,22,156,346,65);p.image('Icon',intro,'NV-03',0,0,45,48);text(p,'Heading',intro,'每一份收获，都好好收着',55,4,238,25,16);text(p,'Note',intro,'道具、原料与珍藏，随时取用',55,32,232,18,10);p.text('InventoryTotal',intro,'23',307,0,39,34,27);p.text('Unit',intro,'种物品',306,35,40,16,9);
 const area=p.node('InventoryArea',r,81,227,287,542);p.widget(area,45,{_left:81,_right:22,_top:227,_bottom:75});const fixed=p.node('InventoryFilters',area,0,0,287,61);p.layout(fixed,2,5);
 tabs(p,fixed,'BagWorldFilters',[['BagWorld_all','全部'],['BagWorld_world.fruit','果园'],['BagWorld_world.pet','森林'],['BagWorld_world.ocean','海洋']],287,27);
 const cosmetic=tabs(p,fixed,'BagCosmeticFilters',[['BagKind_all','全部'],['BagKind_avatars','头像'],['BagKind_frames','头像框'],['BagKind_backgrounds','背景']],287,27);p.u.d[cosmetic]._active=false;
 const meta=p.node('InventoryMeta',fixed,0,0,287,23);text(p,'InventoryCount',meta,'12种物品',0,0,120,23,10);p.button('InventorySort',meta,'按类型',201,0,86,23,true,10);
 const s=p.scroll('CommerceScroll',area,0,62,287,480,800);p.widget(s.node,45,{_top:62});p.layout(s.content,2,0,{_paddingBottom:12});const list=p.list('BagItems',s.content,'BagGridItem',287,0,3,7);p.preview(list,'BagGridItem',12);
 const empty=p.node('BagEmpty',s.content,0,0,287,270);p.image('Icon',empty,'NV-03',104,35,79,85);p.text('Title',empty,'背包等你装满',0,133,287,32,24);p.text('Note',empty,'旅途中获得的物品，都会好好收在这里。',13,178,261,49,13,false,true);p.u.d[empty]._active=false;
 const legacy=p.node('BagLegacyRow',s.content,0,0,287,36);p.button('BagLegacy',legacy,'查看旧藏原料',65,5,156,26,true,12);
 p.u.comp(area,script('GrowthViewportFit'),{viewport:ref(s.node),headers:[ref(fixed)],gap:6,topPadding:0});
 const rail=p.scroll('CategoryScroll',r,22,227,48,542,386);p.widget(rail.node,45,{_left:22,_right:320,_top:227,_bottom:75});p.layout(rail.content,2,9);
 for(const [id,label,icon]of [['all','全部','NV-03'],['tools','道具','BT-02'],['materials','材料','MT-01'],['cosmetics','装扮','UI-08'],['special','特殊','IC-07']]){const b=p.node('BagTab_'+id,rail.content,0,0,48,70),face=p.image('Face',b,'SHOP-TAB',0,0,48,70);p.image('Icon',b,icon,9,11,30,30);const caption=p.text('Caption',b,label,1,44,46,22,14);p.u.button(b);const get=(node,t)=>p.u.d[node]._components.find(c=>p.u.d[c.__id__].__type__===t);p.u.comp(b,script('GrowthSelectionStyle'),{faceSlot:get(face,script('GrowthImageSlot')),caption:get(caption,'cc.Label'),selectedFace:frame(art('SHOP-TAB-ACTIVE')),normalFace:frame(art('SHOP-TAB')),selectedInk:color('#61380F'),normalInk:color('#FFE8B4')});}
 save(p);
}
// Reuse the existing world-map shell for the new inventory detail body.
{
 const source=read(folder+'/prefabs/SourceDialog.prefab'),p=new P('BagItemDialog',720,1558);p.u.d=source;p.root=source[0].data.__id__;source[0]._name='BagItemDialog';source[p.root]._name='BagItemDialog';
 const names={SourceMaterial:'DetailIcon',SourceGarden:'DetailTitle',SourceNote:'DetailDescription',SourceAccess:'DetailAmount',GoMaterialGarden:'DetailPrimary'};for(const o of source)if(o.__type__==='cc.Node'&&names[o._name])o._name=names[o._name];
 const content=source.findIndex(o=>o.__type__==='cc.Node'&&o._name==='ModalContent');p.box(content)._contentSize.height+=95;const secondary=p.button('DetailSecondary',content,'查看获取来源',24,550,495,75,true,38);p.u.d[secondary]._active=false;
 const shell=source.find(o=>o.__type__===script('GrowthDialogShell'));shell.bodyHeight+=95;const file=p.save();write(file,compact(read(file)));
}
function appendSubtree(p,data,index,parent,factor=1){const copy=JSON.parse(JSON.stringify(data));for(const o of copy){if(o.__type__==='cc.Node')o._prefab=null;if(o.node)o.__prefab=null;}copy[index]._parent=null;const used=new Set();function walk(v){if(Array.isArray(v))return v.forEach(walk);if(!v||typeof v!=='object')return;if('__id__'in v){if(!used.has(v.__id__)){used.add(v.__id__);walk(copy[v.__id__]);}}else Object.values(v).forEach(walk);}walk(ref(index));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((i,n)=>[i,p.u.d.length+n]));const remap=v=>Array.isArray(v)?v.map(remap):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)])):v;const sub=ids.map(i=>remap(copy[i]));scale(sub,factor);p.u.d.push(...sub);const n=map.get(index);p.u.d[n]._parent=ref(parent);p.u.d[parent]._children.push(ref(n));return n;}
const oldCamp=read(folder+'/prefabs/CampUI.prefab'),oldEditor=oldCamp.find(o=>o.__type__===script('GrowthEditorView'));
const templateKeys=[...oldEditor.templateKeys,'BagAvatarItem','BagItemDialog'],templateAssets=templateKeys.map(k=>asset(metaUuid(folder+'/prefabs/'+k+'.prefab'),'cc.Prefab'));
function nav(p,screen,name,shop=false){const r=p.node(name,screen,0,0,390,75);p.widget(r,44);const buttons=p.node('Buttons',r,12,0,366,75);p.layout(buttons,1,3);const data=shop?[['supply','NAV-supply','补给'],['workshop','NAV-workshop','工坊'],['collection','IC-03','收藏']]:[['supply','NAV-supply','商店'],['camp','NV-02','营地'],['backpack','NV-03','背包'],['world','IC-01','世界']],w=(366-3*(data.length-1))/data.length;for(const [id,icon,label]of data){const b=p.node('Nav_'+id,buttons,0,0,w,75);p.image('Base',b,'UI-09',0,30,w,44);p.image('Icon',b,icon,(w-36)/2,0,36,36);p.text('Caption',b,label,0,37,w,27,22,true);p.u.button(b);p.choice(b,true);const c=p.u.d[p.u.d[b]._components.find(c=>p.u.d[c.__id__].__type__===script('GrowthSelectionStyle')).__id__];Object.assign(c,{selectedFace:frame(art('MD-02')),normalFace:frame(art('UI-09')),selectedInk:color('#FFF0BB'),normalInk:color('#70481D')});}return r;}
function ui(name,pageKeys,preview){const p=new P(name+'UI',390,844),screen=p.node('Screen',p.root,0,0,390,844);p.widget(screen,45);const bg=p.image('GardenBackdrop',screen,'SHOP-BG',0,0,390,844);p.widget(bg,45);const slot=p.u.d[p.u.d[bg]._components.find(c=>p.u.d[c.__id__].__type__===script('GrowthImageSlot')).__id__];slot.cover=true;
 const roots=[];for(const key of pageKeys){const pageFile={camp:'CampHomePage',workshop:'WorkshopPage',collection:'CollectionPage',backpack:'BackpackPage'}[key];let n;if(pageFile){p.preview(screen,pageFile);n=p.u.d[screen]._children.at(-1).__id__;}else{const old=key==='legacy'?read(folder+'/prefabs/ShopUI.prefab'):oldCamp,index=old.findIndex(o=>o.__type__==='cc.Node'&&o._name==='Page_'+key);n=appendSubtree(p,old,index,screen,1/S);}p.u.d[n]._active=key===pageKeys[0];roots.push(n);}
 const head=p.node('Header',screen,0,0,390,156);p.widget(head,41);p.button('Return',head,'‹ 返回地图',14,9,101,29,false,16);const stamina=p.button('Stamina',head,'5/5',190,9,74,29,false,19);p.image('LifeIcon',stamina,'CU-02',7,6,16,18);const staminaCaption=p.u.d[stamina]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name==='Caption');p.u.d[staminaCaption]._components.map(r=>p.u.d[r.__id__]).find(o=>o.__type__==='cc.Widget')._left=23;
 p.image('WalletFace',head,'UI-R01',273,9,104,29,'sliced');p.image('WalletCoin',head,'CU-01',282,14,20,20);p.text('Coins',head,'7600',303,9,63,29,20);const shortcut=p.image('BackpackShortcutArt',head,'NV-03',355,10,24,29),hit=p.hit('BackpackShortcut',head,352,8,33,34);p.u.d[shortcut]._active=false;p.u.d[hit]._active=false;
 p.image('TitlePlaque',head,'UI-01',20,21,350,143);p.text('PageTitle',head,name==='Camp'?'旅人营地':'我的背包',35,75,320,46,33,true);const sn=nav(p,screen,'ShopNavigation',true);p.u.d[sn]._active=false;nav(p,screen,'GlobalNavigation');
 const loading=p.text('CommerceLoading',p.root,'正在准备旅途界面…',45,340,300,120,24);p.u.d[loading]._active=false;p.u.comp(p.root,script('GrowthEditorView'),{screen:ref(screen),loading:p.u.d[loading]._components.find(c=>p.u.d[c.__id__].__type__==='cc.Label'),pages:roots.map(ref),pageKeys,templates:templateAssets,templateKeys,designWidth:390,previewPage:preview});save(p);
}
ui('Camp',['camp','workshop','legacy','collection','wheel','quests','commissions','gifts','milestones'],5);ui('Backpack',['backpack'],4);
// Keep legacy Shop deep links functional using the same new saved page prefabs.
{
 const file=folder+'/prefabs/ShopUI.prefab',data=read(file),p=new P('ShopUI',720,1558);p.u.d=data;p.root=data[0].data.__id__;const editor=data.find(o=>o.__type__===script('GrowthEditorView'));
 for(const [key,prefab]of [['workshop','WorkshopPage'],['collection','CollectionPage']]){const i=editor.pageKeys.indexOf(key),old=editor.pages[i].__id__,parent=data[old]._parent.__id__;data[parent]._children=data[parent]._children.filter(r=>r.__id__!==old);const src=read(folder+'/prefabs/'+prefab+'.prefab'),n=appendSubtree(p,src,src[0].data.__id__,parent);data[n]._active=false;editor.pages[i]=ref(n);}
 for(const key of ['BagAvatarItem','BagItemDialog']){editor.templateKeys.push(key);editor.templates.push(asset(metaUuid(folder+'/prefabs/'+key+'.prefab'),'cc.Prefab'));}const f=p.save();write(f,compact(read(f)));
}
write(marker,{version:5,nativeWidth:720,designReference:'docs/game-renewal/designs/camp-atelier-v5',pages:['CampHomePage','WorkshopPage','CollectionPage','BackpackPage'],avatarTemplate:'BagAvatarItem',images,ownership:'Cocos Prefab / Layout / Widget / image fitting; scripts bind data and actions only'});A0.meta(marker,'json',{ver:'1.0.0'});
console.log('Saved native Cocos camp, workshop, collection and inventory assets. Ordinary builds never rerun this migration.');
