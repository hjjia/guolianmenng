#!/usr/bin/env node
/** Import archived fruit art losslessly. Re-running protects all existing source and runtime identities. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {imageMeta,meta}=require('./lib/map-feature-authoring.cjs');
const sourceRoot=process.env.ART_SOURCE_ROOT||'art-handoff/project-cleanup-2026-11-12';
const rows=[...fs.readFileSync('assets/scripts/themes/FruitAppearances.ts','utf8').matchAll(/\['([a-z_]+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+)\]/g)];
if(rows.length!==32)throw Error('Expected all 32 audited fruit appearances');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),entries=[];
for(const[,id,name,english,index]of rows.filter(row=>Number(row[4])>6))for(const selected of [false,true]){
 const source=path.join(sourceRoot,'game-themes/fruit/pieces','cake'+index.padStart(2,'0')+(selected?'Light':'')+'.png');
 const input=fs.readFileSync(source),width=input.readUInt32BE(16),height=input.readUInt32BE(20);
 const target='assets/bundles/theme-fruit/pieces/'+id+(selected?'_selected':'')+'.webp';
 const staging='temp/fruit-progression/'+path.basename(target);fs.mkdirSync(path.dirname(staging),{recursive:true});
 execFileSync('cwebp',['-quiet','-lossless','-q','100','-m','6','-exact',source,'-o',staging]);
 const output=fs.readFileSync(staging);
 if(fs.existsSync(target)&&hash(fs.readFileSync(target))!==hash(output))throw Error('Protect edited derivative: '+target);
 if(!fs.existsSync(target))fs.writeFileSync(target,output);
 imageMeta(target,width,height);
 entries.push({id,name,english,selected,source,target,width,height,sourceSha256:hash(input),sha256:hash(output),bytes:output.length});
}
for(const file of ['assets/scripts/themes/FruitAppearances.ts','assets/scripts/gameplay/levels/fruit/FruitVariety.ts'])meta(file,'typescript');
fs.writeFileSync('docs/game-renewal/inventory/fruit-varieties-2026-11-13.json',JSON.stringify({date:'2026-11-13',encoding:'lossless WebP, unchanged dimensions and RGBA',entries},null,2)+'\n');
console.log(`Imported ${entries.length} fruit images (${entries.reduce((n,e)=>n+e.bytes,0)} bytes), preserved existing six fruits`);
