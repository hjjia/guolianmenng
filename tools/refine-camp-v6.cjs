#!/usr/bin/env node
/** One-time saved Cocos layout migration. Ordinary builds never execute this file. */
const A=require('./lib/growth-ui-editor.cjs'),{EditorUI:P,ref,asset,script,frame,art,color,vec,metaUuid}=A;
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..'),base='assets/bundles/growth-ui',S=720/390;
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f))),write=(f,a)=>fs.writeFileSync(path.join(root,f),JSON.stringify(a,null,2)+'\n');
const marker=base+'/camp-layout-v6.json';if(fs.existsSync(path.join(root,marker)))throw Error('第六版已保存到Cocos。为保留编辑器修改，不重复执行迁移。');
function scale(a,k){const mul=(o,keys)=>{for(const key of keys)if(typeof o[key]==='number')o[key]=Math.round(o[key]*k*1000)/1000;};for(const o of a){if(o.__type__==='cc.Node'&&o._lpos)mul(o._lpos,['x','y']);if(o.__type__==='cc.UITransform')mul(o._contentSize,['width','height']);if(o.__type__==='cc.Label')mul(o,['_fontSize','_actualFontSize','_lineHeight']);if(o.__type__==='cc.LabelOutline')mul(o,['_width']);if(o.__type__==='cc.Widget'){for(const key of ['Left','Right','Top','Bottom','HorizontalCenter','VerticalCenter'])if(o['_isAbs'+key]!==false)mul(o,['_'+key[0].toLowerCase()+key.slice(1)]);mul(o,['_originalWidth','_originalHeight']);}if(o.__type__==='cc.Layout'){mul(o,['_paddingLeft','_paddingRight','_paddingTop','_paddingBottom','_spacingX','_spacingY']);for(const key of ['_cellSize','_layoutSize'])if(o[key])mul(o[key],['width','height']);}if(o.__type__===script('GrowthViewportFit'))mul(o,['gap','topPadding']);}return a;}
function compact(a){const used=new Set();function walk(v){if(Array.isArray(v))return v.forEach(walk);if(!v||typeof v!=='object')return;if('__id__'in v){if(!a[v.__id__])throw Error('Invalid prefab reference '+v.__id__);if(!used.has(v.__id__)){used.add(v.__id__);walk(a[v.__id__]);}}else Object.values(v).forEach(walk);}walk(ref(0));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((i,n)=>[i,n]));const remap=v=>Array.isArray(v)?v.map(remap):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)])):v;return ids.map(i=>remap(a[i]));}
function append(p,source,index,parent,factor=1){const a=JSON.parse(JSON.stringify(source));for(const o of a){if(o.__type__==='cc.Node')o._prefab=null;if(o.node)o.__prefab=null;}a[index]._parent=null;const used=new Set();function walk(v){if(Array.isArray(v))return v.forEach(walk);if(!v||typeof v!=='object')return;if('__id__'in v){if(!used.has(v.__id__)){used.add(v.__id__);walk(a[v.__id__]);}}else Object.values(v).forEach(walk);}walk(ref(index));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((i,n)=>[i,p.u.d.length+n]));const remap=v=>Array.isArray(v)?v.map(remap):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)])):v;const sub=ids.map(i=>remap(a[i]));scale(sub,factor);p.u.d.push(...sub);const n=map.get(index);p.u.d[n]._parent=ref(parent);p.u.d[parent]._children.push(ref(n));return n;}
function save(p,native=true){const file=p.save();write(file,compact(native?scale(read(file),S):read(file)));}
const label=(p,n,value,x,y,w,h,size=16,ink=false)=>{const a=p.text(n,p.root,value,x,y,w,h,size,ink);return a;};
function text(p,name,parent,value,x,y,w,h,size=16,ink=false){const n=p.text(name,parent,value,x,y,w,h,size,ink);p.u.d[p.u.d[n]._components.find(r=>p.u.d[r.__id__].__type__==='cc.Label').__id__]._horizontalAlign=0;return n;}
function card(p,parent,w,h,name='Card'){const n=p.image(name,parent,'AT-CARD-V6',0,0,w,h,'vertical');p.widget(n,45);return n;}
function progress(p,name,parent,x,y,w,h=5){const n=p.node(name,parent,x,y,w,h);p.u.image('Track',n,'assets/bundles/garden-map-ui/common/solid.png',w,h,w/2,-h/2,'#D7BD86');const fill=p.u.image('Fill',n,'assets/bundles/garden-map-ui/common/solid.png',w,h,w/2,-h/2,'#588249');p.u.d[fill.c]._type=3;p.u.d[fill.c]._fillType=0;p.u.d[fill.c]._fillRange=.5;return n;}
function tabs(p,parent,name,entries,width=287){const n=p.node(name,parent,0,0,width,33);p.layout(n,1,7);const w=(width-7*(entries.length-1))/entries.length;for(const [key,title]of entries){const b=p.button(key,n,title,0,0,w,33,true,17);p.choice(b);}return n;}
const worlds=(p,parent,width=287)=>tabs(p,parent,'WorldTabs',[['World_world.fruit','果园'],['World_world.pet','森林'],['World_world.ocean','海洋']],width);
function railButton(p,parent,key,title,icon){const b=p.node(key,parent,0,0,48,70),face=p.image('Face',b,'SHOP-TAB',0,0,48,70);p.image('Icon',b,icon,8,10,32,32);const caption=p.text('Caption',b,title,0,44,48,22,14);p.u.button(b);const get=(n,t)=>p.u.d[n]._components.find(c=>p.u.d[c.__id__].__type__===t);p.u.comp(b,script('GrowthSelectionStyle'),{faceSlot:get(face,script('GrowthImageSlot')),caption:get(caption,'cc.Label'),selectedFace:frame(art('SHOP-TAB-ACTIVE')),normalFace:frame(art('SHOP-TAB')),selectedInk:color('#61380F'),normalInk:color('#FFE8B4')});return b;}
// Collection: the same left-hand category rail as the inventory.
{
 const p=new P('CollectionPage',390,844),r=p.root;p.u.d[r]._name='Page_collection';p.widget(r,45);
 const area=p.node('CollectionArea',r,81,156,287,613);p.widget(area,45,{_left:81,_right:22,_top:156,_bottom:75});
 const header=p.node('CollectionHeader',area,0,0,287,78);p.widget(header,41);p.layout(header,2,7);worlds(p,header);
 const summary=p.node('Summary',header,0,0,287,38);text(p,'CollectionSummary',summary,'已收藏0 / 7',0,5,140,25,11);p.button('OwnedCollection',summary,'查看我的装扮 ›',145,0,142,32,true,12);
 const s=p.scroll('CommerceScroll',area,0,88,287,525,800);p.widget(s.node,45,{_top:88});p.layout(s.content,2,0,{_paddingTop:4,_paddingBottom:16});const list=p.list('Collections',s.content,'CollectionPortraitItem',287,0,2,11);p.preview(list,'CollectionPortraitItem',4);p.u.comp(area,script('GrowthViewportFit'),{viewport:ref(s.node),headers:[ref(header)],gap:10,topPadding:0});
 const rail=p.scroll('CollectionCategoryScroll',r,22,156,48,613,228);p.widget(rail.node,45,{_left:22,_right:320,_top:156,_bottom:75});p.layout(rail.content,2,9);for(const [id,title,icon]of [['avatars','头像','AV-01'],['frames','头像框','UI-08'],['backgrounds','背景','IC-08']])railButton(p,rail.content,'CollectionTab_'+id,title,icon);save(p);
}
{
 const p=new P('CollectionPortraitItem',138,181),r=p.root;p.image('Card',r,'SHOP-AVATAR-CARD',0,0,138,169);p.image('Icon',r,'AV-01',21,10,96,96);p.text('Name',r,'花灵药师',7,109,124,22,16,true);p.text('Kind',r,'果园 · 永久头像',7,135,124,14,10,true);p.text('Status',r,'丰收徽章 ×2',7,153,124,16,10,true);const tag=p.node('Target',r,5,4,31,18);p.image('Face',tag,'UI-R01',0,0,31,18,'sliced');p.text('Caption',tag,'目标',1,0,29,18,9);p.u.d[tag]._active=false;p.hit('Open',r,0,0,138,171);save(p);
}
// Clean, high-resolution reward cards; dynamic rewards stay separate from the art.
{
 const p=new P('GiftItem',344,174),r=p.root;card(p,r,344,174);p.image('Icon',r,'IC-07',19,41,86,91);text(p,'Name',r,'旅途见面礼',112,18,210,28,21,true);text(p,'Source',r,'初次踏上旅途的心意',112,49,210,17,11,true);
 const rewards=p.node('Rewards',r,112,74,210,28);for(let i=0;i<3;i++){const slot=p.node('RewardSlot'+i,rewards,i*69,0,66,28);p.image('Reward'+i,slot,i?'BT-03':'CU-01',0,0,27,27);text(p,'Amount'+i,slot,i?'×1':'×100',29,3,37,22,12,true);}
 text(p,'Progress',r,'0 / 1 次首通',112,105,210,19,11,true);progress(p,'GiftProgress',r,22,146,99,5);p.button('Claim',r,'收下礼物',149,132,173,33,false,17);save(p);
}
{
 const p=new P('CommissionItem',294,114),r=p.root;card(p,r,294,114);p.image('WorldBadge',r,'BD-01',20,14,29,29);p.image('MaterialIcon',r,'MT-01',13,48,48,48);text(p,'Title',r,'晨露果园采集',73,13,200,25,18,true);text(p,'Goal',r,'胜利2次，获得3份果露',73,41,200,18,11,true);progress(p,'CommissionBar',r,74,67,104,4);p.text('Progress',r,'0 / 2',185,58,87,20,11,true);p.button('Claim',r,'前往小园',159,81,115,28,false,15);save(p);
}
{
 const p=new P('MilestonePage',390,844),r=p.root;p.u.d[r]._name='Page_milestones';p.widget(r,45);const ws=worlds(p,r,346);p.u.d[ws]._lpos=vec(22,-156);
 const s=p.scroll('CommerceScroll',r,22,199,346,570,550);p.widget(s.node,45,{_left:22,_right:22,_top:199,_bottom:75});p.layout(s.content,2,10,{_paddingBottom:18});
 const hero=p.node('JourneyPostcard',s.content,0,0,346,182);card(p,hero,346,182);text(p,'MilestoneTitle',hero,'果园 · 第一段旅途',21,14,304,29,22,true);p.image('MilestonePostcard',hero,'POST-fruit',24,49,298,87);progress(p,'MilestoneBar',hero,23,151,240,5);p.text('MilestoneProgress',hero,'0 / 30',272,143,53,23,13,true);
 for(const [i,step]of [10,20,30].entries()){const n=p.node('Milestone_'+step,s.content,0,0,346,102);card(p,n,346,102);p.image('Node',n,'UI-10',16,25,45,45);p.text('Step',n,String(step),20,30,37,35,20,true);p.image('MilestoneReward_'+step,n,['BT-01','BD-01','IC-08'][i],77,21,46,46);text(p,'Name',n,step+'关纪念',137,15,180,25,19,true);text(p,'Note',n,['换位手套 ×1','工坊见面礼','永久纪念风景'][i],138,44,180,19,11,true);p.button('ClaimMilestone_'+step,n,'未达成',227,68,99,28,false,14);}
 save(p);
}
const bodies={};
{
 const p=new P('WheelActivityBody',294,480),r=p.root;
 const face=p.image('ChanceFace',r,'UI-R02',13,15,268,34,'sliced');p.text('WheelChances',r,'今日免费1次 · 花轮券0',23,18,248,28,14,true);
 p.image('WheelStand',r,'CP-06',20,187,254,162);
 const pivot=p.node('WheelPivot',r,147,190,240,240);p.u.anchor(pivot,.5,.5);const disc=p.node('WheelFace',pivot,-120,-120,240,240);p.image('WheelDisc',disc,'CP-02',0,0,240,240);
 const icons=['CU-01','CU-01','CU-01','CU-01','BT-03','BT-02','BT-03','BT-02'];for(let i=0;i<8;i++){const a=(i*45-67.5)*Math.PI/180,x=120+Math.cos(a)*76,y=120+Math.sin(a)*76,slot=p.node('PrizeSlot_'+i,disc,x,y,44,52);p.u.anchor(slot,.5,.5);p.u.d[slot]._euler.z=-(22.5+i*45);p.u.d[slot]._lrot={__type__:'cc.Quat',x:0,y:0,z:Math.sin(-(22.5+i*45)*Math.PI/360),w:Math.cos(-(22.5+i*45)*Math.PI/360)};p.image('PrizeIcon_'+i,slot,icons[i],-13,-23,26,26);p.text('PrizeAmount_'+i,slot,'×'+[20,40,80,150,1,1,2,2][i],-22,6,44,18,12,true);}
 p.animation(pivot,'WheelTurn0',false,Array.from({length:8},(_,i)=>'WheelTurn'+i));p.image('WheelPointer',r,'CP-03',135,55,24,36);p.text('WheelResult',r,'让旅途收获一点惊喜',0,351,294,23,12,true);p.button('Spin',r,'免费转动',29,383,236,52,false,21);p.text('WheelPolicy',r,'奖励直接到账 · 每天免费一次，可再用券一次',0,445,294,24,10,true);bodies.wheel=p;
}
{
 const p=new P('QuestActivityBody',294,337),r=p.root;p.text('DailyTitle',r,'旅途里的小目标，慢慢完成就好',0,5,294,23,12,true);
 for(const [i,id]of ['completed','wins','connections'].entries()){const n=p.node('QuestRow_'+id,r,0,37+i*93,294,84);card(p,n,294,84);p.image('Icon',n,'CU-01',16,24,34,34);text(p,'Quest_'+id,n,['完成2局 0/2','获得3次胜利 0/3','完成12次连线 0/12'][i],61,12,211,26,17,true);text(p,'QuestReward_'+id,n,'完成后自动获得金币',61,41,211,18,11,true);progress(p,'QuestProgress_'+id,n,61,68,211,4);}
 p.text('QuestTicket',r,'全部完成后自动获得1张花轮券',0,318,294,20,11,true);bodies.quests=p;
}
{
 const p=new P('CommissionActivityBody',294,440),r=p.root;p.layout(r,2,9,{_paddingTop:9,_paddingBottom:8});worlds(p,r,294);const caption=p.text('Heading',r,'在已开放的小园中，收集今日原料',0,0,294,24,12,true);const list=p.list('Commissions',r,'CommissionItem',294,0,0,9);p.preview(list,'CommissionItem',3);p.text('CommissionLocked',r,'本大园完成20个不同主线关后\n可接取已开放小园的原料委托',12,0,270,112,17,true,true);bodies.commissions=p;
}
// Reuse the saved public world-map dialog shell with authored native body content.
const shellSource=read('assets/bundles/dialog-ui/layouts/DialogShell.prefab'),shellFrame=shellSource.find(o=>o.__type__===script('DialogSkinFrame')),shellFrameId=shellSource[shellFrame.__prefab.__id__].fileId;
function dialog(key,body,height){const a=read(base+'/prefabs/SourceDialog.prefab'),p=new P(key,720,1558);p.u.d=a;p.root=a[0].data.__id__;a[0]._name=key;a[p.root]._name=key;
 const old=a.findIndex(o=>o.__type__==='cc.Node'&&o._name==='ModalContent'),parent=a[old]._parent.__id__;a[parent]._children=a[parent]._children.filter(r=>r.__id__!==old);const index=append(p,body.u.d,body.root,parent,S);a[index]._name='ModalContent';
 const scroller=a.find(o=>o.__type__==='cc.ScrollView');scroller._content=ref(index);const fit=a.find(o=>o.__type__===script('GrowthDialogShell'));fit.bodyHeight=(height+32)*S;
 const instance=a.find(o=>o.__type__==='cc.PrefabInstance');const target=p.u.add({__type__:'cc.TargetInfo',localID:[shellFrameId]}),override=p.u.add({__type__:'CCPropertyOverrideInfo',targetInfo:ref(target),propertyPath:['maxPanelHeight'],value:1440});instance.propertyOverrides.push(ref(override));save(p,false);
}
dialog('WheelActivityDialog',bodies.wheel,480);dialog('QuestActivityDialog',bodies.quests,345);dialog('CommissionActivityDialog',bodies.commissions,440);
// Larger, less crowded portrait actions and a complete portrait on first opening.
{
 const p=new P('AvatarDetailBody',294,390),r=p.root;p.image('AvatarLarge',r,'AV-02',77,9,140,140);p.text('AvatarDescription',r,'甜点 · 活泼 · 永久拥有',7,165,280,38,16,true,true);p.text('AvatarPrice',r,'丰收徽章 0/6',7,210,280,30,20,true);
 for(const [key,title,y,cream]of [['EquipAvatar','立即装备',257,false],['BackToCollection','继续收藏',317,true],['RedeemAvatar','去合成',257,false],['SetCollectionTarget','设为收藏目标',317,true]])p.button(key,r,title,13,y,268,48,cream,18);
 dialog('AvatarDialog',p,390);
}
// Swap saved scene pages and register modal assets without any runtime UI factories.
for(const name of ['CampUI','BackpackUI','ShopUI']){
 const file=base+'/prefabs/'+name+'.prefab',a=read(file),p=new P(name,720,1558);p.u.d=a;p.root=a[0].data.__id__;const editor=a.find(o=>o.__type__===script('GrowthEditorView'));
 for(const key of ['WheelActivityDialog','QuestActivityDialog','CommissionActivityDialog']){editor.templateKeys.push(key);editor.templates.push(asset(metaUuid(base+'/prefabs/'+key+'.prefab'),'cc.Prefab'));}
 if(name==='CampUI'){
  const i=editor.pageKeys.indexOf('milestones'),old=editor.pages[i].__id__,parent=a[old]._parent.__id__;a[parent]._children=a[parent]._children.filter(r=>r.__id__!==old);const src=read(base+'/prefabs/MilestonePage.prefab'),n=append(p,src,src[0].data.__id__,parent);a[n]._active=false;editor.pages[i]=ref(n);
  // Keep the Cocos wheel preview consistent with its modal counterpart.
  for(const key of ['wheel','quests','commissions']){const page=a.findIndex(o=>o.__type__==='cc.Node'&&o._name==='Page_'+key);if(page<0)continue;const walk=i=>[i,...(a[i]._children||[]).flatMap(c=>walk(c.__id__))],scroll=walk(page).map(i=>a[i]).find(o=>(o._components||[]).some(c=>a[c.__id__].__type__==='cc.ScrollView'));const sv=scroll._components.map(c=>a[c.__id__]).find(o=>o.__type__==='cc.ScrollView'),content=sv._content.__id__;a[content]._children=[];append(p,bodies[key].u.d,bodies[key].root,content,S);}
 }
 if(name==='ShopUI'){const i=editor.pageKeys.indexOf('collection'),old=editor.pages[i].__id__,parent=a[old]._parent.__id__;a[parent]._children=a[parent]._children.filter(r=>r.__id__!==old);const src=read(base+'/prefabs/CollectionPage.prefab'),n=append(p,src,src[0].data.__id__,parent);a[n]._active=false;editor.pages[i]=ref(n);}
 save(p,false);
}
{
 const file=base+'/prefabs/CampHomePage.prefab',a=read(file),p=new P('CampHomePage',720,1558);p.u.d=a;p.root=a[0].data.__id__;const work=a.findIndex(o=>o.__type__==='cc.Node'&&o._name==='OpenWorkshop'),props=a.findIndex(o=>o.__type__==='cc.Node'&&o._name==='WorkshopProps');a[work]._children=a[work]._children.filter(c=>c.__id__!==props);const artNode=a[a[work]._children.find(c=>a[c.__id__]._name==='FacilityArt').__id__],fit=artNode._components.map(c=>a[c.__id__]).find(o=>o.__type__===script('GrowthImageSlot'));a[fit.artwork.__id__]._spriteFrame=frame(art('AT-WORKSHOP-V6'));
 const memory=a.findIndex(o=>o.__type__==='cc.Node'&&o._name==='OpenMilestones'),box=a[memory]._components.map(c=>a[c.__id__]).find(o=>o.__type__==='cc.UITransform');box._contentSize.height=44*S;for(const c of a[memory]._children){const node=a[c.__id__];if(node._name==='MemoryTitle')node._lpos.y=-8*S;if(node._name==='Note')node._lpos.y=-10*S;}
 const row=a.find(o=>o.__type__==='cc.Node'&&o._name==='MemoryRow'),rowBox=row._components.map(c=>a[c.__id__]).find(o=>o.__type__==='cc.UITransform');rowBox._contentSize.height=54*S;save(p,false);
}
// Caption safe areas leave room for the preserved rounded ends and right-hand leaf cluster.
for(const file of fs.readdirSync(path.join(root,base,'prefabs')).filter(x=>x.endsWith('.prefab'))){const f=base+'/prefabs/'+file,a=read(f);let changed=false;const faces=new Set(['UI-R01','UI-R02'].map(id=>frame(art(id)).__uuid__));for(const n of a.filter(o=>o.__type__==='cc.Node'&&(o._components||[]).some(c=>a[c.__id__].__type__==='cc.Button'))){const children=(n._children||[]).map(c=>a[c.__id__]),face=children.find(c=>c._name==='Face'),caption=children.find(c=>c._name==='Caption');if(!face||!caption)continue;const sprites=[...(face._components||[]).map(c=>a[c.__id__]),...(face._children||[]).flatMap(c=>(a[c.__id__]._components||[]).map(x=>a[x.__id__]))];if(!sprites.some(c=>faces.has(c._spriteFrame?.__uuid__)))continue;const widget=caption._components.map(c=>a[c.__id__]).find(c=>c.__type__==='cc.Widget'),box=n._components.map(c=>a[c.__id__]).find(c=>c.__type__==='cc.UITransform');if(!widget||widget._left>9*S||box._contentSize.width<70*S)continue;widget._left=box._contentSize.height*.45;widget._right=box._contentSize.height*.85;changed=true;}if(changed)write(f,a);}
write(marker,{version:6,collection:'Left category rail with shared inventory art',activities:{wheel:'WheelActivityDialog',quests:'QuestActivityDialog',commissions:'CommissionActivityDialog'},card:'AT-CARD-V6',workshop:'AT-WORKSHOP-V6',wheelPrizeIconSize:26,buttonInsets:{'UI-R01':{right:92},'UI-R02':{right:105}},nativeWidth:720});A.meta(marker,'json',{ver:'1.0.0'});console.log('Saved v6 collection, activity dialogs, clear gift cards and milestone journal.');
