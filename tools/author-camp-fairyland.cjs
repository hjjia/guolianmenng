#!/usr/bin/env node
/** One-time approved camp migration. Normal builds use these saved native prefabs. */
const fs = require('node:fs'), path = require('node:path');
const { EditorUI, art, ref, asset, script, metaUuid, frame, color, vec } = require('./lib/growth-ui-editor.cjs');
const archive = 'art-handoff/camp-fairyland-implementation-2026-11-25';
const marker = archive + '/native-layout.json';
if (fs.existsSync(marker)) throw Error('仙境营地已接入；请在 Creator 中编辑原生资产，不要重复生成。');
const base = 'assets/bundles/growth-ui', folder = base + '/camp-fairyland';
const read = file => JSON.parse(fs.readFileSync(file));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const imageFile = id => folder + '/' + id + '.webp';
const originalFox = base + '/camp-home/spirit-fox.webp';
const ink = '#594021', green = '#315F30';
function component(p, node, type) { return p.u.d[node]._components.find(r => p.u.d[r.__id__].__type__ === type); }
function picture(p, name, parent, file, x, y, w, h, mode = 'contain') {
    const n = p.node(name, parent, x, y, w, h), image = p.u.image('Visual', n, file, w, h, w/2, -h/2);
    if (mode === 'vertical' || mode === 'sliced') p.u.d[image.c]._type = 1;
    p.widget(image.n, 18);
    p.u.comp(n, script('GrowthImageSlot'), { artwork: ref(image.c), cover: mode === 'cover',
        vertical: mode === 'vertical', sliced: mode === 'sliced', tiled: false });
    return n;
}
function text(p, name, parent, caption, x, y, w, h, size, hex = ink, wrap = false) {
    const n = p.text(name, parent, caption, x, y, w, h, size, true, wrap);
    p.u.d[component(p,n,'cc.Label').__id__]._color = color(hex); return n;
}
function dot(p,name,parent,x,y) { return picture(p,name,parent,'assets/bundles/map-features/icons/dot.png',x,y,25,25); }
function hiddenText(p, name, parent) { const n=text(p,name,parent,'',0,0,300,30,18);p.u.d[n]._active=false;return n; }

