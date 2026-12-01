#!/usr/bin/env node
/** Export complete redrawn masters. Illustration aspect ratios are never resampled independently. */
const fs=require('node:fs'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const{clean}=require('./lib/generated-sprite-alpha.cjs');
const{directory,imageMeta}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/repainted-ui-2026-12-01',sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function profileHole(data,width,height){
 const seen=new Uint8Array(width*height);let best=null;
 for(let start=0;start<seen.length;start++){
  if(seen[start]||data[start*4+3]>15)continue;
  const queue=[start];seen[start]=1;let minX=width,minY=height,maxX=0,maxY=0,border=false;
  for(let at=0;at<queue.length;at++){const i=queue[at],x=i%width,y=Math.floor(i/width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);border||=!x||!y||x===width-1||y===height-1;
   for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,j=ny*width+nx;if(nx<0||nx>=width||ny<0||ny>=height||seen[j]||data[j*4+3]>15)continue;seen[j]=1;queue.push(j);}
  }
  if(!border&&(!best||queue.length>best.pixels))best={left:minX,top:minY,width:maxX-minX+1,height:maxY-minY+1,pixels:queue.length};
 }
 if(!best)throw Error('Profile frame must have a truly transparent central opening.');return best;
}
(async()=>{
 const manifest=base+'/art-manifest.json';if(fs.existsSync(manifest))throw Error('Repaint already exported. Preserve native edits.');
 const results=JSON.parse(fs.readFileSync(base+'/results.json')),images=[];
 fs.mkdirSync(base+'/masters',{recursive:true});
 directory('assets/bundles/growth-ui/repainted');directory('assets/bundles/atlas-map-ui/repainted');
 async function output(r,pixels,master,extra={}){
  const isMap=['painted-world-landscape','painted-forest-house','painted-shell-house'].includes(r.key),file='assets/bundles/'+(isMap?'atlas-map-ui':'growth-ui')+'/repainted/'+r.key+'.webp';
  const resized=await sharp(pixels).resize({width:r.width,withoutEnlargement:true}).png().toBuffer(),info=await sharp(resized).metadata();
  const bytes=await sharp(resized).webp({quality:r.key==='painted-world-landscape'?90:92,alphaQuality:100,effort:6}).toBuffer();
  if(fs.existsSync(file))throw Error('Refusing overwrite '+file);fs.writeFileSync(file,bytes);imageMeta(file,info.width,info.height);
  const m=JSON.parse(fs.readFileSync(file+'.meta')),u=m.subMetas.f9941.userData;
  if(['painted-resource-pill','painted-locked-pill'].includes(r.key))Object.assign(u,{borderLeft:Math.floor(info.height/2)-1,borderRight:Math.floor(info.height/2)-1,borderTop:3,borderBottom:3});
  if(r.key==='painted-navigation-paper')Object.assign(u,{borderLeft:0,borderRight:0,borderTop:Math.floor(info.height*.55),borderBottom:0});
  fs.writeFileSync(file+'.meta',JSON.stringify(m,null,2)+'\n');
  const original=fs.readFileSync(master),entry={key:r.key,file,master,width:info.width,height:info.height,bytes:bytes.length,sha256:sha(bytes),masterBytes:original.length,masterSha256:sha(original),encoding:'WebP',quality:r.key==='painted-world-landscape'?90:92,alphaQuality:100,aspectPreserved:true,...extra};
  if(r.key==='painted-profile-frame'){const raw=await sharp(resized).ensureAlpha().raw().toBuffer();entry.portraitOpening=profileHole(raw,info.width,info.height);}
  images.push(entry);return{resized,info};
 }
 for(const r of results){
  const master=base+'/masters/'+r.key+'.png';if(!fs.existsSync(master))fs.copyFileSync(r.path,master);
  const original=fs.readFileSync(master),pixels=r.transparent?await clean(sharp(original)):original;
  await output(r,pixels,master);
  if(r.key==='painted-world-landscape'){
   const meta=await sharp(original).metadata(),skyH=Math.min(meta.height,Math.floor(meta.width/4));
   const sky=await sharp(original).extract({left:0,top:0,width:meta.width,height:skyH}).flip().png().toBuffer(),skyMaster=base+'/masters/painted-sky-padding.png';fs.writeFileSync(skyMaster,sky);
   await output({key:'painted-sky-padding',width:960},sky,skyMaster,{derivedFrom:r.key,operation:'vertical mirror of the redrawn clear sky; uniform fitting'});
   const scene=await sharp(original).resize({width:720}).png().toBuffer(),s=await sharp(scene).metadata(),height=Math.min(420,s.height),blur=await sharp(scene).extract({left:0,top:s.height-height,width:720,height}).blur(14).ensureAlpha().raw().toBuffer({resolveWithObject:true});
   for(let y=0;y<height;y++)for(let x=0;x<720;x++)blur.data[(y*720+x)*4+3]=Math.round(255*Math.pow(y/Math.max(1,height-1),1.5));
   const atmosphere=await sharp(blur.data,{raw:{width:720,height,channels:4}}).png().toBuffer(),atmosphereMaster=base+'/masters/painted-bottom-atmosphere.png';fs.writeFileSync(atmosphereMaster,atmosphere);
   await output({key:'painted-bottom-atmosphere',width:720},atmosphere,atmosphereMaster,{derivedFrom:r.key,operation:'blurred lower landscape with alpha falloff'});
  }
 }
 fs.writeFileSync(manifest,JSON.stringify({generator:'built-in image_gen',reference:'26-world-compact-unified.png',prompts:['requests.json','locked-pill-request.json'],images},null,2)+'\n');console.log(JSON.stringify({images:images.length,masterBytes:images.reduce((n,r)=>n+r.masterBytes,0),runtimeBytes:images.reduce((n,r)=>n+r.bytes,0)}));
})().catch(e=>{console.error(e);process.exitCode=1;});
