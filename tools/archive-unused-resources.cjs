#!/usr/bin/env node
/** Apply only a reviewed, hashed inventory; all backup copies must verify before any source is removed. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const planArg=process.argv.find(a=>a.startsWith('--manifest='));
const planFile=path.resolve(root,planArg?planArg.slice('--manifest='.length):'docs/game-renewal/inventory/unused-resources-2026-11-21.json');
const plan=JSON.parse(fs.readFileSync(planFile,'utf8'));
const mode=process.argv[2]||'--preview';
if(!['--preview','--apply','--verify'].includes(mode))throw Error('Use --preview, --apply or --verify');
const backup=path.resolve(plan.backupRoot);
if(backup===root||backup.startsWith(root+path.sep))throw Error('Backup must be outside the project');
const files=plan.assets.flatMap(a=>[{path:a.path,bytes:a.bytes,sha256:a.sha256},a.meta]).concat(plan.folderMetadata||[]);
const directories=plan.emptyDirectories||[];
if(new Set(files.map(f=>f.path)).size!==files.length)throw Error('Duplicate paths in inventory');
for(const f of files)if(!f.path.startsWith('assets/')||path.posix.normalize(f.path)!==f.path||!/^([a-f0-9]{64})$/.test(f.sha256))throw Error('Invalid inventory entry: '+f.path);
for(const dir of directories)if(!dir.startsWith('assets/')||path.posix.normalize(dir)!==dir)throw Error('Invalid directory: '+dir);
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const matches=(file,f)=>fs.existsSync(file)&&fs.lstatSync(file).isFile()&&fs.statSync(file).size===f.bytes&&sha(file)===f.sha256;
const verify=()=>{for(const f of files){if(!matches(path.join(backup,f.path),f))throw Error('Invalid backup: '+f.path);if(fs.existsSync(path.join(root,f.path)))throw Error('Source still present: '+f.path);}
 for(const dir of directories)if(fs.existsSync(path.join(root,dir)))throw Error('Retired directory still present: '+dir);};
if(mode==='--verify')verify();
if(mode==='--apply'){
 const pending=files.filter(f=>fs.existsSync(path.join(root,f.path)));
 for(const dir of directories)if(fs.existsSync(path.join(root,dir)))for(const entry of fs.readdirSync(path.join(root,dir)))
  if(!files.some(f=>f.path===dir+'/'+entry))throw Error('Directory contains an unreviewed file: '+dir+'/'+entry);
 for(const f of files){
  const source=path.join(root,f.path),target=path.join(backup,f.path);
  if(fs.existsSync(source)&&!matches(source,f))throw Error('Source changed since review: '+f.path);
  if(fs.existsSync(target)&&!matches(target,f))throw Error('Conflicting backup: '+f.path);
  if(!fs.existsSync(source)&&!matches(target,f))throw Error('Neither original nor verified backup exists: '+f.path);
 }
 if(pending.length){
  const dirty=new Set(execFileSync('git',['diff','HEAD','--name-only'],{cwd:root,encoding:'utf8'}).trim().split('\n'));
  for(const f of pending)if(dirty.has(f.path))throw Error('Refusing to move a modified file: '+f.path);
  execFileSync(process.execPath,['tools/audit-project-usage.cjs'],{cwd:root,stdio:'ignore'});
  const audit=JSON.parse(fs.readFileSync(path.join(root,'temp/project-usage-audit/report.json'),'utf8'));
  if(audit.unresolvedReferences.length||audit.unresolvedClasses.length)throw Error('Resolve missing references before archiving');
  for(const a of plan.assets.filter(a=>fs.existsSync(path.join(root,a.path)))){
   const row=audit.rows.find(r=>r.path===a.path);
   if(!row||row.protected)throw Error('Resource is reachable from retained roots: '+a.path);
  }
 }
 // Copy the whole reviewed set first. A copy failure leaves every remaining source intact.
 for(const f of pending){const target=path.join(backup,f.path);fs.mkdirSync(path.dirname(target),{recursive:true});
  if(!fs.existsSync(target))fs.copyFileSync(path.join(root,f.path),target,fs.constants.COPYFILE_EXCL);}
 for(const f of files)if(!matches(path.join(backup,f.path),f))throw Error('Backup verification failed: '+f.path);
 const savedPlan=path.join(backup,'manifest.json'),planBytes=fs.readFileSync(planFile);
 if(fs.existsSync(savedPlan)&&!fs.readFileSync(savedPlan).equals(planBytes))throw Error('Conflicting backup manifest');
 if(!fs.existsSync(savedPlan))fs.writeFileSync(savedPlan,planBytes,{flag:'wx'});
 // Check every source once more before the deletion phase, including concurrent editor saves.
 for(const f of pending)if(!matches(path.join(root,f.path),f))throw Error('Source changed during backup: '+f.path);
 for(const f of pending)fs.unlinkSync(path.join(root,f.path));
 for(const dir of [...directories].sort((a,b)=>b.length-a.length))if(fs.existsSync(path.join(root,dir)))fs.rmdirSync(path.join(root,dir));
 verify();
}
console.log(JSON.stringify({mode,assets:plan.assets.length,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0),backup,
 verified:mode!=='--preview'},null,2));
