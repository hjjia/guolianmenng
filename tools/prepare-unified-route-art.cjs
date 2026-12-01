#!/usr/bin/env node
/** Derive route textures from reviewed masters; keep native UUIDs and authored road geometry. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const base='art-handoff/unified-ui-implementation-2026-11-30',manifest=base+'/route-art-manifest.json';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const families={orchard:{image:'exec-b1cabaf3-9509-45a7-9b14-80498e7f00cb.png',keys:['fruit_dew','fruit_brook','fruit_golden']},forest:{image:'exec-d6581955-b0b8-49a1-b364-452e1d2412c3.png',keys:['forest_pine','forest_treehouse','forest_moon']},ocean:{image:'exec-0c80557d-208e-4abd-8711-d9de067c8aa8.png',keys:['ocean_pearl','ocean_coral','ocean_abyss']}};
(async()=>{
 if(fs.existsSync(manifest))throw Error('路线美术已导出，请保留当前资源和 UUID。');
 const rows=[];
 for(const[family,{image,keys}]of Object.entries(families)){
  const master=base+'/masters/'+family+'-route.png';fs.copyFileSync('/Users/jia/.codex/generated_images/01a22d01-2590-7081-af6d-321e648f9b2a/'+image,master);
  for(const key of keys){
   const file='assets/bundles/garden-map-art/backgrounds-v3/'+key+'/a-loop.webp';
   for(const src of [file,file+'.meta']){const backup=base+'/before/'+src;if(!fs.existsSync(backup)){fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(src,backup);}}
   const old=await sharp(file).metadata(),bytes=await sharp(master).resize(old.width,old.height).webp({quality:87,effort:6}).toBuffer();fs.writeFileSync(file,bytes);
   rows.push({family,key,master,file,width:old.width,height:old.height,bytes:bytes.length,sha256:sha(bytes),quality:87,uuidPreserved:true});
  }
 }
 fs.writeFileSync(manifest,JSON.stringify({generator:'built-in image_gen',references:['30-infinite-level-map-master','31-landmarks-style-family'],images:rows},null,2)+'\n');console.log(JSON.stringify({textures:rows.length,bytes:rows.reduce((n,r)=>n+r.bytes,0)}));
})().catch(e=>{console.error(e);process.exitCode=1;});
