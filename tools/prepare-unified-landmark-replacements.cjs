#!/usr/bin/env node
/** Replace retained entrance art using the reviewed high-resolution family, preserving UUIDs. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const {clean}=require('./lib/generated-sprite-alpha.cjs');
const base='art-handoff/unified-ui-implementation-2026-11-30',manifest=base+'/landmark-replacements-manifest.json';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 if(fs.existsSync(manifest))throw Error('入口美术已替换，请保留当前 UUID 与作者配置。');const rows=[],source=await sharp(base+'/masters/landmarks.png').metadata();
 const backup=file=>{for(const f of [file,file+'.meta']){const b=base+'/before/'+f;if(!fs.existsSync(b)){fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(f,b);}}};
 for(const[i,key]of ['fruit','forest','ocean'].entries()){
  const file='assets/bundles/world-route-art/'+key+'-entrance.png';backup(file);const width=512,height=496,left=Math.round(i*source.width/3),rect={left,top:0,width:Math.round((i+1)*source.width/3)-left,height:source.height},pixels=await clean(sharp(base+'/masters/landmarks.png').extract(rect)),bytes=await sharp(pixels).resize(width,height,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png({compressionLevel:9}).toBuffer();fs.writeFileSync(file,bytes);
  const meta=JSON.parse(fs.readFileSync(file+'.meta')),data=meta.subMetas.f9941.userData;Object.assign(data,{trimType:'custom',trimX:0,trimY:0,width,height,rawWidth:width,rawHeight:height,offsetX:0,offsetY:0});data.vertices={rawPosition:[-width/2,-height/2,0,width/2,-height/2,0,-width/2,height/2,0,width/2,height/2,0],indexes:[0,1,2,2,1,3],uv:[0,height,width,height,0,0,width,0],nuv:[0,0,1,0,0,1,1,1],minPos:[-width/2,-height/2,0],maxPos:[width/2,height/2,0]};fs.writeFileSync(file+'.meta',JSON.stringify(meta,null,2)+'\n');
  rows.push({master:base+'/masters/landmarks.png',file,rect,width,height,bytes:bytes.length,sha256:sha(bytes),uuidPreserved:true});
 }
 const file='assets/bundles/world-route-art/forest-moon-entry.webp';backup(file);const old=await sharp(file).metadata(),bytes=await sharp(base+'/masters/forest-route.png').resize(old.width,old.height).webp({quality:87,effort:6}).toBuffer();fs.writeFileSync(file,bytes);rows.push({master:base+'/masters/forest-route.png',file,width:old.width,height:old.height,bytes:bytes.length,sha256:sha(bytes),uuidPreserved:true});
 fs.writeFileSync(manifest,JSON.stringify({references:['30','31'],images:rows},null,2)+'\n');console.log(JSON.stringify({textures:rows.length,bytes:rows.reduce((n,r)=>n+r.bytes,0)}));
})().catch(e=>{console.error(e);process.exitCode=1;});
