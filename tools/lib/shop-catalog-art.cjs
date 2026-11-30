/** Re-import approved shop art without recreating any editable Cocos hierarchy. */
const {fs,path,root,imageMeta}=require('./map-feature-authoring.cjs');
const {execFileSync}=require('node:child_process'),crypto=require('node:crypto');
function importShopArt(records){
 const base='docs/game-renewal/designs/shop-modular-v1',folder='assets/bundles/growth-ui/art';
 for(const [id,source,width,height]of [['SHOP-BG',base+'/sources/background-wood-v2.png',720,1126],['SHOP-ITEM',base+'/sources/single-product-wood-v4.png',384,543],['SHOP-TAB',base+'/sources/sidebar-tab-normal-v3.png',128,171],['SHOP-TAB-ACTIVE',base+'/sources/sidebar-tab-selected-v3.png',128,171],['SHOP-AVATAR-CARD',base+'/sources/avatar-card-v4.png',320,391],['SHOP-OPEN-TRAY',base+'/sources/open-tray-v4.png',256,146]]){
  const target=folder+'/'+id+'.webp',src=path.join(root,source),dest=path.join(root,target);
  if(id==='SHOP-BG')execFileSync('cwebp',['-quiet','-q','88','-m','6','-resize','720','0',src,'-o',dest]);else execFileSync('cwebp',['-quiet','-q',id==='SHOP-ITEM'?'92':'90','-alpha_q','100','-exact','-resize',String(width),'0',src,'-o',dest]);
  require('./growth-art-repair.cjs').refreshMeta(target,width,height);
  const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  records.push({id,bundle:'growth-ui',path:'art/'+id,source,target,width,height,codec:id==='SHOP-BG'?'webp88-native720-proportional':id==='SHOP-ITEM'?'webp92-alpha100':'webp90-alpha100',beforeBytes:fs.statSync(src).size,afterBytes:fs.statSync(dest).size,sourceSha256:sha(src),outputSha256:sha(dest)});
 }
}
module.exports={importShopArt};
