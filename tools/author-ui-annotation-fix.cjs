#!/usr/bin/env node
/** Apply the seven review notes to existing native assets without runtime layout overrides. */
const fs=require('node:fs'),crypto=require('node:crypto');
const {edit,save,read,write}=require('./lib/unified-ui-authoring.cjs');
const {script,ref,frame,metaUuid,vec,color}=require('./lib/cocos-ui-authoring.cjs');
const base='art-handoff/ui-annotation-fix-2026-12-01',receipt=base+'/native-changes.json';
if(fs.existsSync(receipt))throw Error('Review migration already applied; preserve native edits.');
const solid='assets/bundles/garden-map-ui/common/solid.png';
const material=file=>({__uuid__:metaUuid(file),__expectedType__:'cc.Material'});
const circleMaterial=material('assets/bundles/growth-ui/RoundPaperButton.mtl');
const mistMaterial=material('assets/bundles/atlas-map-ui/AtlasRegionMist.mtl');
const changed=[];
function finish(a){save(a);changed.push(a.file);}
function artwork(a,n){const slot=a.component(n,script('GrowthImageSlot'));return slot?a.d[slot.artwork.__id__]:a.component(n,'cc.Sprite');}
function roundFace(a,n,size,x=0,y=0){
 a.pose(n,x,y,size,size);
 const slot=a.component(n,script('GrowthImageSlot'));
 if(slot)Object.assign(slot,{sliced:false,vertical:false,tiled:false,cover:false,fitSlicedCorners:false});
 const image=artwork(a,n);image._spriteFrame=frame(solid);image._customMaterial=circleMaterial;image._color=color();image._type=0;
}
{
 const a=edit('MapDailyEntries');
 for(const key of ['signin','quests','activities']){
  const root=a.find('Daily_'+key);roundFace(a,a.child(root,'Face'),76,0,2);
 }
 finish(a);
}
for(const file of ['assets/bundles/atlas-map-ui/AtlasHeader.prefab','assets/bundles/garden-map-ui/layouts/GardenMapHeader.prefab']){
 const a=edit(file),settings=a.find('Settings');roundFace(a,a.child(settings,'Face'),61);
 const back=a.find('BackToWorld');if(back>=0)roundFace(a,a.child(back,'Face'),76);
 finish(a);
}
{
 const a=edit('UnifiedNavigation');
 for(const key of ['supply','camp','backpack','world']){
  const root=a.find('Nav_'+key),icon=a.child(root,'Icon'),caption=a.child(root,'Caption'),halo=a.child(root,'SelectedGlow');
  a.pose(icon,46,28,88,82);a.pose(caption,4,112,172,39);a.label(caption,28);
  const size=a.component(halo,'cc.UITransform')._contentSize,scale=133/size.height;
  a.pose(halo,(180-size.width*scale)/2,20,size.width*scale,133);
 }
 finish(a);
}
{
 const a=edit('WorldFoxMarker'),height=158,width=height*220/386;
 a.pose(1,0,0,width,height);a.pose(a.find('Float'),0,0,width,height);a.pose(a.find('Artwork'),0,-height/2,width,height);
 finish(a);
}
{
 const a=edit('assets/bundles/atlas-map-ui/AtlasCommonUI.prefab');
 // This root contains modal overlays and draws after the action card. Its former blur tinted that card.
 a.detach(a.find('BottomAtmosphere'));finish(a);
}
{
 const a=edit('assets/bundles/map-hud-ui/layouts/MapHudAtmosphere.prefab'),bottom=a.find('BottomVeil');
 // This existing native prefab is already below all fixed HUDs in the world and three garden scenes.
 a.remove(bottom,'cc.Sprite');a.pose(bottom,0,0,720,420);
 const image=a.p.u.image('BlurredLandscape',bottom,'assets/bundles/growth-ui/repainted/painted-bottom-atmosphere.webp',720,420,0,210);
 a.d[image.c]._customMaterial=material('assets/bundles/map-hud-ui/materials/BottomSceneryBlur.mtl');
 a.widget(image.n,18);a.p.u.comp(bottom,script('GrowthImageSlot'),{artwork:ref(image.c),cover:true,sliced:false,vertical:false,tiled:false});
 finish(a);
}
{
 const a=edit('assets/scenes/AtlasMapV4.scene'),atlas=a.d.find(x=>x.__type__===script('AtlasMapView'));
 const widths=[190,198,214],feet=[[408,1073],[288,866],[418,513]];
 atlas.entries.forEach((row,i)=>{
  const entry=row.__id__,wrapper=a.d[entry]._parent.__id__,names=a.child(entry,'NameGroup');
  const paper=a.child(names,'Nameplate'),width=widths[i],height=width*143/448;
  a.pose(paper,0,0,width,height);
  const caption=a.child(names,'GardenName');a.pose(caption,-width*.43,-height*.34,width*.86,height*.70);
  if(i){
   const lockedPaper=a.child(names,'LockedNameplate'),lockedHeight=width*130/448;a.pose(lockedPaper,0,0,width,lockedHeight);
   const status=a.child(names,'LockedStatus');a.d[status]._lpos.y=-(lockedHeight/2+24);
   const iconRoot=a.child(entry,'IconRoot'),locked=a.child(iconRoot,'LockedState'),house=a.child(locked,'Icon'),mist=a.child(locked,'Mist');
   // Let the original house and surrounding terrain show through one broad translucent fog field.
   artwork(a,house)._customMaterial=null;artwork(a,house)._color=color();
   a.pose(mist,0,0,i===1?550:470,i===1?440:340);
   const fog=artwork(a,mist);fog._spriteFrame=frame(solid);fog._customMaterial=mistMaterial;fog._color=color();fog._type=0;
  }
  const cx=a.d[wrapper]._lpos.x+360,cy=-a.d[wrapper]._lpos.y;
  a.d[a.child(entry,'AvatarAnchor')]._lpos=vec(feet[i][0]-cx,cy-feet[i][1]-4);
 });
 const locate=a.find('LocateProgress');roundFace(a,a.child(locate,'Face'),89);
 a.pose(a.child(locate,'Compass'),21.5,8,46,46);a.pose(a.child(locate,'Caption'),4,58,81,30);
 // Activate the existing background-only atmosphere, retaining a clear sky in the world scene.
 const atmosphere=metaUuid('assets/bundles/map-hud-ui/layouts/MapHudAtmosphere.prefab');
 const source=edit('assets/bundles/map-hud-ui/layouts/MapHudAtmosphere.prefab'),top=source.find('TopVeil'),topId=source.d[source.d[top]._prefab.__id__].fileId;
 for(const node of a.d.filter(x=>x._prefab&&a.d[x._prefab.__id__]?.asset?.__uuid__===atmosphere)){
  const info=a.d[node._prefab.__id__],instance=a.d[info.instance.__id__];
  instance.propertyOverrides=instance.propertyOverrides.filter(r=>{
   const override=a.d[r.__id__],target=a.d[override.targetInfo.__id__];
   return !(target.localID?.[0]===info.fileId&&override.propertyPath.join('.')==='_active');
  });
  const target=a.p.u.add({__type__:'cc.TargetInfo',localID:[topId]});
  instance.propertyOverrides.push(ref(a.p.u.add({__type__:'CCPropertyOverrideInfo',targetInfo:ref(target),propertyPath:['_active'],value:false})));
 }
 finish(a);
}
for(const item of read(base+'/baseline.json').files.filter(x=>x.file.endsWith('.meta')||x.file.endsWith('landmark-apple.webp')||x.file.endsWith('painted-world-landscape.webp'))){
 if(crypto.createHash('sha256').update(fs.readFileSync(item.file)).digest('hex')!==item.sha256)throw Error('Protected asset changed: '+item.file);
}
write(receipt,{changed,roundButtons:'RoundPaperButton.mtl',regionFog:'AtlasRegionMist.mtl',markerHeight:158,labelWidths:[190,198,214],playerDataUnchanged:true,backgroundAndFruitPreserved:true});
console.log('Updated '+changed.length+' native assets.');
