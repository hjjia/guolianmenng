#!/usr/bin/env node
/** Re-export only from the preserved, alpha-bearing generation master. */
const fs=require('node:fs'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {directory,imageMeta}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/camp-farm-2026-11-27',source=base+'/masters/garden-atlas.png',folder='assets/bundles/growth-ui/camp-garden';
directory(folder);
const master=fs.readFileSync(source),width=master.readUInt32BE(16),height=master.readUInt32BE(20);
const pixels=execFileSync('ffmpeg',['-v','error','-i',source,'-f','rawvideo','-pix_fmt','rgba','pipe:1'],{maxBuffer:16*1024*1024});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const catalogFile='assets/bundles/growth-ui/catalog.json',catalog=JSON.parse(fs.readFileSync(catalogFile)),images=[];
for(const [id,left,right,targetWidth] of [['soil',0,510,384],['sprout',510,840,160],['bud',840,1280,256],['bloom',1280,1730,256],['seeds',1730,width,192]]){
 let minX=right,maxX=left,minY=height,maxY=0;
 for(let y=0;y<height;y++)for(let x=left;x<right;x++)if(pixels[(y*width+x)*4+3]>10){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
 minX=Math.max(left,minX-4)&~1;minY=Math.max(0,minY-4)&~1;maxX=Math.min(right-1,maxX+4);maxY=Math.min(height-1,maxY+4);
 const crop=[minX,minY,maxX-minX+1,maxY-minY+1],file=folder+'/'+id+'.webp';
 if(fs.existsSync(file))throw Error('保留已有美术，拒绝覆盖：'+file);
 execFileSync('cwebp',['-quiet','-m','6','-q','88','-alpha_q','100','-exact','-sharp_yuv','-crop',...crop.map(String),'-resize',String(targetWidth),'0',source,'-o',file]);
 const header=execFileSync('dwebp',['-quiet',file,'-pam','-o','-'],{maxBuffer:4*1024*1024}).subarray(0,256).toString(),h=Number(header.match(/HEIGHT (\d+)/)[1]);
 imageMeta(file,targetWidth,h);
 const row={id:'GF-'+id,bundle:'growth-ui',path:'camp-garden/'+id,width:targetWidth,height:h};catalog.assets.push(row);
 images.push({...row,file,crop,bytes:fs.statSync(file).size,sha256:hash(fs.readFileSync(file)),quality:88,alphaQuality:100});
}
fs.writeFileSync(catalogFile,JSON.stringify(catalog,null,2)+'\n');
fs.writeFileSync(base+'/art-manifest.json',JSON.stringify({generator:'built-in image_gen',source,width,height,bytes:master.length,sha256:hash(master),encoding:'WebP lossy color / lossless alpha',images},null,2)+'\n');
console.log(JSON.stringify({masterBytes:master.length,runtimeBytes:images.reduce((s,x)=>s+x.bytes,0),images:images.length}));
