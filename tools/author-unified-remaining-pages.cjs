#!/usr/bin/env node
/** Apply the approved common material to retained independent pages; no routing/economy changes. */
const fs=require('node:fs');
const {edit,save,read,write,imageFile}=require('./lib/unified-ui-authoring.cjs');
const {ref,script,frame}=require('./lib/cocos-ui-authoring.cjs');
const {reskinSurfaces}=require('./lib/unified-surface-style.cjs');
const {mountPrefab}=require('./lib/unified-prefab-composition.cjs');
const {mountUnifiedDialog}=require('./lib/unified-dialog-authoring.cjs');
const marker='art-handoff/unified-ui-implementation-2026-11-30/native-remaining-pages.json';
if(fs.existsSync(marker)||read('assets/bundles/camp-scenes/ui/CampServicesUI.prefab').some(o=>o.__type__===script('GrowthEditorView')&&o.pageHeader))throw Error('独立页面已迁移，请保留 Creator 调整。');
const migrated=[];
for(const file of fs.readdirSync('assets/bundles/camp-scenes/ui').filter(f=>f.endsWith('.prefab'))){
 const a=edit('assets/bundles/camp-scenes/ui/'+file),{d,find,component}=a;reskinSurfaces(a);
 const editor=component(1,script('GrowthEditorView')),screen=editor.screen.__id__,oldHeader=find('Header'),oldNav=find('GlobalNavigation');
 d[screen]._children=d[screen]._children.filter(r=>r.__id__!==oldHeader&&r.__id__!==oldNav);
 editor.pageHeader=ref(mountPrefab(a,screen,'UnifiedPageHeader','Header'));editor.pageNavigation=ref(mountPrefab(a,screen,'UnifiedNavigation','GlobalNavigation'));editor.showFullBackCaption=false;editor.layoutRevision=5;
 const backdrop=find('GardenBackdrop'),slot=component(backdrop,script('GrowthImageSlot'));d[slot.artwork.__id__]._spriteFrame=frame('assets/bundles/growth-ui/camp-courtyard/background.webp');Object.assign(slot,{cover:true,vertical:false,sliced:false,tiled:false});save(a);migrated.push(a.file);
}
const pages=[...fs.readdirSync('assets/bundles/camp-scenes/pages').filter(f=>f.endsWith('.prefab')).map(f=>'assets/bundles/camp-scenes/pages/'+f),...['WorkshopPage','CollectionPage','AtelierIngredientItem','CollectionPortraitItem','CommissionItem','GiftItem'].map(n=>'assets/bundles/growth-ui/prefabs/'+n+'.prefab')];
for(const file of pages){const a=edit(file);reskinSurfaces(a);save(a);migrated.push(file);}
for(const name of ['WheelActivityDialog','QuestActivityDialog','CommissionActivityDialog']){const a=edit(name);reskinSurfaces(a);mountUnifiedDialog(a,name==='WheelActivityDialog'?'幸运花轮':name==='QuestActivityDialog'?'每日任务':'采集委托');save(a);migrated.push(a.file);}
// Launch account flow keeps its original native component and authorization controls.
const launch=edit('assets/bundles/launch-ui/layouts/LaunchUI.prefab');reskinSurfaces(launch);
const start=launch.find('StartAdventure'),visual=launch.child(start,'Visual'),idle=launch.child(visual,'Idle'),face=launch.child(idle,'Face');if(face!==undefined){const sprite=launch.component(face,'cc.Sprite');if(sprite)sprite._spriteFrame=frame(imageFile('primary'));}
save(launch);migrated.push(launch.file);
write(marker,{migrated,preserved:['wheel','workshop','collection','gifts','milestones','services','quests','commissions','launch-account-controls'],newDailyEntriesOnlyOnMaps:true});console.log(JSON.stringify({retainedNativePages:migrated.length}));
