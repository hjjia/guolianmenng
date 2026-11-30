/** Offline authoring: each page keeps the approved material and composition. */
const {ref,vec}=require('./growth-ui-editor.cjs');
function layout(p,n,props){Object.assign(p.u.d[p.u.d[n]._components.find(c=>p.u.d[c.__id__].__type__==='cc.Layout').__id__],props);}
function worldTabs(p,parent){
 const r=p.node('WorldTabs',parent,0,0,344,33);p.layout(r,1,7);
 for(const [id,name,art]of [['world.fruit','果园','BD-01'],['world.pet','森林','BD-02'],['world.ocean','海洋','BD-03']]){const b=p.button('World_'+id,r,name,0,0,110,33,true,18);p.image('Badge',b,art,5,2,30,30);const caption=p.u.d[b]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name==='Caption');const w=p.u.d[caption]._components.map(r=>p.u.d[r.__id__]).find(c=>c.__type__==='cc.Widget');w._left=30;w._right=8;p.choice(b);}return r;
}
function title(p,parent,value){const r=p.node('Section_'+value,parent,0,0,344,36);p.image('Art',r,'UI-09',75,0,194,36,'fill');p.text('Title',r,value,87,2,170,30,21,true);return r;}
function target(p,parent){
 const r=p.paper('CollectionTarget',parent,0,0,344,83);p.image('CollectionTargetAvatar',r,'XF-01',18,12,55,55);p.image('TargetPortraitFrame',r,'UI-08',10,7,72,70);p.text('TargetHeading',r,'收藏目标',86,13,137,23,20,true);p.text('CollectionTargetName',r,'听雨医仙',83,36,141,19,13,true);p.progress('CollectionTargetBar',r,86,57,124,11);p.text('CollectionTargetProgress',r,'0/2',211,53,37,18,12,true);p.button('OpenTarget',r,'去收集',245,30,84,32,false,17);return r;
}
function centerButton(p,parent,name,value,w=214,h=34){const r=p.node(name+'Row',parent,0,0,344,h);return p.button(name,r,value,(344-w)/2,0,w,h,true,16);}
function page(p,parent,key,bottom=82){const r=p.node('Page_'+key,parent,0,0,390,844);p.widget(r,45);const s=p.scroll('CommerceScroll',r,23,162,344,844-162-bottom,600);p.widget(s.node,45,{_left:23,_right:23,_top:162,_bottom:bottom});p.layout(s.content,2,6,{_paddingTop:1,_paddingBottom:12});return {root:r,content:s.content};}
function supply(p,r){
 const b=p.paper('LifeSummary',r,0,0,344,58);p.image('Icon',b,'CU-02',20,5,39,46);p.text('LifeTitle',b,'体力恢复',67,8,132,24,23,true);p.text('LifeCount',b,'5/5 · 失败消耗1格',66,33,137,17,12,true);p.button('RestoreLife',b,'去恢复',229,15,96,31,false,18);
 const shelf=p.node('BoosterCabinet',r,0,0,344,278);p.image('WholeDisplay',shelf,'FU-01',0,0,344,278,'fill');p.image('HeadingRibbon',shelf,'UI-09',92,25,160,30,'fill');p.text('BoosterHeading',shelf,'常用道具',102,27,140,25,21,true);
 const list=p.list('Tools',shelf,'ToolItem',294,0,0,3);p.u.d[list]._lpos=vec(25,-87);layout(p,list,{_layoutType:1});p.box(list)._contentSize.height=175;p.preview(list,'ToolItem',3);
 const packs=p.list('Packs',r,'PackShelfItem',344,0,0,6);p.preview(packs,'PackShelfItem',2);target(p,r);
}
function workshop(p,r,pageRoot){
 worldTabs(p,r);const bench=p.node('Workbench',r,0,0,344,183);p.image('CraftWorkbench',bench,'MD-01',0,0,344,183,'fill');p.image('CraftOutput',bench,'BD-01',123,4,98,98);p.text('CraftOutputName',bench,'丰收徽章 · 已有0',64,93,216,23,18);const list=p.list('Ingredients',bench,'IngredientItem',294,0,0,5);p.u.d[list]._lpos=vec(25,-111);layout(p,list,{_layoutType:1});p.box(list)._contentSize.height=70;p.preview(list,'IngredientItem',3);
 const book=p.node('RecipeBook',r,0,0,344,140);p.image('Art',book,'FU-05',0,0,344,140,'fill');
 for(let i=1;i<=3;i++){const row=p.hit('Recipe_'+i,book,37,26+(i-1)*29,270,29);p.image('Selected',row,'UI-R02',0,0,270,29,'sliced');p.text('Caption',row,['','单园配方  10','双园配方  4＋4','三园配方  2＋2＋2'][i],13,1,198,27,17,true);p.image('FeeIcon',row,'CU-01',216,6,17,17);p.text('Fee',row,'100',236,1,30,27,16,true);}
 centerButton(p,r,'LegacyMaterials','旧藏物资与旧配方',205,31);p.text('WorkshopAccess',r,'原料与金币共同合成；成品只兑换收藏',2,0,340,24,12);target(p,r);
 const foot=p.node('CraftFooter',pageRoot,0,0,390,54);p.widget(foot,44,{_bottom:82});p.roundButton('CraftMinus',foot,'−',25,10,32);p.image('QuantityFace',foot,'UI-R02',57,12,34,28,'fill');p.text('CraftQuantity',foot,'1',57,11,34,29,21,true);p.roundButton('CraftPlus',foot,'＋',91,10,32);p.priceButton('Craft',foot,'合成1枚 · 100',135,8,230,39,21);
}
function legacy(p,r){worldTabs(p,r);p.text('LegacyTitle',r,'旧藏原料与原配方保留',0,0,344,35,23);p.text('LegacyBalances',r,'果露（旧藏）0 · 丰收徽章0',0,0,344,37,14);const list=p.list('LegacyOffers',r,'LegacyOfferItem',344,0,0,9);p.preview(list,'LegacyOfferItem',3);centerButton(p,r,'NewRecipes','返回地区原料配方',212,36);}
function collection(p,r,pageRoot){
 worldTabs(p,r);const avatars=p.node('AvatarCollection',r,0,0,344,460);p.layout(avatars,2,7);
 const album=p.node('Album',avatars,0,0,344,342);p.image('CollectionAlbum',album,'FU-06',0,0,344,342,'fill');p.image('AvatarPreview',album,'XF-01',100,38,144,144);p.image('AvatarFrame',album,'UI-08',78,16,188,184);p.hit('AvatarDetails',album,77,13,190,191);
 p.image('NameRibbon',album,'UI-09',73,191,198,30,'fill');p.text('AvatarName',album,'听雨医仙',84,191,176,29,24,true);p.text('AvatarStyle',album,'仙侠 · 温柔 · 永久拥有',39,224,275,25,13);p.text('AvatarPermanent',album,'永久拥有',80,245,196,23,17);p.image('AvatarMaterial',album,'BD-01',86,270,25,25);p.text('AvatarBalance',album,'丰收徽章0/2',116,269,150,26,18);p.button('OpenAvatar',album,'查看与合成',75,300,206,35,false,21);
 const list=p.list('AvatarChoices',avatars,'AvatarChoiceItem',344,0,4,3);layout(p,list,{_paddingLeft:7});p.preview(list,'AvatarChoiceItem',7);
 const cosmetics=p.list('Cosmetics',r,'CosmeticItem',344,0,0,9);p.preview(cosmetics,'CosmeticItem',2);p.u.d[cosmetics]._active=false;
 const tabs=p.node('CollectionTabs',pageRoot,23,0,344,36);p.widget(tabs,44,{_left:23,_right:23,_bottom:85});p.layout(tabs,1,7);for(const [id,name]of [['avatars','头像'],['frames','头像框'],['backgrounds','背景']]){const b=p.button('CollectionTab_'+id,tabs,name,0,0,110,36,true,19);p.choice(b);}
}
function backpack(p,r){
 const tabs=p.node('BagTabs',r,0,0,344,34);p.layout(tabs,1,7);for(const [id,name]of [['avatars','头像'],['tools','道具'],['materials','物资']]){const b=p.button('BagTab_'+id,tabs,name,0,0,110,34,true,20);p.choice(b);}worldTabs(p,r);const cabinet=p.cabinet('BagCabinet',r,344,216),list=p.list('BagItems',cabinet,'BagItem',320,6,3,7);p.u.d[list]._lpos=vec(12,-16);layout(p,list,{_spacingX:6});p.preview(list,'BagItem',6);p.fit(cabinet,list,16,25);
 const panel=p.paper('BackpackDetail',r,0,0,344,219);p.image('DetailIcon',panel,'MT-01',25,50,85,86);p.text('DetailTitle',panel,'果露',113,43,200,35,26,true);p.text('DetailSource',panel,'来源：晨露果园',111,84,201,23,14,true);p.text('DetailDescription',panel,'用于合成丰收徽章',111,112,200,31,14,true,true);p.button('MaterialSource',panel,'获取',29,159,135,38,false,21);p.button('MaterialWorkshop',panel,'去合成',177,159,135,38,false,21);p.button('DetailAction',panel,'去工坊与收藏',53,159,238,38,false,21);const empty=p.text('BagEmpty',r,'旅途中的收获，会珍藏在这里',0,0,344,50,20);p.u.d[empty]._active=false;centerButton(p,r,'BagLegacy','查看旧藏原料',202,34);
}
function camp(p,r){
 const box=p.node('CalendarCabinet',r,0,0,344,189);p.image('WholeCalendar',box,'CP-01',0,0,344,173,'fill');p.image('CalendarRibbon',box,'UI-09',91,3,162,31,'fill');p.text('CalendarTitle',box,'每日签到',98,5,148,27,22,true);
 for(let i=0;i<7;i++){const day=p.node('SignDay_'+i,box,36+i*39.5,56,34,67);p.text('Day',day,i+1,0,0,34,16,13,true);const rewards=p.node('Rewards',day,0,20,34,47);p.layout(rewards,1,1,{_resizeMode:2});for(let j=0;j<2;j++){const slot=p.node('RewardSlot'+j,rewards,0,0,34,47);const icon=p.image('Reward'+j,slot,j?'BT-01':'CU-01',0,0,34,26);p.widget(icon,41);const amount=p.text('Amount'+j,slot,j?'2':'40',0,28,34,17,13);p.widget(amount,41,{_top:28});}p.image('Today',day,'UI-05',-2,17,36,52,'fill');}
 p.image('SignStatusFace',box,'UI-R02',19,139,169,29,'sliced');p.text('SignInStatus',box,'今日：金币×40',21,142,160,25,14,true);p.button('SignIn',box,'收下补给',187,136,140,33,false,20);
 const wheel=p.node('WheelSummary',r,0,0,344,133);p.image('Shelf',wheel,'FU-02',0,0,344,133,'fill');p.image('CampWheelPreview',wheel,'CP-02',18,18,112,105);p.image('CampWheelPointer',wheel,'CP-03',60,13,31,24);p.image('WheelRibbon',wheel,'UI-09',148,7,171,30,'fill');p.text('CampWheelTitle',wheel,'幸运花轮',156,7,155,28,23,true);p.text('CampWheelChances',wheel,'每日免费1次 · 花轮券0',140,44,185,24,13);p.button('OpenWheel',wheel,'去转花轮',153,78,164,33,false,20);
 const list=p.list('CampEntries',r,'CampEntryItem',344,0,2,8);p.preview(list,'CampEntryItem',4);centerButton(p,r,'OrchardActivities','果园丰收与每日挑战',236,32);
}
function wheel(p,r){
 const box=p.node('WheelContent',r,0,0,344,419);p.image('ChanceRibbon',box,'UI-09',57,0,230,30,'fill');p.text('WheelChances',box,'今日免费1次 · 花轮券0',65,1,214,28,18,true);p.image('WheelStand',box,'CP-06',15,235,314,84,'fill');
 const pivot=p.node('WheelPivot',box,172,167,282,282);p.u.anchor(pivot,.5,.5);const face=p.node('WheelFace',pivot,-141,-141,282,282);p.image('WheelDisc',face,'CP-02',0,0,282,282);
 for(let i=0;i<8;i++){const theta=(i*45-67.5)*Math.PI/180,x=141+Math.cos(theta)*79,y=141+Math.sin(theta)*79;p.image('PrizeIcon_'+i,face,['CU-01','CU-01','CU-01','CU-01','BT-03','BT-02','BT-03','BT-02'][i],x-21,y-24,42,40);p.text('PrizeAmount_'+i,face,'×'+[20,40,80,150,1,1,2,2][i],x-24,y+13,48,23,18,true);}
 p.animation(pivot,'WheelTurn0',false,Array.from({length:8},(_,i)=>'WheelTurn'+i));p.image('WheelPointer',box,'CP-03',148,27,48,38);p.text('WheelResult',box,'让旅途收获一点惊喜',14,319,316,26,17);p.button('Spin',box,'免费转动',52,349,240,42,false,25);p.text('WheelPolicy',box,'奖励直接到账 · 每日免费一次，可再用券一次',12,394,320,22,12);
}
function commissions(p,r){const box=p.cabinet('CommissionBoard',r,344,556,true),list=p.list('Commissions',box,'CommissionItem',304,0,0,9);p.u.d[list]._lpos=vec(20,-29);p.preview(list,'CommissionItem',3);p.fit(box,list,29,38,225);p.text('CommissionLocked',box,'大园完成20个不同主线关后\n可接取已开放小园的材料委托',35,54,274,108,19,false,true);}
function quests(p,r){const box=p.paper('DailyQuestPaper',r,0,0,344,414);p.text('DailyTitle',box,'每日任务',36,52,272,35,29,true);for(const [i,id]of ['completed','wins','connections'].entries()){p.text('Quest_'+id,box,['完成2局0/2','获得3次胜利0/3','完成12次连线0/12'][i],38,105+i*78,268,31,22,true);p.text('QuestReward_'+id,box,'完成后自动获得金币',37,139+i*78,270,25,15,true);}p.text('QuestTicket',box,'全部完成后自动获得1张花轮券',37,360,270,25,15,true);}
function gifts(p,r){const list=p.list('Gifts',r,'GiftItem',344,0,0,10);p.preview(list,'GiftItem',3);const empty=p.text('NoGifts',r,'已收下当前礼物\n继续探索，会有新的旅途收获',22,50,300,120,24,false,true);p.u.d[empty]._active=false;}
function milestones(p,r){
 worldTabs(p,r);const book=p.node('MilestonePaper',r,0,0,344,445);p.image('WholeJournal',book,'CP-05',0,0,344,445,'fill');p.text('MilestoneTitle',book,'果园 · 第一段旅途',43,25,263,34,25,true);p.progress('MilestoneBar',book,68,68,230,15);p.text('MilestoneProgress',book,'0/30',113,67,140,17,13);
 const vine=p.u.image('Vine',book,'assets/bundles/garden-map-ui/common/solid.png',3,265,44,-243,'#B78B30');for(let i=0;i<5;i++)p.image('VineLeaf_'+i,book,'MT-03',29,130+i*48,27,30);
 for(const [i,step]of [10,20,30].entries()){const y=111+i*78;p.image('MilestoneNode_'+step,book,'UI-10',17,y+4,53,53);p.text('MilestoneNumber_'+step,book,String(step),23,y+16,41,26,23,true);p.image('MilestoneReward_'+step,book,['BT-01','BD-01','IC-08'][i],82,y,49,49);p.text('MilestoneName_'+step,book,step+'关纪念',137,y+1,154,26,21,true);p.text('MilestoneNote_'+step,book,['提示×1','工坊见面礼','永久纪念背景'][i],133,y+28,160,20,13,true);p.button('ClaimMilestone_'+step,book,'未达成',207,y+49,90,29,false,16);}
 p.image('MilestonePostcard',book,'POST-fruit',105,351,177,66);p.image('PostcardFrame',book,'UI-12',98,345,190,80,'fill');
}
function navigation(p,parent,name,shop){
 const nav=p.node(name,parent,0,0,390,82);p.widget(nav,44);const list=p.node('Buttons',nav,19,0,352,80);p.layout(list,1,3);
 const data=shop?[['supply','NAV-supply','补给'],['workshop','NAV-workshop','工坊'],['collection','IC-03','收藏']]:[['supply','NAV-supply','商店'],['camp','NV-02','营地'],['backpack','NV-03','背包'],['world','IC-01','世界']],w=(352-3*(data.length-1))/data.length;
 for(const [id,art,label]of data){const b=p.node('Nav_'+id,list,0,0,w,80);p.image('Base',b,'UI-03',0,33,w,46,'fill');p.image('Icon',b,art,(w-55)/2,0,55,58);p.text('Caption',b,label,0,49,w,27,23);p.u.button(b);p.choice(b,true);}return nav;
}
module.exports={page,supply,workshop,legacy,collection,backpack,camp,wheel,commissions,quests,gifts,milestones,navigation};
