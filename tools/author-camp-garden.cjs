#!/usr/bin/env node
/** One-time native migration. All poses, typography and art remain editable in Creator. */
const {Pavilion,component,child,ref,script,vec,fs,folder,color,frame,art:artFile}=require('./lib/pavilion-visual-authoring.cjs');
const {UI}=require('./lib/cocos-ui-authoring.cjs'),crypto=require('node:crypto');
const target=folder+'/prefabs/CampHomePage.prefab';
const existing=JSON.parse(fs.readFileSync(target));
if(existing.some(x=>x.__type__===script('CampGardenView')))throw Error('花圃已生成，请在 Creator 中继续编辑，避免覆盖作者设置。');
// One reusable native bed; status only selects one of its five authored art nodes.
const p=new Pavilion('CampGardenPlot',200,160),r=p.root;
const states=[];
for(const [name,id,w,h,x,y]of [['Locked',null,0,0,0,0],['Empty',null,0,0,0,0],['Dry','GF-seeds',36,40,82,74],['Sprout','GF-sprout',58,58,71,47],['Bud','GF-bud',100,108,50,-3],['Bloom','GF-bloom',108,114,46,-9]]){
 const n=p.node(name,r,0,0,200,130);states.push(ref(n));if(id)p.image('Plant',n,id,x,y,w,h);
 if(name==='Locked'){p.image('Uncultivated',n,'GF-fallow',0,-3,200,164,'fill');p.text('WildLand',n,'荒地',0,40,200,40,26);}
}
const hit=p.hit('PlotAction',r,0,0,200,160),pill=p.pill('ActionPlate',r,22,122,156,32),caption=p.text('PlotCaption',r,'播种',22,122,156,32,24);
const fertilizer=p.button('Fertilize',r,'施肥',119,79,76,35,true,23);
p.u.comp(r,script('CampGardenPlotView'),{control:component(p,hit,'cc.Button'),caption:component(p,caption,'cc.Label'),stages:states,fertilizer:component(p,fertilizer,'cc.Button')});p.save();
const g=new Pavilion('CampGarden',680,500),gr=g.root;
g.card('GardenHeader',gr,0,0,680,96);const stock=g.left(g.text('GardenStock',gr,'月露花 · 花种 0   鲜花 0',18,7,416,36,29));
const task=g.muted(g.left(g.text('GardenTask',gr,'小狐送你3粒花种，领来试试吧',18,48,638,36,24)));
const seeds=g.button('ClaimSeeds',gr,'领花种 ×3',447,8,216,38,true,26),plots=[];
const field=g.scroll('FieldViewport',gr,0,108,680,334,1000);g.image('ContinuousField',field.content,'GF-field',14,0,652,1000,'fill');
for(let i=0;i<18;i++){const n=g.inline(field.content,'CampGardenPlot','Plot_'+i);g.u.d[n]._lpos=vec(60+(i%3)*188,-(37+Math.floor(i/3)*151));g.u.d[n]._lscale=vec(.9,.9,1);plots.push(component(g,n,script('CampGardenPlotView')));}
const order=g.button('DeliverFlowers',gr,'交付 1 朵 · 30金币＋肥料',119,448,442,50,true,28);
g.u.comp(gr,script('CampGardenView'),{plots,stock:component(g,stock,'cc.Label'),task:component(g,task,'cc.Label'),seeds:component(g,seeds,'cc.Button'),order:component(g,order,'cc.Button'),seedCaption:component(g,child(g,seeds,'Caption'),'cc.Label'),orderCaption:component(g,child(g,order,'Caption'),'cc.Label')});g.save();
// Reuse the original home prefab and UUID, keeping all retained node/component IDs.
const u=new UI('CampHomePage',720,1400);u.d=existing;
const e=new Pavilion('CampHomePage');e.u=u;e.root=1;
const d=u.d,node=name=>d.findIndex(x=>x.__type__==='cc.Node'&&x._name===name),box=n=>e.box(n),comp=(n,type)=>d[n]._components.map(r=>d[r.__id__]).find(c=>c.__type__===type);
const detach=n=>{const parent=d[n]._parent.__id__;d[parent]._children=d[parent]._children.filter(r=>r.__id__!==n);};
const remove=name=>{const n=node(name);if(n>=0)detach(n);};
const footer=node('HomeFooter'),facilities=node('CampFacilities');
box(footer)._contentSize.height=102;box(facilities)._contentSize.height=102;
const card=d[facilities]._children.find(r=>d[r.__id__]._name==='Card').__id__;box(card)._contentSize.height=102;
for(const name of ['CampWheel','CampCommissions','CampMilestones','CampOrchard','Camp_tasks','Camp_gifts'])remove(name);
const services=node('Camp_services');detach(services);d[services]._parent=ref(facilities);d[facilities]._children.push(ref(services));d[services]._lpos=vec(458,-13);box(services)._contentSize={__type__:'cc.Size',width:208,height:76};d[services]._components=d[services]._components.filter(r=>d[r.__id__].__type__!=='cc.Widget');
const dailyCaption=d[d[services]._children.find(r=>d[r.__id__]._name==='Caption').__id__];comp(d.indexOf(dailyCaption),'cc.Label')._string='营地日常';
const goal=node('CampGoal');d[goal]._components=d[goal]._components.filter(r=>d[r.__id__].__type__!==script('CampFoxSpeechView'));remove('SpeechPointer');
d[goal]._lpos=vec(20,-92);box(goal)._contentSize={__type__:'cc.Size',width:680,height:116};u.widget(goal,41,{_left:20,_right:20,_top:92});
const goalCard=d[goal]._children.find(r=>d[r.__id__]._name==='Card').__id__;box(goalCard)._contentSize={__type__:'cc.Size',width:680,height:116};
const texts=node('CampGoalText');d[texts]._lpos=vec(20,-9);box(texts)._contentSize={__type__:'cc.Size',width:466,height:74};
for(const r of d[texts]._children){box(r.__id__)._contentSize.width=466;const label=comp(r.__id__,'cc.Label');if(label){label._fontSize=label._actualFontSize=d[r.__id__]._name==='CampTitle'?28:24;label._lineHeight=32;}}
const primary=node('CampPrimary');d[primary]._lpos=vec(506,-34);box(primary)._contentSize={__type__:'cc.Size',width:154,height:50};
d[node('CampGoalProgress')]._lpos=vec(21,-82);
const viewport=node('CampWorldViewport');comp(viewport,'cc.Widget')._top=220;
const world=node('CampWorld'),art=node('WorldArtwork');box(world)._contentSize.height=900;box(art)._contentSize.height=900;d[art]._lpos=vec(-360,450);
const house=node('CampDwelling');d[house]._lpos=vec(235,-320);box(house)._contentSize={__type__:'cc.Size',width:360,height:300};box(house)._anchorPoint={__type__:'cc.Vec2',x:.5,y:0};
d[node('CampFox')]._lpos=vec(548,-247);d[node('CampFox')]._lscale=vec(1.2,1.2,1);
const yard=e.node('HousePlacementYard',art,12,0,696,388);
u.comp(art,script('CampHousePlacementView'),{house:ref(house),yard:ref(yard),dragThreshold:10});
const hint=e.text('HouseDragHint',art,'按住小屋，自由拖放',110,350,500,32,25);
d[hint]._active=false;
const garden=e.inline(art,'CampGarden','CampGarden');d[garden]._lpos=vec(20,-402);
const home=d.find(x=>x.__type__===script('CampHomeView'));
home.houseDragHint=ref(hint);
const kept=home.controlKeys.map((key,i)=>({key,control:home.controls[i]})).filter(x=>!['wheel','commissions','milestones','orchard','tasks','gifts'].includes(x.key));home.controlKeys=kept.map(x=>x.key);home.controls=kept.map(x=>x.control);home.giftDot=null;
const dailyTask=node('CampCollection');d[dailyTask]._name='Camp_tasks';
const taskCaption=d[dailyTask]._children.find(r=>d[r.__id__]._name==='Caption').__id__;comp(taskCaption,'cc.Label')._string='每日任务';
const taskIcon=d[dailyTask]._children.find(r=>d[r.__id__]._name==='Icon').__id__,taskArt=comp(taskIcon,script('GrowthImageSlot'));
d[taskArt.artwork.__id__]._spriteFrame=frame(artFile('IC-04'));
home.controlKeys=home.controlKeys.map(key=>key==='collection'?'tasks':key);
// Preserve existing IDs, create prefab info only for newly authored objects, prune detached retired controls.
const length=d.length;for(let i=1;i<length;i++){const item=d[i];if(item.__type__==='cc.Node'&&!item._prefab)item._prefab=ref(d.push({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId:crypto.createHash('sha256').update('farm:n:'+i).digest('hex').slice(0,22),instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null})-1);else if(item.node&&!item.__prefab)item.__prefab=ref(d.push({__type__:'cc.CompPrefabInfo',fileId:crypto.createHash('sha256').update('farm:c:'+i).digest('hex').slice(0,22)})-1);}
const used=new Set();function visit(v){if(Array.isArray(v))return v.forEach(visit);if(!v||typeof v!=='object')return;if('__id__'in v){if(!used.has(v.__id__)){used.add(v.__id__);visit(d[v.__id__]);}}else Object.values(v).forEach(visit);}visit(ref(0));visit(ref(1));
const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((id,i)=>[id,i]));function remap(v){if(Array.isArray(v))return v.map(remap);if(v&&typeof v==='object')return '__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)]));return v;}
fs.writeFileSync(target,JSON.stringify(ids.map(id=>remap(d[id])),null,2)+'\n');
console.log(JSON.stringify({target,plots:18,objects:ids.length,footer:['workshop','tasks','services']}));
