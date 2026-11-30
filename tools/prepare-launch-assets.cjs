#!/usr/bin/env node
/** Export only production derivatives of the approved cloud-entrance design. */
const {spawnSync}=require('node:child_process');
const {fs,path,root,directory,imageMeta,crypto}=require('./lib/map-feature-authoring.cjs');
const {source:master}=require('./lib/local-archive.cjs');
const bundle='assets/bundles/launch-ui', sourceRoot='art-handoff/login-cloud-entrance-2026-11-26';
for(const p of [bundle,bundle+'/art',bundle+'/configs',bundle+'/layouts'])directory(p);
const bundleMeta=path.join(root,bundle+'.meta'),m=JSON.parse(fs.readFileSync(bundleMeta));
m.userData={...m.userData,isBundle:true,bundleName:'launch-ui',priority:1};fs.writeFileSync(bundleMeta,JSON.stringify(m,null,2)+'\n');
// Startup artwork shares the main package with protected code; re-export masters to fit its budget.
const entries=[
 {name:'background',source:'background.png',width:648,height:1400,quality:76,alpha:false},
 {name:'logo-guolianmeng',source:'logo-clean.png',width:640,height:237,quality:86,alpha:true,crop:[196,32,1740,644]},
 {name:'fox-guide',source:'fox-guide.png',width:320,height:402,quality:86,alpha:true,crop:[150,75,940,1180]},
 {name:'button-primary',source:'button-primary.png',width:1040,height:260,quality:86,alpha:true,crop:[24,110,2124,530],border:[170,170,54,54]},
];
const manifest=[];
for(const {name,source:filename,width:w,height:h,quality:q,alpha,crop,border=[0,0,0,0]} of entries){
 const source=`${sourceRoot}/masters/${filename}`,input=master(source);
 const file=`${bundle}/art/${name}.webp`;
 const result=spawnSync('cwebp',['-quiet','-m','6','-q',String(q),'-alpha_q','100','-sharp_yuv',...(crop?['-crop',...crop.map(String)]:[]),'-resize',String(w),String(h),input,'-o',path.join(root,file)],{encoding:'utf8'});
 if(result.status!==0)throw Error(result.stderr||'cwebp failed');
 imageMeta(file,w,h);
 const mp=path.join(root,file+'.meta'),meta=JSON.parse(fs.readFileSync(mp));meta.userData.hasAlpha=alpha;
 const frame=meta.subMetas.f9941.userData;
 Object.assign(frame,{width:w,height:h,rawWidth:w,rawHeight:h,trimX:0,trimY:0,offsetX:0,offsetY:0,packable:false,borderLeft:border[0],borderRight:border[1],borderTop:border[2],borderBottom:border[3]});
 frame.vertices={rawPosition:[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],indexes:[0,1,2,2,1,3],uv:[0,h,w,h,0,0,w,0],nuv:[0,0,1,0,0,1,1,1],minPos:[-w/2,-h/2,0],maxPos:[w/2,h/2,0]};
 fs.writeFileSync(mp,JSON.stringify(meta,null,2)+'\n');
 manifest.push({file,source,width:w,height:h,codec:'webp',quality:q,alphaQuality:100,crop:crop||null,uuid:meta.uuid,sourceBytes:fs.statSync(input).size,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),bytes:fs.statSync(path.join(root,file)).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')});
}
fs.writeFileSync(path.join(root,'docs/game-renewal/inventory/launch-assets.json'),JSON.stringify(manifest,null,2)+'\n');
// Keep the startup font independent of the gameplay bundles, with unchanged glyph outlines.
fs.copyFileSync(master(`${sourceRoot}/masters/launch-title.ttf`),path.join(root,bundle+'/fonts/launch-title.ttf'));
// The brief engine splash uses the same new brand, exported directly from its archived PNG.
const splashRaw=path.join(root,'temp/launch-cloud-logo.png');
const splash=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',master(`${sourceRoot}/masters/logo-clean.png`),'-vf','crop=1740:644:196:32,scale=384:-1:flags=lanczos','-frames:v','1',splashRaw],{encoding:'utf8'});
if(splash.status!==0)throw Error(splash.stderr||'Splash export failed');
const quantized=spawnSync('pngquant',['--force','--strip','--speed','1','--quality','80-95','--output',path.join(root,'settings/launch-cloud-logo.png'),splashRaw],{encoding:'utf8'});
if(quantized.status!==0)throw Error(quantized.stderr||'Splash PNG compression failed');
fs.copyFileSync(path.join(root,'settings/launch-cloud-logo.png'),path.join(root,'build-templates/wechatgame/boot-logo.png'));
console.log('Launch assets prepared:',manifest.map(v=>`${path.basename(v.file)} ${Math.round(v.bytes/1024)} KB`).join(', '));
