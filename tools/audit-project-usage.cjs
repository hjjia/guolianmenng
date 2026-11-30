#!/usr/bin/env node
/** Read-only usage audit. Never moves or deletes project files. Dynamic roots are conservative. */
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'temp/project-usage-audit');
const walk=dir=>!fs.existsSync(path.join(root,dir))?[]:fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):[dir+'/'+e.name]);
const files=walk('assets'),present=new Set(files),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
const actual=files.filter(p=>!p.endsWith('.meta')&&!p.endsWith('.DS_Store'));
const uuid=new Map(),classId=new Map(),edges=new Map(),inbound=new Map(),texts=new Map(),missing=[],missingClasses=[];
const builtin=new Set();
const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).creator.version;
const builtinRoot=`/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/Resources/resources/3d/engine/editor/assets`;
function engineIds(dir){if(!fs.existsSync(dir))return;for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())engineIds(p);else if(e.name.endsWith('.meta')){try{const m=JSON.parse(fs.readFileSync(p,'utf8'));if(m.uuid)builtin.add(m.uuid.split('@')[0]);}catch{}}}}
engineIds(builtinRoot);
function compressed(value){const hex=value.replace(/-/g,''),a='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let s=hex.slice(0,5);for(let i=5;i<32;i+=3){const n=parseInt(hex.slice(i,i+3),16);s+=a[n>>6]+a[n&63];}return s;}
function register(o,p){if(!o||typeof o!=='object')return;if(typeof o.uuid==='string'){uuid.set(o.uuid,p);uuid.set(o.uuid.split('@')[0],p);if(!o.uuid.includes('@'))classId.set(compressed(o.uuid),p);}if(o.subMetas)for(const v of Object.values(o.subMetas))register(v,p);}
for(const p of files.filter(p=>p.endsWith('.meta'))){try{register(JSON.parse(read(p)),p.slice(0,-5));}catch{}}
function link(a,b){if(!present.has(b))return;if(!edges.has(a))edges.set(a,new Set());edges.get(a).add(b);if(!inbound.has(b))inbound.set(b,new Set());inbound.get(b).add(a);}
function resolveId(id){return uuid.get(id)||uuid.get(id.split('@')[0]);}
function visit(o,p){if(!o||typeof o!=='object')return;if(typeof o.__uuid__==='string'){const to=resolveId(o.__uuid__);if(to)link(p,to);else missing.push({source:p,uuid:o.__uuid__});}if(typeof o.__type__==='string'){if(classId.has(o.__type__))link(p,classId.get(o.__type__));else if(/^[0-9a-f]{5}[A-Za-z0-9+/]{18}$/.test(o.__type__))missingClasses.push({source:p,type:o.__type__});}for(const v of Object.values(o))if(v&&typeof v==='object')visit(v,p);}
for(const p of actual){
 if(/\.(scene|prefab|anim|mtl|json|material)$/.test(p)){try{const t=read(p);texts.set(p,t);visit(JSON.parse(t),p);}catch{}}
 if(/\.(ts|js|effect|fnt|atlas)$/.test(p)){const t=read(p);texts.set(p,t);if(/\.(ts|js)$/.test(p))for(const m of t.matchAll(/(?:from\s*|import\s*\(|require\s*\()\s*['"](\.[^'"]+)['"]/g)){
  const base=path.posix.normalize(path.posix.join(path.posix.dirname(p),m[1])),to=[base,base+'.ts',base+'.js',base+'/index.ts'].find(p=>present.has(p));if(to)link(p,to);
 }}
}
const build=require('./config/gameplay-build.json');
const scenes=build.scenes.map(n=>build.sceneSources?.[n]||'assets/scenes/'+n+'.scene');
const editorOnly=new Set(Object.values(require('./config/gameplay-editor-assets.json')).flat().map(p=>'assets/bundles/'+p));
const dynamic=new Map();
const protect=(p,why)=>{if(present.has(p)&&!p.endsWith('.meta'))dynamic.set(p,why);};
const group=(prefix,why,test=()=>true)=>actual.filter(p=>p.startsWith(prefix)&&test(p)).forEach(p=>protect(p,why));
protect('assets/scripts/gameplay/levels/PrototypeLevel.ts','Deterministic fixture used by active rule tests');
for(const p of require('./config/gameplay-editor-assets.json').authoringMetadata||[])
 protect('assets/bundles/'+p,'Authoring catalog or migration guard; prevents overwriting native editor changes');
// Runtime constructs these paths from themes, dialog IDs, feature IDs and garden IDs.
for(const t of ['fruit','pet','ocean']){
 for(const key of ['panel','modal','plaque','primary','secondary','cell','star','star_empty','device','hint','hammer','shuffle','badge','settings','energy','emblem','node','battle_header','battle'])group('assets/bundles/theme-'+t+'/ui/'+key+'.','GameplayAssets.skin / theme');
 group('assets/bundles/theme-'+t+'/pieces/','ThemeCatalog normal and selected pieces');
 // WorldCatalog.mapPath is legacy route metadata, not a runtime image load. Current
 // GardenMapThemeView uses garden-map-art/layouts/<garden>/LoopA exclusively.
}
group('assets/bundles/theme-pet/ui/forest_','GameplayAssets forest mechanisms',p=>!editorOnly.has(p));
group('assets/bundles/theme-ocean/ui/','GameplayAssets ocean mechanisms',p=>/\/(ocean_|Ocean)/.test(p));
for(const name of ['channel_ready','channel_dry','channel_wet','spring_ground','tree_ground','spring','tree','rock'])
 protect('assets/bundles/theme-fruit/brook/'+name+'.webp','GameplayAssets.battleSkin irrigation frames');
for(const name of ['BrookWaterFlow','BrookWaterCurve','BrookWaterFork','BrookWaterTee','BrookWaterCross'])
 protect('assets/bundles/theme-fruit/brook/'+name+'.mtl','GameplayAssets.battleSkin irrigation materials');
for(const name of ['BrookSpring','BrookTree','BrookRock','BrookWaterFront','BrookGoalGuide'])
 protect('assets/bundles/theme-fruit/brook/'+name+'.prefab','GameplayAssets.battleSkin irrigation prefabs');
protect('assets/bundles/gameplay-ui/configs/advertising.json','PlatformAds rewarded video configuration');
for(const dir of ['global/','battle/','fonts/'])group('assets/bundles/gameplay-ui/'+dir,'GameplayAssets dynamic common art',p=>!editorOnly.has(p));
for(const dir of ['profile/','win/'])group('assets/bundles/dialog-ui/'+dir,'Documentation for production fonts',p=>p.endsWith('.txt'));
group('assets/bundles/gameplay-effects/','GameplayAssets.loadCommon effects / clips / audio');
group('assets/bundles/dialog-ui/dialogs/','GameplayAssets.dialogTemplate',p=>p.endsWith('.prefab'));
protect('assets/bundles/map-features/prefabs/OrchardPanel.prefab','MapFeaturesController.featurePrefab');
for(const name of ['AvatarFrame','RegionalArrival','StaminaOfferControls'])protect('assets/bundles/growth-ui/prefabs/'+name+'.prefab','Gameplay and hub dynamic prefabs');
const retiredGrowthArt=new Set(require('./config/retired-growth-art.json').map(id=>'assets/bundles/growth-ui/art/'+id+'.webp'));
group('assets/bundles/growth-ui/art/','GrowthResourcePlan / dynamic reward art',p=>!editorOnly.has(p)&&!retiredGrowthArt.has(p));
group('assets/bundles/growth-portraits/art/','GrowthCatalog collectible portraits');
group('assets/bundles/map-marker-fx/avatars/','FeatureAssets.avatarSprite catalog portraits');
for(const n of ['GardenStartFruit','GardenStartForest','GardenStartOcean','GardenFrontier'])protect('assets/bundles/garden-map-ui/layouts/'+n+'.prefab','GardenMapController / GardenMapThemeView dynamic prefab');
group('assets/bundles/garden-map-art/layouts/','GardenMapThemeView LoopA',p=>/\/LoopA\.prefab$/.test(p));
protect('assets/resources/audio/music/bgm.mp3','AdventureMusic resources.load');
function closure(roots){const result=new Set(),todo=[...roots];while(todo.length){const p=todo.pop();if(result.has(p)||!present.has(p))continue;result.add(p);for(const n of edges.get(p)||[])todo.push(n);}return result;}
const main=closure([...scenes,...dynamic.keys()]),legacy=closure(['login','fight','pve'].map(n=>'assets/scenes/'+n+'.scene'));
function summarize(list){return{files:list.length,bytes:list.reduce((n,p)=>n+size(p),0)};}
const bundles={};for(const p of actual.filter(p=>p.startsWith('assets/bundles/'))){const n=p.split('/')[2];(bundles[n]||=[]).push(p);}
const bundleSummary=Object.entries(bundles).map(([bundle,list])=>({bundle,...summarize(list),protected:summarize(list.filter(p=>main.has(p))),outside:summarize(list.filter(p=>!main.has(p)))})).sort((a,b)=>b.bytes-a.bytes);
const backgroundRows=actual.filter(p=>/^assets\/bundles\/garden-map-art\/backgrounds/.test(p)&&/\.(png|webp|jpe?g)$/.test(p)).map(p=>({path:p,bytes:size(p),protected:main.has(p),referencedBy:[...(inbound.get(p)||[])].sort()}));
const coldCode=actual.filter(p=>p.endsWith('.ts')&&!main.has(p)).map(p=>({path:p,legacySceneClosure:legacy.has(p),referencedBy:[...(inbound.get(p)||[])].sort()}));
const folderSummary=['assets','docs/game-renewal/designs','docs/game-renewal/implementation','docs/game-renewal/previews','theme-sources','game-themes'].map(p=>({path:p,...summarize(walk(p).filter(p=>!p.endsWith('.DS_Store')))}));
const runtimeAssetCandidates=actual.filter(p=>!main.has(p)&&!editorOnly.has(p)&&!p.endsWith('.ts')).map(p=>({path:p,bytes:size(p),referencedBy:[...(inbound.get(p)||[])].sort()}));
const rows=actual.map(p=>({path:p,bytes:size(p),protected:main.has(p),excludedFromBuild:editorOnly.has(p),dynamicReason:dynamic.get(p)||null,referencedBy:[...(inbound.get(p)||[])].sort()}));
for(const p of files.filter(p=>p.endsWith('.meta'))){const owner=p.slice(0,-5);if(!fs.existsSync(path.join(root,owner)))missing.push({source:p,uuid:'orphan metadata owner: '+owner});}
const report={baseline:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),readOnly:true,method:'Cocos UUID + compressed script class IDs + relative TS imports; explicit conservative dynamic-load roots; outside closure is a review candidate, not a deletion verdict. Engine UUIDs are classified separately when local engine metadata is available.',scenes,dynamicRoots:[...dynamic].map(([path,reason])=>({path,reason})),summary:{assets:summarize(actual),protected:summarize(actual.filter(p=>main.has(p))),outside:summarize(actual.filter(p=>!main.has(p))),scripts:actual.filter(p=>p.endsWith('.ts')).length,outsideScripts:coldCode.length},folderSummary,bundles:bundleSummary,backgrounds:backgroundRows,coldCode,runtimeAssetCandidates,rows,builtinReferences:missing.filter(v=>builtin.has(v.uuid.split('@')[0])),unresolvedReferences:missing.filter(v=>!builtin.has(v.uuid.split('@')[0]))};
report.unresolvedClasses=missingClasses;
report.excludedFromBuild=summarize(actual.filter(p=>editorOnly.has(p)));
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const csv=v=>'"'+String(v).replaceAll('"','""')+'"';fs.writeFileSync(path.join(out,'assets.csv'),['path,bytes,protected,dynamicReason,referencedBy',...rows.map(r=>[r.path,r.bytes,r.protected,r.dynamicReason||'',r.referencedBy.join(';')].map(csv).join(','))].join('\n')+'\n');
console.log(JSON.stringify({summary:report.summary,folders:folderSummary,bundles:bundleSummary.map(b=>({bundle:b.bundle,bytes:b.bytes,protectedBytes:b.protected.bytes,outsideBytes:b.outside.bytes})),backgrounds:{total:backgroundRows.length,protected:backgroundRows.filter(r=>r.protected).length,zeroSerializedReferences:backgroundRows.filter(r=>!r.referencedBy.length).length},coldCode:coldCode.map(r=>r.path),report:path.relative(root,path.join(out,'report.json'))},null,2));
