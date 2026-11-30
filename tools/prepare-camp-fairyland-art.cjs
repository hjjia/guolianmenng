#!/usr/bin/env node
/** Export only runtime derivatives; preserve full-resolution cutouts outside assets. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const sharp = require(process.env.SHARP_MODULE || 'sharp');
const { directory, imageMeta } = require('./lib/map-feature-authoring.cjs');
const archive = 'art-handoff/camp-fairyland-implementation-2026-11-25';
const targetDirectory = 'assets/bundles/growth-ui/camp-fairyland';
const record = JSON.parse(fs.readFileSync(archive + '/generation-record.json'));
const hash = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
const widths = { background:720, workshop:384, collection:352, wheel:320, commissions:352,
    journal:256, portal:288, shelter:400, title:420, goal:720, 'daily-panel':720, 'reward-tile':192 };
const rows = [];
directory(targetDirectory);
async function exportImage(id, source, width, icon = false) {
    const original = await sharp(source).metadata(), master = fs.readFileSync(source);
    let image = sharp(source);
    if (id !== 'background') image = image.trim({ threshold: 5 });
    if (icon) {
        const trimmed = await image.png().toBuffer(), info = await sharp(trimmed).metadata();
        image = sharp(trimmed).extract({ left:0,top:0,width:info.width,height:Math.floor(info.height*.81) });
    }
    const staging = archive + '/masters/' + id + '-export.png';
    await image.resize({ width, withoutEnlargement:true }).png().toFile(staging);
    const target = targetDirectory + '/' + id + '.webp', quality = id === 'background' ? 90 : 93;
    if (fs.existsSync(target)) for (const file of [target,target+'.meta']) {
        const backup = archive + '/before/' + file;
        if (fs.existsSync(file) && !fs.existsSync(backup)) { fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(file,backup); }
    }
    execFileSync('cwebp',['-quiet','-m','6','-exact','-q',String(quality),'-alpha_q','100','-sharp_yuv',staging,'-o',target]);
    const output = fs.readFileSync(target), info = await sharp(target).metadata();
    const border = id === 'daily-panel' ? 50 : id === 'goal' ? 55 : id === 'reward-tile' ? 28 : 0;
    imageMeta(target,info.width,info.height,border);
    if (id === 'daily-panel') {
        const file=target+'.meta',m=JSON.parse(fs.readFileSync(file));
        Object.assign(m.subMetas.f9941.userData,{borderTop:125,borderBottom:78,borderLeft:40,borderRight:40});
        fs.writeFileSync(file,JSON.stringify(m,null,2)+'\n');
    }
    if (id !== 'background') { const stats = await sharp(target).stats(); if (!info.hasAlpha || stats.channels.at(-1).min !== 0) throw Error('Missing transparent cutout '+id); }
    rows.push({ id,source,masterWidth:original.width,masterHeight:original.height,masterBytes:master.length,
        masterSha256:hash(master),target,width:info.width,height:info.height,bytes:output.length,sha256:hash(output),
        quality,encoding:'WebP lossy color / lossless alpha',uuid:JSON.parse(fs.readFileSync(target+'.meta')).uuid });
}
(async()=>{
    for (const [id,original] of Object.entries(record.sources)) {
        const source=archive+'/masters/'+id+'.png';if(!fs.existsSync(source))fs.copyFileSync(original,source);
        await exportImage(id,source,widths[id]);
        if (['workshop','collection','wheel','commissions','journal','portal'].includes(id))await exportImage(id+'-icon',source,144,true);
    }
    const manifest={date:record.date,design:record.design,generator:record.generator,images:rows,
        masterBytes:[...new Map(rows.map(r=>[r.source,r.masterBytes])).values()].reduce((a,b)=>a+b,0),
        runtimeBytes:rows.reduce((a,r)=>a+r.bytes,0)};
    fs.writeFileSync(archive+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
    console.log(JSON.stringify({images:rows.length,masterBytes:manifest.masterBytes,runtimeBytes:manifest.runtimeBytes}));
})().catch(error=>{console.error(error);process.exitCode=1;});
