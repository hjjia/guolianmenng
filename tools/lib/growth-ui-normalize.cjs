/** Serialize commerce prefabs at the game's native 720px design resolution. */
const {fs,path,root}=require('./map-feature-authoring.cjs');
const {script}=require('./cocos-ui-authoring.cjs');
const SCALE=720/390;
function normalizeGrowthUI(folder){
 const keep=new Set(['StaminaOfferControls','AvatarFrame','RegionalArrival']);
 for(const file of fs.readdirSync(path.join(root,folder,'prefabs')).filter(f=>f.endsWith('.prefab'))){
  if(keep.has(file.slice(0,-7)))continue;
  const full=path.join(root,folder,'prefabs',file),data=JSON.parse(fs.readFileSync(full));
  const multiply=(o,keys)=>{for(const key of keys)if(typeof o[key]==='number')o[key]=Math.round(o[key]*SCALE*1000)/1000;};
  for(const o of data){
   if(o.__type__==='cc.Node'&&o._lpos)multiply(o._lpos,['x','y']);
   if(o.__type__==='cc.UITransform')multiply(o._contentSize,['width','height']);
   if(o.__type__==='cc.Label')multiply(o,['_fontSize','_actualFontSize','_lineHeight']);
   if(o.__type__==='cc.LabelOutline')multiply(o,['_width']);
   if(o.__type__==='cc.Widget'){
    for(const key of ['Left','Right','Top','Bottom','HorizontalCenter','VerticalCenter'])if(o['_isAbs'+key]!==false)multiply(o,['_'+key[0].toLowerCase()+key.slice(1)]);
    multiply(o,['_originalWidth','_originalHeight']);
   }
   if(o.__type__==='cc.Layout'){multiply(o,['_paddingLeft','_paddingRight','_paddingTop','_paddingBottom','_spacingX','_spacingY']);for(const k of ['_cellSize','_layoutSize'])if(o[k])multiply(o[k],['width','height']);}
   if(o.__type__===script('GrowthEditorView'))multiply(o,['designWidth']);
   if(o.__type__===script('GrowthFrameFit'))multiply(o,['minimumHeight','paddingTop','paddingBottom']);
   if(o.__type__===script('GrowthModalFit'))multiply(o,['edgeMargin']);
  }
  fs.writeFileSync(full,JSON.stringify(data,null,2)+'\n');
 }
 for(const file of ['RewardFlightShop','RewardFlightCamp']){
  const full=path.join(root,folder,'animations',file+'.anim'),data=JSON.parse(fs.readFileSync(full));
  for(const t of data[0]._tracks){const track=data[t.__id__],binding=data[track._binding.path.__id__];if(binding._paths.at(-1)!=='position')continue;for(const c of track._channels)for(const v of data[data[c.__id__]._curve.__id__]._values)v.value*=SCALE;}
  fs.writeFileSync(full,JSON.stringify(data,null,2)+'\n');
 }
}
module.exports={normalizeGrowthUI};
