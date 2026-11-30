#!/usr/bin/env node
/** Raw build-size gate; final upload compilation is still performed by WeChat DevTools. */
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const LIMITS={main:4*1024*1024,total:30*1024*1024};
// DevTools' enhanced compilation expands exported JS. Reserve space before its real preview size check.
const MAIN_COMPILE_RESERVE=256*1024;
function auditWechatPackage(directory=path.join(ROOT,'build/local-wechatgame-release/wechatgame'),{officialProtection=false,reportFile=path.join(ROOT,'temp/wechat-package-report.json')}={}){
 directory=path.resolve(directory);
 const officialMaps=officialProtection?require('./lib/wechat-official-protection.cjs').auditOfficialSourceMaps(directory):new Set();
 if(!officialProtection)require('./lib/wechat-code-protection.cjs').auditNoSourceMaps(directory);
 require('./lib/wechat-project-config.cjs').validateWechatProjectConfig(path.join(path.resolve(directory),'project.config.json'));
 require('./lib/wechat-font-compatibility.cjs').auditWechatFonts(path.resolve(directory));
 const root=path.resolve(directory),game=JSON.parse(fs.readFileSync(path.join(root,'game.json'),'utf8'));
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
 const files=walk(root).filter(file=>!officialMaps.has(file)),parts=(game.subpackages||game.subPackages||[]).map(p=>{
  const folder=path.resolve(root,p.root);
  if(!folder.startsWith(root+path.sep)||!fs.existsSync(folder))throw Error('Invalid subpackage: '+p.root);
  return{name:p.name,root:p.root,bytes:walk(folder).filter(file=>!officialMaps.has(file)).reduce((n,f)=>n+fs.statSync(f).size,0)};
 });
 const {BUSINESS_FILE}=require('./lib/wechat-code-protection.cjs');
 if(parts.some(p=>p.name==='main')||!parts.some(p=>p.name==='theme-fruit')||!fs.existsSync(path.join(root,BUSINESS_FILE)))throw Error('Expected local startup code and gameplay resource subpackages');
 if(new Set(parts.map(p=>p.name)).size!==parts.length||parts.some((p,i)=>parts.some((q,j)=>i!==j&&(p.root===q.root||p.root.startsWith(q.root)))))throw Error('Overlapping or duplicate subpackage roots');
 const unsupportedImages=files.filter(f=>f.endsWith('.webp'));
 if(unsupportedImages.length)throw Error(`WeChat package contains ${unsupportedImages.length} unsupported .webp filenames; run the image compatibility step during build`);
 const totalBytes=files.reduce((n,f)=>n+fs.statSync(f).size,0),mainBytes=files.filter(f=>!parts.some(p=>f.startsWith(path.resolve(root,p.root)+path.sep))).reduce((n,f)=>n+fs.statSync(f).size,0);
 const report={root,limits:LIMITS,limitSource:'https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/subpackage.html',
  measurement:'Raw exported files, before WeChat DevTools upload compilation',officialSourceMapsExcluded:officialMaps.size,totalBytes,mainBytes,subpackages:parts,
  mainCompileReserveBytes:MAIN_COMPILE_RESERVE,exportedMainBudget:LIMITS.main-MAIN_COMPILE_RESERVE,
  withinLimits:mainBytes+MAIN_COMPILE_RESERVE<=LIMITS.main&&totalBytes<=LIMITS.total};
 if(reportFile){fs.mkdirSync(path.dirname(reportFile),{recursive:true});fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');}
 if(!report.withinLimits)throw Error(`WeChat package exceeds export budget: main ${(mainBytes/1048576).toFixed(2)} / ${(report.exportedMainBudget/1048576).toFixed(2)} MiB (256 KiB reserved for DevTools); total ${(totalBytes/1048576).toFixed(2)} / 30 MiB`);
 return report;
}
if(require.main===module){const directory=process.argv.slice(2).find(arg=>!arg.startsWith('--'));const officialProtection=!directory||process.argv.includes('--official');const r=auditWechatPackage(directory||path.join(ROOT,'build/local-wechatgame-official-protected/wechatgame'),{officialProtection});console.log(`微信包体检查通过：主包 ${(r.mainBytes/1048576).toFixed(2)} MiB，总包 ${(r.totalBytes/1048576).toFixed(2)} MiB，${r.subpackages.length} 个分包`);}
module.exports={auditWechatPackage};
