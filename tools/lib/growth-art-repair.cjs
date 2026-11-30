/** Import complete approved art and trim transparent export padding. */
const {fs,path,root,imageMeta}=require('./map-feature-authoring.cjs');
const {execFileSync}=require('node:child_process'),crypto=require('node:crypto');
const handoff='docs/game-renewal/designs/growth-art-v2/handoff-v1';
function bounds(file,scratch){
 execFileSync('cwebp',['-quiet','-lossless','-m','0',file,'-o',scratch]);
 const pam=execFileSync('dwebp',['-quiet',scratch,'-pam','-o','-'],{maxBuffer:40*1024*1024}),end=pam.indexOf('ENDHDR\n')+7,head=pam.subarray(0,end).toString(),w=+head.match(/WIDTH (\d+)/)[1],h=+head.match(/HEIGHT (\d+)/)[1],depth=+head.match(/DEPTH (\d+)/)[1];
 if(depth!==4)return [0,0,w,h];
 const visited=new Uint8Array(w*h),queue=new Int32Array(w*h);let best={count:0,rect:[0,0,w-1,h-1]};
 for(let i=0;i<w*h;i++){
  if(visited[i]||pam[end+i*4+3]<24)continue;
  let first=0,last=1,minX=w,minY=h,maxX=0,maxY=0;queue[0]=i;visited[i]=1;
  while(first<last){const n=queue[first++],x=n%w,y=Math.floor(n/w);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(const j of [x?n-1:-1,x<w-1?n+1:-1,y?n-w:-1,y<h-1?n+w:-1])if(j>=0&&!visited[j]&&pam[end+j*4+3]>=24){visited[j]=1;queue[last++]=j;}
  }
  if(last>best.count)best={count:last,rect:[Math.max(0,minX-2),Math.max(0,minY-2),Math.min(w-1,maxX+2),Math.min(h-1,maxY+2)]};
 }
 const [x,y,x2,y2]=best.rect;return [x,y,x2-x+1,y2-y+1];
}
function refreshMeta(target,w,h){
 imageMeta(target,w,h);const file=path.join(root,target+'.meta'),m=JSON.parse(fs.readFileSync(file)),s=m.subMetas.f9941.userData;
 Object.assign(s,{trimX:0,trimY:0,width:w,height:h,rawWidth:w,rawHeight:h,offsetX:0,offsetY:0});
 if(target.endsWith('/BG-01.webp'))Object.assign(s,{borderLeft:0,borderRight:0,borderTop:Math.round(450*w/1003),borderBottom:Math.round(150*w/1003)});
 s.vertices={rawPosition:[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],indexes:[0,1,2,2,1,3],uv:[0,h,w,h,0,0,w,0],nuv:[0,0,1,0,0,1,1,1],minPos:[-w/2,-h/2,0],maxPos:[w/2,h/2,0]};
 fs.writeFileSync(file,JSON.stringify(m,null,2)+'\n');
}
function repairGrowthArt(records){
 const inventory=JSON.parse(fs.readFileSync(path.join(root,handoff,'exports.json'))),scratch=path.join(root,'temp/growth-art-trim.webp');fs.mkdirSync(path.dirname(scratch),{recursive:true});
 function add(id,source,crop,maxWidth=720){
  const full=path.join(root,source),rect=crop||bounds(full,scratch),w=Math.min(maxWidth,rect[2]),h=Math.round(rect[3]*w/rect[2]),target='assets/bundles/growth-ui/art/'+id+'.webp',dest=path.join(root,target);
  execFileSync('cwebp',['-quiet','-q','91','-alpha_q','100','-exact','-m','6','-crop',...rect.map(String),'-resize',String(w),String(h),full,'-o',dest]);refreshMeta(target,w,h);
  const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  const row={id,bundle:'growth-ui',path:'art/'+id,source,target,width:w,height:h,codec:'webp91-alpha100-complete-art',crop:rect,beforeBytes:fs.statSync(full).size,afterBytes:fs.statSync(dest).size,sourceSha256:hash(full),outputSha256:hash(dest)},index=records.findIndex(r=>r.id===id);if(index>=0)records[index]=row;else records.push(row);
 }
 for(const id of ['BG-01','UI-01','UI-02','UI-03','UI-04','UI-05','UI-06','UI-07','UI-08','UI-09','UI-10','UI-11','UI-12','UI-R01','UI-R02','UI-R03','UI-R04','CU-01','CU-02','CU-04','BD-01','BD-02','BD-03','MT-01','MT-02','MT-03','MT-04','MT-05','MT-06','MT-07','MT-08','MT-09','BT-01','BT-02','BT-03','FU-01','FU-02','FU-05','FU-06','CP-03','CP-06','IC-02','IC-03','IC-04','IC-05','IC-06','IC-07','IC-08']){
  const a=inventory.assets.find(a=>a.id===id),icon=/^(MT|BD|BT|IC)-/.test(id)&&id!=='IC-08';if(a)add(id,path.join(handoff,a.primary),undefined,id==='BG-01'?800:id==='UI-10'?192:id==='UI-11'?96:icon?256:id==='CU-01'?128:id==='CU-02'||id==='CU-04'?192:720);
 }
 const calendar=inventory.assets.find(a=>a.id==='CP-01'),journal=inventory.assets.find(a=>a.id==='CP-05');
 add('CP-01',path.join(handoff,calendar.primary),[0,132,526,265]);
 add('CP-05',path.join(handoff,journal.primary),[224,0,317,422]);
 add('MD-03-rail','docs/game-renewal/designs/navigation-art-v1/assets/MD-03.webp',[0,190,600,68]);
 add('UI-07-portrait','docs/game-renewal/designs/growth-art-v2/repair-v1/sources/UI-07-portrait.png',undefined,720);
 add('IC-07-green','docs/game-renewal/designs/growth-art-v2/repair-v1/sources/IC-07-green.png',undefined,256);
 add('MD-02','docs/game-renewal/designs/navigation-art-v1/assets/MD-02.webp',undefined,256);
 for(const id of ['NAV-supply','NAV-workshop'])add(id,'docs/game-renewal/designs/growth-art-v2/repair-v1/sources/'+id+'.png',undefined,192);
 fs.rmSync(scratch,{force:true});
}
/** Superseded textures stay in the design handoff; do not ship unused copies. */
function pruneUnusedGrowthArt(records){
 const ids=new Set(['bg-head','bg-wall','bg-foot','PN-01','PN-02','PN-03','PN-04','PN-05','MD-03','MD-10','MD-11','UI-06','IC-02','TX-01','TX-02']);
 if(fs.existsSync(path.join(root,'assets/bundles/growth-ui/shop-layout-v2.json')))for(const id of ['FU-01','CU-03','NV-01'])ids.add(id);
 const prefabDirectory=path.join(root,'assets/bundles/growth-ui/prefabs');
 const serialized=fs.readdirSync(prefabDirectory).filter(f=>f.endsWith('.prefab')).map(f=>fs.readFileSync(path.join(prefabDirectory,f),'utf8')).join('\n');
 const removed=[];
 for(let i=records.length-1;i>=0;i--){const r=records[i];if(!ids.has(r.id))continue;const file=path.join(root,r.target),metadata=JSON.parse(fs.readFileSync(file+'.meta'));
  if(serialized.includes(metadata.uuid))throw Error('Cannot remove referenced growth artwork: '+r.id);
  removed.push({...r,reason:'Replaced complete artwork; original files remain in the design handoff.'});fs.rmSync(file);fs.rmSync(file+'.meta');records.splice(i,1);
 }
 return removed;
}
module.exports={repairGrowthArt,pruneUnusedGrowthArt,refreshMeta};
