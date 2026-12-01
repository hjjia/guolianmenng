#!/usr/bin/env node
/** Native map chrome and the compact atlas. Progression and route models remain authoritative. */
const fs=require('node:fs');
const {edit,save,read,write,ink,muted,imageFile}=require('./lib/unified-ui-authoring.cjs');
const {mountPrefab}=require('./lib/unified-prefab-composition.cjs');
const {ref,script,frame,vec,color}=require('./lib/cocos-ui-authoring.cjs');
const marker='art-handoff/unified-ui-implementation-2026-11-30/native-maps.json';
const atlasHeader='assets/bundles/atlas-map-ui/AtlasHeader.prefab',commonFile='assets/bundles/atlas-map-ui/AtlasCommonUI.prefab';
if(fs.existsSync(marker)||read(commonFile).some(o=>o.__type__===script('MapSideActionsView')&&o.dailyRoot))throw Error('统一地图已制作，请保留 Creator 调整。');
const native=(file,w,h)=>edit(file,{reset:true,width:w,height:h});
const caption=(a,n)=>a.reference(a.child(n,'Caption'),'cc.Label');
const boundButton=(a,n)=>a.reference(n,'cc.Button');
const pictureFile=(a,name,parent,file,x,y,w,h)=>{const n=a.p.node(name,parent,x,y,w,h),s=a.p.u.image('Artwork',n,file,w,h,w/2,-h/2);a.p.widget(s.n,18);a.p.u.comp(n,script('GrowthImageSlot'),{artwork:ref(s.c)});return n;};
const dot=(a,parent,x,y)=>{const o=a.p.u.image('ReadyDot',parent,'assets/bundles/map-features/icons/dot.png',20,20,x,-y);a.p.u.anchor(o.n,0,1);return o.n;};
{
 const a=native('MapDailyEntries',348,110),{p,d,picture,text,widget,button}=a;widget(1,9,{_left:16,_top:128});
 const controls=[],dots=[];
 for(const[i,key,label]of[[0,'signin','签到'],[1,'quests','任务'],[2,'activities','活动']]){
  const n=button('Daily_'+key,1,'',i*116,0,104,110);a.skin(a.child(n,'Face'),'round');
  a.pose(a.child(n,'Face'),3,1,98,98);a.remove(a.child(n,'Face'),'cc.Widget');
  picture('Icon',n,i===0?'map-calendar':i===1?'tasks':'map-flag',26,10,54,54);
  const title=a.child(n,'Caption');a.remove(title,'cc.Widget');a.pose(title,1,65,102,40);a.label(title,27);a.component(title,'cc.Label')._string=label;
  dots.push(ref(dot(a,n,83,1)));controls.push(boundButton(a,n));
 }
 p.u.comp(1,script('MapDailyEntriesView'),{controls,keys:['signin','quests','activities'],dots});save(a);
}
function header(file,world){
 const a=native(file,720,112),{p,d,picture,text,button,widget,reference}=a;widget(1,41);p.u.comp(1,'cc.BlockInputEvents');
 const plaque=picture('TitlePlaque',1,'title',96,22,272,86),title=text('PageTitle',1,world?'世界':'晴风果乡',110,33,245,62,37);
 const coinsFace=picture('WalletFace',1,'panel',548,36,156,53,true);widget(coinsFace,0);
 const coin=picture('Coin',1,'coin',535,27,64,64),coins=text('Coins',1,'0',591,36,104,53,31);
 const settings=button('Settings',1,'',624,138,78,78);a.skin(a.child(settings,'Face'),'round');picture('Icon',settings,'map-gear',12,12,54,54);
 let profile=null,portrait=null,back=null;
 if(world){
  profile=button('Profile',1,'',13,22,80,80);a.skin(a.child(profile,'Face'),'round');
  const mask=p.node('PortraitMask',profile,7,7,66,66);p.u.comp(mask,'cc.Mask',{_type:1,_segments:64,_inverted:false});
  const image=p.u.image('Portrait',mask,'assets/bundles/map-marker-fx/avatars/boy.webp',66,66,33,-33);portrait=ref(image.c);
 }else{back=button('BackToWorld',1,'‹',16,26,72,72,false,48);a.skin(a.child(back,'Face'),'round');}
 p.u.comp(1,script('MapHeaderView'),{coinsLabel:reference(coins,'cc.Label'),coinIcon:reference(a.child(coin,'Artwork'),'cc.Sprite'),profileButton:profile===null?null:boundButton(a,profile),settingsButton:boundButton(a,settings),alignCoinToText:false,fullSafeArea:true,pageTitle:world?reference(title,'cc.Label'):null,titleChinese:'世界',titleEnglish:'World',portrait});
 if(!world)p.u.comp(1,script('GardenMapNavigationView'),{previewTitle:'晴风果乡',titleLabel:reference(title,'cc.Label'),worldButton:boundButton(a,back),gardenListButton:null});
 save(a);
}
header(atlasHeader,true);header('assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab',false);
{
 const a=native(commonFile,720,1280),{p,d,picture,text,button,widget,reference}=a;widget(1,45);
 const navigation=mountPrefab(a,1,'UnifiedNavigation','GlobalNavigation'),daily=mountPrefab(a,1,'MapDailyEntries','MapDailyEntries');
 const stamina=button('StaminaEntry',1,'5/5',393,36,130,53);a.skin(a.child(stamina,'Face'),'panel',true);widget(stamina,33,{_top:36,_right:197});
 const energy=picture('Energy',stamina,'energy',-14,-8,41,65);a.widget(a.child(stamina,'Caption'),45,{_left:27,_right:5});a.label(a.child(stamina,'Caption'),31);
 const overlay=p.node('FeatureOverlay',1,0,0,720,1280);widget(overlay,45);d[overlay]._active=false;
 const status=text('MapNotice',1,'',36,900,648,54,28);widget(status,44,{_left:36,_right:36,_bottom:290});p.u.outline(status,'#FFF6D6',2);d[status]._active=false;
 p.u.comp(1,script('MapSideActionsView'),{navigationRoot:ref(navigation),dailyRoot:ref(daily),staminaButton:boundButton(a,stamina),staminaLabel:caption(a,stamina),showStaminaPrefix:false,overlay:ref(overlay),statusLabel:reference(status,'cc.Label'),docked:true,entries:[],entryIcons:[],unlockLabels:[],redDots:[],noticeDuration:3});save(a);
}
function dock(file,world){
 const a=native(file,680,110),{p,d,picture,text,button,widget,reference}=a;widget(1,44,{_left:20,_right:20,_bottom:158});
 const paper=picture('Paper',1,'panel',0,0,680,110,true);widget(paper,45);p.u.comp(1,'cc.BlockInputEvents');
 const continueButton=button('Continue',1,world?'继续冒险':'开始第1关',world?392:310,15,world?266:348,80,true,37);
 picture('DestinationIcon',1,'world',14,23,66,66);
 const journey=text('Destination',1,world?'晴风果乡 · 第1关':'定位当前关',88,20,world?294:204,70,world?29:27);
 const hint=text('MapStatus',1,'',0,-55,680,45,26);p.u.outline(hint,'#FFF6D6',2);
 p.u.comp(1,script('MapContinueView'),{button:boundButton(a,continueButton),caption:caption(a,continueButton),journey:world?reference(journey,'cc.Label'):null,hint:reference(hint,'cc.Label')});save(a);
}
dock('assets/bundles/atlas-map-ui/AtlasDock.prefab',true);
// Native locate buttons emit a view event; the controller focuses the canonical current level.
for(const name of ['GardenStartFruit','GardenStartForest','GardenStartOcean']){
 const a=native('assets/bundles/garden-map-ui/layouts/'+name+'.prefab',680,110),{p,picture,button,widget}=a;widget(1,44,{_left:20,_right:20,_bottom:158});
 const face=picture('Paper',1,'panel',0,0,680,110,true);widget(face,45);
 const start=button('Start',1,'开始第1关',252,15,406,80,true,37),locate=p.hit('LocateCurrent',1,12,12,230,86);picture('LocationIcon',locate,'map-compass',10,13,60,60);
 a.text('LocateCaption',locate,'定位当前关',71,5,150,76,27);p.u.comp(1,script('MapContinueView'),{button:boundButton(a,start),caption:caption(a,start),locateButton:boundButton(a,locate)});save(a);
}
// Compact the actual atlas scene's embedded native entries, keeping every existing world ID.
{
 const a=edit('assets/scenes/AtlasMapV4.scene'),{p,d,find,component,child,pose,widget,label}=a;
 const terrain=find('AtlasTerrain');p.u.anchor(terrain,.5,1);pose(terrain,0,-640,720,1600);
 const backdrop=find('AtlasBackdrop');p.u.anchor(backdrop,.5,.5);pose(backdrop,0,800,720,1600);component(backdrop,'cc.Sprite')._spriteFrame=frame('assets/bundles/atlas-map-ui/unified/world-terrain.webp');
 const atlas=component(find('AtlasScroll'),script('AtlasMapView'));atlas.topInset=248;atlas.bottomInset=314;atlas.visitVersion=5;atlas.title=null;
 const oldHeading=find('AtlasHeading');d[oldHeading]._active=false;
 const files=['apple','tree','shell'],widths=[350,350,350],xs=[150,-170,155],floors=[1160,850,540];
 atlas.entries.forEach((row,i)=>{
  const entry=row.__id__,wrapper=d[entry]._parent.__id__,file='assets/bundles/atlas-map-ui/unified/landmark-'+files[i]+'.webp',meta=read(file+'.meta').subMetas.f9941.userData,h=widths[i]*meta.rawHeight/meta.rawWidth;
  pose(wrapper,xs[i],floors[i]-h/2,390,h+112);d[wrapper]._lscale=vec(1,1,1);a.remove(wrapper,'cc.Animation');
  pose(entry,0,0,390,h+112);d[entry]._lscale=vec(1,1,1);
  const icon=child(entry,'IconRoot');pose(icon,0,0,widths[i],h);p.u.anchor(icon,.5,.5);
  const unlocked=child(icon,'UnlockedState');pose(unlocked,0,0,widths[i],h);
  const image=child(unlocked,'Icon');pose(image,0,0,widths[i],h);p.u.anchor(image,.5,.5);component(image,'cc.Sprite')._spriteFrame=frame(file);
  const locked=child(icon,'LockedState');if(locked!==undefined){
   pose(locked,0,0,widths[i],h);d[locked]._children=[];
   const bed=p.u.image('Icon',locked,file,widths[i],h);d[bed.c]._color=color('#D9D5B5',155);
   const lock=a.picture('Lock',locked,'lock',-24,h/2-20,48,52);
  }
  const names=child(entry,'NameGroup');pose(names,0,h/2+35,294,78);p.u.anchor(names,.5,.5);
  const plate=child(names,'Nameplate');pose(plate,0,0,294,78);p.u.anchor(plate,.5,.5);component(plate,'cc.Sprite')._spriteFrame=frame(imageFile('title'));
  const text=child(names,'EnglishName');d[text]._name='GardenName';pose(text,-130,-25,260,56);p.u.anchor(text,0,1);label(text,35);
  d[names]._children=[ref(plate),...d[names]._children.filter(r=>r.__id__!==plate)];
  a.remove(text,'cc.LabelOutline');a.remove(text,'cc.LabelShadow');
  const hit=d[entry]._children.map(r=>r.__id__).find(n=>component(n,'cc.Button'));
  if(hit!==undefined){pose(hit,0,15,390,h+130);p.u.anchor(hit,.5,.5);Object.assign(component(hit,'cc.Button'),{_transition:3,_zoomScale:.97,_target:ref(icon)});}
  for(const name of ['AvatarAnchor','EffectAnchor']){const n=child(entry,name);if(n!==undefined)d[n]._lpos=vec(name==='AvatarAnchor'?-155:0,-h/2+20);}
 });
 atlas.entryFeedback=[];
 const marker=d.find(o=>o.__type__===script('MapProgressMarkerView'));marker.buildingAura=false;marker.buildingPortraitScale=.64;
 const locate=find('LocateProgress');pose(locate,0,0,92,92);p.u.anchor(locate,0,1);d[locate]._lscale=vec(1,1,1);widget(locate,36,{_right:18,_bottom:290});
 d[locate]._children=[];a.picture('Face',locate,'round',0,0,92,92);a.picture('Compass',locate,'map-compass',21,10,50,50);a.text('Caption',locate,'定位',4,56,84,32,25);
 save(a);
}
for(const theme of ['Orchard','Forest','Ocean']){
 const a=edit('assets/scenes/GardenMap'+theme+'.scene'),view=a.d.find(o=>o.__type__===script('GardenMapThemeView'));
 view.topInset=248;view.bottomInset=282;
 const status=a.find('GardenMapStatus');if(status>=0)a.widget(status,44,{_left:24,_right:24,_bottom:285});
 save(a);
}
write(marker,{design:['26','27','29','31'],sharedDaily:'MapDailyEntries.prefab',commonNavigation:'UnifiedNavigation.prefab',atlasHeight:1600,worldStateMovesLandmarks:false,progressionRulesChanged:false});
console.log('Saved compact native atlas, shared map-only daily entries and fixed navigation/action frames.');
