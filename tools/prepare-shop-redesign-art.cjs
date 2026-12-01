#!/usr/bin/env node
/** Complete independent shop masters, uniformly resized and compressed for native prefabs. */
const fs=require('node:fs'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const {clean}=require('./lib/generated-sprite-alpha.cjs');
const {directory,imageMeta}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/shop-redesign-2026-12-01',out='assets/bundles/growth-ui/shop-redesign',sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 directory(out);fs.mkdirSync(base+'/masters',{recursive:true});
 const manifest=base+'/art-manifest.json',previous=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest)):null,images=previous?.images||[];
 for(const r of JSON.parse(fs.readFileSync(base+'/results.json'))){
  const file=out+'/'+r.key+'.webp',existing=images.find(x=>x.file===file);
  if(existing){if(sha(fs.readFileSync(file))!==existing.sha256)throw Error('Preserve edited asset '+file);continue;}
  if(fs.existsSync(file))throw Error('Refusing overwrite '+file);
  const master=base+'/masters/'+r.key+'.png';fs.copyFileSync(r.path,master);const original=fs.readFileSync(master),pixels=r.transparent?await clean(sharp(original)):original;
  const resized=await sharp(pixels).resize({width:r.width,withoutEnlargement:true}).png().toBuffer(),info=await sharp(resized).metadata();
  const bytes=await sharp(resized).webp({quality:r.transparent?92:90,alphaQuality:100,effort:6}).toBuffer();fs.writeFileSync(file,bytes);imageMeta(file,info.width,info.height);
  const meta=JSON.parse(fs.readFileSync(file+'.meta')),u=meta.subMetas.f9941.userData;
  if(r.key==='shop-cabinet-v2')Object.assign(u,{borderLeft:70,borderRight:70,borderTop:45,borderBottom:120});
  if(r.key==='shop-product-card-v2')Object.assign(u,{borderLeft:48,borderRight:48,borderTop:48,borderBottom:48});
  fs.writeFileSync(file+'.meta',JSON.stringify(meta,null,2)+'\n');
  images.push({key:r.key,file,master,width:info.width,height:info.height,bytes:bytes.length,sha256:sha(bytes),masterBytes:original.length,masterSha256:sha(original),encoding:'WebP',quality:r.transparent?92:90,alphaQuality:100,uniformScale:true});
 }
 fs.writeFileSync(manifest,JSON.stringify({method:'built-in imagegen; complete independent redrawing',reference:'28-main-pages-restored.png',prompts:['requests.json','back-arrow-request.json'],images},null,2)+'\n');console.log(JSON.stringify({images:images.length,runtimeBytes:images.reduce((n,r)=>n+r.bytes,0)}));
})().catch(e=>{console.error(e);process.exitCode=1;});
