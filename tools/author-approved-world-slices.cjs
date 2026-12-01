#!/usr/bin/env node
/** Bind original-source slices into the existing native scenes and shared prefabs. */
const fs=require('node:fs'),crypto=require('node:crypto');
const{edit,save,read,write}=require('./lib/unified-ui-authoring.cjs');
const{script,ref,frame,metaUuid,vec}=require('./lib/cocos-ui-authoring.cjs');
const base='art-handoff/original-ui-slices-2026-12-01',receipt=base+'/native-source-slices.json';
if(fs.existsSync(receipt))throw Error('Source-slice migration already applied; preserve native edits.');
const mapKeys=new Set(['source-scene','source-ocean','source-forest','source-ocean-locked','source-forest-locked']);
const sourceFile=key=>'assets/bundles/'+(mapKeys.has(key)?'atlas-map-ui':'growth-ui')+'/source-slices/'+key+'.webp';
const modified=[];
function finish(a){save(a);modified.push(a.file);}
function skin(a,n,key,sliced=false,vertical=false){
 const slot=a.component(n,script('GrowthImageSlot'));
 if(slot){a.d[slot.artwork.__id__]._spriteFrame=frame(sourceFile(key));Object.assign(slot,{sliced,fitSlicedCorners:false,vertical,tiled:false,cover:false});}
 else{const sprite=a.component(n,'cc.Sprite');if(!sprite)throw Error('Missing native art: '+a.d[n]._name);sprite._spriteFrame=frame(sourceFile(key));sprite._type=sliced?1:0;}
}
function picture(a,name,parent,key,x,y,w,h,sliced=false,vertical=false){
 const n=a.p.node(name,parent,x,y,w,h),art=a.p.u.image('Artwork',n,sourceFile(key),w,h,w/2,-h/2);
 a.widget(art.n,18);a.p.u.comp(n,script('GrowthImageSlot'),{artwork:ref(art.c),sliced,fitSlicedCorners:false,vertical});return n;
}
function font(a,n,size,align=1){a.label(n,size,align);Object.assign(a.component(n,'cc.Label'),{_font:null,_fontFamily:'sans-serif',_isSystemFontUsed:true,_isBold:true});a.remove(n,'cc.LabelOutline');}
function directSource(a,n,key){
 const old=a.component(n,'cc.Sprite');if(old)a.remove(n,'cc.Sprite');
 const box=a.component(n,'cc.UITransform')._contentSize;
 const art=a.p.u.image('Artwork',n,sourceFile(key),box.width,box.height,box.width/2,-box.height/2);a.widget(art.n,18);
 a.p.u.comp(n,script('GrowthImageSlot'),{artwork:ref(art.c),vertical:true,sliced:false});
}
function sourceResources(file,names,map=false){
 const a=edit(file),w=a.find(names.wallet);skin(a,w,'source-resource-pill',true);
 skin(a,a.find(names.coin),'source-coin');
 if(names.plaque)skin(a,a.find(names.plaque),'source-title',true);
 if(names.stamina){const n=a.find(names.stamina);skin(a,a.child(n,'Face'),'source-resource-pill',true);skin(a,a.child(n,names.energy),'source-energy');a.pose(a.child(n,names.energy),-9,-5,43,60);}
 if(map){
  a.pose(1,0,0,720,152);a.pose(w,546,80,154,50);a.pose(a.find(names.coin),527,73,60,60);a.pose(a.find(names.coins),580,80,109,50);
  a.pose(a.find(names.plaque),103,55,247,97);a.pose(a.find(names.title),135,76,184,62);
  const settings=a.find('Settings');a.pose(settings,640,152,61,60);skin(a,a.child(settings,'Face'),'source-gear-face');skin(a,a.child(settings,'Icon'),'source-gear');a.pose(a.child(settings,'Icon'),14,13,34,33);
  const profile=a.find('Profile');
  if(profile>=0){a.pose(profile,16,64,84,81);skin(a,a.child(profile,'Face'),'source-profile-frame');const mask=a.child(profile,'PortraitMask');a.pose(mask,11.5,9.5,61,61);a.pose(a.child(mask,'Portrait'),30.5,30.5,98,98);}
  else{const back=a.find('BackToWorld');a.pose(back,16,64,76,76);skin(a,a.child(back,'Face'),'source-daily-face');}
 }
 finish(a);
}
sourceResources('UnifiedPageHeader',{wallet:'WalletFace',coin:'WalletCoin',plaque:'TitlePlaque',stamina:'Stamina',energy:'LifeIcon'});
sourceResources('CampUI',{wallet:'WalletFace',coin:'WalletCoin',plaque:'TitlePlaque',stamina:'Stamina',energy:'LifeIcon'});
sourceResources('CampHomePage',{wallet:'CoinFace',coin:'CoinIcon',plaque:'CampTitleFace',stamina:'CampStamina',energy:'EnergyIcon'});
{const a=edit('CampHomePage');a.widget(a.find('HomeFooter'),44,{_left:20,_right:20,_bottom:196});finish(a);}
for(const file of ['assets/bundles/atlas-map-ui/AtlasHeader.prefab','assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab'])sourceResources(file,{wallet:'WalletFace',coin:'Coin',coins:'Coins',plaque:'TitlePlaque',title:'PageTitle'},true);
{
 const a=edit('MapDailyEntries');a.pose(1,0,0,252,82);a.widget(1,9,{_left:45,_top:154});
 for(const[i,key]of['signin','quests','activities'].entries()){
  const n=a.find('Daily_'+key);a.pose(n,i*88,0,76,80);a.pose(a.child(n,'Face'),0,0,76,79);skin(a,a.child(n,'Face'),'source-daily-face');
  skin(a,a.child(n,'Icon'),'source-daily-'+['calendar','tasks','flag'][i]);a.pose(a.child(n,'Icon'),18,4,39,43);
  const label=a.child(n,'Caption');a.pose(label,0,49,76,30);font(a,label,22);a.pose(a.child(n,'ReadyDot'),64,-1,16,16);
 }
 finish(a);
}
{
 const a=edit('UnifiedNavigation');a.pose(1,0,0,720,180);
 const ribbon=a.find('CloudRibbon');a.pose(ribbon,0,0,720,180);directSource(a,ribbon,'source-navigation');
 a.p.u.comp(1,script('FullBleedBottomSurface'),{surface:ref(ribbon),topOffset:0});
 for(const[key,art]of[['supply','shop'],['camp','camp'],['backpack','bag'],['world','world']]){
  const root=a.find('Nav_'+key);a.pose(root,['supply','camp','backpack','world'].indexOf(key)*180,0,180,180);
  const glow=a.child(root,'SelectedGlow');a.pose(glow,5,4,170,155);skin(a,glow,'source-selected');
  skin(a,a.child(root,'Icon'),'source-nav-'+art);a.pose(a.child(root,'Icon'),39,18,102,95);
  const caption=a.child(root,'Caption');a.pose(caption,4,112,172,43);font(a,caption,32);
 }
 finish(a);
}
{
 const a=edit('assets/bundles/atlas-map-ui/AtlasCommonUI.prefab'),stamina=a.find('StaminaEntry');
 a.pose(stamina,382,80,132,50);a.widget(stamina,33,{_top:80,_right:206});skin(a,a.child(stamina,'Face'),'source-resource-pill',true);
 skin(a,a.child(stamina,'Energy'),'source-energy');a.pose(a.child(stamina,'Energy'),-9,-5,43,60);
 const shade=a.p.node('BottomAtmosphere',1,0,0,720,420);a.widget(shade,44,{_left:0,_right:0,_bottom:0});
 const surface=picture(a,'Atmosphere',shade,'source-bottom-atmosphere',0,0,720,420,false,true);
 a.p.u.comp(shade,script('FullBleedBottomSurface'),{surface:ref(surface),topOffset:0});
 a.d[1]._children=[ref(shade),...a.d[1]._children.filter(r=>r.__id__!==shade)];finish(a);
}
for(const file of ['assets/bundles/atlas-map-ui/AtlasDock.prefab',...['Fruit','Forest','Ocean'].map(t=>'assets/bundles/garden-map-ui/layouts/GardenStart'+t+'.prefab')]){
 const a=edit(file),world=file.includes('AtlasDock');a.pose(1,0,0,692,124);a.widget(1,44,{_left:14,_right:14,_bottom:204});
 const paper=a.find('Paper');a.pose(paper,0,0,692,124);skin(a,paper,'source-action-card',true);
 const button=a.find(world?'Continue':'Start');a.resizeButton(button,world?425:282,23,world?225:375,76,36,true);skin(a,a.child(button,'Face'),'source-primary',true);font(a,a.child(button,'Caption'),36);
 if(world){
  const icon=a.find('DestinationIcon');skin(a,icon,'source-destination');a.pose(icon,48,28,68,53);
  const separator=a.find('DestinationSeparator');a.pose(separator,132,36,2,52);
  const journey=a.find('Destination');a.pose(journey,151,28,264,66);font(a,journey,28,0);
 }else{const locate=a.find('LocateCurrent');a.pose(locate,24,18,244,88);skin(a,a.find('LocationIcon'),'source-compass');font(a,a.find('LocateCaption'),26);}
 finish(a);
}
{
 const a=edit('WorldFoxMarker');a.pose(1,0,0,79,117);const floating=a.find('Float');a.pose(floating,0,0,79,117);const image=a.child(floating,'Artwork');a.pose(image,0,-58.5,79,117);skin(a,image,'source-fox');finish(a);
}
{
 const a=edit('assets/scenes/AtlasMapV4.scene'),atlas=a.d.find(n=>n.__type__===script('AtlasMapView'));
 const oldAtmosphere=metaUuid('assets/bundles/map-hud-ui/layouts/MapHudAtmosphere.prefab');
 for(const n of a.d.filter(n=>n._prefab&&a.d[n._prefab.__id__]?.asset?.__uuid__===oldAtmosphere)){
  const info=a.d[n._prefab.__id__],instance=a.d[info.instance.__id__],target=a.p.u.add({__type__:'cc.TargetInfo',localID:[info.fileId]});
  instance.propertyOverrides.push(ref(a.p.u.add({__type__:'CCPropertyOverrideInfo',targetInfo:ref(target),propertyPath:['_active'],value:false})));
 }
 const scale=720/853,terrain=a.find('AtlasTerrain'),bg=a.find('AtlasBackdrop');a.pose(terrain,0,-640,720,1560);a.pose(bg,0,780,720,1560);skin(a,bg,'source-scene');
 const viewport=a.d[terrain]._parent.__id__,sky=a.p.u.image('SkyExtension',viewport,sourceFile('source-sky'),720,1560);
 a.p.u.anchor(sky.n,.5,1);a.d[sky.n]._active=false;a.d[viewport]._children=[ref(sky.n),...a.d[viewport]._children.filter(r=>r.__id__!==sky.n)];
 const originalChildren=[...a.d[terrain]._children],scenery=a.p.u.node('AtlasScenery',terrain,720,1560);a.p.u.anchor(scenery,.5,1);
 for(const row of originalChildren)a.reparent(row.__id__,scenery);
 a.p.u.comp(terrain,script('MapScenerySafePadding'),{scenery:ref(scenery),skyExtension:ref(sky.n),topGap:0,bottomGap:0});
 atlas.topInset=250;atlas.bottomInset=370;atlas.visitVersion=6;
 const cuts=[[425,892,415,388],[0,565,447,365],[431,346,368,207]],plates=[[188,1171,254,96],[35,919,265,100],[531,548,291,111]],feet=[[440,1055],[330,837],[350,502]];
 atlas.entries.forEach((row,i)=>{
  const entry=row.__id__,wrapper=a.d[entry]._parent.__id__,r=cuts[i],width=i?r[2]*scale:350,height=i?r[3]*scale:a.component(a.child(entry,'IconRoot'),'cc.UITransform')._contentSize.height;
  const cx=(r[0]+r[2]/2)*scale,cy=(r[1]+r[3]/2)*scale;
  a.pose(wrapper,cx-360,cy,Math.max(390,width),height+110);a.pose(entry,0,0,Math.max(390,width),height+110);
  const icon=a.child(entry,'IconRoot');a.pose(icon,0,0,width,height);const unlocked=a.child(icon,'UnlockedState');a.pose(unlocked,0,0,width,height);const image=a.child(unlocked,'Icon');a.pose(image,0,0,width,height);
  if(i)skin(a,image,'source-'+(i===1?'forest':'ocean'));
  const nr=plates[i],names=a.child(entry,'NameGroup'),nx=(nr[0]+nr[2]/2)*scale-cx,ny=(nr[1]+nr[3]/2)*scale-cy,nw=nr[2]*scale,nh=nr[3]*scale;
  a.pose(names,nx,ny,nw,nh+44);const paper=a.child(names,'Nameplate');a.pose(paper,0,0,nw,nh);skin(a,paper,'source-name-'+['fruit','forest','ocean'][i]);
  const caption=a.child(names,'GardenName');a.pose(caption,-nw*.43,-nh*.3,nw*.86,nh*.6);font(a,caption,32);
  if(i){
   const locked=a.child(icon,'LockedState');a.pose(locked,0,0,width,height);a.d[locked]._children=[];
   a.p.u.image('Icon',locked,sourceFile('source-'+(i===1?'forest':'ocean')+'-locked'),width,height);
   a.p.u.image('Mist',locked,sourceFile('source-lock-fog'),width*1.08,height*1.05,0,-height*.08);
   const lockedPaper=a.p.u.image('LockedNameplate',names,sourceFile('source-name-locked'),nw,nh*.82);
   a.d[names]._children=[ref(paper),ref(lockedPaper.n),...a.d[names]._children.filter(r=>r.__id__!==paper&&r.__id__!==lockedPaper.n)];
   const old=a.child(names,'LockedStatus');if(old!==undefined)a.detach(old);
   const status=a.p.u.node('LockedStatus',names,144,44,0,-nh*.38);
   picture(a,'Face',status,'source-lock-pill',-72,-22,144,44,true);
   a.p.u.image('Lock',status,sourceFile('source-lock'),20,28,-52,0);
   const label=a.text('Caption',status,'待解锁',-35,-21,97,42,30);font(a,label,25);
  }
  const anchor=a.child(entry,'AvatarAnchor');a.d[anchor]._lpos=vec(feet[i][0]-cx,cy-feet[i][1]-4);
  const hit=a.child(entry,'HitArea');if(hit!==undefined){a.pose(hit,Math.min(0,nx/2),30,Math.max(width,Math.abs(nx)*2+nw),height+150);}
 });
 const locate=a.find('LocateProgress');a.pose(locate,0,0,89,99);a.widget(locate,36,{_right:33,_bottom:384});skin(a,a.child(locate,'Face'),'source-locate-face');a.pose(a.child(locate,'Face'),0,0,89,99);skin(a,a.child(locate,'Compass'),'source-compass');a.pose(a.child(locate,'Compass'),23,12,46,57);const label=a.child(locate,'Caption');a.pose(label,4,66,81,30);font(a,label,26);
 finish(a);
}
const apple='assets/bundles/atlas-map-ui/unified/landmark-apple.webp',initial=read(base+'/baseline.json').files.find(r=>r.file===apple);
if(crypto.createHash('sha256').update(fs.readFileSync(apple)).digest('hex')!==initial.sha256)throw Error('Fruit artwork must remain unchanged');
write(receipt,{source:'26-world-compact-unified.png',stateSource:'27-world-unlock-states.png',modified,fruitArtworkUnchanged:true,fullBleedSurface:'FullBleedBottomSurface',sceneLength:1560});
console.log('Bound original cuts in '+modified.length+' native assets.');
