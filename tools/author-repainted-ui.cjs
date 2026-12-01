#!/usr/bin/env node
/** One-shot native rebind: complete redrawn assets and aspect-preserving illustration geometry. */
const fs=require('node:fs'),crypto=require('node:crypto');
const {edit,save,read,write}=require('./lib/unified-ui-authoring.cjs');
const {script,ref,frame,metaUuid,vec}=require('./lib/cocos-ui-authoring.cjs');
const base='art-handoff/repainted-ui-2026-12-01',receipt=base+'/native-artwork.json';
if(fs.existsSync(receipt))throw Error('Native repaint already applied; preserve editor changes.');
const images=read(base+'/art-manifest.json').images,paint=key=>images.find(x=>x.key===key).file;
const growth=key=>'assets/bundles/growth-ui/unified/'+key+'.webp';
const map=key=>'assets/bundles/atlas-map-ui/unified/'+key+'.webp';
const prior=read('art-handoff/original-ui-slices-2026-12-01/art-manifest.json');
const sourceFiles=prior.images.map(x=>x.file);
const replacement={
 'source-scene':paint('painted-world-landscape'),'source-forest':paint('painted-forest-house'),'source-ocean':paint('painted-shell-house'),
 'source-forest-locked':paint('painted-forest-house'),'source-ocean-locked':paint('painted-shell-house'),
 'source-title':paint('painted-header-title'),'source-resource-pill':paint('painted-resource-pill'),
 'source-daily-face':paint('painted-daily-disc'),'source-gear-face':paint('painted-daily-disc'),'source-locate-face':paint('painted-daily-disc'),
 'source-profile-frame':paint('painted-profile-frame'),'source-action-card':paint('painted-continue-card'),'source-primary':paint('painted-continue-button'),
 'source-navigation':paint('painted-navigation-paper'),'source-selected':paint('painted-selected-halo'),
 'source-lock-pill':paint('painted-locked-pill'),'source-lock':paint('painted-lock'),'source-lock-fog':growth('locked-mist-v3'),
 'source-name-fruit':paint('painted-open-nameplate'),'source-name-forest':paint('painted-open-nameplate'),'source-name-ocean':paint('painted-open-nameplate'),
 'source-name-locked':paint('painted-locked-nameplate'),'source-bottom-atmosphere':paint('painted-bottom-atmosphere'),'source-sky':paint('painted-sky-padding'),
 'source-energy':growth('energy'),'source-coin':growth('coin'),'source-gear':growth('settings-gear-v2'),
 'source-daily-calendar':growth('map-calendar'),'source-daily-tasks':paint('painted-task-clipboard'),'source-daily-flag':growth('map-flag'),
 'source-nav-shop':growth('shop'),'source-nav-camp':growth('camp'),'source-nav-bag':growth('backpack'),'source-nav-world':growth('world'),
 'source-destination':growth('destination-island-v3'),'source-compass':growth('map-compass'),'source-fox':growth('world-fox-marker-v2'),
};
const byUuid=new Map(sourceFiles.map(file=>[frame(file).__uuid__,file.split('/').pop().replace('.webp','')]));
function dimensions(file){const m=read(file+'.meta').subMetas.f9941.userData;return{width:m.rawWidth,height:m.rawHeight};}
function sprite(a,n){const slot=a.component(n,script('GrowthImageSlot'));return slot?a.d[slot.artwork.__id__]:a.component(n,'cc.Sprite');}
function bind(a,n,file,{sliced=false,vertical=false,cover=false}={}){const s=sprite(a,n);if(!s)throw Error('Missing artwork '+a.d[n]._name);s._spriteFrame=frame(file);s._type=sliced||vertical?1:0;const slot=a.component(n,script('GrowthImageSlot'));if(slot)Object.assign(slot,{sliced,vertical,cover,tiled:false,fitSlicedCorners:false});}
function contain(a,n,file,w,h){const size=dimensions(file),scale=Math.min(w/size.width,h/size.height);const ui=a.component(n,'cc.UITransform');Object.assign(ui._contentSize,{width:size.width*scale,height:size.height*scale});bind(a,n,file);a.d[n]._lscale=vec(1,1,1);}
function rebind(a){
 for(const n of a.d.filter(x=>x.__type__==='cc.Node'&&Array.isArray(x._components))){
  const id=a.d.indexOf(n),s=a.component(id,'cc.Sprite'),key=s&&byUuid.get(s._spriteFrame?.__uuid__);if(!key)continue;
  const file=replacement[key];if(!file)throw Error('Unmapped screenshot asset '+key);s._spriteFrame=frame(file);s._type=0;
  const parent=n._parent&&a.d[n._parent.__id__],slot=parent?._components&&a.component(n._parent.__id__,script('GrowthImageSlot'));
  if(slot&&slot.artwork.__id__===a.reference(id,'cc.Sprite').__id__){Object.assign(slot,{sliced:key==='source-resource-pill'||key==='source-lock-pill',fitSlicedCorners:false,vertical:key==='source-navigation',tiled:false,cover:key==='source-bottom-atmosphere'});}
  else{const b=a.component(id,'cc.UITransform')._contentSize;contain(a,id,file,b.width,b.height);}
 }
}
const files=[
 'assets/bundles/growth-ui/prefabs/UnifiedPageHeader.prefab','assets/bundles/growth-ui/prefabs/CampUI.prefab','assets/bundles/growth-ui/prefabs/CampHomePage.prefab',
 'assets/bundles/atlas-map-ui/AtlasHeader.prefab','assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab',
 'assets/bundles/growth-ui/prefabs/MapDailyEntries.prefab','assets/bundles/growth-ui/prefabs/UnifiedNavigation.prefab',
 'assets/bundles/atlas-map-ui/AtlasCommonUI.prefab','assets/bundles/atlas-map-ui/AtlasDock.prefab',
 ...['Fruit','Forest','Ocean'].map(t=>'assets/bundles/garden-map-ui/layouts/GardenStart'+t+'.prefab'),
 'assets/bundles/growth-ui/prefabs/WorldFoxMarker.prefab','assets/scenes/AtlasMapV4.scene',
];
for(const file of files){
 const a=edit(file);rebind(a);
 if(file.endsWith('UnifiedPageHeader.prefab')||file.endsWith('CampUI.prefab')||file.endsWith('CampHomePage.prefab')){
  const plaque=a.find(file.endsWith('CampHomePage.prefab')?'CampTitleFace':'TitlePlaque');a.pose(plaque,96,14,272,100);bind(a,plaque,paint('painted-header-title'));
 }
 if(file.endsWith('AtlasHeader.prefab')){
  const profile=a.find('Profile');a.pose(profile,16,64,84,84);const face=a.child(profile,'Face');a.pose(face,0,0,84,84);bind(a,face,paint('painted-profile-frame'));
  const im=images.find(x=>x.key==='painted-profile-frame'),opening=im.portraitOpening,scale=Math.min(84/im.width,84/im.height),ox=(84-im.width*scale)/2,oy=(84-im.height*scale)/2;
  const mask=a.child(profile,'PortraitMask'),mw=opening.width*scale,mh=opening.height*scale;
  // Slight overscan underneath the native rim eliminates a pale gap without changing avatar data.
  a.pose(mask,ox+opening.left*scale-1,oy+opening.top*scale-1,mw+2,mh+2);a.pose(a.child(mask,'Portrait'),(mw+2)/2,(mh+2)/2,98,98);
 }
 if(file.endsWith('UnifiedNavigation.prefab')){
  for(const key of ['supply','camp','backpack','world']){
   const root=a.find('Nav_'+key),halo=a.child(root,'SelectedGlow');contain(a,halo,paint('painted-selected-halo'),170,155);
   const size=a.component(halo,'cc.UITransform')._contentSize;a.pose(halo,(180-size.width)/2,4,size.width,size.height);
  }
 }
 if(file.includes('/GardenStart')){
  const button=a.find('Start'),face=a.child(button,'Face');
  // Only the blank centre stretches; end caps retain their original circular shape.
  const f=paint('painted-continue-button'),m=read(f+'.meta'),u=m.subMetas.f9941.userData;
  Object.assign(u,{borderLeft:Math.floor(u.rawHeight/2),borderRight:Math.floor(u.rawHeight/2),borderTop:3,borderBottom:3});write(f+'.meta',m);bind(a,face,f,{sliced:true});
 }
 if(file.endsWith('AtlasMapV4.scene')){
  const bg=a.find('AtlasBackdrop'),scenery=a.find('AtlasScenery'),terrain=a.find('AtlasTerrain'),size=dimensions(paint('painted-world-landscape')),height=720*size.height/size.width,ratio=height/1560;
  a.pose(bg,0,height/2,720,height);a.pose(scenery,0,0,720,height);const t=a.component(terrain,'cc.UITransform');t._contentSize.height=height;
  const atlas=a.d.find(x=>x.__type__===script('AtlasMapView'));
  atlas.entries.forEach((row,i)=>{
   const entry=row.__id__,wrapper=a.d[entry]._parent.__id__;a.d[wrapper]._lpos.y*=ratio;
   const iconRoot=a.child(entry,'IconRoot'),box=a.component(iconRoot,'cc.UITransform')._contentSize;
   if(i){
    const art=paint(i===1?'painted-forest-house':'painted-shell-house');
    for(const state of ['UnlockedState','LockedState']){
     const holder=a.child(iconRoot,state),icon=a.child(holder,'Icon');contain(a,icon,art,box.width,box.height);a.p.u.anchor(icon,.5,0);a.d[icon]._lpos=vec(0,-box.height/2);const s=sprite(a,icon);s._color={__type__:'cc.Color',r:255,g:255,b:255,a:255};
     s._customMaterial=state==='LockedState'?{__uuid__:metaUuid('assets/bundles/atlas-map-ui/LandmarkLockedTint.mtl'),__expectedType__:'cc.Material'}:null;
    }
    const locked=a.child(iconRoot,'LockedState'),mist=a.child(locked,'Mist'),fog=growth('locked-mist-v3'),d=dimensions(fog),scale=Math.max(box.width*1.08/d.width,box.height*.65/d.height);
    a.pose(mist,0,box.height*.21,d.width*scale,d.height*scale);bind(a,mist,fog);sprite(a,mist)._color={__type__:'cc.Color',r:255,g:255,b:255,a:115};
   }
   const names=a.child(entry,'NameGroup'),plate=a.child(names,'Nameplate'),b=a.component(plate,'cc.UITransform')._contentSize;
   const unlockedFile=paint('painted-open-nameplate');contain(a,plate,unlockedFile,b.width,Math.max(b.height,90));
   // Native labels and the state capsule share the same fixed visual anchor in either state.
   const ui=a.component(plate,'cc.UITransform')._contentSize,caption=a.child(names,'GardenName');a.pose(caption,-ui.width*.43,-ui.height*.28,ui.width*.86,ui.height*.61);
   if(i){const lockedPlate=a.child(names,'LockedNameplate');contain(a,lockedPlate,paint('painted-locked-nameplate'),ui.width,ui.height);const status=a.child(names,'LockedStatus');a.d[status]._lpos.y=-ui.height*.46;sprite(a,a.child(status,'Lock'))._color={__type__:'cc.Color',r:125,g:95,b:62,a:255};}
  });
  const sky=a.find('SkyExtension');a.remove(sky,'cc.Sprite');
  const artwork=a.p.u.image('Artwork',sky,paint('painted-sky-padding'),720,180);a.p.u.anchor(artwork.n,.5,0);a.widget(artwork.n,20,{_bottom:0,_horizontalCenter:0});
  a.p.u.comp(sky,script('GrowthImageSlot'),{artwork:ref(artwork.c),sliced:false,vertical:false,cover:true});
 }
 save(a);
}
// Retain the rejected screenshot attempts outside runtime bundles for audit, without dangling UUIDs.
const oldIds=new Set(sourceFiles.map(f=>metaUuid(f)));
const runtime=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory())walk(p);else if(/\.(prefab|scene|mtl|json)$/.test(p))runtime.push(p);}}walk('assets');
for(const file of runtime){const s=fs.readFileSync(file,'utf8');for(const id of oldIds)if(s.includes(id))throw Error('Screenshot asset still referenced: '+file+' '+id);}
fs.mkdirSync(base+'/retired-screenshot-assets',{recursive:true});
for(const bundle of ['growth-ui','atlas-map-ui'])for(const suffix of ['source-slices','source-slices.meta']){
 const from='assets/bundles/'+bundle+'/'+suffix,to=base+'/retired-screenshot-assets/'+bundle+'-'+suffix;if(fs.existsSync(from))fs.renameSync(from,to);
}
const apple=map('landmark-apple'),initial=read(base+'/baseline.json').files.find(x=>x.file===apple);
if(crypto.createHash('sha256').update(fs.readFileSync(apple)).digest('hex')!==initial.sha256)throw Error('Fruit artwork must remain unchanged.');
write(receipt,{method:'independent imagegen redraw; native Cocos geometry and bindings',modified:files,retiredScreenshotRuntimeAssets:sourceFiles.length,fruitArtworkUnchanged:true,backgroundAspectPreserved:true});
console.log('Rebound '+files.length+' native assets; screenshot artwork retired from runtime.');
