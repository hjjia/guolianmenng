#!/usr/bin/env node
/** Rebuild only the nine current seamless A textures; never recreate retired B/C/start art. */
const {spawnSync}=require('node:child_process');
const {fs,path,root,crypto,imageMeta}=require('./lib/map-feature-authoring.cjs');
const {source}=require('./lib/local-archive.cjs');
const compression=require('./lib/image-compression.cjs');
const entries=[];
const keys=fs.readdirSync(path.join(root,'assets/bundles/garden-map-art/layouts'),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name);
if(keys.length!==9)throw Error('Nine current garden layout directories are required.');
function convert(input,target,width,height,lossless){
 const args=lossless?['-quiet','-lossless','-q','100','-m','6']:['-quiet','-q','94','-alpha_q','100','-m','6','-resize',String(width),String(height)];
 const result=spawnSync('cwebp',[...args,source(input),'-o',path.join(root,target)],{encoding:'utf8'});
 if(result.status!==0)throw Error(result.stderr||'cwebp failed');imageMeta(target,width,height);
 entries.push({source:input,target,width,height,lossless,bytes:fs.statSync(path.join(root,target)).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,target))).digest('hex'),sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(source(input))).digest('hex')});
}
for(const key of keys){
 const input=key==='ocean_pearl'?'docs/game-renewal/designs/ocean-reference-route-v1/ocean-reference-loop.png':'docs/game-renewal/designs/garden-shared-route-v1/loops/'+key+'.png';
 const target='assets/bundles/garden-map-art/backgrounds-v3/'+key+'/a-loop.webp';
 compression.encode(target,target,{input:source(input),quality:85,role:'garden',origin:input});
 const bytes=fs.readFileSync(path.join(root,target));
 entries.push({source:input,target,width:720,height:2120,lossless:false,quality:85,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(source(input))).digest('hex')});
}
convert('docs/game-renewal/designs/garden-journeys-v3/originals/ocean-passed.png','assets/bundles/garden-map-ui/nodes-v3/ocean-passed.webp',418,418,false);
fs.writeFileSync(path.join(root,'docs/game-renewal/inventory/current-garden-art.json'),JSON.stringify({version:1,entries},null,2)+'\n');
console.log('Prepared nine seamless A backgrounds and the current ocean level marker from archived masters.');
