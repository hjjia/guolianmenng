#!/usr/bin/env node
/** Reproducible derivatives of the approved cutouts. Never overwrite authored imports. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { directory, imageMeta } = require('./lib/map-feature-authoring.cjs');
const archive = 'art-handoff/camp-courtyard-implementation-2026-11-26';
const destination = 'assets/bundles/growth-ui/camp-courtyard';
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const specs = [
    { id: 'background', width: 720, transparent: false, quality: 86 },
    { id: 'leaf-shelter', width: 360, transparent: true, quality: 89 },
    { id: 'wood-home', width: 360, transparent: true, quality: 89 },
];

(async () => {
    const existing = archive + '/assets.json';
    if (fs.existsSync(existing)) throw Error('已导出；保留当前资产与 UUID，需改图时另存新版本。');
    directory(destination);
    const rows=[];
    for (const spec of specs) {
        const source=archive+'/masters/'+spec.id+'.png',target=destination+'/'+spec.id+'.webp';
        if(fs.existsSync(target))throw Error('保留现有切图：'+target);
        const master=fs.readFileSync(source),metadata=await sharp(master).metadata();
        const trimmed=spec.transparent?await sharp(master).trim({threshold:18}).png().toBuffer():master;
        const output=await sharp(trimmed).resize({width:spec.width,withoutEnlargement:true})
            .webp({quality:spec.quality,alphaQuality:100,effort:6}).toBuffer();
        const info=await sharp(output).metadata();fs.writeFileSync(target,output);imageMeta(target,info.width,info.height);
        if(spec.id==='background'){
            const meta=JSON.parse(fs.readFileSync(target+'.meta'));
            Object.assign(meta.subMetas.f9941.userData,{borderTop:Math.round(info.height*.45),borderBottom:Math.round(info.height*.16),borderLeft:0,borderRight:0});
            fs.writeFileSync(target+'.meta',JSON.stringify(meta,null,2)+'\n');
        }
        rows.push({id:spec.id,source,sourceWidth:metadata.width,sourceHeight:metadata.height,sourceBytes:master.length,
            sourceSha256:sha(master),target,width:info.width,height:info.height,bytes:output.length,sha256:sha(output),
            encoding:'WebP',quality:spec.quality,alphaQuality:100,trimThreshold:spec.transparent?18:null});
    }
    fs.writeFileSync(existing,JSON.stringify({design:'docs/game-renewal/designs/camp-courtyard-v2',images:rows,runtimeBytes:rows.reduce((n,r)=>n+r.bytes,0)},null,2)+'\n');
})().catch(error=>{console.error(error);process.exitCode=1;});
