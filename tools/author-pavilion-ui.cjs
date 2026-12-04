#!/usr/bin/env node
/** One-time native asset migration. Builds must never run this authoring tool. */
const A=require('./lib/growth-ui-editor.cjs');
const {EditorUI,folder,ref,asset,script,frame,metaUuid,color,vec,fs,path,root,meta,art}=A;
const marker=folder+'/pavilion-layout-v1.json';
if(fs.existsSync(marker))throw Error('已迁移。请直接编辑原生 Prefab，禁止覆盖编辑器调整。');
const prefab=n=>folder+'/prefabs/'+n+'.prefab';
const read=f=>JSON.parse(fs.readFileSync(f));
const write=(f,d)=>fs.writeFileSync(f,JSON.stringify(d,null,2)+'\n');
const comp=(p,n,t)=>p.u.d[n]._components.find(r=>p.u.d[r.__id__].__type__===t);
const kid=(p,n,name)=>p.u.d[n]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name===name);
class Pavilion extends EditorUI {
 text(name,parent,value,x,y,w,h,size=28,ink=true,wrap=false){const n=super.text(name,parent,value,x,y,w,h,size,ink,wrap);this.u.d[comp(this,n,'cc.Label').__id__]._color=color(ink?'#234B34':'#FFF5D6');return n;}
 skin(name,parent,id,x,y,w,h,sliced=true){const a=this.u.image(name,parent,art('PAV-'+id),w,h,x,-y,'#FFFFFF',sliced);this.u.anchor(a.n,0,1);return a.n;}
 button(name,parent,caption,x,y,w,h,secondary=false,size=28){const n=this.node(name,parent,x,y,w,h);this.skin('Face',n,secondary?'secondary':'primary',0,0,w,h);const label=this.text('Caption',n,caption,8,0,w-16,h,size,secondary);this.widget(label,45,{_left:8,_right:8});this.u.button(n);this.u.comp(n,script('GrowthButtonState'),{grayscaleWhenDisabled:true});return n;}
 choice(n){this.u.comp(n,script('GrowthSelectionStyle'),{faceSprite:comp(this,kid(this,n,'Face'),'cc.Sprite'),caption:comp(this,kid(this,n,'Caption'),'cc.Label'),selectedFace:frame(art('PAV-tab-selected')),normalFace:frame(art('PAV-tab')),selectedInk:color('#FFF5D6'),normalInk:color('#234B34')});}
 tab(name,parent,caption,x,y,w,h=62){const n=this.button(name,parent,caption,x,y,w,h,true,29);this.choice(n);return n;}
 card(name,parent,x,y,w,h){const n=this.node(name,parent,x,y,w,h);const face=this.skin('Card',n,'card',0,0,w,h);this.widget(face,45);return n;}
 progress(name,parent,x,y,w,h=16){const n=this.node(name,parent,x,y,w,h);this.skin('Track',n,'track',0,0,w,h);const fill=this.skin('Fill',n,'fill',3,3,w-6,h-6,false);const c=this.u.d[comp(this,fill,'cc.Sprite').__id__];c._type=3;c._fillType=0;c._fillRange=.5;return n;}
 price(name,parent,caption,x,y,w,h=60){const n=this.button(name,parent,caption,x,y,w,h,false,33);this.image('CurrencyIcon',n,'PAV-coin',w*.20,12,34,34);const l=kid(this,n,'Caption');Object.assign(this.u.d[comp(this,l,'cc.Widget').__id__],{_left:w*.20+38,_right:20});return n;}
 page(){this.widget(this.root,45);return this.root;}
 viewport(parent,top=244,bottom=158){const s=this.scroll('CommerceScroll',parent,32,top,656,1100,1100);this.widget(s.node,45,{_left:32,_right:32,_top:top,_bottom:bottom});return s;}
 worlds(parent,x=0,y=0,w=656){const r=this.node('WorldTabs',parent,x,y,w,62);for(const [i,id]of ['world.fruit','world.pet','world.ocean'].entries()){const b=this.tab('World_'+id,r,['果园','森林','海洋'][i],i*(w+12)/3,0,(w-24)/3,62);this.image('Badge',b,['BD-01','BD-02','BD-03'][i],14,14,34,34);Object.assign(this.u.d[comp(this,kid(this,b,'Caption'),'cc.Widget').__id__],{_left:46,_right:12});}return r;}
 save(name){const file=prefab(name||this.u.name),old=fs.existsSync(file)?read(file):null;super.save(name);if(old){const d=read(file);d[d[1]._prefab.__id__].fileId=old[old[1]._prefab.__id__].fileId;write(file,d);}return file;}
}
function newProducts(){
 for(const [name,kind,w,h]of [['ShopProductItem','tool',318,320],['ShopAvatarItem','avatar',318,390],['ShopStaminaItem','stamina',656,300],['ShopCosmeticItem','cosmetic',656,470]]){
  const p=new Pavilion(name,w,h),r=p.root;p.card('Panel',r,0,0,w,h);
  const wide=kind==='stamina',portrait=kind==='avatar';
  if(!portrait)p.skin('ItemDish',r,'dish',wide?36:58,wide?175:169,wide?170:202,36,false);
  const icon=p.image('Icon',r,portrait?'XF-01':kind==='stamina'?'CU-02':kind==='cosmetic'?'UI-08':'BT-01',portrait?62:wide?50:66,portrait?24:wide?55:15,portrait?194:wide?140:186,portrait?194:wide?150:177);
  if(portrait)p.skin('PortraitRim',r,'portrait-rim',56,18,206,206,false);
  const title=p.text('Name',r,portrait?'花意药师':wide?'金币体力':'换位手套',wide?225:12,portrait?234:wide?27:207,wide?407:w-24,46,34);
  const q=p.skin('QuantityBadge',r,'quantity',wide?150:235,wide?167:166,66,36);const qty=p.text('Quantity',q,'×1',2,0,62,36,27);
  const summary=p.text('Summary',r,wide?'今日可购 3 次':portrait?'永久头像':'已有 3 个',wide?225:18,portrait?279:wide?139:246,wide?400:w-36,28,21);if(kind==='tool')p.u.d[summary]._active=false;
  const description=p.text('Description',r,wide?'每次恢复1格体力':portrait?'永久珍藏':'',wide?225:18,wide?85:279,wide?400:w-36,45,26,true,true);if(kind!=='stamina')p.u.d[description]._active=false;
  const buy=p.price('Buy',r,'90',wide?250:34,portrait?320:wide?211:268,wide?340:w-68,portrait?52:wide?64:46);
  const owned=p.text('Owned',r,'已收藏',20,8,w-40,30,22);p.u.d[owned]._active=false;
  const permanent=p.node('PermanentTag',r,0,0,1,1);p.u.d[permanent]._active=false;
  const details=p.hit('Details',r,8,8,w-16,portrait?295:wide?190:250);
  const emblems=[];for(let i=0;i<2;i++){const e=p.image('BundleEmblem'+i,r,i?'BT-03':'BT-01',wide?0:128+i*35,112,46,46);p.u.d[e]._active=false;emblems.push(comp(p,e,script('GrowthImageSlot')));}
  if(kind==='cosmetic'){
   p.u.d[icon]._lpos=vec(160,-28);p.box(icon)._contentSize={__type__:'cc.Size',width:336,height:250};
   p.u.d[title]._lpos=vec(20,-292);p.box(title)._contentSize={__type__:'cc.Size',width:616,height:46};
   p.u.d[summary]._lpos=vec(20,-340);p.u.d[summary]._active=true;
   p.u.d[buy]._lpos=vec(160,-392);p.box(buy)._contentSize.width=336;p.box(details)._contentSize.height=380;
  }
  p.u.comp(r,script('ShopProductItem'),{productName:comp(p,title,'cc.Label'),productIcon:comp(p,icon,script('GrowthImageSlot')),quantity:comp(p,qty,'cc.Label'),quantityBadge:ref(q),permanentTag:ref(permanent),description:comp(p,description,'cc.Label'),availability:comp(p,summary,'cc.Label'),ownedTag:ref(owned),bundleEmblems:emblems,currencyIcon:comp(p,kid(p,buy,'CurrencyIcon'),script('GrowthImageSlot')),price:comp(p,kid(p,buy,'Caption'),'cc.Label'),buyButton:comp(p,buy,'cc.Button'),detailButton:comp(p,details,'cc.Button')});p.save();
 }
 const p=new Pavilion('ShopCategoryTab',126,66);p.skin('Normal',p.root,'tab',0,0,126,66);const selected=p.skin('Selected',p.root,'tab-selected',0,0,126,66);p.u.d[selected]._active=false;p.image('Icon',p.root,'BT-01',9,15,34,34);p.text('Caption',p.root,'道具',43,0,77,66,26);p.u.button(p.root);p.u.comp(p.root,script('GrowthSelectionStyle'),{caption:comp(p,kid(p,p.root,'Caption'),'cc.Label'),selectedInk:color('#FFF5D6'),normalInk:color('#234B34')});p.save();
}
function newShop(){
 const p=new Pavilion('ShopCatalog',720,1558),r=p.page();const rootWidget=p.u.d[comp(p,r,'cc.Widget').__id__];Object.assign(rootWidget,{_top:244,_bottom:158,_left:32,_right:32});p.box(r)._contentSize={__type__:'cc.Size',width:656,height:1156};
 const cats=p.list('Categories',r,'ShopCategoryTab',656);p.box(cats)._contentSize.height=66;Object.assign(p.u.d[comp(p,cats,'cc.Layout').__id__],{_layoutType:1,_spacingX:6,_resizeMode:0});p.preview(cats,'ShopCategoryTab',5);
 const filters=p.node('WorldFilters',r,0,80,656,60);for(const [i,id]of ['all','world.fruit','world.pet','world.ocean'].entries())p.tab('Filter_'+id,filters,['全部','果园','森林','海洋'][i],i*166,0,158,60);p.u.d[filters]._active=false;
 const status=p.card('StaminaStatus',r,0,80,656,116);p.text('StaminaHeading',status,'当前体力',24,7,150,38,28);const count=p.text('StaminaCount',status,'5/5',175,7,90,38,30);const lives=[];for(let i=0;i<5;i++){const n=p.image('Life_'+i,status,'CU-02',28+i*66,50,46,50);lives.push(comp(p,kid(p,n,'Artwork'),'cc.Sprite'));}const recovery=p.text('Recovery',status,'30:00',380,52,240,40,28);const meter=p.u.comp(status,script('StaminaMeterView'),{full:frame(art('CU-02')),empty:frame('assets/bundles/gameplay-ui/global/stamina_empty.webp'),slots:lives,recoveryLabel:comp(p,recovery,'cc.Label'),previewLives:5});p.u.d[status]._active=false;
 const sc=p.scroll('ProductScroll',r,0,82,656,1074,1300);p.widget(sc.node,45,{_top:82});p.layout(sc.content,2,0,{_paddingBottom:16});const list=p.list('Products',sc.content,'ShopProductItem',656,0,2,20);p.preview(list,'ShopProductItem',7);const layout=p.u.d[comp(p,list,'cc.Layout').__id__];layout._constraint=0;
 const empty=p.text('EmptyState',sc.content,'好物正在准备中',0,0,656,160,32);p.u.d[empty]._active=false;
 p.u.comp(r,script('GrowthViewportFit'),{viewport:ref(sc.node),headers:[ref(cats),ref(filters),ref(status)],gap:16,topPadding:0});
 const defs=read(folder+'/shop-catalog.json'),ids=[...new Set([...defs.categories.map(c=>c.icon),...defs.products.flatMap(c=>[c.icon,c.price?.icon].filter(Boolean))])];
 p.u.comp(r,script('ShopCatalogView'),{catalog:asset(metaUuid(folder+'/shop-catalog.json'),'cc.JsonAsset'),categoryList:comp(p,cats,script('GrowthList')),productList:comp(p,list,script('GrowthList')),avatarItemTemplate:asset(metaUuid(prefab('ShopAvatarItem')),'cc.Prefab'),staminaItemTemplate:asset(metaUuid(prefab('ShopStaminaItem')),'cc.Prefab'),cosmeticItemTemplate:asset(metaUuid(prefab('ShopCosmeticItem')),'cc.Prefab'),staminaStatus:ref(status),staminaMeter:ref(meter),staminaCount:comp(p,count,'cc.Label'),worldFilters:ref(filters),emptyState:ref(empty),productScroll:comp(p,sc.node,'cc.ScrollView'),previewCategory:'tools',previewIconKeys:ids,previewIcons:ids.map(id=>frame(fs.existsSync(folder+'/art/'+id+'.webp')?folder+'/art/'+id+'.webp':art(id)))});p.save();
}
function target(p,parent,y){const n=p.card('CollectionTarget',parent,0,y,656,110);p.image('CollectionTargetAvatar',n,'XF-01',18,10,86,86);p.skin('PortraitRim',n,'portrait-rim',14,6,94,94,false);p.text('CollectionTargetName',n,'收藏目标 · 花意药师',118,10,430,34,27);p.progress('CollectionTargetBar',n,120,63,330,14);p.text('CollectionTargetProgress',n,'1/4',460,55,70,30,24);p.hit('OpenTarget',n,0,0,656,110);p.text('Arrow',n,'›',590,20,42,60,40);return n;}
function newWorkshop(){
 const p=new Pavilion('AtelierIngredientItem',208,260),r=p.card('Slot',p.root,0,0,208,260);p.image('Icon',r,'MT-02',40,15,128,125);const selected=p.skin('Selected',r,'tab-selected',8,218,192,34);p.u.d[selected]._active=false;p.text('Name',r,'果露',10,141,188,35,29);p.text('Count',r,'14 / 2',10,178,188,30,26);p.text('SourceCaption',r,'去收集 ›',10,220,188,30,23);p.u.button(p.root);p.save();
 const w=new Pavilion('WorkshopPage',720,1558),page=w.page(),s=w.viewport(page,244,290),c=s.content;w.layout(c,2,14);w.worlds(c);
 const hero=w.node('CraftShowcase',c,0,0,656,290);w.text('CraftOverline',hero,'果园手作 · 永久收藏的起点',20,0,616,36,25);w.skin('CraftAltar',hero,'craft-tray',20,82,616,180,false);w.image('CraftOutput',hero,'BD-01',238,40,180,180);w.text('CraftOutputName',hero,'丰收徽章',180,220,296,40,34);w.text('CraftOutputCount',hero,'×1',435,224,68,36,28);w.text('CraftOutputOwned',hero,'已拥有 1 枚',170,260,316,28,23);
 const recipes=w.node('RecipeTabs',c,0,0,656,60);for(let i=1;i<=3;i++)w.tab('Recipe_'+i,recipes,['','单园配方','双园配方','三园配方'][i],(i-1)*222,0,212,60);w.text('RecipeDescription',c,'三种原料各2份 → 1枚丰收徽章',0,0,656,40,25);
 const ingredients=w.list('Ingredients',c,'AtelierIngredientItem',656,0,3,16);w.preview(ingredients,'AtelierIngredientItem',3);
 const fee=w.card('CraftFeeRow',c,0,0,656,72);w.text('Label',fee,'合成数量',12,8,138,56,25);w.button('CraftMinus',fee,'−',150,13,48,46,true,28);w.text('CraftQuantity',fee,'1',202,9,52,54,30);w.button('CraftPlus',fee,'＋',256,13,48,46,true,28);w.text('FeeLabel',fee,'加工费',340,8,120,56,25);w.image('FeeCoin',fee,'PAV-coin',462,20,32,32);w.text('CraftFee',fee,'300',506,10,120,52,28);
 target(w,c,0);w.text('WorkshopAccess',c,'材料与金币在确认后消耗',0,0,656,36,23);
 const foot=w.node('CraftFooter',page,32,0,656,128);w.widget(foot,44,{_left:32,_right:32,_bottom:150});w.text('CraftSummary',foot,'丰收徽章 ×1',0,0,656,38,28);w.button('Craft',foot,'开始合成',118,46,420,68,false,36);w.text('CraftHint',foot,'',0,118,656,4,1);w.save();
}
function newCollection(){
 const p=new Pavilion('CollectionPortraitItem',318,390),r=p.card('Panel',p.root,0,0,318,390);p.image('Icon',r,'XF-01',61,22,196,196);p.skin('PortraitRim',r,'portrait-rim',55,16,208,208,false);p.text('Name',r,'花意药师',12,237,294,44,34);p.text('Kind',r,'永久头像',12,283,294,28,22);p.skin('StatusFace',r,'quantity',26,327,266,40);p.text('Status',r,'丰收徽章 ×4',32,327,254,40,23);const target=p.text('Target',r,'收藏目标',17,7,140,28,21);p.u.d[target]._active=false;p.hit('Open',r,0,0,318,390);p.save();
 const q=new Pavilion('CollectionPage',720,1558),page=q.page();const header=q.node('CollectionHeader',page,32,244,656,220);
 for(const [i,id]of ['avatars','frames','backgrounds'].entries())q.tab('CollectionTab_'+id,header,['头像','头像框','背景'][i],i*222,0,212,60);q.worlds(header,0,76);q.text('CollectionSummary',header,'已收藏 0 / 7',0,154,340,38,27);q.button('OwnedCollection',header,'我的装扮 ›',466,149,190,48,true,25);
 const s=q.viewport(page,459,158);q.layout(s.content,2,0,{_paddingBottom:18});const list=q.list('Collections',s.content,'CollectionPortraitItem',656,0,2,20);q.preview(list,'CollectionPortraitItem',7);q.save();
}
function newGifts(){
 const p=new Pavilion('GiftItem',656,270),r=p.card('Panel',p.root,0,0,656,270);p.image('Icon',r,'PAV-gifts',20,51,155,145);p.text('Name',r,'旅途见面礼',185,22,445,44,34);p.text('Source',r,'初次踏上旅途的心意',185,72,445,40,24,true,true);
 for(let i=0;i<2;i++){const n=p.node('RewardSlot'+i,r,185+i*145,122,140,44);p.image('Reward'+i,n,i?'BT-03':'PAV-coin',0,0,44,44);p.text('RewardAmount'+i,n,i?'×1':'100',47,0,90,44,28);}
 p.progress('GiftProgress',r,185,215,260,16);p.text('Progress',r,'1 / 1 次首通',185,181,260,30,22);p.button('Claim',r,'打开礼盒',455,201,178,48,false,27);p.save();
 const g=new Pavilion('GiftsPage',720,1558),page=g.page(),s=g.viewport(page);g.layout(s.content,2,24,{_paddingBottom:20});g.text('GiftHeading',s.content,'收下旅途中的小惊喜',0,0,656,48,28);const list=g.list('Gifts',s.content,'GiftItem',656,0,0,22);g.preview(list,'GiftItem',3);const empty=g.card('NoGifts',s.content,0,0,656,330);g.image('EmptyChest',empty,'PAV-gifts',230,25,196,174);g.text('EmptyMessage',empty,'已收下当前礼物\n继续探索，会有新的旅途收获',20,210,616,90,29,true,true);g.u.d[empty]._active=false;g.save();
}
function newMilestones(){
 const p=new Pavilion('MilestonePage',720,1558),page=p.page();p.worlds(page,32,244);const s=p.viewport(page,326);p.layout(s.content,2,20,{_paddingBottom:20});
 const hero=p.card('JourneyPostcard',s.content,0,0,656,240);p.image('MilestonePostcard',hero,'POST-fruit',22,22,250,190);p.text('MilestoneTitle',hero,'果园印章册',290,22,344,42,34);p.text('StampCollection',hero,'已收集 0 / 6 枚',290,72,344,36,26);p.text('JournalCaption',hero,'首通主线，永久珍藏',290,111,344,32,23);p.progress('MilestoneBar',hero,296,174,312,16);p.text('MilestoneProgress',hero,'0/10',430,195,176,30,23);
 for(const [i,step]of [10,20,30,50,100,200].entries()){const row=p.card('Milestone_'+step,s.content,0,0,656,195);p.image('MilestoneReward_'+step,row,'STAMP-0'+(i%3+1),22,18,156,150);const locked=p.image('LockedStamp',row,'STAMP-0'+(i%3+1),22,18,156,150);p.u.d[comp(p,kid(p,locked,'Artwork'),'cc.Sprite').__id__]._useGrayscale=true;p.text('Name',row,'晨露初遇',190,23,430,42,34);p.text('Note',row,'首通'+step+'个主线关',190,72,430,35,24);p.button('ClaimMilestone_'+step,row,'未达成',436,124,190,48,false,26);const stamp=p.text('CollectedStamp',row,'✓ 已收录',420,129,206,38,27);p.u.d[stamp]._active=false;}p.save();
}
function newDaily(){
 const p=new Pavilion('CampServicesPage',720,1558),page=p.page(),s=p.viewport(page),c=s.content;p.layout(c,2,16,{_paddingBottom:24});const calendar=p.node('Calendar',c,0,0,656,445);p.image('SignInIcon',calendar,'PAV-daily',10,0,44,44);p.text('SignInTitle',calendar,'每日签到',60,0,275,44,32);p.text('SignInDay',calendar,'累计签到 · 第3天',340,0,308,44,25);
 for(let i=0;i<7;i++){const col=i<4?i:i-4,row=i<4?0:1,x=(i<4?0:84)+col*166,y=58+row*155;const day=p.card('SignDay_'+i,calendar,x,y,154,143);p.text('Day',day,'第'+(i+1)+'天',4,4,146,29,23);const rewards=p.node('ClaimedRewards',day,6,37,142,67);p.layout(rewards,1,4,{_resizeMode:2});for(let j=0;j<2;j++){const slot=p.node('RewardSlot'+j,rewards,0,0,68,67);p.image('Reward'+j,slot,j?'BT-01':'PAV-coin',10,0,48,46);p.text('Amount'+j,slot,j?'2':'40',2,44,64,23,21);}const today=p.skin('Today',day,'tab-selected',6,111,142,26);p.u.d[today]._active=false;p.text('DayState',day,'待开启',8,112,138,25,19);const claimed=p.text('Claimed',day,'✓',116,4,30,30,25);p.u.d[claimed]._active=false;p.u.button(day);}
 p.button('SignIn',calendar,'领取今日奖励',164,375,328,58,false,30);const status=p.text('SignInStatus',calendar,'金币×60',0,437,656,5,1);p.u.d[status]._active=false;
 const journey=p.card('FirstJourney',c,0,0,656,160);p.image('FrameReward',journey,'UI-08',20,12,120,120);p.text('FrameName',journey,'永久月桂肖像框',10,128,170,24,20);p.text('JourneyHeading',journey,'七日旅途',180,13,284,40,32);p.text('FirstJourneyProgress',journey,'累计签到 2/7 天',180,57,280,30,23);p.progress('FirstJourneyBar',journey,185,99,250,14);p.text('FirstJourneyNote',journey,'累计七日，领取永久月桂肖像框',177,121,300,28,18);p.button('ClaimFirstJourney',journey,'等待相聚',478,57,158,50,true,24);
 const heading=p.node('ServicesHeading',c,0,0,656,42);p.skin('ServicesRibbon',heading,'status',106,0,444,42);p.text('Heading',heading,'营地事务',106,0,444,42,29);
 const entries=p.node('Entries',c,0,0,656,412);const rows=[['OpenWorkshop','NAV-workshop','合成工坊','WorkshopNote'],['OpenCollection','IC-03','旅途收藏','CollectionNote'],['OpenWheel','PAV-wheel','幸运花轮','CampWheelChances'],['OpenQuests','IC-04','每日任务','QuestNote'],['OpenCommissions','IC-05','采集委托','CommissionNote'],['OpenGifts','PAV-gifts','旅途礼物','GiftNote'],['OpenMilestones','IC-06','旅途纪念','MemoryNote'],['OrchardActivities','PAV-orchard','果园活动','HarvestNote']];
 rows.forEach(([name,id,title,note],i)=>{const n=p.card(name,entries,(i%2)*336,Math.floor(i/2)*104,320,92);p.image('Icon',n,id,12,10,68,68);p.text('Name',n,title,87,6,205,40,29);p.text(note,n,'查看今日旅途',85,49,221,30,18);p.text('Arrow',n,'›',290,15,24,52,33);p.u.button(n);if(name==='OpenGifts'){const dot=p.text('GiftReadyDot',n,'●',286,3,24,24,22);p.u.d[comp(p,dot,'cc.Label').__id__]._color=color('#D88B38');}});p.save();
}
function chrome(){
 const p=new Pavilion('PavilionChrome',720,1558);const h=p.node('Header',p.root,0,0,720,232);p.widget(h,41);p.button('Return',h,'‹ 返回',24,20,190,50,false,29);const stamina=p.button('Stamina',h,'5/5',395,20,132,50,false,29);p.image('LifeIcon',stamina,'CU-02',8,8,29,34);Object.assign(p.u.d[comp(p,kid(p,stamina,'Caption'),'cc.Widget').__id__],{_left:39});p.skin('WalletFace',h,'primary',542,20,156,50);p.image('WalletCoin',h,'PAV-coin',551,29,32,32);p.text('Coins',h,'7600',590,21,96,48,29,false);
 p.skin('TitlePlaque',h,'title',135,82,450,145,false);p.text('PageTitle',h,'旅途商店',185,99,350,81,47);
 const nav=p.node('GlobalNavigation',p.root,0,0,720,148);p.widget(nav,44);p.skin('CloudRibbon',nav,'navigation',10,65,700,83,false);
 for(const [i,id]of ['supply','camp','backpack','world'].entries()){const b=p.node('Nav_'+id,nav,24+i*168,0,168,148);const glow=p.skin('SelectedGlow',b,'nav-selected',0,68,168,74,false);p.u.d[glow]._active=false;p.image('Icon',b,['PAV-shop','PAV-camp','PAV-backpack','PAV-world'][i],44,13,80,80);const label=p.text('Caption',b,['商店','营地','背包','世界'][i],4,91,160,48,34);p.u.button(b);p.u.comp(b,script('GrowthSelectionStyle'),{caption:comp(p,label,'cc.Label'),selectedDecoration:ref(glow),selectedInk:color('#FFF5D6'),normalInk:color('#234B34')});}return p;
}
function appendTree(target,source,node,parent){const used=new Set();const walk=v=>{if(!v||typeof v!=='object')return;if(Array.isArray(v))return v.forEach(walk);if('__id__'in v){if(!used.has(v.__id__)){used.add(v.__id__);walk(source[v.__id__]);}}else Object.entries(v).filter(([k])=>!['_parent','_prefab','__prefab'].includes(k)).forEach(([,x])=>walk(x));};walk(ref(node));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((x,i)=>[x,target.length+i]));const rewrite=v=>Array.isArray(v)?v.map(rewrite):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,['_prefab','__prefab'].includes(k)?null:rewrite(x)])):v;for(const id of ids){const o=rewrite(source[id]);if(o.__type__==='cc.Node'){o._parent=id===node?ref(parent):ref(map.get(source[id]._parent.__id__));}target.push(o);}const top=map.get(node);target[parent]._children.push(ref(top));return top;}
function compact(d){const used=new Set();const visit=v=>{if(!v||typeof v!=='object')return;if(Array.isArray(v))return v.forEach(visit);if('__id__'in v){if(!used.has(v.__id__)){if(!d[v.__id__])throw Error('Bad ref '+v.__id__);used.add(v.__id__);visit(d[v.__id__]);}}else Object.values(v).forEach(visit);};visit(ref(0));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((x,i)=>[x,i]));const rw=v=>Array.isArray(v)?v.map(rw):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rw(x)])):v;return ids.map(i=>rw(d[i]));}
function patchWrappers(){const chromeUI=chrome(),cd=chromeUI.u.d;const pageFiles={supply:'ShopCatalog',workshop:'WorkshopPage',collection:'CollectionPage',gifts:'GiftsPage',milestones:'MilestonePage',services:'CampServicesPage'};
 for(const name of ['CampUI','ShopUI','BackpackUI']){const file=prefab(name),d=read(file),editor=d.find(o=>o.__type__===script('GrowthEditorView')),screen=editor.screen.__id__;
  const remove=new Set();for(let i=0;i<d.length;i++)if(d[i].__type__==='cc.Node'&&['Header','GlobalNavigation','ShopNavigation'].includes(d[i]._name))remove.add(i);
  for(let i=0;i<editor.pages.length;i++){const key=editor.pageKeys[i];if(!pageFiles[key])continue;remove.add(editor.pages[i].__id__);const f=prefab(pageFiles[key]),src=read(f),n=d.length;d.push({__type__:'cc.Node',_objFlags:0,__editorExtras__:{},_parent:ref(screen),_prefab:ref(n+1)},{__type__:'cc.PrefabInfo',root:ref(n),asset:asset(metaUuid(f),'cc.Prefab'),fileId:src[src[1]._prefab.__id__].fileId,instance:ref(n+2),targetOverrides:null,nestedPrefabInstanceRoots:null},{__type__:'cc.PrefabInstance',fileId:'pavilion-'+key,prefabRootNode:ref(1),mountedChildren:[],mountedComponents:[],propertyOverrides:[],removedComponents:[]});d[screen]._children.push(ref(n));editor.pages[i]=ref(n);}
  for(const o of d)if(o.__type__==='cc.Node'&&o._children)o._children=o._children.filter(r=>!remove.has(r.__id__));
  appendTree(d,cd,kid(chromeUI,chromeUI.root,'Header'),screen);const nav=appendTree(d,cd,kid(chromeUI,chromeUI.root,'GlobalNavigation'),screen);
  editor.pageNavigation=ref(nav);editor.navigationPageKeys=editor.pageKeys;editor.overlayPageKeys=[];
  // Only current hierarchy nested roots survive; old discarded preview references must not pull assets back in.
  const hierarchy=new Set();function visit(id){hierarchy.add(id);for(const r of d[id]._children||[])visit(r.__id__);}visit(1);const ri=d[d[1]._prefab.__id__];ri.nestedPrefabInstanceRoots=[...hierarchy].filter(i=>d[d[i]._prefab?.__id__]?.asset?.__uuid__).map(ref);
  write(file,compact(d));
 }
}
function newDialogShell(){
 const src='assets/bundles/dialog-ui/layouts/DialogShell.prefab',file='assets/bundles/dialog-ui/layouts/PavilionDialogShell.prefab',d=read(src),skin=d.find(o=>o.__type__===script('DialogSkinFrame'));meta(file,'prefab');
 const config='assets/bundles/dialog-ui/pavilion/skin.json',palette={title:'#234B34',ink:'#234B34',muted:'#60765D',accent:'#27774A',close:'#438C45',closeInk:'#FFF5D6',rim:'#D6B45F'};write(config,{skins:[{key:'adventure',frameWidth:700,top:158,bottom:36,titleRect:[128,49,444,89],closePoint:[650,45],palette}]});meta(config,'json',{ver:'1.0.0'});
 skin.skinCatalog=asset(metaUuid(config),'cc.JsonAsset');skin.frames=[frame(art('PAV-dialog'))];skin.primaryFrames=[frame(art('PAV-primary'))];skin.secondaryFrames=[frame(art('PAV-secondary'))];skin.closeFrames=[frame(art('PAV-close'))];skin.preserveAuthoredStyle=true;
 const panel=skin.node.__id__,t=skin.titleArea.__id__,n=d.length;const p=new Pavilion('PavilionDialogTitle',700,194);p.skin('CloudTitle',p.root,'title',92,4,516,181,false);appendTree(d,p.u.d,kid(p,p.root,'CloudTitle'),panel);const title=d[n];if(title){d[panel]._children=d[panel]._children.filter(r=>r.__id__!==n);d[panel]._children.splice(d[panel]._children.findIndex(r=>r.__id__===t),0,ref(n));title._lpos=vec(-258,0);const widget={__type__:'cc.Widget',node:ref(n),_enabled:true,_alignFlags:17,_top:0,_left:92,_alignMode:2,_isAbsTop:true,_isAbsLeft:true,__prefab:null};d[n]._components.push(ref(d.length));d.push(widget);}
 d[skin.titleLabel.__id__]._color=color('#234B34');d[skin.titleLabel.__id__]._fontSize=44;write(file,d);
 const old=metaUuid(src),newId=metaUuid(file),replace=new Map([[frame(art('UI-R01')).__uuid__,frame(art('PAV-primary')).__uuid__],[frame(art('UI-R02')).__uuid__,frame(art('PAV-secondary')).__uuid__],[frame(art('UI-07')).__uuid__,frame(art('PAV-card')).__uuid__]]);
 for(const f of fs.readdirSync(folder+'/prefabs').filter(f=>f.endsWith('.prefab'))){const target=folder+'/prefabs/'+f,data=read(target);if(!data.some(o=>o.__type__===script('GrowthDialogShell')))continue;const walk=v=>{if(!v||typeof v!=='object')return;if(v.__uuid__===old)v.__uuid__=newId;if(replace.has(v.__uuid__))v.__uuid__=replace.get(v.__uuid__);Object.values(v).forEach(walk);};walk(data);for(const o of data)if(o.__type__==='cc.Label'){const col=o._color;if(col&&col.r>col.g*1.2&&col.g>col.b*1.1)o._color=color('#234B34');}write(target,data);}
}
newProducts();newShop();newWorkshop();newCollection();newGifts();newMilestones();newDaily();patchWrappers();newDialogShell();
write(marker,{version:1,design:'docs/game-renewal/designs/fairyland-shared-ui-v1',nativePages:['ShopCatalog','WorkshopPage','CollectionPage','GiftsPage','MilestonePage','CampServicesPage'],sharedIconAtlas:'art-handoff/fairyland-shared-ui-implementation-2026-11-26/asset-manifest.json'});meta(marker,'json',{ver:'1.0.0'});
console.log('Authored pavilion pages, shared chrome and dialogue skin.');
