#!/usr/bin/env node
/** Smaller large illustrations from original masters; keep tiny sprites, alpha, dimensions and UUIDs. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),apply=process.argv.includes('--apply');
process.chdir(root);
const backupRoot=process.env.GAME_IMAGE_BACKUP_DIR||path.resolve(root,'../guolianmeng-art-backup/2026-11-13');
const record='docs/game-renewal/inventory/image-optimization-2026-11-13.json',legacyFile='docs/game-renewal/inventory/image-compression-applied.json';
const legacy=JSON.parse(fs.readFileSync(legacyFile)),previous=new Map(legacy.entries.map(e=>[e.target,e]));
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const scratch=path.join(root,'temp/image-optimization');fs.mkdirSync(scratch,{recursive:true});
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const images=walk(path.join(root,'assets')).filter(p=>/\.(png|webp|jpe?g)$/i.test(p));
const beforeBytes=images.reduce((n,p)=>n+fs.statSync(p).size,0),entries=[];
function lossless(bytes){let at=12;while(at+8<=bytes.length){const chunk=bytes.toString('ascii',at,at+4),n=bytes.readUInt32LE(at+4);if(chunk==='VP8L')return true;at+=8+n+(n%2);}return false;}
function pam(file,suffix){const out=path.join(scratch,suffix+'.pam');execFileSync('dwebp',['-quiet','-pam',file,'-o',out]);const data=fs.readFileSync(out),end=data.indexOf(Buffer.from('ENDHDR\n'))+7,header=data.toString('ascii',0,end);return{width:Number(header.match(/WIDTH (\d+)/)[1]),height:Number(header.match(/HEIGHT (\d+)/)[1]),depth:Number(header.match(/DEPTH (\d+)/)[1]),data:data.subarray(end)};}
function original(e){if(!e)return null;for(const p of [e.master,e.backup?.image?.path,e.source]){if(!p)continue;for(const candidate of [path.resolve(root,p),path.resolve(root,'art-handoff/project-cleanup-2026-11-12',p)])if(fs.existsSync(candidate))return candidate;}return null;}
for(const file of images.filter(p=>p.endsWith('.webp'))){
 const relative=path.relative(root,file).split(path.sep).join('/'),bytes=fs.readFileSync(file),metaBytes=fs.readFileSync(file+'.meta'),meta=JSON.parse(metaBytes),frame=meta.subMetas?.f9941?.userData;
 if(bytes.length<24*1024||!frame||frame.rawWidth<128||frame.rawHeight<128||/\/(pieces|avatars|fonts|gameplay-effects)\//.test(relative)||relative.includes('/gameplay-effects/')||relative.includes('/stamina_'))continue;
 const prior=previous.get(relative);
 if(prior&&!prior.archived&&digest(bytes)!==prior.outputSha256)throw Error('Protect edited image; update its master before optimizing: '+relative);
 // Already compressed seamless maps and launch artwork retain their approved quality.
 if(prior?.codec==='webp-lossy'&&prior.quality<=85||relative.startsWith('assets/bundles/launch-ui/'))continue;
 const master=original(prior)||(lossless(bytes)?file:null);if(!master)continue;
 const quality=prior?.optimizationRecord?prior.quality:prior?.codec==='webp-lossy'?84:88,inputHash=digest(fs.readFileSync(master));
 const staged=path.join(scratch,digest(Buffer.from(inputHash+':'+quality+':'+frame.rawWidth+':'+frame.rawHeight))+'.webp');
 if(!fs.existsSync(staged))execFileSync('cwebp',['-quiet','-m','6','-q',String(quality),'-alpha_q','100','-exact','-metadata','icc','-sharp_yuv','-resize',String(frame.rawWidth),String(frame.rawHeight),master,'-o',staged]);
 const output=fs.readFileSync(staged);if(bytes.length-output.length<4096||output.length/bytes.length>.88)continue;
 const a=pam(file,'before'),b=pam(staged,'after');if(a.width!==b.width||a.height!==b.height)throw Error('Dimension changed: '+relative);
 let colorError=0,weight=0;for(let i=0;i<a.width*a.height;i++){
  const alpha=a.depth===4?a.data[i*a.depth+3]:255,other=b.depth===4?b.data[i*b.depth+3]:255;
  if(alpha!==other)throw Error('Alpha changed: '+relative);
  if(alpha>16){for(let c=0;c<3;c++)colorError+=Math.abs(a.data[i*a.depth+c]-b.data[i*b.depth+c])*alpha;weight+=alpha*3;}
 }
 const meanError=weight?colorError/weight:0;if(meanError>8)continue;
 entries.push({target:relative,master,masterSha256:inputHash,quality,width:a.width,height:a.height,uuid:meta.uuid,
  beforeBytes:bytes.length,afterBytes:output.length,inputSha256:digest(bytes),outputSha256:digest(output),metadataSha256:digest(metaBytes),
  alphaExact:true,visibleRgbMeanError:+meanError.toFixed(3),staged,previousCompression:prior||null});
}
const report={date:'2026-11-13',baseline:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:apply?'backed-up':'preview',backupRoot,
 policy:{largeLosslessIllustrations:88,formerlyQuality90Backgrounds:84,minimumSavingRatio:.12,unchangedDimensions:true,unchangedAlpha:true,unchangedMetadata:true,smallSprites:'preserved',seamlessMaps:'preserved at quality 85'},
 before:{images:images.length,bytes:beforeBytes},after:{images:images.length,bytes:beforeBytes-entries.reduce((n,e)=>n+e.beforeBytes-e.afterBytes,0)},entries};
if(apply&&!entries.length){console.log(JSON.stringify({applied:true,images:0,saved:0,previousRecordPreserved:true},null,2));process.exit(0);}
if(apply){
 const oldReport=fs.existsSync(record)?JSON.parse(fs.readFileSync(record,'utf8')):null;
 // Finish and verify every backup before replacing the first image.
 for(const e of entries)for(const suffix of ['', '.meta']){
  const source=path.join(root,e.target+suffix),target=path.join(backupRoot,'before-compression',e.target+suffix),data=fs.readFileSync(source);
  fs.mkdirSync(path.dirname(target),{recursive:true});if(!fs.existsSync(target))fs.writeFileSync(target,data);
  if(digest(fs.readFileSync(target))!==digest(data))throw Error('Backup mismatch: '+source);
  e[suffix?'backupMetadata':'backupImage']=target;
 }
 if(oldReport){
  const replaced=new Set(entries.map(e=>e.target));
  report.entries=[...oldReport.entries.filter(e=>!replaced.has(e.target)).map(e=>({...e,backupImage:e.backupImage||path.join(oldReport.backupRoot,'before-compression',e.target),backupMetadata:e.backupMetadata||path.join(oldReport.backupRoot,'before-compression',e.target+'.meta')})),...entries];
  report.runs=[...(oldReport.runs||[{before:oldReport.before,after:oldReport.after}]),{before:report.before,after:report.after}];
  report.before=oldReport.before;
 }
 fs.writeFileSync(record,JSON.stringify(report,null,2)+'\n');
 for(const e of entries){fs.copyFileSync(e.staged,path.join(root,e.target));if(digest(fs.readFileSync(e.target+'.meta'))!==e.metadataSha256)throw Error('Metadata changed: '+e.target);
  const old=previous.get(e.target);if(old)Object.assign(old,{codec:'webp-lossy',quality:e.quality,afterBytes:e.afterBytes,outputSha256:e.outputSha256,optimizationRecord:record});
 }
 const unusedFile='docs/game-renewal/inventory/unused-images-2026-11-13.json';
 if(fs.existsSync(unusedFile))for(const row of JSON.parse(fs.readFileSync(unusedFile)).files){const old=previous.get(row.source);if(old)old.archived={date:'2026-11-13',path:row.backup,sha256:row.sha256};}
 fs.writeFileSync(legacyFile,JSON.stringify(legacy,null,2)+'\n');report.status='applied';fs.writeFileSync(record,JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(backupRoot,'compression-manifest.json'),JSON.stringify(report,null,2)+'\n');
}else fs.writeFileSync(path.join(scratch,'preview.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({applied:apply,images:entries.length,before:report.before.bytes,after:report.after.bytes,saved:report.before.bytes-report.after.bytes,backupRoot},null,2));
