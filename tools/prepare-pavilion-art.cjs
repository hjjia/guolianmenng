#!/usr/bin/env node
/** Offline derivatives of the approved pavilion UI. Masters never enter a Cocos bundle. */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const sharp=require('/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const A=require('./lib/map-feature-authoring.cjs');
const archive='art-handoff/fairyland-shared-ui-implementation-2026-11-26';
const shared='assets/bundles/dialog-ui/pavilion';
const rows=[];
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
async function exportArt(key,sheet,rect,dest,max=256,borders={}) {
 const source=archive+'/masters/'+sheet+'.png';
 let cell=await sharp(source).extract({left:rect[0],top:rect[1],width:rect[2],height:rect[3]}).toBuffer();
 if(sheet==='icons'){
  // Select the icon silhouette, excluding disconnected atlas scraps in its gutter.
  const {data,info}=await sharp(cell).ensureAlpha().raw().toBuffer({resolveWithObject:true}),seen=new Uint8Array(info.width*info.height);let largest=[];
  for(let k=0;k<seen.length;k++){if(seen[k]||data[k*4+3]<32)continue;const group=[k];seen[k]=1;for(let q=0;q<group.length;q++){const t=group[q],x=t%info.width,y=Math.floor(t/info.width);for(const [dx,dy]of [[-1,0],[1,0],[0,-1],[0,1]]){const xx=x+dx,yy=y+dy,n=yy*info.width+xx;if(xx<0||xx>=info.width||yy<0||yy>=info.height||seen[n]||data[n*4+3]<32)continue;seen[n]=1;group.push(n);}}if(group.length>largest.length)largest=group;}
  const keep=new Uint8Array(seen.length);for(const k of largest)keep[k]=1;for(let k=0;k<keep.length;k++)if(!keep[k])data[k*4+3]=0;
  cell=await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).png().toBuffer();
 }
 const cut=await sharp(cell).trim({threshold:18}).toBuffer();
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 const oldMeta=fs.existsSync(dest+'.meta')?JSON.parse(fs.readFileSync(dest+'.meta')):null;
 const padding=sheet==='icons'&&key==='coin'?8:0;
 let output=sharp(cut).resize({width:max-2*padding,height:max-2*padding,fit:sheet==='icons'?'contain':'inside',background:{r:0,g:0,b:0,alpha:0},withoutEnlargement:true});
 if(padding)output=output.extend({top:padding,bottom:padding,left:padding,right:padding,background:{r:0,g:0,b:0,alpha:0}});
 const out=await output.webp({quality:88,alphaQuality:100,effort:6}).toBuffer();
 fs.writeFileSync(dest,out); const m=await sharp(out).metadata();
 // Rebuild geometry while keeping every existing UUID and import setting.
 if(oldMeta)fs.unlinkSync(dest+'.meta');
 A.imageMeta(dest,m.width,m.height,borders);
 const meta=JSON.parse(fs.readFileSync(dest+'.meta'));
 if(oldMeta){const id=oldMeta.uuid;meta.uuid=id;for(const [k,v]of Object.entries(meta.subMetas)){v.uuid=id+'@'+k;if(k==='6c48a')v.userData.imageUuidOrDatabaseUri=id;else v.userData.imageUuidOrDatabaseUri=id+'@6c48a';}meta.userData.redirect=id+'@f9941';}
 Object.assign(meta.subMetas.f9941.userData,{borderLeft:borders.left||0,borderRight:borders.right||0,borderTop:borders.top||0,borderBottom:borders.bottom||0,packable:false});
 fs.writeFileSync(dest+'.meta',JSON.stringify(meta,null,2)+'\n');
 rows.push({key,source,sourceBytes:fs.statSync(source).size,sourceSha256:digest(fs.readFileSync(source)),crop:rect,path:dest,width:m.width,height:m.height,bytes:out.length,sha256:digest(out),encoding:'webp',quality:88,alphaQuality:100});
}
(async()=>{
 A.directory(shared);
 const icons=[['shop','map-hud-ui/art/shop'],['camp','map-hud-ui/art/camp'],['backpack','map-features/icons/backpack'],['world','world-map-ui/ui/nav_world_v2'],['daily','map-features/icons/signin'],['wheel','map-features/icons/spin'],['tasks','growth-ui/art/IC-04'],['gifts','map-features/icons/gifts'],['workshop','growth-ui/art/NAV-workshop'],['collection','growth-ui/art/IC-03'],['commissions','growth-ui/art/IC-05'],['milestones','growth-ui/art/IC-06'],['orchard','map-features/icons/orchard'],['levelmap','world-map-ui/ui/nav_gardens_v2'],['coin','map-hud-ui/art/coin'],['stamina','map-hud-ui/art/stamina']];
 const im=await sharp(archive+'/masters/icons.png').metadata();
 for(let i=0;i<icons.length;i++){const x=Math.floor(i%4*im.width/4),y=Math.floor(Math.floor(i/4)*im.height/4);
  // The coin crosses the atlas row boundary; the regular cell cuts off its upper rim.
  const crop=icons[i][0]==='coin'?[628,882,280,278]:[x,y,Math.floor((i%4+1)*im.width/4)-x,Math.floor((Math.floor(i/4)+1)*im.height/4)-y];
  await exportArt(icons[i][0],'icons',crop,'assets/bundles/'+icons[i][1]+'.webp',176);}
 const surfaces=[['title',[30,0,730,300],560,{}],['primary',[800,50,720,195],400,{left:36,right:54,top:12,bottom:12}],['secondary',[50,305,720,180],400,{left:34,right:34,top:12,bottom:12}],['tab',[850,310,620,170],280,{left:24,right:24,top:12,bottom:12}],['tab-selected',[130,560,570,200],280,{left:30,right:30,top:12,bottom:12}],['card',[790,480,720,370],480,{left:42,right:42,top:42,bottom:42}],['quantity',[260,865,290,140],160,{left:32,right:32,top:10,bottom:10}],['dish',[870,865,610,140],240,{}]];
 for(const [key,rect,max,b]of surfaces)await exportArt(key,'surfaces',rect,shared+'/'+key+'.webp',max,b);
 const utility=[['navigation',[20,30,820,170],720,{}],['nav-selected',[950,0,500,210],240,{}],['dialog',[200,205,470,440],480,{left:38,right:38,top:38,bottom:38}],['close',[1030,290,290,270],100,{}],['track',[80,665,710,85],400,{left:12,right:12,top:7,bottom:7}],['fill',[860,670,610,75],400,{left:10,right:10,top:6,bottom:6}],['portrait-rim',[280,750,300,270],240,{}],['status',[835,815,660,155],480,{left:42,right:42,top:12,bottom:12}]];
 for(const [key,rect,max,b]of utility)await exportArt(key,'utility',rect,shared+'/'+key+'.webp',max,b);
 for(const [key,rect,dest,max]of [['craft-tray',[0,0,860,490],shared+'/craft-tray.webp',560],['hint',[870,0,665,500],'assets/bundles/growth-ui/art/BT-01.webp',240],['hammer',[0,510,860,510],'assets/bundles/growth-ui/art/BT-02.webp',240],['shuffle',[870,510,665,510],'assets/bundles/growth-ui/art/BT-03.webp',240]])await exportArt(key,'craft-tools',rect,dest,max);
 fs.writeFileSync(archive+'/asset-manifest.json',JSON.stringify({version:1,rows,totalBytes:rows.reduce((n,r)=>n+r.bytes,0)},null,2)+'\n');
 const catalogFile='assets/bundles/growth-ui/catalog.json',catalog=JSON.parse(fs.readFileSync(catalogFile));
 for(const row of rows){if(!row.path.startsWith(shared))continue;const id='PAV-'+row.key;catalog.assets=catalog.assets.filter(a=>a.id!==id);catalog.assets.push({id,bundle:'dialog-ui',path:'pavilion/'+row.key,width:row.width,height:row.height});}
 for(const row of rows){const current=catalog.assets.find(a=>'assets/bundles/'+a.bundle+'/'+a.path+'.webp'===row.path);if(current){current.width=row.width;current.height=row.height;}}
 const aliases={ 'PAV-shop':icons[0][1],'PAV-camp':icons[1][1],'PAV-backpack':icons[2][1],'PAV-world':icons[3][1],'PAV-daily':icons[4][1],'PAV-wheel':icons[5][1],'PAV-gifts':icons[7][1],'PAV-orchard':icons[12][1],'PAV-levelmap':icons[13][1],'PAV-coin':icons[14][1]};
 for(const [id,p]of Object.entries(aliases)){const row=rows.find(r=>r.path==='assets/bundles/'+p+'.webp');catalog.assets=catalog.assets.filter(a=>a.id!==id);catalog.assets.push({id,bundle:p.split('/')[0],path:p.split('/').slice(1).join('/'),width:row.width,height:row.height});}
 fs.writeFileSync(catalogFile,JSON.stringify(catalog,null,2)+'\n');console.log('Exported',rows.length,'assets;',rows.reduce((n,r)=>n+r.bytes,0),'bytes');
})();
