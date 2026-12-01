#!/usr/bin/env node
/** Derived runtime images only; masters and generation prompts stay outside assets. */
const fs=require('node:fs'),crypto=require('node:crypto');
const sharp=require(process.env.SHARP_MODULE||'/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const {clean}=require('./lib/generated-sprite-alpha.cjs');
const {imageMeta}=require('./lib/map-feature-authoring.cjs');
const base='art-handoff/unified-ui-implementation-2026-11-30',destination='assets/bundles/growth-ui/unified';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const manifest=base+'/commerce-art-manifest.json';if(fs.existsSync(manifest))throw Error('已导出，请保留当前资产与 UUID。');
 const masters={},images=[];
 for(const key of ['shop-hero','backpack-hero','seed-atlas']){const file=base+'/masters/'+key+'.png',bytes=fs.readFileSync(file),info=await sharp(bytes).metadata();masters[key]={file,width:info.width,height:info.height,bytes:bytes.length,sha256:hash(bytes)};}
 async function output(key,master,width,rect){const file=destination+'/'+key+'.webp';if(fs.existsSync(file))throw Error('拒绝覆盖：'+file);let image=sharp(masters[master].file);if(rect)image=image.extract(rect);const pixels=await clean(image),bytes=await sharp(pixels).resize({width,withoutEnlargement:true}).webp({quality:90,alphaQuality:100,effort:6}).toBuffer(),info=await sharp(bytes).metadata();fs.writeFileSync(file,bytes);imageMeta(file,info.width,info.height);images.push({key,master,rect,file,width:info.width,height:info.height,bytes:bytes.length,sha256:hash(bytes),encoding:'WebP',quality:90,alphaQuality:100,alphaThreshold:40,detachedComponentMinPixels:60});}
 for(const key of ['shop-hero','backpack-hero'])await output(key,key,720);
 const catalogFile='assets/bundles/growth-ui/catalog.json',catalog=JSON.parse(fs.readFileSync(catalogFile));
 for(const [i,crop]of ['moon','daisy','bell','orchid','peony','lotus'].entries()){
  const {width,height}=masters['seed-atlas'],left=Math.round(i%3*width/3),top=Math.round(Math.floor(i/3)*height/2),key='seed-'+crop;
  await output(key,'seed-atlas',192,{left,top,width:Math.round((i%3+1)*width/3)-left,height:Math.round((Math.floor(i/3)+1)*height/2)-top});
  const row=images[images.length-1];catalog.assets.push({id:'UN-'+key,bundle:'growth-ui',path:'unified/'+key,width:row.width,height:row.height});
 }
 fs.writeFileSync(catalogFile,JSON.stringify(catalog,null,2)+'\n');
 const shopFile='assets/bundles/growth-ui/shop-catalog.json',shop=JSON.parse(fs.readFileSync(shopFile));for(const row of shop.products)if(row.id.startsWith('garden.seed.'))row.icon='UN-seed-'+row.id.slice('garden.seed.'.length);fs.writeFileSync(shopFile,JSON.stringify(shop,null,2)+'\n');
 fs.writeFileSync(manifest,JSON.stringify({generator:'built-in image_gen',reference:'28-main-pages-restored.png',masters,images},null,2)+'\n');console.log(JSON.stringify({sprites:images.length,runtimeBytes:images.reduce((n,r)=>n+r.bytes,0)}));
})().catch(error=>{console.error(error);process.exitCode=1;});
