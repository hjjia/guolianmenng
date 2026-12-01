#!/usr/bin/env node
const fs=require('node:fs'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const {clean}=require('./lib/generated-sprite-alpha.cjs');
const {directory,imageMeta}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/unified-ui-implementation-2026-11-30',destination='assets/bundles/atlas-map-ui/unified';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const manifest=base+'/map-art-manifest.json';if(fs.existsSync(manifest))throw Error('地图素材已导出；请保留现有 UUID 与作者调整。');directory(destination);
 const masters={},images=[];for(const key of ['landmarks','world-terrain','daily-icons']){const file=base+'/masters/'+key+'.png',bytes=fs.readFileSync(file),info=await sharp(bytes).metadata();masters[key]={file,width:info.width,height:info.height,bytes:bytes.length,sha256:hash(bytes)};}
 async function output(key,master,width,transparent,rect,folder=destination){const file=folder+'/'+key+'.webp';if(fs.existsSync(file))throw Error('拒绝覆盖：'+file);let input=sharp(masters[master].file);if(rect)input=input.extract(rect);const pixels=transparent?await clean(input):await input.png().toBuffer(),bytes=await sharp(pixels).resize({width,withoutEnlargement:true}).webp({quality:88,alphaQuality:100,effort:6}).toBuffer(),info=await sharp(bytes).metadata();fs.writeFileSync(file,bytes);imageMeta(file,info.width,info.height);images.push({key,master,rect,file,width:info.width,height:info.height,bytes:bytes.length,sha256:hash(bytes),encoding:'WebP',quality:88,alphaQuality:100,alphaThreshold:transparent?40:null,detachedComponentMinPixels:transparent?60:null});}
 await output('world-terrain','world-terrain',720,false);
 for(const[i,key]of['apple','tree','shell'].entries()){const {width,height}=masters.landmarks,left=Math.round(i*width/3);await output('landmark-'+key,'landmarks',384,true,{left,top:0,width:Math.round((i+1)*width/3)-left,height});}
 for(const[i,key]of['calendar','flag','compass','gear'].entries()){const {width,height}=masters['daily-icons'],left=Math.round(i%2*width/2),top=Math.round(Math.floor(i/2)*height/2);await output('map-'+key,'daily-icons',144,true,{left,top,width:Math.round((i%2+1)*width/2)-left,height:Math.round((Math.floor(i/2)+1)*height/2)-top},'assets/bundles/growth-ui/unified');}
 fs.writeFileSync(manifest,JSON.stringify({generator:'built-in image_gen',references:['26-world-compact-unified','29-map-daily-entry-master','31-landmarks-style-family'],masters,images},null,2)+'\n');console.log(JSON.stringify({sprites:images.length,runtimeBytes:images.reduce((n,r)=>n+r.bytes,0)}));
})().catch(error=>{console.error(error);process.exitCode=1;});
