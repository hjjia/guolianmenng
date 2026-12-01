#!/usr/bin/env node
/** Retain every account action; mount the existing native body in the shared visual shell. */
const fs=require('node:fs');
const {edit,save,read,write,imageFile,ink}=require('./lib/unified-ui-authoring.cjs');
const {ref,script,frame,vec,color}=require('./lib/cocos-ui-authoring.cjs');
const {mountPrefab}=require('./lib/unified-prefab-composition.cjs');
const marker='art-handoff/unified-ui-implementation-2026-11-30/native-account.json';
if(fs.existsSync(marker)||read('assets/bundles/dialog-ui/dialogs/DialogAccount.prefab').some(o=>o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__===read('assets/bundles/growth-ui/prefabs/UnifiedDialogShell.prefab.meta').uuid))throw Error('账号界面已迁移，请保留 Creator 调整。');
const a=edit('assets/bundles/dialog-ui/dialogs/DialogAccount.prefab'),{p,d,find,component}=a,v=d.find(o=>o.__type__===script('GameAccountDialog')),panel=v.panel.__id__,content=find('AccountContent');
const source=read('assets/bundles/growth-ui/prefabs/UnifiedDialogShell.prefab'),skin=source.find(o=>o.__type__===script('DialogSkinFrame')),sourceContent=source[skin.contentRoot.__id__],fileId=source[sourceContent._prefab.__id__].fileId;
const nested=mountPrefab(a,panel,'UnifiedDialogShell','UnifiedDialogShell'),info=d[d[nested]._prefab.__id__],instance=d[info.instance.__id__];
const target=p.u.add({__type__:'cc.TargetInfo',localID:[fileId]});instance.mountedChildren=[ref(p.u.add({__type__:'cc.MountedChildrenInfo',targetInfo:ref(target),nodes:[ref(content)]}))];d[content]._parent=ref(nested);d[content]._lpos=vec();a.widget(content,18);d[panel]._children=[ref(nested)];v.shell=ref(nested);d[d[1]._prefab.__id__].nestedPrefabInstanceRoots=[ref(nested)];
for(const key of ['loginButton','authorizeButton','continueButton']){const n=d[v[key].__id__].node.__id__,f=a.child(n,'Face'),sprite=component(f,'cc.Sprite');sprite._spriteFrame=frame(imageFile(key==='continueButton'?'secondary':'primary'));sprite._type=1;d[f]._lscale=vec(1,1,1);component(f,'cc.UITransform')._contentSize={...component(n,'cc.UITransform')._contentSize};}
for(const row of d)if(row.__type__==='cc.Label')row._color=color(ink);
save(a);write(marker,{prefab:a.file,loginOrAuthorizationFlowChanged:false});console.log('Saved shared native account shell with existing bindings.');
