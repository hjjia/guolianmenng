#!/usr/bin/env node
/** Mount the retained business bodies into one inherited native shell, without retiring flows. */
const fs=require('node:fs');
const {edit,save,read,write,imageFile,ink,muted}=require('./lib/unified-ui-authoring.cjs');
const {ref,script,frame,color,vec}=require('./lib/cocos-ui-authoring.cjs');
const {mountPrefab}=require('./lib/unified-prefab-composition.cjs');
const marker='art-handoff/unified-ui-implementation-2026-11-30/native-business-dialogs.json';
if(fs.existsSync(marker)||read('assets/bundles/dialog-ui/dialogs/DialogSettings.prefab').some(o=>o.__type__===script('DialogContentView')&&o.useAuthoredStyle))throw Error('业务弹框已迁移，请保留 Creator 调整。');
const original=read('assets/bundles/dialog-ui/layouts/DialogShell.prefab').find(o=>o.__type__===script('DialogSkinFrame'));
const shell=edit('UnifiedDialogShell'),sourceFrame=shell.component(1,script('DialogSkinFrame'));
for(const key of ['skinCatalog','starFrames','emptyStarFrames'])sourceFrame[key]=original[key];save(shell);
const source=read(shell.file),fid=row=>source[(row._prefab||row.__prefab).__id__].fileId,frameData=source.find(o=>o.__type__===script('DialogSkinFrame'));
const migrated=[];
for(const file of fs.readdirSync('assets/bundles/dialog-ui/dialogs').filter(f=>f.endsWith('.prefab'))){
 const a=edit('assets/bundles/dialog-ui/dialogs/'+file),{p,d,find,component}=a,v=d.find(o=>o.__type__===script('DialogContentView'));if(!v)continue;
 const body=find('BodyContent');if(body<0)throw Error('Missing business body: '+file);
 const host=p.u.node('BusinessBody',1,600,680);p.u.widget(host,45);if(d[body]._parent)a.reparent(body,host);else {d[body]._parent=ref(host);d[host]._children.push(ref(body));}d[body]._lpos=vec();
 const nested=mountPrefab(a,1,'UnifiedDialogShell','UnifiedDialogShell'),info=d[d[nested]._prefab.__id__],instance=d[info.instance.__id__];
 const target=p.u.add({__type__:'cc.TargetInfo',localID:[fid(source[frameData.contentRoot.__id__])]});
 instance.mountedChildren=[ref(p.u.add({__type__:'cc.MountedChildrenInfo',targetInfo:ref(target),nodes:[ref(host)]}))];d[host]._parent=ref(nested);
 const backdrop=p.u.image('Backdrop',1,'assets/bundles/garden-map-ui/common/solid.png',720,1280,0,0,'#17221D');d[backdrop.c]._color=color('#17221D',175);p.u.widget(backdrop.n,45);p.u.comp(backdrop.n,'cc.BlockInputEvents');
 d[1]._children=[ref(backdrop.n),ref(nested)];d[d[1]._prefab.__id__].nestedPrefabInstanceRoots=[ref(nested)];
 v.useAuthoredStyle=true;
 const reskin=(row,key)=>{const s=d[row.__id__],n=s.node.__id__,parent=d[n]._parent.__id__,box=component(parent,'cc.UITransform')._contentSize;s._spriteFrame=frame(imageFile(key));s._type=1;s._color=color();d[n]._lscale=vec(1,1,1);d[n]._lpos=vec();Object.assign(component(n,'cc.UITransform')._contentSize,box);};
 for(const key of ['primaryButtons','secondaryButtons','valueButtons','fixedButtons','cardBackgrounds'])for(const row of v[key]||[])reskin(row,key==='primaryButtons'?'primary':key==='cardBackgrounds'?'panel':'secondary');
 for(const key of ['bodyLabels','mutedLabels','warningLabels','accentLabels','progressValueLabels','lightLabels'])for(const row of v[key]||[]){const l=d[row.__id__];l._color=color(key==='mutedLabels'?muted:key==='warningLabels'?'#B34C32':ink);a.remove(l.node.__id__,'cc.LabelShadow');a.remove(l.node.__id__,'cc.LabelOutline');}
 const sprite=(name,parent,key,w,h,x=0,y=0)=>p.u.image(name,parent,imageFile(key),w,h,x,y,'#FFFFFF',true);
 for(const row of v.previewFrames||[]){const n=row.__id__,b=component(n,'cc.UITransform')._contentSize;a.remove(n,'cc.Graphics');sprite('Paper',n,'panel',b.width,b.height);}
 for(const row of v.progressRoots||[]){const n=row.__id__,b=component(n,'cc.UITransform')._contentSize;a.remove(n,'cc.Graphics');sprite('Track',n,'secondary',b.width,b.height);const fill=sprite('Fill',n,'primary',b.width-6,b.height-6);Object.assign(d[fill.c],{_type:3,_fillType:0,_fillStart:0,_fillRange:.5});v.progressFills.push(ref(fill.c));}
 for(const[i,row]of (v.symbols||[]).entries()){
  const n=row.__id__,b=component(n,'cc.UITransform')._contentSize,kind=v.symbolKinds[i];a.remove(n,'cc.Graphics');
  if(kind==='rule'||kind==='vertical-rule'){const line=p.u.image('Rule',n,'assets/bundles/garden-map-ui/common/solid.png',kind==='rule'?b.width:1.5,kind==='rule'?1.5:b.height,0,0,'#BC9560');}
  else {const t=p.u.label('Symbol',n,kind==='retry'||kind==='reset'?'↻':kind==='swap'?'⇄':kind==='sparkle'?'✦':'›',b.width,b.height,0,0,Math.min(b.width,b.height)*.8,ink);}
 }
 for(const row of v.toggleRoots||[]){
  const n=row.__id__,b=component(n,'cc.UITransform')._contentSize;a.remove(n,'cc.Graphics');
  for(const enabled of [true,false]){const state=p.u.node(enabled?'OnState':'OffState',n,b.width,b.height);sprite('Track',state,enabled?'primary':'secondary',b.width,b.height);const k=Math.min(b.height-8,44),knob=sprite('Knob',state,'round',k,k,(enabled?1:-1)*(b.width-b.height)/2);const t=p.u.label('Value',state,enabled?'开':'关',b.width-k-8,b.height,(enabled?-1:1)*k/2,0,24,ink);}
 }
 save(a);migrated.push(file);
}
write(marker,{sharedShell:shell.file,migrated,businessFlowsRetained:true});console.log(JSON.stringify({nativeBusinessDialogs:migrated.length}));
