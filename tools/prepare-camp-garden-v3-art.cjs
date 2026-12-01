#!/usr/bin/env node
/** Export small alpha-preserving runtime sprites from backed-up generation masters. */
const fs=require('node:fs'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {imageMeta}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/camp-garden-v3-2026-11-28',folder='assets/bundles/growth-ui/camp-garden';
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const catalogFile='assets/bundles/growth-ui/catalog.json',catalog=JSON.parse(fs.readFileSync(catalogFile)),images=[];
for(const name of ['orchid-bloom','peony-bloom','lotus-bloom']) {
    const source=base+'/masters/'+name+'.png',file=folder+'/'+name+'.webp',master=fs.readFileSync(source);
    if(fs.existsSync(file))throw Error('保留已有运行图，拒绝覆盖：'+file);
    execFileSync('cwebp',['-quiet','-m','6','-q','90','-alpha_q','100','-exact','-sharp_yuv','-resize','256','0',source,'-o',file]);
    const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height','-of','json',file]));
    const {width,height}=info.streams[0];imageMeta(file,width,height);
    const row={id:'GF-'+name,bundle:'growth-ui',path:'camp-garden/'+name,width,height};
    if(!catalog.assets.some(item=>item.id===row.id))catalog.assets.push(row);
    images.push({...row,source,masterBytes:master.length,masterSha256:hash(master),file,bytes:fs.statSync(file).size,sha256:hash(fs.readFileSync(file)),encoding:'WebP',quality:90,alphaQuality:100});
}
fs.writeFileSync(catalogFile,JSON.stringify(catalog,null,2)+'\n');
fs.writeFileSync(base+'/art-manifest.json',JSON.stringify({generator:'built-in image_gen',images},null,2)+'\n');
console.log(JSON.stringify({images:images.length,masterBytes:images.reduce((n,row)=>n+row.masterBytes,0),runtimeBytes:images.reduce((n,row)=>n+row.bytes,0)}));
