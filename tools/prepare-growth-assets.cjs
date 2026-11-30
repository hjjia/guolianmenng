#!/usr/bin/env node
/** Import only compressed runtime cuts. Design masters stay outside assets. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {root,meta,directory,imageMeta}=require('./lib/map-feature-authoring.cjs');
const design='docs/game-renewal/designs/navigation-art-v1',handoff='docs/game-renewal/designs/growth-art-v2/handoff-v1';
const report=JSON.parse(fs.readFileSync(path.join(root,design,'compression-report.json'))),old=JSON.parse(fs.readFileSync(path.join(root,handoff,'exports.json')));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const records=[];
for(const name of ['growth-ui','growth-portraits']){
 const dir='assets/bundles/'+name;directory(dir);const m=JSON.parse(fs.readFileSync(path.join(root,dir+'.meta')));m.userData={...m.userData,isBundle:true,bundleName:name,priority:2};fs.writeFileSync(path.join(root,dir+'.meta'),JSON.stringify(m,null,2)+'\n');directory(dir+'/art');
}
for(const row of report.files){
 const portrait=/^(AV|XF)-/.test(row.id),bundle=portrait?'growth-portraits':'growth-ui',target='assets/bundles/'+bundle+'/art/'+row.id+'.webp',dest=path.join(root,target);
 let source=path.join(root,design,row.path),codec='existing-webp',w=row.width,h=row.height;
 if(portrait){const asset=old.assets.find(a=>a.id===row.id);source=path.join(root,handoff,asset.files.find(f=>f.path.endsWith('_round256.png')).path);codec='webp88-alpha100';w=h=256;execFileSync('cwebp',['-quiet','-q','88','-alpha_q','100','-m','6','-exact',source,'-o',dest]);}
 else fs.copyFileSync(source,dest);
 imageMeta(target,w,h);records.push({id:row.id,bundle,path:'art/'+row.id,source:path.relative(root,source),target,width:w,height:h,codec,beforeBytes:fs.statSync(source).size,afterBytes:fs.statSync(dest).size,sourceSha256:sha(source),outputSha256:sha(dest)});
}
for(const id of ['LG-01','LG-02']){
 const asset=old.assets.find(a=>a.id===id),file=asset.files.find(f=>f.path===asset.primary),source=path.join(root,handoff,file.path),target='assets/bundles/growth-ui/art/'+id+'.webp',dest=path.join(root,target);
 fs.copyFileSync(source,dest);imageMeta(target,file.width,file.height);records.push({id,bundle:'growth-ui',path:'art/'+id,source:path.relative(root,source),target,width:file.width,height:file.height,codec:'byte-exact-reuse',beforeBytes:file.bytes,afterBytes:fs.statSync(dest).size,sourceSha256:sha(source),outputSha256:sha(dest)});
}
for(const id of ['TX-01','TX-02','TX-03']){
 const asset=old.assets.find(a=>a.id===id),file=asset.files.find(f=>f.path===asset.primary),source=path.join(root,handoff,file.path),target='assets/bundles/growth-ui/art/'+id+'.webp',dest=path.join(root,target);
 execFileSync('cwebp',['-quiet','-q','86','-alpha_q','100','-m','6','-exact',source,'-o',dest]);imageMeta(target,file.width,file.height);records.push({id,bundle:'growth-ui',path:'art/'+id,source:path.relative(root,source),target,width:file.width,height:file.height,codec:'webp86-alpha100',beforeBytes:file.bytes,afterBytes:fs.statSync(dest).size,sourceSha256:sha(source),outputSha256:sha(dest)});
}
for(const [id,garden]of [['POST-fruit','fruit_dew'],['POST-pet','forest_moon'],['POST-ocean','ocean_pearl']]){
 const source=path.join(root,'assets/bundles/garden-map-art/backgrounds-v3/'+garden+'/a-loop.webp'),m=JSON.parse(fs.readFileSync(source+'.meta')).subMetas.f9941.userData;
 const height=Math.min(m.height,Math.round(m.width*2/3)),y=Math.round((m.height-height)*.4),target='assets/bundles/growth-ui/art/'+id+'.webp',dest=path.join(root,target),w=384,h=Math.round(height*w/m.width);
 execFileSync('cwebp',['-quiet','-crop',String(m.trimX||0),String((m.trimY||0)+y),String(m.width),String(height),'-resize',String(w),String(h),'-q','88','-alpha_q','100','-m','6','-exact',source,'-o',dest]);require('./lib/growth-art-repair.cjs').refreshMeta(target,w,h);records.push({id,bundle:'growth-ui',path:'art/'+id,source:path.relative(root,source),target,width:w,height:h,codec:'webp88-authored-postcard-crop',crop:[m.trimX||0,(m.trimY||0)+y,m.width,height],beforeBytes:fs.statSync(source).size,afterBytes:fs.statSync(dest).size,sourceSha256:sha(source),outputSha256:sha(dest)});
}
const repair=require('./lib/growth-art-repair.cjs');repair.repairGrowthArt(records);const excluded=repair.pruneUnusedGrowthArt(records);
require('./lib/shop-catalog-art.cjs').importShopArt(records);
const manifest='assets/bundles/growth-ui/catalog.json';fs.writeFileSync(path.join(root,manifest),JSON.stringify({version:1,assets:records.map(({id,bundle,path,width,height})=>({id,bundle,path,width,height}))},null,2)+'\n');meta(manifest,'json',{ver:'1.0.0'});
const out={excluded,images:records.length,beforeBytes:records.reduce((n,r)=>n+r.beforeBytes,0),afterBytes:records.reduce((n,r)=>n+r.afterBytes,0),bundles:Object.fromEntries(['growth-ui','growth-portraits'].map(name=>[name,records.filter(r=>r.bundle===name).reduce((n,r)=>n+r.afterBytes,0)])),records};
fs.writeFileSync(path.join(root,'docs/game-renewal/inventory/growth-implementation-images.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify({images:out.images,bytes:out.afterBytes,bundles:out.bundles}));
