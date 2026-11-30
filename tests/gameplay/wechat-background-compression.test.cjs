const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {prepareWechatBackgrounds}=require('../../tools/lib/wechat-background-compression.cjs');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'wechat-background-test-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const source=path.join(root,'source'),output=path.join(root,'export'),art=path.join(source,'assets/bundles/world-route-art');fs.mkdirSync(art,{recursive:true});
 const original='assets/bundles/world-route-art/atlas-background.png',uuid=JSON.parse(fs.readFileSync(original+'.meta')).uuid;
 fs.copyFileSync(original,path.join(art,'atlas-background.png'));fs.copyFileSync(original+'.meta',path.join(art,'atlas-background.png.meta'));
 const native=path.join(output,'subpackages/adventure-scenes/native',uuid.slice(0,2));fs.mkdirSync(native,{recursive:true});
 const image=path.join(native,uuid+'.png');execFileSync('cwebp',['-quiet','-lossless','-q','50','-exact',original,'-o',image]);
 return{source,output,image,art};
}
test('exported backgrounds shrink while dimensions, alpha, source art and metadata stay intact; retries do not degrade them',t=>{
 const f=fixture(t),sourceFile=path.join(f.art,'atlas-background.png'),original=hash(sourceFile),meta=hash(sourceFile+'.meta');
 const untouched=path.join(f.output,'fruit-cell.png');fs.copyFileSync('assets/bundles/theme-fruit/ui/cell.webp',untouched);const cell=hash(untouched);
 const result=prepareWechatBackgrounds(f.output,f.source);assert.equal(result.images,1);assert.ok(result.savedBytes>1000000);
 const row=result.entries[0];assert.equal(row.alphaExact,true);assert.ok(row.width>0&&row.height>0);assert.ok(row.visibleRgbMeanError<=5);
 assert.equal(hash(sourceFile),original);assert.equal(hash(sourceFile+'.meta'),meta);assert.equal(hash(untouched),cell);
 const encoded=hash(f.image);assert.equal(prepareWechatBackgrounds(f.output,f.source).images,0);assert.equal(hash(f.image),encoded);
});
test('a missing or duplicate exported background rejects the plan before writing any file',t=>{
 const f=fixture(t),before=hash(f.image),duplicate=path.join(f.output,path.basename(f.image));fs.copyFileSync(f.image,duplicate);
 // A duplicate under another native directory must not be silently picked.
 const folder=path.join(f.output,'other/native');fs.mkdirSync(folder,{recursive:true});fs.renameSync(duplicate,path.join(folder,path.basename(duplicate)));
 assert.throws(()=>prepareWechatBackgrounds(f.output,f.source),/Expected one exported background/);assert.equal(hash(f.image),before);
 fs.unlinkSync(path.join(folder,path.basename(f.image)));fs.unlinkSync(f.image);
 assert.throws(()=>prepareWechatBackgrounds(f.output,f.source),/Expected one exported background/);
});