// Main camp: the scene alone scales to available space; header, goal and global tabs retain native anchors.
{
    const p = new EditorUI('CampHomePage',720,1558),u=p.u,r=p.root;u.d[r]._name='Page_camp';p.widget(r,45);
    const controls=[],controlKeys=[];
    const bind=(n,key)=>{controls.push(component(p,n,'cc.Button')||ref(u.button(n)));controlKeys.push(key);return n;};
    const head=p.node('HomeHeader',r,0,0,720,220);p.widget(head,41);
    bind(p.button('CampBack',head,'‹ 返回',20,18,145,50,true,29),'back');
    const stamina=bind(p.button('CampStamina',head,'5/5',359,18,148,50,true,30),'stamina');
    p.image('EnergyIcon',stamina,'CU-02',9,6,27,36);
    const lifeLabel=component(p,p.u.d[stamina]._children.map(c=>c.__id__).find(n=>u.d[n]._name==='Caption'),'cc.Widget');
    if(lifeLabel)u.d[lifeLabel.__id__]._left=35;
    p.image('CoinFace',head,'UI-R02',520,18,180,50,'sliced');p.image('CoinIcon',head,'CU-01',523,21,42,42);
    const coins=text(p,'CampCoins',head,'0',563,18,127,50,30);
    picture(p,'TitlePlate',head,imageFile('title'),180,75,360,150);
    text(p,'Title',head,'旅人营地',222,101,276,65,46,green);

    const viewport=p.node('CampWorldViewport',r,0,220,720,1010);p.widget(viewport,45,{_top:220,_bottom:320});
    const world=u.node('CampWorld',viewport,720,1010,360,-505);u.widget(world,18);
    u.comp(viewport,script('CampSceneFit'),{content:ref(world)});
    const worldRoot=p.node('WorldArtwork',world,-360,-505,720,1010);
    const dwellings=[ref(p.node('RestingPlace',worldRoot,0,59,310,290))];
    for(const [name,file,w,h,y]of [
        ['GrassNest',base+'/camp-home/camp-grass-nest.webp',310,230,117],
        ['LeafShelter',imageFile('shelter'),315,300,52],
        ['WoodHome',base+'/camp-home/camp-wood-home.webp',315,300,52],
    ]){const n=picture(p,name,worldRoot,file,0,y,w,h);u.d[n]._active=false;dwellings.push(ref(n));}
    const actor=picture(p,'CampFox',worldRoot,originalFox,201,145,193,211);
    u.anchor(actor,.5,.5);u.d[actor]._lpos=vec(297.5,-250.5);
    const fit=u.d[component(p,actor,script('GrowthImageSlot')).__id__];fit._enabled=false;
    const visual=u.d[fit.artwork.__id__].node.__id__,foxSize=read(originalFox+'.meta').subMetas.f9941.userData;
    u.d[visual]._lpos=vec();
    const scale=Math.min(193/foxSize.rawWidth,211/foxSize.rawHeight);
    u.d[component(p,visual,'cc.UITransform').__id__]._contentSize={__type__:'cc.Size',width:foxSize.rawWidth*scale,height:foxSize.rawHeight*scale};
    bind(actor,'fox');u.d[actor]._active=false;
    const idle=asset(metaUuid(base+'/animations/CampFoxIdle.anim'),'cc.AnimationClip');
    const greet=asset(metaUuid(base+'/animations/CampFoxGreet.anim'),'cc.AnimationClip');
    const animation=u.comp(actor,'cc.Animation',{playOnLoad:true,_clips:[idle,greet],_defaultClip:idle});
    function facility(name,key,id,caption,x,y,w,h,labelX,labelY,labelW){
        const n=picture(p,name,worldRoot,imageFile(id),x,y,w,h);bind(n,key);
        text(p,'Caption',n,caption,labelX,labelY,labelW,35,29);
        u.comp(n,script('GrowthButtonState'),{grayscaleWhenDisabled:true});return n;
    }
    facility('CampWorkshop','workshop','workshop','合成工坊',23,355,315,217,80,178,197);
    facility('CampCollection','collection','collection','旅途收藏',400,317,310,262,50,227,210);
    facility('CampWheel','wheel','wheel','幸运花轮',76,574,260,240,24,204,212);
    facility('CampCommissions','commissions','commissions','采集委托',401,578,308,240,52,205,205);
    facility('CampMilestones','milestones','journal','旅途纪念',106,815,224,152,18,116,188);
    facility('CampOrchard','orchard','portal','果园挑战',376,807,254,161,24,121,206);
    let dailyDot,giftDot;
    for(const [key,caption,y]of [['services','日常',172],['tasks','任务',248],['gifts','礼物',324]]){
        const n=bind(p.button('Camp_'+key,r,caption,588,y,112,55,true,29),key);p.widget(n,33,{_right:20,_top:y});
        if(key==='services')dailyDot=dot(p,'DailyDot',n,94,-5);
        if(key==='gifts')giftDot=dot(p,'GiftDot',n,94,-5);
    }
    const goal=p.node('CampGoal',r,12,1198,696,196);p.widget(goal,44,{_left:12,_right:12,_bottom:164});
    const face=picture(p,'GoalFace',goal,imageFile('goal'),0,0,696,196,'vertical');p.widget(face,45);
    picture(p,'FoxPortrait',goal,originalFox,8,39,108,127);
    const title=text(p,'CampGoalTitle',goal,'这里还很安静',127,27,343,47,34);
    const note=text(p,'CampGoalNote',goal,'邀一位伙伴来安家吧',127,76,337,44,26,ink,true);
    const progressGroup=p.node('CampGoalProgress',goal,142,135,312,32);
    const progress=p.progress('ProgressBar',progressGroup,0,3,245,20);
    const caption=text(p,'ProgressCaption',progressGroup,'0/1',253,0,62,30,24);
    const primary=bind(p.button('CampPrimary',goal,'免费邀请',480,60,190,73,false,35),'primary');
    const fillNode=u.d[progress]._children.map(c=>c.__id__).find(n=>u.d[n]._name==='Fill');
    const fillSprite=component(p,fillNode,'cc.Sprite');
    u.comp(r,script('CampHomeView'),{coins:component(p,coins,'cc.Label'),stamina:component(p,u.d[stamina]._children.map(c=>c.__id__).find(n=>u.d[n]._name==='Caption'),'cc.Label'),
        title:component(p,title,'cc.Label'),note:component(p,note,'cc.Label'),progress:component(p,caption,'cc.Label'),
        primaryCaption:component(p,u.d[primary]._children.map(c=>c.__id__).find(n=>u.d[n]._name==='Caption'),'cc.Label'),
        progressFill:fillSprite,progressGroup:ref(progressGroup),actor:ref(actor),invitation:ref(goal),
        dailyDot:ref(dailyDot),giftDot:ref(giftDot),dwellings,controls,controlKeys,foxAnimation:ref(animation),reaction:greet});
    p.save();
}

