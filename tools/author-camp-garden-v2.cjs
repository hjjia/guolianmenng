#!/usr/bin/env node
/** One-time, native-only upgrade. Retained file IDs and authored scene poses are preserved. */
const A=require('./lib/pavilion-visual-authoring.cjs');
const {Pavilion,ref,asset,script,metaUuid,fs,folder,meta,vec}=A;
const {UI}=require('./lib/cocos-ui-authoring.cjs');
for(const name of ['CampGardenCatalog','CampGardenLegacy'])meta('assets/scripts/gameplay/application/'+name+'.ts','typescript');
meta('assets/scripts/ui/gameplay/CampGardenOrdersView.ts','typescript');
const read=file=>JSON.parse(fs.readFileSync(file));
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
const targets=['CampGardenPlot','CampGarden','CampHomePage'];
const home=read(folder+'/prefabs/CampHomePage.prefab');
if(home.some(row=>row.__type__===script('CampGardenView')&&row.cropButtons?.length))throw Error('营地v2已接入，请直接在Creator中调整原生资产。');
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
function upgradePlot(p,view){
    const d=p.u.d,r=view.node.__id__,bloom=view.stages[5].__id__,moon=node(d,bloom,'Plant');
    const daisy=p.image('DaisyFlower',bloom,'GF-daisy-bloom',46,-9,108,114),bell=p.image('BellFlower',bloom,'GF-bell-bloom',46,-9,108,114);
    const caption=p.text('CropName',r,'月露花',10,95,108,24,20);
    view.cropCaption=reference(d,caption,'cc.Label');view.flowers=[ref(moon),ref(daisy),ref(bell)];
    view.stages.forEach((r,i)=>d[r.__id__]._active=i===1);d[daisy]._active=d[bell]._active=false;
    d[d[view.fertilizer.__id__].node.__id__]._active=false;
}
function upgradeGarden(p,view){
    const d=p.u.d,r=view.node.__id__,box=n=>comp(d,n,'cc.UITransform');
    const header=node(d,r,'GardenHeader');box(header)._contentSize.height=68;
    const headerCard=node(d,header,'Card');box(headerCard)._contentSize.height=68;
    const stock=d[view.stock.__id__],task=d[view.task.__id__];
    d[stock.node.__id__]._lpos.y=-5;stock._fontSize=stock._actualFontSize=28;stock._lineHeight=34;
    d[task.node.__id__]._lpos.y=-38;box(task.node.__id__)._contentSize.height=26;task._fontSize=task._actualFontSize=22;task._lineHeight=28;
    const viewport=node(d,r,'FieldViewport');d[viewport]._lpos.y=-156;box(viewport)._contentSize.height=292;
    const order=d[view.order.__id__].node.__id__;d[order]._name='GardenOrders';d[order]._lpos=vec(16,-454);
    box(order)._contentSize={__type__:'cc.Size',width:328,height:44};
    const orderLabel=d[view.orderCaption.__id__];orderLabel._string='花束订单';orderLabel._fontSize=orderLabel._actualFontSize=26;orderLabel._lineHeight=32;
    const shop=p.button('GardenShop',r,'花种商店',356,454,308,44,true,26);view.shop=reference(d,shop,'cc.Button');
    view.cropButtons=[];view.cropNames=[];view.cropStocks=[];view.cropTimes=[];view.cropSelected=[];
    for(const [i,[id,name,art,time]]of [['moon','月露花','GF-bloom','2小时'],['daisy','晨露雏菊','GF-daisy-bloom','30分钟'],['bell','星铃花','GF-bell-bloom','6小时']].entries()){
        const row=p.node('Crop_'+id,r,i*228,76,216,76);
        const selected=p.capsule('Selected',row,0,0,216,76,true);
        p.card('Face',row,4,4,208,68);p.image('CropIcon',row,art,8,8,48,60);
        const label=p.text('CropTitle',row,name,60,1,148,28,24),owned=p.text('CropStock',row,'种 0 · 花 0',60,28,148,24,21),clock=p.muted(p.text('CropTime',row,time,60,51,148,22,19));
        view.cropButtons.push(ref(p.u.button(row)));view.cropNames.push(reference(d,label,'cc.Label'));view.cropStocks.push(reference(d,owned,'cc.Label'));view.cropTimes.push(reference(d,clock,'cc.Label'));view.cropSelected.push(ref(selected));
        d[selected]._active=i===0;
    }
}
const results=[];
for(const name of targets){
    const file=folder+'/prefabs/'+name+'.prefab',data=name==='CampHomePage'?home:read(file),p=editor(name,data);
    const plots=data.filter(row=>row.__type__===script('CampGardenPlotView')),gardens=data.filter(row=>row.__type__===script('CampGardenView'));
    plots.forEach(view=>upgradePlot(p,view));gardens.forEach(view=>upgradeGarden(p,view));
    results.push([file,compact(p.u.finish())]);
}
// An editable, lazily loaded body inside the same inherited DialogShell as other activities.
{
    const data=read(folder+'/prefabs/QuestActivityDialog.prefab'),p=editor('GardenOrdersDialog',data);
    data[0]._name=data[1]._name='GardenOrdersDialog';
    for(const row of data)if(row.__type__==='CCPropertyOverrideInfo'&&row.propertyPath?.[0]==='_string'&&row.value==='每日任务')row.value='花束订单';
    const content=data.findIndex(row=>row.__type__==='cc.Node'&&row._name==='ModalContent');data[content]._children=[];
    comp(data,content,'cc.UITransform')._contentSize={__type__:'cc.Size',width:542.769,height:620};
    const shell=data.find(row=>row.__type__===script('GrowthDialogShell'));shell.bodyHeight=640;
    const intro=p.muted(p.text('OrderIntroduction',content,'花慢慢种，订单一直等你',10,0,520,36,24));
    const view={titles:[],requirements:[],rewards:[],hints:[],deliveries:[]};
    for(let i=0;i<3;i++){
        const card=p.card('GardenOrder_'+i,content,10,44+i*188,520,176);
        const title=p.left(p.text('OrderTitle',card,'花束订单',18,8,480,34,29));
        const need=p.left(p.text('OrderNeeds',card,'月露花 0/3',18,47,484,34,24));
        const reward=p.left(p.text('OrderReward',card,'270金币＋花肥 1',18,88,300,32,25));
        const hint=p.muted(p.left(p.text('OrderHint',card,'订单一直保留，种好再来',18,125,304,30,21)));
        const button=p.button('DeliverOrder_'+i,card,'交付花束',346,112,156,48,true,25);
        view.titles.push(reference(data,title,'cc.Label'));view.requirements.push(reference(data,need,'cc.Label'));view.rewards.push(reference(data,reward,'cc.Label'));view.hints.push(reference(data,hint,'cc.Label'));view.deliveries.push(reference(data,button,'cc.Button'));
    }
    p.u.comp(1,script('CampGardenOrdersView'),view);results.push([folder+'/prefabs/GardenOrdersDialog.prefab',compact(p.u.finish())]);
}
for(const [file,data]of results){write(file,data);meta(file,'prefab');}
const uiFile=folder+'/prefabs/CampUI.prefab',ui=read(uiFile),editorView=ui.find(row=>row.__type__===script('GrowthEditorView'));
editorView.templateKeys.push('GardenOrdersDialog');editorView.templates.push(null);editorView.previewTemplates.push(asset(metaUuid(folder+'/prefabs/GardenOrdersDialog.prefab'),'cc.Prefab'));write(uiFile,ui);
const catalogFile=folder+'/shop-catalog.json',catalog=read(catalogFile);
const {CAMP_GARDEN_PRODUCTS}=require('../temp/gameplay-tests/gameplay/application/CampGardenCatalog.js');
catalog.categories.splice(1,0,{id:'planting',name:'花种',heading:'花种与花肥',icon:'GF-seeds'});
for(const product of CAMP_GARDEN_PRODUCTS)catalog.products.push({id:product.id,categoryId:'planting',kind:'garden',title:product.name,icon:product.art,amount:product.amount,price:{currency:'coins',amount:product.coins,icon:'CU-01',name:'金币'},description:product.description,summary:'营地种植补给',action:'purchase',permanent:false});
write(catalogFile,catalog);
console.log(JSON.stringify({nativePrefabs:results.length,plots:18,crops:3,orderCards:3,shopProducts:CAMP_GARDEN_PRODUCTS.length}));
