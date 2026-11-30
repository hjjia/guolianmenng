/** Export-only encoding for the five large lossless route illustrations. Source artwork stays editable. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const backgrounds=['atlas-background','fruit-entrance','forest-entrance','ocean-entrance','goldenleaf-passage'];
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const png=bytes=>bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));
function lossless(bytes){
 if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')return false;
 for(let at=12;at+8<=bytes.length;){const size=bytes.readUInt32LE(at+4);if(bytes.toString('ascii',at,at+4)==='VP8L')return true;at+=8+size+(size%2);}return false;
}
function prepareWechatBackgrounds(directory,sourceRoot,{encoder='cwebp',decoder='dwebp'}={}){
 const walk=folder=>fs.readdirSync(folder,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(folder,e.name)):[path.join(folder,e.name)]);
 const exported=walk(directory),scratch=fs.mkdtempSync(path.join(os.tmpdir(),'wechat-backgrounds-')),changes=[];
 const encode=(file,args)=>execFileSync(encoder,['-quiet',...args,'-exact','-metadata','icc','-o','-','--',file],{maxBuffer:128*1024*1024});
 const decode=bytes=>{
  const file=path.join(scratch,'decode.webp');fs.writeFileSync(file,bytes);
  const pam=execFileSync(decoder,['-quiet','-pam',file,'-o','-'],{maxBuffer:128*1024*1024}),end=pam.indexOf('ENDHDR\n');
  if(end<0)throw Error('Invalid decoded background');const header=pam.toString('ascii',0,end),get=k=>Number(header.match(new RegExp(k+' (\\d+)'))?.[1]);
  const width=get('WIDTH'),height=get('HEIGHT'),depth=get('DEPTH'),pixels=pam.subarray(end+7);
  if(!width||!height||![3,4].includes(depth)||pixels.length!==width*height*depth)throw Error('Invalid background dimensions');
  return{width,height,depth,pixels};
 };
 try{
  for(const name of backgrounds){
   const source=path.join(sourceRoot,'assets/bundles/world-route-art',name+'.png');if(!fs.existsSync(source))continue;
   const {uuid}=JSON.parse(fs.readFileSync(source+'.meta','utf8'));
   const matches=exported.filter(p=>p.includes(path.sep+'native'+path.sep)&&path.basename(p)===uuid+'.png');
   if(matches.length!==1)throw Error('Expected one exported background: '+name);
   const file=matches[0],before=fs.readFileSync(file);
   // A repeated post-processing pass must not re-encode a lossy derivative.
   if(!png(before)&&!lossless(before))continue;
   const baseline=png(before)?encode(file,['-lossless','-q','100']):before;
   const output=encode(file,['-m','6','-q','92','-alpha_q','100','-sharp_yuv']);
   if(before.length-output.length<16384||output.length/before.length>.85)continue;
   const a=decode(baseline),b=decode(output);
   if(a.width!==b.width||a.height!==b.height)throw Error('Background dimensions changed: '+name);
   let error=0,weight=0;
   for(let i=0;i<a.width*a.height;i++){
    const alpha=a.depth===4?a.pixels[i*a.depth+3]:255,other=b.depth===4?b.pixels[i*b.depth+3]:255;
    if(alpha!==other)throw Error('Background alpha changed: '+name);
    if(alpha>16){for(let c=0;c<3;c++)error+=Math.abs(a.pixels[i*a.depth+c]-b.pixels[i*b.depth+c])*alpha;weight+=alpha*3;}
   }
   const mean=weight?error/weight:0;if(mean>5)throw Error('Background encoding exceeds color error limit: '+name);
   changes.push({file,output,source:path.relative(sourceRoot,source),uuid,beforeBytes:before.length,afterBytes:output.length,
    beforeSha256:sha(before),outputSha256:sha(output),sourceSha256:sha(fs.readFileSync(source)),width:a.width,height:a.height,quality:92,alphaExact:true,visibleRgbMeanError:+mean.toFixed(3)});
  }
  // Validate every derivative before replacing any exported file. Nothing under sourceRoot/assets is written.
  for(const c of changes)if(sha(fs.readFileSync(c.file))!==c.beforeSha256)throw Error('Export changed during encoding: '+c.file);
  for(const c of changes)fs.writeFileSync(c.file,c.output);
  return{images:changes.length,savedBytes:changes.reduce((n,c)=>n+c.beforeBytes-c.afterBytes,0),entries:changes.map(({file,output,...c})=>({...c,exported:path.relative(directory,file)}))};
 }finally{fs.rmSync(scratch,{recursive:true,force:true});}
}
module.exports={prepareWechatBackgrounds};
