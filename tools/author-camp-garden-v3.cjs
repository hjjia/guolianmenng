#!/usr/bin/env node
/** One-time native asset migration: six flower choices and six scrollable orders. */
const {Pavilion,ref,script,fs,folder}=require('./lib/pavilion-visual-authoring.cjs');
const {UI}=require('./lib/cocos-ui-authoring.cjs');
const {CAMP_CROPS,CAMP_GARDEN_PRODUCTS}=require('../temp/gameplay-tests/gameplay/application/CampGardenCatalog.js');
const read=file=>JSON.parse(fs.readFileSync(file));
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
function editor(name,data){const p=new Pavilion(name);p.u=new UI(name,720,1400);p.u.d=data;p.root=1;return p;}
function node(data,parent,name){return data[parent]._children.map(r=>r.__id__).find(id=>data[id]._name===name);}
function comp(data,n,type){return data[n]._components.map(r=>data[r.__id__]).find(row=>row.__type__===type);}
function reference(data,n,type){return data[n]._components.find(r=>data[r.__id__].__type__===type);}
function compact(data){
    const used=new Set();function visit(value){if(Array.isArray(value))return value.forEach(visit);if(!value||typeof value!=='object')return;if('__id__'in value){if(!data[value.__id__])throw Error('无效原生引用 '+value.__id__);if(!used.has(value.__id__)){used.add(value.__id__);visit(data[value.__id__]);}}else Object.values(value).forEach(visit);}
    visit(ref(0));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((id,i)=>[id,i]));
    function rewrite(value){return Array.isArray(value)?value.map(rewrite):value&&typeof value==='object'?'__id__'in value?ref(map.get(value.__id__)):Object.fromEntries(Object.entries(value).map(([key,v])=>[key,rewrite(v)])):value;}
    return ids.map(id=>rewrite(data[id]));
}
const home=read(folder+'/prefabs/CampHomePage.prefab');
if(home.some(row=>row.__type__===script('CampGardenView')&&row.cropButtons?.length===6))throw Error('六种花已接入，请在Creator中调整原生资产。');
const results=[];
for(const name of ['CampGardenPlot','CampGarden','CampHomePage']){
 const file=folder+'/prefabs/'+name+'.prefab',data=name==='CampHomePage'?home:read(file),p=editor(name,data);
 for(const view of data.filter(row=>row.__type__===script('CampGardenPlotView'))){
  const bloom=view.stages[5].__id__;
  for(const crop of CAMP_CROPS.slice(3)){
   const n=p.image(crop.id+'Flower',bloom,crop.art,46,-9,108,114);data[n]._active=false;view.flowers.push(ref(n));
  }
 }
 for(const view of data.filter(row=>row.__type__===script('CampGardenView'))){
  const root=view.node.__id__,scroll=p.scroll('CropViewport',root,0,76,680,76,76);
  Object.assign(comp(data,scroll.node,'cc.ScrollView'),{horizontal:true,vertical:false});
  comp(data,scroll.content,'cc.UITransform')._contentSize.width=6*228-12;
  for(const button of view.cropButtons){const n=data[button.__id__].node.__id__;data[root]._children=data[root]._children.filter(row=>row.__id__!==n);data[scroll.content]._children.push(ref(n));data[n]._parent=ref(scroll.content);data[n]._lpos.y=0;}
  CAMP_CROPS.slice(3).forEach((crop,j)=>{
   const i=j+3,row=p.node('Crop_'+crop.id,scroll.content,i*228,0,216,76),selected=p.capsule('Selected',row,0,0,216,76,true);
   p.card('Face',row,4,4,208,68);p.image('CropIcon',row,crop.art,8,8,48,60);
   const title=p.text('CropTitle',row,crop.name,60,1,148,28,24),owned=p.text('CropStock',row,'种 0 · 花 0',60,28,148,24,21),time=p.muted(p.text('CropTime',row,crop.growMs/3600000+'小时',60,51,148,22,19));
   view.cropButtons.push(ref(p.u.button(row)));view.cropNames.push(reference(data,title,'cc.Label'));view.cropStocks.push(reference(data,owned,'cc.Label'));view.cropTimes.push(reference(data,time,'cc.Label'));view.cropSelected.push(ref(selected));data[selected]._active=false;
  });
  const header=node(data,root,'GardenHeader');comp(data,data[view.task.__id__].node.__id__,'cc.UITransform')._contentSize.width=510;
  p.muted(p.text('CropScrollHint',header,'左右滑动选花',524,38,148,26,20));
 }
 results.push([file,compact(p.u.finish())]);
}
{
 const file=folder+'/prefabs/GardenOrdersDialog.prefab',data=read(file),p=editor('GardenOrdersDialog',data),view=data.find(row=>row.__type__===script('CampGardenOrdersView'));
 const content=data.findIndex(row=>row.__type__==='cc.Node'&&row._name==='ModalContent');comp(data,content,'cc.UITransform')._contentSize.height=1184;
 const intro=node(data,content,'OrderIntroduction');comp(data,intro,'cc.Label')._string='花慢慢种，向上滑看更多订单';
 // Give the longer first-order seed gift its own line without squeezing its action.
 for(const caption of view.hints)comp(data,data[caption.__id__].node.__id__,'cc.UITransform')._contentSize.width=320;
 for(let i=3;i<6;i++){
  const card=p.card('GardenOrder_'+i,content,10,44+i*188,520,176);
  const title=p.left(p.text('OrderTitle',card,'花束订单',18,8,480,34,29));
  const need=p.left(p.text('OrderNeeds',card,'玉露兰 0/2',18,47,484,34,24));
  const reward=p.left(p.text('OrderReward',card,'800金币＋花肥 1',18,88,300,32,25));
  const hint=p.muted(p.left(p.text('OrderHint',card,'订单一直保留，种好再来',18,125,320,30,21)));
  const button=p.button('DeliverOrder_'+i,card,'交付花束',346,112,156,48,true,25);
  view.titles.push(reference(data,title,'cc.Label'));view.requirements.push(reference(data,need,'cc.Label'));view.rewards.push(reference(data,reward,'cc.Label'));view.hints.push(reference(data,hint,'cc.Label'));view.deliveries.push(reference(data,button,'cc.Button'));
 }
 results.push([file,compact(p.u.finish())]);
}
for(const [file,data]of results)write(file,data);
const file=folder+'/shop-catalog.json',catalog=read(file);
for(const product of CAMP_GARDEN_PRODUCTS){
 const previous=catalog.products.find(row=>row.id===product.id);
 const row={...previous,id:product.id,categoryId:'planting',kind:'garden',title:product.name,icon:product.art,amount:product.amount,price:{currency:'coins',amount:product.coins,icon:'CU-01',name:'金币'},description:product.description,summary:'营地种植补给',action:'purchase',permanent:false};
 if(previous)Object.assign(previous,row);else catalog.products.push(row);
}
write(file,catalog);console.log(JSON.stringify({prefabs:results.length,crops:CAMP_CROPS.length,orders:6,shopProducts:CAMP_GARDEN_PRODUCTS.length}));
