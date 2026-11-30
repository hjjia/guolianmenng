#!/usr/bin/env node
/** Initial authoring of an editable native prefab and a separate scene. Protect later editor changes. */
const {fs,path,root,uuid,meta,directory}=require('./lib/map-feature-authoring.cjs');
const {UI,ref,asset,script,metaUuid,color,vec}=require('./lib/cocos-ui-authoring.cjs');
const {refreshLaunchUI}=require('./lib/launch-ui-style.cjs');
const bundle='assets/bundles/launch-ui',replace=process.argv.includes('--replace');
for(const p of [bundle,bundle+'/layouts',bundle+'/configs'])directory(p);
for(const f of ['ui/gameplay/LaunchScreen','ui/gameplay/LaunchViewport','ui/gameplay/LaunchLayout','gameplay/application/LaunchAccount'])meta('assets/scripts/'+f+'.ts','typescript');
function save(file,data,importer){const p=path.join(root,file),body=JSON.stringify(data,null,2)+'\n';if(fs.existsSync(p)&&fs.readFileSync(p,'utf8')!==body&&!replace)throw Error('保留已有编辑：'+file+'；仅重建初始版本时使用 --replace。');fs.writeFileSync(p,body);meta(file,importer);}
const config=bundle+'/configs/launch.json';
if(!fs.existsSync(path.join(root,config))){
 const notice=JSON.parse(fs.readFileSync(path.join(root,'tools/config/health-notice.json'),'utf8'));
 save(config,{title:'果连萌',platformNotice:notice.text.split('\n'),userAgreementUrl:'',privacyPolicyUrl:''},'json');
}
const u=new UI('LaunchUI',720,1558),r=u.root;u.widget(r,45);
const bg=u.image('GardenBackground',r,bundle+'/art/background.webp',720,1560);
const logo=u.image('GameLogo',r,bundle+'/art/logo-guolianmeng.webp',540,307,0,380);
const primary=bundle+'/art/button-primary.webp';
function label(name,parent,value,w,h,x,y,size,hex='#FFF2CC',brush=false){
 const label=u.label(name,parent,value,w,h,x,y,size,hex,brush);
 u.d[label.c]._font=asset(metaUuid(bundle+'/fonts/launch-title.ttf'),'cc.TTFFont');
 return label;
}
function button(name,parent,caption,w,h,x,y,art=primary,light=false){
 const n=u.node(name,parent,w,h,x,y);
 const source=JSON.parse(fs.readFileSync(path.join(root,art+'.meta'))).subMetas.f9941.userData,scale=h/source.height;
 const face=u.image('Face',n,art,w/scale,source.height,0,0,'#FFFFFF',true);u.d[face.n]._lscale=vec(scale,scale,1);
 const c=label('Caption',n,caption,w-48,h-12,0,0,36,light?'#265239':'#FFF1BD',true);if(!light)u.outline(c.n,'#174C36',1.5);return{n,c:u.button(n),caption:c.c};
}
const start=button('StartAdventure',r,'开始冒险',520,132,0,-180);
u.d[start.caption]._fontSize=60;u.d[start.caption]._lineHeight=68;
const accountNode=u.node('OpenAccount',r,270,64,0,-320),accountCaption=label('Caption',accountNode,'登录账号',260,56,0,0,31,'#FFF3CB',true);u.outline(accountCaption.n,'#234F34',2);const account=u.button(accountNode);
function links(parent,name,y,size,h=56){
 const row=u.node(name,parent,440,h,0,y),left=u.node('UserAgreement',row,198,h,-111,0),right=u.node('PrivacyPolicy',row,198,h,111,0);
 const a=label('Caption',left,'用户协议',196,Math.min(h,48),0,0,size,'#F5E3AB'),b=label('Caption',right,'隐私政策',196,Math.min(h,48),0,0,size,'#F5E3AB');
 u.outline(a.n,'#254A35',1);u.outline(b.n,'#254A35',1);label('Divider',row,'·',20,Math.min(h,44),0,0,size,'#E1CEA0');
 return{n:row,a:u.button(left),b:u.button(right)};
}
const policies=links(r,'PolicyLinks',-400,23),status=label('LaunchStatus',r,'',640,44,0,-450,21,'#FFF2D3');
const layer=u.node('AccountLayer',r,720,1558);u.widget(layer,45);u.comp(layer,'cc.BlockInputEvents');
const blocker=u.image('ModalBlocker',layer,'assets/bundles/garden-map-ui/common/solid.png',720,1260,0,149,'#092E29');u.d[blocker.c]._color=color('#092E29',106);u.comp(blocker.n,'cc.BlockInputEvents');
const panel=u.image('AccountPanel',layer,bundle+'/art/account-panel.webp',624,474.5,0,-80);u.comp(panel.n,'cc.BlockInputEvents');
label('Title',panel.n,'登录账号',440,48,0,126,40,'#FFE9A6',true);
const closeNode=u.node('CloseAccount',panel.n,64,64,255,139);u.comp(closeNode,'cc.Graphics');label('Cross',closeNode,'×',52,56,0,2,39,'#FFEABB');const close=u.button(closeNode);
const wechat=button('WechatLogin',panel.n,'微信登录',492,84,0,28);u.comp(wechat.n,'cc.UIOpacity',{_opacity:255});
const phone=button('PhoneLogin',panel.n,'手机号登录',492,84,0,-69,bundle+'/art/button-secondary.webp',true);u.comp(phone.n,'cc.UIOpacity',{_opacity:255});
for(const btn of [wechat,phone]){const n=u.node('Icon',btn.n,54,54,-164,0);u.comp(n,'cc.Graphics');u.d[u.d[btn.caption].node.__id__]._lpos.x=27;}
const accountStatus=label('AccountStatus',panel.n,'账号登录暂未开放，可先开始冒险',548,24,0,88,20,'#F7E7B8');
const consentNode=u.node('Consent',panel.n,320,36,0,-137),square=u.node('Square',consentNode,30,30,-100,0),consentGraphic=u.comp(square,'cc.Graphics');label('Caption',consentNode,'我已阅读并同意',210,36,13,0,22,'#F5E7C3');const consent=u.button(consentNode);
const dialogPolicies=links(panel.n,'DialogPolicyLinks',-173,21,32);
u.d[layer]._active=false;
const notice=label('PlatformNotice',r,'',660,220,0,-640,22,'#D6DCB5');u.d[notice.c]._enableWrapText=true;u.d[notice.c]._lineHeight=30;u.outline(notice.n,'#25492A',1);
u.comp(r,script('LaunchScreen'),{configuration:asset(metaUuid(config),'cc.JsonAsset'),background:ref(bg.c),logo:ref(logo.n),startButton:ref(start.c),startCaption:ref(start.caption),accountButton:ref(account),accountCaption:ref(accountCaption.c),policyLinks:ref(policies.n),notice:ref(notice.c),status:ref(status.c),accountLayer:ref(layer),accountPanel:ref(panel.n),closeButton:ref(close),wechatButton:ref(wechat.c),phoneButton:ref(phone.c),consentButton:ref(consent),consentGraphic:ref(consentGraphic),accountStatus:ref(accountStatus.c),agreementButtons:[ref(policies.a),ref(dialogPolicies.a)],privacyButtons:[ref(policies.b),ref(dialogPolicies.b)],previewAccountPanel:false});
const prefab=bundle+'/layouts/LaunchUI.prefab',data=refreshLaunchUI(u.finish());save(prefab,data,'prefab');
const a=JSON.parse(fs.readFileSync(path.join(root,'tools/lib/ui-scene-template.json'),'utf8')),scene=a[0].scene.__id__,canvas=a.findIndex(o=>o.__type__==='cc.Node'&&o._name==='Canvas');
a[0]._name=a[scene]._name='Launch';a[scene]._id=uuid('assets/scenes/Launch.scene');a[canvas]._components=a[canvas]._components.filter(r=>['cc.UITransform','cc.Canvas','cc.Widget'].includes(a[r.__id__].__type__));
for(const o of a){if(o.__type__==='cc.SkyboxInfo')o._enabled=false;if(o.__type__==='cc.Camera')o._clearFlags=6;}
const n=a.length,info=n+1,instance=n+2,sceneInfo=n+3;
a.push({__type__:'cc.Node',_objFlags:0,__editorExtras__:{},_parent:ref(canvas),_prefab:ref(info)});
a.push({__type__:'cc.PrefabInfo',root:ref(n),asset:asset(metaUuid(prefab),'cc.Prefab'),fileId:data[data[1]._prefab.__id__].fileId,instance:ref(instance),targetOverrides:null,nestedPrefabInstanceRoots:null});
a.push({__type__:'cc.PrefabInstance',fileId:uuid('LaunchInstance').replace(/-/g,'').slice(0,22),prefabRootNode:ref(scene),mountedChildren:[],mountedComponents:[],propertyOverrides:[],removedComponents:[]});
a.push({__type__:'cc.PrefabInfo',root:null,asset:null,fileId:'',instance:null,targetOverrides:null,nestedPrefabInstanceRoots:[ref(n)]});a[scene]._prefab=ref(sceneInfo);a[canvas]._children.push(ref(n));
const seen=new Set();function visit(o){if(Array.isArray(o))return o.forEach(visit);if(!o||typeof o!=='object')return;if('__id__'in o){if(!seen.has(o.__id__)){seen.add(o.__id__);visit(a[o.__id__])}}else Object.values(o).forEach(visit)}visit(ref(0));
const indices=[...seen].sort((x,y)=>x-y),remap=new Map(indices.map((v,i)=>[v,i]));const rewrite=o=>Array.isArray(o)?o.map(rewrite):o&&typeof o==='object'?'__id__'in o?ref(remap.get(o.__id__)):Object.fromEntries(Object.entries(o).map(([k,v])=>[k,rewrite(v)])):o;
save('assets/scenes/Launch.scene',indices.map(i=>rewrite(a[i])),'scene');console.log('Created Launch.scene and editable LaunchUI.prefab.');
