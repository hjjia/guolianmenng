#!/usr/bin/env node
/** Compress approved-source cuts without changing their palette or silhouette. */
const fs=require('node:fs'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const{imageMeta,directory}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/original-ui-slices-2026-12-01';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const refresh=process.argv.includes('--refresh'),manifestFile=base+'/art-manifest.json',previous=fs.existsSync(manifestFile)?JSON.parse(fs.readFileSync(manifestFile)):null;
 if(previous&&!refresh)throw Error('Source slices already exported. Preserve native edits.');
 const rows=JSON.parse(fs.readFileSync(base+'/cut-map.json')).images,images=[];
 directory('assets/bundles/growth-ui/source-slices');directory('assets/bundles/atlas-map-ui/source-slices');
 for(const row of rows){
  const file=base+'/cuts/'+row.key+'.png',original=fs.readFileSync(file),isMap=['source-scene','source-ocean','source-forest','source-ocean-locked','source-forest-locked'].includes(row.key),folder='assets/bundles/'+(isMap?'atlas-map-ui':'growth-ui')+'/source-slices';
  const width=row.key==='source-scene'?720:row.key==='source-bottom-atmosphere'?720:row.width;
  const bytes=await sharp(original).resize({width,withoutEnlargement:true}).webp({quality:94,alphaQuality:100,effort:6}).toBuffer(),info=await sharp(bytes).metadata(),out=folder+'/'+row.key+'.webp';
  if(fs.existsSync(out)){
   const expected=previous?.images.find(r=>r.file===out);if(!refresh||!expected||sha(fs.readFileSync(out))!==expected.sha256)throw Error('Refusing overwrite of externally edited slice '+out);
   const archive=base+'/first-export/'+row.key+'.webp';fs.mkdirSync(base+'/first-export',{recursive:true});for(const suffix of['','.meta'])if(!fs.existsSync(archive+suffix))fs.copyFileSync(out+suffix,archive+suffix);
  }
  fs.writeFileSync(out,bytes);imageMeta(out,info.width,info.height);
  const m=JSON.parse(fs.readFileSync(out+'.meta')),u=m.subMetas.f9941.userData;
  Object.assign(u,{width:info.width,height:info.height,rawWidth:info.width,rawHeight:info.height,trimX:0,trimY:0,offsetX:0,offsetY:0});
  const w=info.width,h=info.height;u.vertices={rawPosition:[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],indexes:[0,1,2,2,1,3],uv:[0,h,w,h,0,0,w,0],nuv:[0,0,1,0,0,1,1,1],minPos:[-w/2,-h/2,0],maxPos:[w/2,h/2,0]};
  if(row.key==='source-navigation')Object.assign(u,{borderTop:90,borderBottom:0,borderLeft:0,borderRight:0});
  else if(row.key==='source-resource-pill'||row.key==='source-lock-pill')Object.assign(u,{borderTop:4,borderBottom:4,borderLeft:Math.floor(info.height/2),borderRight:Math.floor(info.height/2)});
  else if(row.key==='source-title')Object.assign(u,{borderTop:12,borderBottom:12,borderLeft:62,borderRight:65});
  else if(row.key==='source-action-card')Object.assign(u,{borderTop:20,borderBottom:20,borderLeft:92,borderRight:83});
  else if(row.key==='source-primary')Object.assign(u,{borderTop:8,borderBottom:8,borderLeft:44,borderRight:44});
  fs.writeFileSync(out+'.meta',JSON.stringify(m,null,2)+'\n');
  images.push({...row,master:file,masterBytes:original.length,masterSha256:sha(original),file:out,width:info.width,height:info.height,bytes:bytes.length,sha256:sha(bytes),encoding:'WebP',quality:94,alphaQuality:100});
 }
 fs.writeFileSync(base+'/art-manifest.json',JSON.stringify({method:'deterministic original-source slicing; no regenerated art',source:'masters/26-source.png',stateSource:'masters/27-source.png',images},null,2)+'\n');
 console.log(JSON.stringify({images:images.length,masterBytes:images.reduce((n,r)=>n+r.masterBytes,0),runtimeBytes:images.reduce((n,r)=>n+r.bytes,0)}));
})().catch(e=>{console.error(e);process.exitCode=1;});
