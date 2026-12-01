#!/usr/bin/env node
/** Independent masters and lossless-alpha runtime derivatives; append only. */
const fs=require('node:fs'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const {clean}=require('./lib/generated-sprite-alpha.cjs');
const {directory,imageMeta}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/shop-detail-review-2026-12-01',out='assets/bundles/growth-ui/shop-detail-review';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 directory(out);fs.mkdirSync(base+'/masters',{recursive:true});
 const manifest=base+'/art-manifest.json',images=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest)).images:[];
 for(const request of JSON.parse(fs.readFileSync(base+'/requests.json'))){
  if(!request.path)continue;
  const file=(['hint-v3','hammer-v3','shuffle-v3','supply-v3'].includes(request.key)?'assets/bundles/growth-ui/unified/shop-':out+'/')+request.key+'.webp',existing=images.find(r=>r.file===file);
  if(existing){if(sha(fs.readFileSync(file))!==existing.sha256)throw Error('Preserve edited '+file);continue;}
  if(fs.existsSync(file))throw Error('Refusing overwrite '+file);
  const master=base+'/masters/'+request.key+'.png';fs.copyFileSync(request.path,master);
  const original=fs.readFileSync(master),pixels=await clean(sharp(original)),sized=await sharp(pixels).resize({width:request.width,withoutEnlargement:true}).png().toBuffer(),info=await sharp(sized).metadata();
  const bytes=await sharp(sized).webp({quality:92,alphaQuality:100,effort:6}).toBuffer();fs.writeFileSync(file,bytes);imageMeta(file,info.width,info.height);
  const metadata=JSON.parse(fs.readFileSync(file+'.meta')),u=metadata.subMetas.f9941.userData;
  if(request.key==='cabinet-plain-v3')Object.assign(u,{borderLeft:100,borderRight:100,borderTop:85,borderBottom:85});
  if(request.key==='price-pill-v3')Object.assign(u,{borderLeft:60,borderRight:60,borderTop:18,borderBottom:18});
  if(request.key==='dialog-paper-v3')Object.assign(u,{borderLeft:110,borderRight:110,borderTop:110,borderBottom:110});
  if(request.key==='dialog-secondary-v3')Object.assign(u,{borderLeft:65,borderRight:65,borderTop:22,borderBottom:22});
  fs.writeFileSync(file+'.meta',JSON.stringify(metadata,null,2)+'\n');
  images.push({key:request.key,file,master,width:info.width,height:info.height,bytes:bytes.length,sha256:sha(bytes),masterBytes:original.length,masterSha256:sha(original),encoding:'WebP',quality:92,alphaQuality:100,uniformScale:true});
 }
 fs.writeFileSync(manifest,JSON.stringify({generator:'built-in image_gen',references:['28-main-pages-restored.png','16-common-dialogs.png'],prompts:'requests.json',images},null,2)+'\n');
 console.log(JSON.stringify({images:images.length,runtimeBytes:images.reduce((n,r)=>n+r.bytes,0)}));
})().catch(e=>{console.error(e);process.exitCode=1;});
