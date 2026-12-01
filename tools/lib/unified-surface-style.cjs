/** Offline semantic surface mapping; item identity and business icons remain untouched. */
const {frame,color,script}=require('./cocos-ui-authoring.cjs');
const {imageFile,ink,muted}=require('./unified-ui-authoring.cjs');
const {art}=require('./growth-ui-editor.cjs');
const pairs=[['PAV-title','title'],['PAV-card','panel'],['PAV-dialog','panel'],['PAV-primary','primary'],['PAV-secondary','secondary'],['PAV-tab','secondary'],['PAV-tab-selected','primary'],['PAV-quantity','secondary'],['PAV-status','secondary'],['PAV-track','secondary'],['PAV-fill','primary'],['PAV-navigation','navigation'],['PAV-close','round'],['UI-R01','primary'],['UI-R02','secondary']];
const replacements=new Map(pairs.map(([old,key])=>[frame(art(old)).__uuid__,frame(imageFile(key)).__uuid__]));
function reskinSurfaces(a){
 const walk=v=>{if(Array.isArray(v))return v.forEach(walk);if(!v||typeof v!=='object')return;if(replacements.has(v.__uuid__))v.__uuid__=replacements.get(v.__uuid__);else Object.values(v).forEach(walk);};walk(a.d);
 for(const row of a.d){
  if(row.__type__==='cc.Label')row._color=color(/Note|Hint|Description|Recovery|Status/.test(a.d[row.node.__id__]._name)?muted:ink);
  if(row.__type__===script('GrowthSelectionStyle')){row.selectedInk=color(ink);row.normalInk=color(ink);}
  if(row.__type__===script('GrowthImageSlot')&&row.sliced)row.fitSlicedCorners=true;
 }
}
module.exports={reskinSurfaces};
