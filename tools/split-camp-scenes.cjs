/** One-time migration to native detail scenes; existing page and component identities are retained. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {ref,asset,script}=require('./lib/cocos-ui-authoring.cjs');
const {directory,meta}=require('./lib/map-feature-authoring.cjs');
const bundle='assets/bundles/camp-scenes',archive='art-handoff/camp-scenes-2026-11-26';
const rows=[['CampWorkshop','workshop','WorkshopPage',1],['CampCollection','collection','CollectionPage',2],['CampGifts','gifts','GiftsPage',8],['CampMilestones','milestones','MilestonePage',9],['CampServices','services','CampServicesPage',10]];
if(fs.existsSync(archive+'/manifest.json')||rows.some(([scene])=>fs.existsSync(bundle+'/'+scene+'.scene')))throw Error('Already split; preserve Creator changes.');
const read=p=>JSON.parse(fs.readFileSync(p)),write=(p,d)=>fs.writeFileSync(p,JSON.stringify(d,null,2)+'\n');
const homeFile='assets/bundles/growth-ui/prefabs/CampUI.prefab',original=read(homeFile),viewType=script('GrowthEditorView');
const oldSlotType=script('GrowthPageSlot');
function backup(p){const dest=archive+'/before/'+p;fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(p,dest);}
for(const p of [homeFile,homeFile+'.meta','tools/config/gameplay-build.json'])backup(p);
directory(bundle);const bm=read(bundle+'.meta');bm.userData={isBundle:true,bundleName:'camp-scenes',priority:1};write(bundle+'.meta',bm);
directory(bundle+'/ui');directory(bundle+'/pages');
const moved=[];
for(const name of ['GiftsPage','MilestonePage','CampServicesPage'])for(const suffix of ['.prefab','.prefab.meta']){
 const from='assets/bundles/growth-ui/prefabs/'+name+suffix,to=bundle+'/pages/'+name+suffix;backup(from);fs.renameSync(from,to);moved.push({from,to});
}
function compact(d){
 const reached=new Set();function visit(i){if(reached.has(i))return;reached.add(i);JSON.stringify(d[i],(k,v)=>{if(v&&typeof v==='object'&&Number.isInteger(v.__id__))visit(v.__id__);return v;});}visit(0);
 const ids=[...reached].sort((a,b)=>a-b),map=new Map(ids.map((id,i)=>[id,i]));
 return ids.map(i=>JSON.parse(JSON.stringify(d[i],(k,v)=>v&&typeof v==='object'&&Number.isInteger(v.__id__)?ref(map.get(v.__id__)):v)));
}
function trim(d,keep){for(const n of d.filter(o=>o.__type__==='cc.Node'&&o._children))n._children=n._children.filter(r=>!keep.has(r.__id__));}
for(const [scene,key,page,preview]of rows){
 const d=JSON.parse(JSON.stringify(original)),v=d.find(o=>o.__type__===viewType),slot=v.pages[v.pageKeys.indexOf(key)].__id__,remove=new Set(v.pages.filter(r=>r.__id__!==slot).map(r=>r.__id__));
 const node=d[slot],info=d[node._prefab.__id__],component=node._components.map(r=>d[r.__id__]).find(o=>o.__type__===oldSlotType),pageAsset=component.previewPagePrefab;
 const pageFile=['GiftsPage','MilestonePage','CampServicesPage'].includes(page)?bundle+'/pages/'+page+'.prefab':'assets/bundles/growth-ui/prefabs/'+page+'.prefab';
 const pageData=read(pageFile),pageId=pageData[pageData[0].data.__id__]._prefab.__id__;
 d[slot]={__type__:'cc.Node',_objFlags:0,__editorExtras__:{},_parent:node._parent,_prefab:node._prefab,_active:true};
 const instance=d.push({__type__:'cc.PrefabInstance',fileId:crypto.createHash('sha256').update(scene+':page').digest('hex').slice(0,22),prefabRootNode:ref(1),mountedChildren:[],mountedComponents:[],propertyOverrides:[],removedComponents:[]})-1;
 Object.assign(info,{root:ref(slot),asset:pageAsset,fileId:pageData[pageId].fileId,instance:ref(instance),targetOverrides:null,nestedPrefabInstanceRoots:null});
 if(v.campBackdrop){remove.add(d[v.campBackdrop.__id__].node.__id__);v.campBackdrop=null;}
 trim(d,remove);v.pages=[ref(slot)];v.pageKeys=[key];v.overlayBase=null;v.overlayPageKeys=[];v.navigationPageKeys=[key];v.previewPage=preview;
 d[d[1]._prefab.__id__].nestedPrefabInstanceRoots=[ref(slot)];d[0]._name=scene+'UI';d[1]._name=scene+'UI';
 const ui=bundle+'/ui/'+scene+'UI.prefab',data=compact(d);write(ui,data);const uuid=meta(ui,'prefab');
 const native=read('assets/scenes/Camp.scene');native[0]._name=scene;native[1]._name=scene;
 const root=native.find(o=>o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__);root.asset=asset(uuid,'cc.Prefab');root.fileId=data[data[1]._prefab.__id__].fileId;
 const source=bundle+'/'+scene+'.scene';const sceneUuid=meta(source,'scene');native[1]._id=sceneUuid;write(source,native);
}
const home=JSON.parse(JSON.stringify(original)),hv=home.find(o=>o.__type__===viewType),index=hv.pageKeys.indexOf('camp');trim(home,new Set(hv.pages.filter((r,i)=>i!==index).map(r=>r.__id__)));hv.pages=[hv.pages[index]];hv.pageKeys=['camp'];hv.navigationPageKeys=['camp'];write(homeFile,compact(home));
const config=read('tools/config/gameplay-build.json');config.sceneSources||={};
for(const [scene]of rows){if(!config.scenes.includes(scene))config.scenes.push(scene);config.sceneSources[scene]=bundle+'/'+scene+'.scene';}write('tools/config/gameplay-build.json',config);
const retired=[];
for(const file of ['assets/scripts/ui/gameplay/GrowthPageSlot.ts','assets/scripts/ui/gameplay/GrowthPageSlot.ts.meta','tools/defer-camp-pages.cjs']){
 backup(file);const bytes=fs.readFileSync(file);retired.push({path:file,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});fs.unlinkSync(file);
}
write(archive+'/manifest.json',{scenes:rows.map(([scene,page])=>({scene,page,path:bundle+'/'+scene+'.scene'})),moved,retired});
console.log(JSON.stringify({scenes:rows.map(r=>r[0]),bundle,moved:moved.length,retired:retired.length}));