// Daily services are a native overlay with real reward slots and an adaptive scroll viewport.
{
    const p=new EditorUI('CampServicesPage',720,1558),u=p.u,r=p.root;u.d[r]._name='Page_services';p.widget(r,45);
    const dim=u.image('Dim',r,'assets/bundles/garden-map-ui/common/solid.png',720,1558,0,0);
    u.anchor(dim.n,0,1);u.d[dim.c]._color=color('#06201A',148);p.widget(dim.n,45);u.comp(dim.n,'cc.BlockInputEvents');
    const panel=p.node('ServicesPanel',r,360,779,700,1334);u.anchor(panel,.5,.5);p.widget(panel,18,{_verticalCenter:-20});
    const face=picture(p,'ServicesFrame',panel,imageFile('daily-panel'),-350,-667,700,1334,'vertical');p.widget(face,45);
    text(p,'DailyPanelTitle',face,'营地日常',175,20,350,66,47,'#FFF0C5');
    p.hit('Return',face,618,41,63,63);
    const scroll=p.scroll('CommerceScroll',face,38,132,624,1175,1180);p.widget(scroll.node,45,{_left:38,_right:38,_top:132,_bottom:27});
    const content=scroll.content;
    p.image('SignInRibbon',content,'UI-R02',155,0,314,48,'sliced');
    text(p,'Heading',content,'每日签到',156,2,312,43,37);
    text(p,'SignInDay',content,'累计签到 · 第3天',0,51,624,35,28);
    hiddenText(p,'SignInTitle',content);hiddenText(p,'SignInStatus',content);
    for(let i=0;i<7;i++){
        const second=i>=4,w=second?198:145,h=second?173:180,x=second?(i-4)*213:i*159,y=second?286:98;
        const n=p.node('SignDay_'+i,content,x,y,w,h);u.button(n);
        picture(p,'Face',n,imageFile('reward-tile'),0,0,w,h,'vertical');
        text(p,'Day',n,'第'+(i+1)+'天',0,7,w,32,27);
        const rewards=p.node('ClaimedRewards',n,w/2,43,129,101);u.anchor(rewards,.5,1);p.widget(rewards,16);p.layout(rewards,1,5);
        for(let j=0;j<2;j++){
            const slot=p.node('RewardSlot'+j,rewards,0,0,62,101);
            p.image('Reward'+j,slot,'CU-01',1,0,60,64);
            text(p,'Amount'+j,slot,'40',-4,65,70,29,26);
        }
        const today=p.node('Today',n,0,0,w,32);p.image('TodayRibbon',today,'UI-R01',w-66,-13,65,31,'sliced');
        text(p,'TodayText',today,'今日',w-64,-13,61,29,21,'#FFF0C5');
        const claimed=p.node('Claimed',n,(w-47)/2,h-31,47,29);p.image('TickFace',claimed,'UI-R01',0,0,47,29,'sliced');text(p,'Tick',claimed,'已领',0,-1,47,29,20,'#FFF0C5');
        hiddenText(p,'DayState',n);
    }
    p.button('SignIn',content,'打开今日礼盒',141,472,342,65,false,36);
    const journey=p.node('FirstJourney',content,0,545,624,175);
    picture(p,'JourneyFace',journey,imageFile('goal'),0,0,624,175,'vertical');
    p.image('FrameReward',journey,'UI-08',35,13,105,96);
    text(p,'FrameName',journey,'永久月桂肖像框',0,108,175,22,18);
    text(p,'JourneyHeading',journey,'七日旅途',179,13,253,43,37);
    text(p,'FirstJourneyProgress',journey,'累计签到 2/7 天',175,55,277,33,25);
    p.progress('FirstJourneyBar',journey,183,87,241,17);
    text(p,'FirstJourneyNote',journey,'累计七日，领取永久月桂肖像框',178,107,270,22,17);
    p.button('ClaimFirstJourney',journey,'等待相聚',448,64,156,52,true,25);
    p.image('ServicesRibbon',content,'UI-R02',162,732,300,49,'sliced');
    text(p,'ServicesHeading',content,'营地事务',163,735,298,42,36);
    const items=[
        ['OpenWorkshop','合成工坊','workshop-icon','WorkshopNote'],['OpenCollection','旅途收藏','collection-icon','CollectionNote'],
        ['OpenWheel','幸运花轮','wheel-icon','CampWheelChances'],['OpenQuests','每日任务','IC-04','QuestNote'],
        ['OpenCommissions','采集委托','commissions-icon','CommissionNote'],['OpenGifts','旅途礼物','IC-07','GiftNote'],
        ['OpenMilestones','旅途纪念','journal-icon','MemoryNote'],['OrchardActivities','果园挑战','portal-icon','HarvestNote'],
    ];
    items.forEach(([name,caption,id,note],i)=>{
        const n=p.node(name,content,i%2*322,789+Math.floor(i/2)*88,302,76);u.button(n);
        p.image('Face',n,'UI-R02',0,0,302,76,'sliced');
        picture(p,'Icon',n,id.startsWith('IC-')?art(id):imageFile(id),7,0,76,76);
        text(p,'Name',n,caption,85,6,209,64,29);hiddenText(p,note,n);
        if(name==='OpenGifts')dot(p,'GiftReadyDot',n,273,1);
    });
    text(p,'DailyFooter',content,'每日回来，收下旅途的小心意',0,1144,624,32,23);
    u.comp(r,script('GrowthModalFit'),{panel:ref(panel),edgeMargin:24});
    p.save();
}

