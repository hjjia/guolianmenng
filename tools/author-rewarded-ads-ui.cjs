#!/usr/bin/env node
const fs=require('node:fs'),crypto=require('node:crypto');
const {UI,ref,script,vec}=require('./lib/cocos-ui-authoring.cjs');
const {meta}=require('./lib/map-feature-authoring.cjs');
const cream='assets/bundles/map-features/art/product.webp',green='assets/bundles/theme-fruit/ui/primary.webp';
function finishAppended(ui,start){const end=ui.d.length;for(let i=start;i<end;i++){const o=ui.d[i],fileId=crypto.createHash('sha256').update('ads-ui:'+ui.name+':'+i).digest('hex').slice(0,22);if(o.__type__==='cc.Node')o._prefab=ref(ui.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));else if(o.node)o.__prefab=ref(ui.add({__type__:'cc.CompPrefabInfo',fileId}));}}
function button(ui,parent,name,caption,x,y,w=380){const n=ui.node(name,parent,w,62,x,y),b=ui.button(n),s=.48;const f=ui.image(name+'Face',n,green,w/s,120,0,0,'#FFFFFF',true);ui.d[f.n]._lscale=vec(s,s,1);const l=ui.label(name+'Text',n,caption,w-20,48,0,0,25);return{n,b,l};}
const ui=new UI('StaminaPanel',720,1280),fields=[],actions=[],parts=[];
const scrim=ui.image('Scrim',1,'assets/bundles/garden-map-ui/common/solid.png',720,1280,0,0,'#173928');ui.d[scrim.c]._color.a=224;ui.comp(scrim.n,'cc.BlockInputEvents');
ui.image('Paper',1,cream,580,580,0,0,'#FFFFFF',true);
for(const[name,value,y,size]of[['Title','旅途体力',222,36],['Balance','体力 5 / 5',130,40],['Recovery','每30分钟恢复1格',62,25],['Daily','每日广告补充最多5次',8,24],['Note','胜利不扣体力，最终失败扣1格',-45,21]])fields.push(ref(ui.label(name,1,value,510,55,0,y,size,'#79502D').c));
for(const[name,caption,y]of[['Watch','看广告恢复1格体力',-126],['Continue','返回旅途',-218]]){const b=button(ui,1,name,caption,0,y);fields.push(ref(b.l.c));actions.push(ref(b.b));parts.push(ref(b.n));}
ui.comp(1,script('FeaturePanelView'),{fields,images:[],imageBounds:[],actions,parts});const pf='assets/bundles/map-features/prefabs/StaminaPanel.prefab';fs.writeFileSync(pf,JSON.stringify(ui.finish(),null,2)+'\n');meta(pf,'prefab');
const common='assets/bundles/atlas-map-ui/AtlasCommonUI.prefab',d=JSON.parse(fs.readFileSync(common));
if(!d.some(o=>o._name==='StaminaEntry')){const u=new UI('AtlasCommonUI',720,1280);u.d=d;const start=d.length,b=button(u,1,'StaminaEntry','体力 5/5 +',-265,0,158);u.widget(b.n,9,{_top:94,_left:18});const view=d.find(o=>'campButton'in o);view.staminaButton=ref(b.b);view.staminaLabel=ref(b.l.c);finishAppended(u,start);fs.writeFileSync(common,JSON.stringify(d,null,2)+'\n');}
console.log('Stamina entry and recovery panel authored');
require('./author-stamina-meter-ui.cjs');
require('./author-continuation-dialog.cjs');
