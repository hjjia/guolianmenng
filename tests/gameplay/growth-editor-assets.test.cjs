const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),folder='assets/bundles/growth-ui',read=file=>JSON.parse(fs.readFileSync(path.join(root,file))),prefabs=[folder+'/prefabs','assets/bundles/camp-scenes/ui','assets/bundles/camp-scenes/pages'].flatMap(dir=>fs.readdirSync(path.join(root,dir)).filter(f=>f.endsWith('.prefab')).map(f=>dir+'/'+f));
const {script}=require('../../tools/lib/cocos-ui-authoring.cjs');
test('commerce lists own native scroll views and the camp owns an editable responsive scene',()=>{
 const build=require('../../tools/config/gameplay-build.json');
 for(const name of ['Shop','Backpack','Camp',...Object.keys(build.sceneSources)]){
  const scene=read(build.sceneSources[name]||'assets/scenes/'+name+'.scene'),file=(build.sceneSources[name]?'assets/bundles/camp-scenes/ui/':folder+'/prefabs/')+name+'UI.prefab',ui=read(file),uuid=read(file+'.meta').uuid;
  assert.ok(scene.some(o=>o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__===uuid));
  const view=ui.find(o=>o.__type__===script('GrowthEditorView'));assert.ok(view?.pages.length);assert.equal(view.pageKeys.length,view.pages.length);
  const components=(data,index)=>{const node=data[index];let result=(node._components||[]).map(c=>data[c.__id__]);const nested=data[node._prefab?.__id__]?.asset?.__uuid__;
   if(!node._children&&nested){const source=prefabs.find(f=>read(f+'.meta').uuid===nested);assert.ok(source,'nested page must be an editable prefab');const saved=read(source);return components(saved,saved[0].data.__id__);}
   for(const child of node._children||[])result.push(...components(data,child.__id__));return result;};
  for(const [index,page]of view.pages.entries()){
   assert.equal(ui[page.__id__].__type__,'cc.Node');const owned=components(ui,page.__id__);
   if(name==='Camp'&&view.pageKeys[index]==='camp'){
    assert.ok(owned.some(o=>o.__type__===script('CampHomeView')));
    assert.ok(owned.some(o=>o.__type__===script('CampSceneFit')&&o.content));
   }else assert.ok(owned.some(o=>o.__type__==='cc.ScrollView'),'list pages own native scroll viewports');
  }
  assert.ok(components(ui,ui[0].data.__id__).filter(o=>o.__type__==='cc.Label').length>=6,'native labels may be inherited from shared prefabs');
 }
});
test('hub business code binds authored nodes without factories, geometry, fonts or tween timelines',()=>{
 for(const name of ['GrowthHubController','GrowthHubView','GrowthBindings','GrowthAppearance','ShopProductItem','ShopCatalogView']){
  const source=fs.readFileSync(path.join(root,'assets/scripts/ui/gameplay/'+name+'.ts'),'utf8');
  assert.doesNotMatch(source,/new\s+Node\s*\(|\btween\s*\(|\.addComponent\s*\(|\.setPosition\s*\(|\.setScale\s*\(|\.setContentSize\s*\(|\.fontSize\s*=/,name);
 }
 assert.equal(fs.existsSync(path.join(root,'assets/scripts/ui/gameplay/GrowthPainter.ts')),false);
 assert.doesNotMatch(fs.readFileSync(path.join(root,'assets/scripts/ui/gameplay/GrowthAssets.ts'),'utf8'),/new\s+SpriteFrame|new\s+Rect/);
});
test('shop shares one product viewport and the complete product item owns its art and all data fields',()=>{
 const ui=read(folder+'/prefabs/ShopCatalog.prefab'),item=read(folder+'/prefabs/ShopProductItem.prefab');
 const catalog=ui.find(o=>o.__type__===script('ShopCatalogView'));
 assert.ok(catalog.productScroll&&catalog.categoryList&&catalog.productList);
 assert.equal(ui.filter(o=>o.__type__==='cc.ScrollView').length,2);
 assert.equal(ui.filter(o=>/^Page_/.test(o._name||'')).length,0);
 assert.equal(ui.some(o=>o._name==='Heading'||o._name==='Count'),false);
 const scrollNode=ui[ui[catalog.productScroll.__id__].node.__id__],filters=ui[catalog.worldFilters.__id__];
 let ancestor=filters;while(ancestor?._parent){assert.notEqual(ancestor._parent.__id__,ui[catalog.productScroll.__id__]._content.__id__,'world filters must remain outside the scrolling content');ancestor=ui[ancestor._parent.__id__];}
 assert.equal(ui[catalog.productList.__id__].itemTemplate.__uuid__,read(folder+'/prefabs/ShopProductItem.prefab.meta').uuid);
 const binding=item.find(o=>o.__type__===script('ShopProductItem'));
 for(const field of ['productName','productIcon','currencyIcon','price','buyButton'])assert.ok(binding[field]?.__id__>0,field);
 assert.ok(binding.stateCaption?.__id__>0,'condition text owns a separate full-width native label');
 assert.ok(binding.quantity?.__id__>0&&binding.quantityBadge?.__id__>0,'each consumable exposes its actual pack contents');
 assert.ok(binding.detailButton?.__id__>0,'the complete product card opens its confirmation');
 assert.equal(item.filter(o=>o.__type__==='cc.Label').length,4,'name, price, condition text and quantity have separate native bounds');
 const panel=item.find(o=>o._name==='Panel');assert.ok(panel);const background=item[panel._children[0].__id__],slot=background._components.map(r=>item[r.__id__]).find(o=>o.__type__===script('GrowthImageSlot'));assert.ok(slot?.sliced);assert.equal(item[slot.artwork.__id__]._type,1);
 const shop=read(folder+'/prefabs/ShopUI.prefab'),backdrop=shop.find(o=>o._name==='GardenBackdrop'),cover=backdrop._components.map(r=>shop[r.__id__]).find(o=>o.__type__===script('GrowthImageSlot'));
 assert.equal(cover.cover,true);assert.equal(cover.vertical,false);
});
test('shop has separate native portrait, stamina and cosmetic templates with authored status controls',()=>{
 const ui=read(folder+'/prefabs/ShopCatalog.prefab'),view=ui.find(o=>o.__type__===script('ShopCatalogView'));
 assert.equal(view.avatarItemTemplate.__uuid__,read(folder+'/prefabs/ShopAvatarItem.prefab.meta').uuid);
 for(const name of ['ShopProductItem','ShopAvatarItem','ShopStaminaItem','ShopCosmeticItem']){
  const data=read(folder+'/prefabs/'+name+'.prefab');
  const item=data.find(o=>o.__type__===script('ShopProductItem'));assert.ok(item.buyButton&&item.price);
  if(name==='ShopStaminaItem'){assert.equal(item.illustrations.length,2);assert.ok(item.availability);}else if(name!=='ShopProductItem'){assert.ok(item.ownedTag);assert.ok(item.kindLabel&&item.permanentTag);}
  assert.ok(!data.some(o=>o.__type__==='cc.Label'&&/永久拥有/.test(o._string)));
 }
});
test('commerce dialog bodies inherit the approved native ivory shell while retaining their existing content',()=>{
 const uuid=read(folder+'/prefabs/UnifiedDialogShell.prefab.meta').uuid;
 const shell=read(folder+'/prefabs/UnifiedDialogShell.prefab');
 assert.equal(shell.find(o=>o.__type__===script('DialogSkinFrame')).useAuthoredLayout,true);
 for(const name of ['PurchaseDialog','CraftDialog','CraftSuccessDialog','AvatarDialog','RedeemDialog','SourceDialog','BagItemDialog','CosmeticDialog','StaminaDialog','CoinLifeDialog']){
  const data=read(folder+'/prefabs/'+name+'.prefab');
  assert.ok(data.some(o=>o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__===uuid),name);
  assert.ok(data.some(o=>o.__type__===script('GrowthDialogShell')),name);
  assert.ok(data.some(o=>o._name==='ModalScroll')&&data.some(o=>o._name==='ModalContent'),name+' retains its scroll and transaction body');
  assert.ok(!data.some(o=>o._name==='WholePaper'||o._name==='TitleRibbon'),name);
 }
});
test('dynamic lists use serialized item prefabs and Layout components instead of business positions',()=>{
 const ids=new Set(prefabs.map(file=>read(file+'.meta').uuid));let lists=0;
 for(const file of prefabs){const data=read(file);for(const component of data.filter(o=>o.__type__===script('GrowthList'))){lists++;assert.ok(ids.has(component.itemTemplate?.__uuid__),file);const node=data[component.node.__id__];assert.ok(node._components.some(r=>data[r.__id__].__type__==='cc.Layout'));}}
 assert.ok(lists>=7);
});
test('native animation clips have valid editable tracks and all eight wheel results are assigned',()=>{
 for(const file of ['WheelActivityDialog']){
  const wheel=read(folder+'/prefabs/'+file+'.prefab'),node=name=>wheel.find(o=>o._name===name&&o.__type__==='cc.Node');
  const pivot=node('WheelPivot'),origin=node('WheelOrigin'),mask=node('WheelRotorMask'),outer=wheel[mask._parent.__id__];
  assert.equal(wheel[pivot._parent.__id__],origin);assert.equal(wheel[origin._parent.__id__],mask);
  assert.ok(mask._components.some(r=>wheel[r.__id__].__type__==='cc.Mask'&&wheel[r.__id__]._type===1));
  for(const name of ['WheelRim','WheelHubMask','WheelPointer','WheelStand'])assert.equal(wheel[node(name)._parent.__id__],outer);
  assert.equal(pivot._components.map(r=>wheel[r.__id__]).find(o=>o.__type__==='cc.Animation')._clips.length,8);
 }
 for(let i=0;i<8;i++){
  const clip=read(folder+'/animations/WheelTurn'+i+'.anim'),keys=clip.find(o=>o.__type__==='cc.RealCurve')._values;
  assert.equal(keys[0].value,0);assert.equal(keys[0].rightTangent,0);
  assert.equal(keys.at(-1).value,4*360+i*45);assert.equal(keys.at(-1).leftTangent,0);
  assert.ok(keys.every((key,index)=>key.interpolationMode===2&&(!index||key.value>keys[index-1].value)));
 }
 for(const file of fs.readdirSync(path.join(root,folder,'animations')).filter(n=>n.endsWith('.anim'))){const data=read(folder+'/animations/'+file),clip=data[0];assert.equal(clip.__type__,'cc.AnimationClip');assert.ok(clip._duration>0);for(const ref of clip._tracks){const track=data[ref.__id__],channels=track.__type__==='cc.animation.RealTrack'?[track._channel]:track._channels;assert.ok(channels.length);for(const channel of channels){const curve=data[data[channel.__id__]._curve.__id__];assert.equal(curve._times.length,curve._values.length);assert.ok(curve._times.length>=2);}}}
});
test('the one-time authoring tool refuses to overwrite assets already maintained in the editor',()=>{
 const hashes=()=>prefabs.map(p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex'));
 const before=hashes(),result=spawnSync(process.execPath,['tools/author-growth-scenes.cjs'],{cwd:root,encoding:'utf8'});assert.notEqual(result.status,0);assert.match(result.stderr,/保留Cocos中的调整/);assert.deepEqual(hashes(),before);
});
test('editing modal height in Cocos is preserved while runtime viewport clamping remains reversible',()=>{
 const version=require('../../package.json').creator.version,candidates=[process.env.COCOS_TYPESCRIPT_PATH&&path.resolve(process.env.COCOS_TYPESCRIPT_PATH,'../..'),path.join(root,'node_modules/typescript'),`/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript`].filter(Boolean),compiler=candidates.find(p=>fs.existsSync(path.join(p,'lib/typescript.js')));assert.ok(compiler,'Cocos TypeScript compiler is required');
 const ts=require(compiler),file=path.join(root,'assets/scripts/ui/gameplay/GrowthModalFit.ts'),source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019,experimentalDecorators:true}}).outputText;
 function load(editor){class Component{enabled=true;}class Node{}class UITransform{}class Widget{}const decorator=(...args)=>args.length>=2?undefined:()=>{};const cc={Component,Node,UITransform,Widget,_decorator:{ccclass:()=>type=>type,executeInEditMode:type=>type,property:decorator}},exports={};new Function('require','exports',source)(name=>name==='cc'?cc:{EDITOR:editor},exports);return exports.GrowthModalFit;}
 const viewport={width:390,height:667},panel={width:352,height:570,setContentSize(w,h){this.width=w;this.height=h;}},mount={getComponent:()=>viewport},paper={getComponent:()=>panel,getComponentsInChildren:()=>[]};
 const EditorFit=load(true),editing=new EditorFit();editing.node=mount;editing.panel=paper;editing.onLoad();panel.height=610;editing.refresh();assert.equal(panel.height,610);
 const RuntimeFit=load(false),runtime=new RuntimeFit();runtime.node=mount;runtime.panel=paper;runtime.onLoad();viewport.height=500;runtime.refresh();assert.equal(panel.height,478);viewport.height=844;runtime.refresh();assert.equal(panel.height,610);
});
test('camp activity dialogs inherit the public shell and are registered as editable templates',()=>{
 const uuid=read(folder+'/prefabs/UnifiedDialogShell.prefab.meta').uuid,camp=read(folder+'/prefabs/CampUI.prefab'),view=camp.find(o=>o.__type__===script('GrowthEditorView'));
 for(const name of ['WheelActivityDialog','QuestActivityDialog','CommissionActivityDialog']){const data=read(folder+'/prefabs/'+name+'.prefab');assert.ok(data.some(o=>o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__===uuid));assert.ok(view.templateKeys.includes(name));assert.ok(data.some(o=>o.__type__==='cc.ScrollView'));}
 const page=read('assets/bundles/camp-scenes/pages/MilestonePage.prefab.meta').uuid,journal=read('assets/bundles/camp-scenes/ui/CampMilestonesUI.prefab');assert.ok(journal.some(o=>o.__type__==='cc.PrefabInfo'&&o.asset?.__uuid__===page),'the journal scene owns its editable native page');
});
test('leaf button end caps are protected and sliced slots use real sliced sprites',()=>{
 for(const id of ['UI-R01','UI-R02']){const art=read(folder+'/art/'+id+'.webp.meta').subMetas.f9941.userData;assert.ok(art.borderRight>=art.rawWidth*.3,'right leaf cluster must not be stretched with the center');assert.ok(art.borderLeft+art.borderRight<art.rawWidth);}
 for(const file of prefabs){const data=read(file);for(const slot of data.filter(o=>o.__type__===script('GrowthImageSlot')&&o.sliced))assert.equal(data[slot.artwork.__id__]._type,1,file+' serialized nine-slice mode');}
});
test('gift cards use the shared ivory paper while wheel prizes and stand retain authored proportions',()=>{
 const card=read(folder+'/unified/panel.webp.meta');assert.ok(card.subMetas.f9941.userData.borderTop>0);
 const gifts=read(folder+'/prefabs/GiftItem.prefab');assert.ok(gifts.some(o=>o.__type__==='cc.Sprite'&&o._spriteFrame?.__uuid__===card.uuid+'@f9941'));for(const n of ['Source','Progress','GiftProgress','Claim'])assert.ok(gifts.some(o=>o._name===n));for(const name of ['RewardSlot0','RewardSlot1','RewardAmount0','RewardAmount1'])assert.ok(gifts.some(o=>o._name===name));
 const wheel=read(folder+'/prefabs/WheelActivityDialog.prefab'),stand=wheel.find(o=>o._name==='WheelStand'),slot=stand._components.map(c=>wheel[c.__id__]).find(c=>c.__type__===script('GrowthImageSlot'));assert.equal(slot.sliced,false);assert.equal(slot.vertical,undefined);
 for(const icon of wheel.filter(o=>/^PrizeIcon_\d$/.test(o._name||''))){const box=icon._components.map(c=>wheel[c.__id__]).find(c=>c.__type__==='cc.UITransform');assert.ok(box._contentSize.width<=26*720/390);}
});

test('retired workshop pages, entry buttons and dialog templates are absent from editable UI',()=>{
 for(const file of prefabs){const data=read(file);assert.ok(!data.some(o=>/^Page_legacy$|^Legacy|^BagLegacy|^NewRecipes/.test(o._name||'')),file);const view=data.find(o=>o.__type__===script('GrowthEditorView'));if(view){assert.ok(!view.pageKeys.includes('legacy'));assert.ok(!view.templateKeys.includes('LegacyDialog'));}}
 for(const name of ['LegacyDialog','LegacyOfferItem'])assert.equal(fs.existsSync(path.join(root,folder,'prefabs/'+name+'.prefab')),false);
});
