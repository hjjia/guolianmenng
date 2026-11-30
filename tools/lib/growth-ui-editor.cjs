/** Offline Cocos asset authoring only. This module is never bundled into the game. */
const {UI,ref,asset,script,frame,metaUuid,color,vec}=require('./cocos-ui-authoring.cjs');
const {fs,path,root,meta,directory}=require('./map-feature-authoring.cjs');
const folder='assets/bundles/growth-ui';
const catalog=JSON.parse(fs.readFileSync(path.join(root,folder,'catalog.json'))).assets;
const art=id=>{const row=catalog.find(r=>r.id===id);if(!row)throw Error(id);return 'assets/bundles/'+row.bundle+'/'+row.path+'.webp';};
const size=id=>catalog.find(r=>r.id===id);
class EditorUI {
 constructor(name,w=344,h=100){this.u=new UI(name,w,h);this.root=this.u.root;this.nested=[];this.u.anchor(this.root,0,1);}
 node(name,parent,x,y,w,h){const n=this.u.node(name,parent,w,h,x,-y);this.u.anchor(n,0,1);return n;}
 box(n){return this.u.d[n]._components.map(r=>this.u.d[r.__id__]).find(c=>c.__type__==='cc.UITransform');}
 widget(n,flags,extra={}){this.u.widget(n,flags,extra);}
 image(name,parent,id,x,y,w,h,mode='contain'){
  if(mode==='vertical'){const n=this.node(name,parent,x,y,w,h),s=size(id),k=w/s.width,a=this.u.image('Artwork',n,art(id),s.width,h/k,w/2,-h/2,'#FFFFFF',true);this.u.d[a.n]._lscale=vec(k,k,1);this.widget(a.n,18);this.u.comp(n,script('GrowthImageSlot'),{artwork:ref(a.c),vertical:true,sliced:false,tiled:false});return n;}
  if(mode==='contain'||mode==='sliced'||mode==='tiled'){
   const n=this.node(name,parent,x,y,w,h),s=size(id),z=mode==='sliced'?h/s.height:Math.min(w/s.width,h/s.height),a=this.u.image('Artwork',n,art(id),mode==='sliced'?w/z:s.width*z,mode==='sliced'?s.height:s.height*z,w/2,-h/2,'#FFFFFF',mode==='sliced');
   if(mode==='sliced')this.u.d[a.n]._lscale=vec(z,z,1);
   if(mode==='tiled'){const k=w/s.width;this.u.d[a.c]._type=2;this.box(a.n)._contentSize={__type__:'cc.Size',width:s.width,height:h/k};this.u.d[a.n]._lscale=vec(k,k,1);}
   this.widget(a.n,18);this.u.comp(n,script('GrowthImageSlot'),{artwork:ref(a.c),sliced:mode==='sliced',tiled:mode==='tiled'});return n;
  }
  const a=this.u.image(name,parent,art(id),w,h,x,-y,'#FFFFFF',mode==='sliced');this.u.anchor(a.n,0,1);
  if(mode==='tiled')this.u.d[a.c]._type=2;return a.n;
 }
 text(name,parent,value,x,y,w,h,size=17,ink=false,wrap=false){const a=this.u.label(name,parent,String(value),w,h,x,-y,size,ink?'#4C2D13':'#FFF0C8');this.u.anchor(a.n,0,1);this.u.d[a.c]._lineHeight=size*1.2;this.u.d[a.c]._enableWrapText=wrap;return a.n;}
 button(name,parent,caption,x,y,w,h,cream=false,size=20){const n=this.node(name,parent,x,y,w,h);const face=this.image('Face',n,cream?'UI-R02':'UI-R01',0,0,w,h,'sliced');this.widget(face,45);const label=this.text('Caption',n,caption,4,0,w-8,h,size,cream);this.widget(label,45,{_left:4,_right:4});this.u.button(n);this.u.comp(n,script('GrowthButtonState'),{grayscaleWhenDisabled:true});return n;}
 hit(name,parent,x,y,w,h){const n=this.node(name,parent,x,y,w,h);const b=this.u.button(n);this.u.d[b]._transition=0;return n;}
 priceButton(name,parent,caption,x,y,w,h,size=20){const n=this.button(name,parent,caption,x,y,w,h,false,size);this.image('CurrencyIcon',n,'CU-01',10,(h-19)/2,19,19);const label=this.u.d[n]._children.map(r=>r.__id__).find(i=>this.u.d[i]._name==='Caption');const widget=this.u.d[label]._components.map(r=>this.u.d[r.__id__]).find(c=>c.__type__==='cc.Widget');widget._left=29;widget._right=9;return n;}
 roundButton(name,parent,caption,x,y,w=31){const n=this.node(name,parent,x,y,w,w);this.image('Face',n,'UI-10',0,0,w,w);this.text('Caption',n,caption,0,0,w,w,23,true);this.u.button(n);this.u.comp(n,script('GrowthButtonState'),{grayscaleWhenDisabled:true});return n;}
 progress(name,parent,x,y,w,h=14){const n=this.node(name,parent,x,y,w,h);this.image('Track',n,'UI-R03',0,0,w,h,'fill');const s=this.image('Fill',n,'UI-R04',3,3,w-6,h-6,'fill');const c=this.u.d[s]._components.map(r=>this.u.d[r.__id__]).find(c=>c.__type__==='cc.Sprite');c._type=3;c._fillType=0;c._fillRange=.5;return n;}
 choice(n,nav=false){const face=this.u.d[n]._children.map(r=>r.__id__).find(i=>this.u.d[i]._name===(nav?'Base':'Face')),label=this.u.d[n]._children.map(r=>r.__id__).find(i=>this.u.d[i]._name==='Caption'),comp=(id,type)=>this.u.d[id]._components.find(r=>this.u.d[r.__id__].__type__===type);this.u.comp(n,script('GrowthSelectionStyle'),{faceSlot:comp(face,script('GrowthImageSlot'))||null,faceSprite:comp(face,'cc.Sprite')||null,caption:comp(label,'cc.Label'),selectedFace:frame(art(nav?'UI-02':'UI-R01')),normalFace:frame(art(nav?'UI-03':'UI-R02')),selectedInk:color(nav?'#6C451F':'#FFF0C8'),normalInk:color(nav?'#FFF0C8':'#6C451F')});}
 layout(n,type=2,gap=0,options={}){return this.u.comp(n,'cc.Layout',{_layoutType:type,_resizeMode:1,_cellSize:{__type__:'cc.Size',width:100,height:100},_startAxis:0,_paddingLeft:0,_paddingRight:0,_paddingTop:0,_paddingBottom:0,_spacingX:gap,_spacingY:gap,_verticalDirection:1,_horizontalDirection:0,_constraint:0,_constraintNum:2,_affectedByScale:false,_isAlign:false,_layoutSize:{__type__:'cc.Size',width:this.box(n)._contentSize.width,height:this.box(n)._contentSize.height},...options});}
 list(name,parent,key,width,min=0,columns=0,gap=0){const n=this.node(name,parent,0,0,width,1);this.layout(n,columns?3:2,gap,columns?{_constraint:2,_constraintNum:columns}:{});this.u.comp(n,script('GrowthList'),{itemTemplate:asset(metaUuid(folder+'/prefabs/'+key+'.prefab'),'cc.Prefab'),minimumItems:min});return n;}
 preview(parent,key,count=1){const file=folder+'/prefabs/'+key+'.prefab',data=JSON.parse(fs.readFileSync(path.join(root,file))),fileId=data[data[1]._prefab.__id__].fileId;
  for(let i=0;i<count;i++){const n=this.u.d.length,info=n+1,instance=n+2;this.u.d.push({__type__:'cc.Node',_objFlags:0,__editorExtras__:{},_parent:ref(parent),_prefab:ref(info)},{__type__:'cc.PrefabInfo',root:ref(n),asset:asset(metaUuid(file),'cc.Prefab'),fileId,instance:ref(instance),targetOverrides:null,nestedPrefabInstanceRoots:null},{__type__:'cc.PrefabInstance',fileId:require('crypto').createHash('sha256').update(this.u.name+':'+key+':'+n).digest('hex').slice(0,22),prefabRootNode:ref(this.root),mountedChildren:[],mountedComponents:[],propertyOverrides:[],removedComponents:[]});this.u.d[parent]._children.push(ref(n));this.nested.push(ref(n));}
 }
 inline(parent,key,name){const data=JSON.parse(fs.readFileSync(path.join(root,folder,'prefabs/'+key+'.prefab'))),copy=JSON.parse(JSON.stringify(data));
  for(const o of copy){if(o.__type__==='cc.Node')o._prefab=null;if(o.node)o.__prefab=null;}
  const used=new Set();function visit(v){if(Array.isArray(v))return v.forEach(visit);if(!v||typeof v!=='object')return;if('__id__'in v){if(!used.has(v.__id__)){used.add(v.__id__);visit(copy[v.__id__]);}}else Object.values(v).forEach(visit);}visit(ref(1));
  const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((v,i)=>[v,this.u.d.length+i]));const rewrite=v=>Array.isArray(v)?v.map(rewrite):v&&typeof v==='object'?'__id__'in v?ref(map.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rewrite(x)])):v;
  const target=map.get(1);for(const i of ids)this.u.d.push(rewrite(copy[i]));this.u.d[target]._parent=ref(parent);this.u.d[target]._name=name;this.u.d[target]._lpos=vec();this.u.d[parent]._children.push(ref(target));return target;
 }
 paper(name,parent,x,y,w,h){const n=this.node(name,parent,x,y,w,h),short=h<w*.4;const art=this.image('WholePaper',n,short?'UI-R02':h>w*1.05?'UI-07-portrait':'UI-07',0,0,w,h,short?'sliced':'fill');this.widget(art,45);return n;
 }
 cabinet(name,parent,w,h,board=false){const n=this.node(name,parent,0,0,w,h),ids=board?['MD-03-rail','MD-04','MD-05']:['MD-07','MD-08','MD-09'],top=size(ids[0]).height*w/size(ids[0]).width,bottom=size(ids[2]).height*w/size(ids[2]).width;
  const body=this.image('FrameBody',n,ids[1],0,top-.5,w,h-top-bottom+1,'fill');this.widget(body,45,{_top:top-.5,_bottom:bottom-.5});
  const a=this.image('FrameTop',n,ids[0],0,0,w,top,'fill');this.widget(a,41);const b=this.image('FrameBottom',n,ids[2],0,h-bottom,w,bottom,'fill');this.widget(b,44);return n;
 }
 fit(n,content,top,bottom,min=0){this.u.comp(n,script('GrowthFrameFit'),{content:ref(content),paddingTop:top,paddingBottom:bottom,minimumHeight:min});}
 scroll(name,parent,x,y,w,h,contentH){const n=this.node(name,parent,x,y,w,h);this.u.comp(n,'cc.Mask',{_type:0,_segments:64,_inverted:false});const content=this.node('Content',n,0,0,w,contentH);this.u.comp(n,'cc.ScrollView',{_content:ref(content),horizontal:false,vertical:true,inertia:true,brake:.8,elastic:true,bounceDuration:.23,cancelInnerEvents:true,scrollEvents:[],_horizontalScrollBar:null,_verticalScrollBar:null});return {node:n,content};}
 animation(n,key,playOnLoad=false,keys){const files=keys||[key];this.u.comp(n,'cc.Animation',{playOnLoad,_clips:files.map(s=>asset(metaUuid(folder+'/animations/'+s+'.anim'),'cc.AnimationClip')),_defaultClip:asset(metaUuid(folder+'/animations/'+key+'.anim'),'cc.AnimationClip')});}
 save(name){const file=folder+'/prefabs/'+(name||this.u.name)+'.prefab',data=this.u.finish();if(this.nested.length)data[data[this.root]._prefab.__id__].nestedPrefabInstanceRoots=this.nested;fs.writeFileSync(path.join(root,file),JSON.stringify(data,null,2)+'\n');meta(file,'prefab');return file;}
}
function animation(name,duration,tracks,loop=false){const data=[{__type__:'cc.AnimationClip',_name:name,_objFlags:0,_native:'',sample:30,speed:1,wrapMode:loop?2:1,enableTrsBlending:false,_duration:duration,_hash:0,_tracks:[],_exoticAnimation:null,_events:[]}];const add=o=>data.push(o)-1;
 for(const t of tracks){const channels=[];for(const values of t.values){const curve=add({__type__:'cc.RealCurve',_times:t.times,_values:values.map((value,i)=>({__type__:'cc.RealKeyframeValue',interpolationMode:0,tangentWeightMode:0,value,rightTangent:0,rightTangentWeight:0,leftTangent:0,leftTangentWeight:0,easingMethod:t.ease?.[i]||0})),preExtrapolation:1,postExtrapolation:1});channels.push(ref(add({__type__:'cc.animation.Channel',_curve:ref(curve)})));}
  const paths=[];if(t.path)paths.push(ref(add({__type__:'cc.animation.HierarchyPath',path:t.path})));if(t.component)paths.push(ref(add({__type__:'cc.animation.ComponentPath',component:t.component})));paths.push(t.property);
  const trackPath=add({__type__:'cc.animation.TrackPath',_paths:paths});const value={__type__:t.values.length===1?'cc.animation.RealTrack':'cc.animation.VectorTrack',_binding:{__type__:'cc.animation.TrackBinding',path:ref(trackPath)}};if(t.values.length>1){value._channels=channels;value._nComponents=t.values.length;}else value._channel=channels[0];data[0]._tracks.push(ref(add(value)));
 }
 const file=folder+'/animations/'+name+'.anim';fs.writeFileSync(path.join(root,file),JSON.stringify(data,null,2)+'\n');meta(file,'animation-clip',{ver:'2.0.3',userData:{name}});
}
module.exports={EditorUI,animation,art,folder,ref,asset,script,frame,metaUuid,color,vec,fs,path,root,meta,directory};
