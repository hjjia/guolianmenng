#!/usr/bin/env node
/** One-time local refinement; Cocos prefabs remain the editable source after migration. */
const A=require('./lib/growth-ui-editor.cjs');
const {EditorUI:P,folder,ref,asset,frame,script,metaUuid,fs,path,root}=A;
const marker=folder+'/shop-layout-v3.json';
if(fs.existsSync(path.join(root,marker)))throw Error('本轮商店已修订，请在Cocos中编辑，禁止再次覆盖。');
if(!fs.existsSync(path.join(root,folder,'shop-layout-v2.json')))throw Error('缺少已接入的分类商店。');
const read=file=>JSON.parse(fs.readFileSync(path.join(root,file)));
const write=(file,value)=>fs.writeFileSync(path.join(root,file),JSON.stringify(value,null,2)+'\n');
function compact(a){const seen=new Set();function visit(v){if(Array.isArray(v))return v.forEach(visit);if(!v||typeof v!=='object')return;if('__id__'in v){if(!seen.has(v.__id__)){seen.add(v.__id__);visit(a[v.__id__]);}}else Object.values(v).forEach(visit);}visit(ref(0));const ids=[...seen].sort((a,b)=>a-b),m=new Map(ids.map((v,i)=>[v,i]));const rewrite=v=>Array.isArray(v)?v.map(rewrite):v&&typeof v==='object'?'__id__'in v?ref(m.get(v.__id__)):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rewrite(x)])):v;return ids.map(i=>rewrite(a[i]));}
// Fixed world filters belong to the viewport parent, outside its scrolling content.
{
 const file=folder+'/prefabs/ShopCatalog.prefab',a=read(file),view=a.find(o=>o.__type__===script('ShopCatalogView'));
 const area=a.findIndex(o=>o._name==='CatalogArea'),filters=view.worldFilters.__id__,scroll=a[view.productScroll.__id__].node.__id__;
 const previous=a[filters]._parent.__id__;a[previous]._children=a[previous]._children.filter(r=>r.__id__!==filters);
 a[filters]._parent=ref(area);a[filters]._lpos=A.vec();a[area]._children=a[area]._children.filter(r=>!['Heading','Count'].includes(a[r.__id__]._name));a[area]._children.push(ref(filters));
 for(const field of ['heading','count'])delete view[field];
 const scrollWidget=a[scroll]._components.map(r=>a[r.__id__]).find(o=>o.__type__==='cc.Widget');scrollWidget._top=0;
 const component=a.length;a.push({__type__:script('GrowthViewportFit'),_name:'',_objFlags:0,__editorExtras__:{},node:ref(area),_enabled:true,__prefab:ref(component+1),viewport:ref(scroll),headers:[ref(filters)],gap:12,topPadding:0,_id:''});
 a.push({__type__:'cc.CompPrefabInfo',fileId:'shopFixedWorldFiltersV3'});a[area]._components.push(ref(component));write(file,compact(a));
}
// Reduce the authored icon slot around its center; data binding never writes geometry.
{
 const file=folder+'/prefabs/ShopProductItem.prefab',a=read(file),item=a.find(o=>o.__type__===script('ShopProductItem'));
 const icon=a[a[item.productIcon.__id__].node.__id__],box=icon._components.map(r=>a[r.__id__]).find(o=>o.__type__==='cc.UITransform');
 icon._lpos.x+=box._contentSize.width*.125;icon._lpos.y-=box._contentSize.height*.125;box._contentSize.width*=.75;box._contentSize.height*=.75;
 const name=a[item.productName.__id__];for(const key of ['_fontSize','_actualFontSize','_lineHeight'])name[key]*=14.5/17;write(file,a);
}
// Each category is still one reusable, completely authored prefab.
{
 const scale=720/390,p=new P('ShopCategoryTab',54*scale,72*scale);
 for(const [name,id]of [['Normal','SHOP-TAB'],['Selected','SHOP-TAB-ACTIVE']]){const n=p.image(name,p.root,id,0,0,54*scale,72*scale);p.widget(n,45);if(name==='Selected')p.u.d[n]._active=false;}
 p.image('Icon',p.root,'BT-01',13.5*scale,12*scale,27*scale,27*scale);
 const caption=p.text('Caption',p.root,'道具',4*scale,46*scale,46*scale,20*scale,14.5*scale),label=p.u.d[caption]._components.find(r=>p.u.d[r.__id__].__type__==='cc.Label');
 p.u.button(p.root);p.u.comp(p.root,script('GrowthSelectionStyle'),{caption:label,normalInk:A.color('#FFF0C8'),selectedInk:A.color('#4C2D13')});p.save();
}
write(marker,{version:3,sharedViewport:true,fixedWorldFilters:true,productIconScale:.75,nameCssFontSize:14.5});A.meta(marker,'json',{ver:'1.0.0'});
console.log('Removed duplicate heading, pinned world filters, reduced product art/name and replaced category plates.');
