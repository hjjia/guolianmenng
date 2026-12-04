#!/usr/bin/env node
/** Audit editable scene/prefab typography; authored particle score digits are separate VFX assets. */
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),fontPath='assets/bundles/gameplay-ui/fonts/title.ttf';
const font=JSON.parse(fs.readFileSync(path.join(root,fontPath+'.meta'))).uuid;
// Launch owns its font in the startup bundle, as authored by create-launch-ui.cjs.
const launchFontPath='assets/bundles/launch-ui/fonts/launch-title.ttf';
const launchFont=JSON.parse(fs.readFileSync(path.join(root,launchFontPath+'.meta'))).uuid;
const {glyphLookup,missingGlyphs}=require('./lib/font-glyph-coverage.cjs');
const lookup=glyphLookup(fs.readFileSync(path.join(root,fontPath)));
const launchLookup=glyphLookup(fs.readFileSync(path.join(root,launchFontPath)));
const walk=dir=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const files=walk('assets').filter(p=>/\.(scene|prefab)$/.test(p)&&!p.startsWith('assets/bundles/gameplay-effects/'));
const offenders=[],checked=[];let labels=0,overrides=0;
for(const file of files){
 const expectedFont=file.startsWith('assets/bundles/launch-ui/')?launchFont:font;
 const expectedLookup=file.startsWith('assets/bundles/launch-ui/')?launchLookup:lookup;
 const a=JSON.parse(fs.readFileSync(path.join(root,file)));let count=0;
 // User-supplied nicknames can contain emoji and characters outside the packaged brush font.
 const nicknames=new Set(a.flatMap(o=>[o.nickname,o.profileCaption,o.identityLabel,o.confirmationDetail,...(o.nicknames||[]),...(o.historyNicknames||[])]).filter(r=>r?.__id__!==undefined).map(r=>a[r.__id__]));
 for(const o of a){
  if(o.__type__==='cc.Label'){
   labels++;count++;
   const correctFont=nicknames.has(o)
    ? o._font==null&&o._fontFamily==='sans-serif'&&o._isSystemFontUsed===true
    : o._font?.__uuid__===expectedFont&&o._fontFamily==='Ma Shan Zheng'&&o._isSystemFontUsed===false;
   if(!correctFont||o._isBold!==false)
    offenders.push({file,node:a[o.node.__id__]._name,text:o._string,font:o._font?.__uuid__||null,system:o._isSystemFontUsed,bold:o._isBold});
   const missing=missingGlyphs(expectedLookup,o._string||'');if(missing.length)offenders.push({file,node:a[o.node.__id__]._name,text:o._string,missingGlyphs:missing});
  }
  if(o.__type__==='CCPropertyOverrideInfo'){
   const key=o.propertyPath?.join('.');
   if(['_font','_isSystemFontUsed','_isBold'].includes(key)){
    overrides++;
    if(key==='_font'?o.value?.__uuid__!==expectedFont:o.value!==false)offenders.push({file,override:key,value:o.value});
   }
  }
 }
 if(count)checked.push({file,labels:count});
}
const shopFile='assets/bundles/growth-ui/shop-catalog.json';
if(fs.existsSync(path.join(root,shopFile))){const data=JSON.parse(fs.readFileSync(path.join(root,shopFile)));for(const row of [...data.categories,...data.products])for(const field of ['name','title','summary','description'])if(row[field]){const missing=missingGlyphs(lookup,row[field]);if(missing.length)offenders.push({file:shopFile,id:row.id,field,missingGlyphs:missing});}}
const report={status:offenders.length?'failed':'passed',fontAsset:fontPath,fontFamily:'Ma Shan Zheng',syntheticBold:false,labels,overrides,checked,offenders};
const out=path.join(root,'temp/gameplay-checks/font-audit.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,labels,overrides,fontAsset:fontPath,offenders}));
if(offenders.length)process.exitCode=1;