// Preserve the shell's global navigation and all existing child feature templates.
const file=base+'/prefabs/CampUI.prefab',data=read(file),editor=data.find(o=>o.pageKeys);
const names=new Set(['GardenBackdrop','CampLivingBackdrop']);
for(let i=0;i<data.length;i++)if(data[i].__type__==='cc.Node'&&names.has(data[i]._name)){
    const slot=data[i]._components.map(r=>data[r.__id__]).find(c=>c.__type__===script('GrowthImageSlot'));
    if(slot){data[slot.artwork.__id__]._spriteFrame=frame(imageFile('background'));Object.assign(slot,{cover:true,sliced:false,vertical:false,tiled:false});}
}
editor.overlayBase=editor.pages[editor.pageKeys.indexOf('camp')];editor.overlayPageKeys=['services'];
for(const name of ['CampHomePage','CampServicesPage']){
    const source=read(base+'/prefabs/'+name+'.prefab'),id=metaUuid(base+'/prefabs/'+name+'.prefab');
    const fileId=source[source[source[0].data.__id__]._prefab.__id__].fileId;
    for(const o of data)if(o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__===id)o.fileId=fileId;
}
write(file,data);
write(marker,{version:1,design:'docs/game-renewal/designs/camp-fairyland-v1',prefabs:['CampHomePage','CampServicesPage','CampUI'],
    preserved:['Original spirit fox image and animation clips','Camp construction and reward rules','Existing global bottom navigation'],
    ownership:'Native Cocos prefabs, widgets, image fitting, scroll view and serialized bindings.'});
console.log('Saved fairyland main scene, daily overlay, and original global navigation.');
