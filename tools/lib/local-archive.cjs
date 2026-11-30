/** Local-only, reversible archive. Preserve paths, hashes and Cocos metadata. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),base='art-handoff/project-cleanup-2026-11-12',manifest=path.join(root,base,'manifest.json');
let rows=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest,'utf8')).moves:[];
function archive(relative,reason){
 const file=path.join(root,relative);if(!fs.existsSync(file))return;
 if(fs.statSync(file).isDirectory()){for(const name of fs.readdirSync(file))archive(relative+'/'+name,reason);fs.rmdirSync(file);if(fs.existsSync(file+'.meta'))archive(relative+'.meta',reason);return;}
 const bytes=fs.readFileSync(file),sha256=crypto.createHash('sha256').update(bytes).digest('hex');
 let destination=path.join(base,relative),target=path.join(root,destination);
 if(fs.existsSync(target)&&crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')!==sha256){destination+='.'+sha256.slice(0,10);target=path.join(root,destination);}
 fs.mkdirSync(path.dirname(target),{recursive:true});if(fs.existsSync(target))fs.unlinkSync(file);else fs.renameSync(file,target);
 rows.push({from:relative,to:destination,bytes:bytes.length,sha256,reason});
 if(!relative.endsWith('.meta')&&fs.existsSync(file+'.meta'))archive(relative+'.meta',reason);
}
function flush(){fs.mkdirSync(path.dirname(manifest),{recursive:true});fs.writeFileSync(manifest,JSON.stringify({date:'2026-11-12',baseline:'67d046f',moves:rows},null,2)+'\n');return{files:rows.length,bytes:rows.reduce((n,r)=>n+r.bytes,0),manifest:base+'/manifest.json'};}
function source(relative){
 const options=[path.join(root,relative),...(process.env.ART_SOURCE_ROOT?[path.join(process.env.ART_SOURCE_ROOT,relative)]:[]),path.join(root,base,relative)];
 const file=options.find(p=>fs.existsSync(p));
 if(!file)throw Error('Missing archived artwork master: '+relative+'; set ART_SOURCE_ROOT to the archive root.');return file;
}
module.exports={archive,flush,source,base,root};
