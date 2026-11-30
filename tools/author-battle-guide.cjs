#!/usr/bin/env node
/** One-time authoring. The resulting Cocos Prefabs own layout; ordinary builds do not run this tool. */
const fs=require('node:fs'),crypto=require('node:crypto');
const {UI,ref,script,frame,vec}=require('./lib/cocos-ui-authoring.cjs'),{meta}=require('./lib/map-feature-authoring.cjs');
const guideFile='assets/bundles/dialog-ui/dialogs/DialogBattleGuide.prefab',settingsFile='assets/bundles/dialog-ui/dialogs/DialogSettings.prefab';
if(fs.existsSync(guideFile))throw Error('引导页已保存到Cocos，请在编辑器中继续维护，不重复覆盖。');
function finish(ui,start){const d=ui.d,end=d.length;for(let i=start;i<end;i++){const o=d[i],fileId=crypto.createHash('sha256').update(ui.name+':'+i).digest('hex').slice(0,22);if(o.__type__==='cc.Node')o._prefab=ref(ui.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));else if(o.node)o.__prefab=ref(ui.add({__type__:'cc.CompPrefabInfo',fileId}));}const used=new Set();function walk(v){if(!v||typeof v!=='object')return;if(Number.isInteger(v.__id__)){if(!d[v.__id__])throw Error('Invalid prefab reference');if(!used.has(v.__id__)){used.add(v.__id__);walk(d[v.__id__]);}}else Object.values(v).forEach(walk);}walk(ref(0));const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((id,i)=>[id,i]));const remap=v=>!v||typeof v!=='object'?v:Number.isInteger(v.__id__)?ref(map.get(v.__id__)):Array.isArray(v)?v.map(remap):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)]));return ids.map(i=>remap(d[i]));}
const plate='assets/bundles/dialog-ui/common/button_secondary.webp',solid='assets/bundles/garden-map-ui/common/solid.png';
{
 const d=JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/dialogs/DialogRestart.prefab')),u=new UI('DialogBattleGuide',720,1280);u.d=d;d[0]._name=d[1]._name='DialogBattleGuide';
 const parent=d.findIndex(o=>o.__type__==='cc.Node'&&o._name==='BodyContent'),body=d.find(o=>o.__type__===script('DialogContentView'));d[parent]._children=[];
 for(const [k,v]of Object.entries(body))if(Array.isArray(v))body[k]=[];
 Object.assign(body,{state:0,uniformPanelHeight:1180,uniformContentY:-45});const start=d.length;
 const root=u.node('GuideSteps',parent,570,800);body.sections=[ref(root)];body.sectionStates=[0];body.sectionSkinMasks=[15];body.sectionHeights=[800];body.sectionTitles=['连线小指南'];body.sectionKeys=['battle-guide'];body.sectionClosable=[true];
 function label(name,value,x,y,w,h,size=26,group='bodyLabels',left=false){const a=u.label(name,root,value,w,h,x,y,size,'#633C24');d[a.c]._enableWrapText=true;if(left)d[a.c]._horizontalAlign=0;body[group].push(ref(a.c));return a;}
 label('GuideLead','连起同类图案，完成本关目标',0,295,510,45,29);
 const demo=u.node('LinkDemo',root,470,150,0,183);body.cardBackgrounds.push(ref(u.image('DemoPaper',demo,plate,470,150,0,0,'#FFFFFF',true).c));
 u.image('ConnectionStroke',demo,solid,250,8,0,0,'#D5AA53');
 for(let i=0;i<3;i++){const a=u.image('DemoPiece_'+i,demo,'assets/bundles/theme-fruit/pieces/apple.png',94,94,(i-1)*132,0);body.artTargets.push(ref(a.c));body.artBounds.push({__type__:'cc.Vec2',x:94,y:94});body.artFitModes.push(0);for(const path of ['theme-fruit/pieces/apple.png','theme-fruit/pieces/apple.png','theme-pet/pieces/hamster.png','theme-ocean/pieces/clownfish.png'])body.themeArt.push(frame('assets/bundles/'+path));}
 const hand=u.image('DragHand',demo,'assets/bundles/gameplay-effects/effects/guide/hand.webp',73,82,169,-43);body.artTargets.push(ref(hand.c));body.artBounds.push({__type__:'cc.Vec2',x:73,y:82});body.artFitModes.push(0);for(let i=0;i<4;i++)body.themeArt.push(frame('assets/bundles/gameplay-effects/effects/guide/hand.webp'));
 u.comp(hand.n,'cc.UIOpacity',{_opacity:255});const clip=require('./lib/cocos-ui-authoring.cjs').asset(require('./lib/cocos-ui-authoring.cjs').metaUuid('assets/bundles/dialog-ui/animations/GuideDrag.anim'),'cc.AnimationClip');u.comp(demo,'cc.Animation',{playOnLoad:true,_clips:[clip],_defaultClip:clip});
 for(const [i,key,title,note,y]of [[1,'Drag','按住棋子，拖动连线','连接至少3个相邻的同类图案\n横、竖、斜着都能连',39],[2,'Release','松开手指，消除收集','连好后松手，棋子就会消除\n每次有效连线消耗1步',-83],[3,'Goals','看目标，也要看步数','在步数用完前，完成上方全部目标',-205]]){label('Step_'+i,'0'+i,-217,y+14,68,68,38,'accentLabels');u.image('StepRule_'+i,root,solid,2,78,-170,y,'#D2AF70');label(key+'Title',title,36,y+24,382,36,31,'bodyLabels',true);label(key+'Note',note,36,y-26,382,64,24,'mutedLabels',true);}
 const button=u.node('GotIt',root,448,88,0,-315);u.button(button);body.primaryButtons=[ref(u.image('GotItFace',button,'assets/bundles/theme-fruit/ui/primary.webp',448,88,0,0,'#FFFFFF',true).c)];body.lightLabels.push(ref(u.label('GotItCaption',button,'知道了，开始连线',408,62,0,0,31).c));
 fs.writeFileSync(guideFile,JSON.stringify(finish(u,start),null,2)+'\n');meta(guideFile,'prefab',{userData:{syncNodeName:'DialogBattleGuide'}});
}
{
 const d=JSON.parse(fs.readFileSync(settingsFile)),u=new UI('DialogSettings',720,1280);u.d=d;const body=d.find(o=>o.__type__===script('DialogContentView')),start=d.length;body.offToggleRoots=[];
 for(const [at,r]of body.sections.entries()){const section=r.__id__,battle=at===1;const positions=battle?{LevelNote:306,SoundRow:214,SoundRowDivider:167,LanguageRow:26,LanguageRowDivider:-21,JourneyRow:-68,JourneyRowDivider:-115,Resume:-170,Restart:-270,ReturnMap:-270,DistrictProgress:-328}:{SoundRow:222,SoundRowDivider:169,LanguageRow:10,LanguageRowDivider:-43,JourneyRow:-96,JourneyRowDivider:-149,PrimaryAction:-234};
  for(const child of d[section]._children){const n=d[child.__id__];if(positions[n._name]!==undefined)n._lpos.y=positions[n._name];}
  body.sectionHeights[at]=battle?740:620;const height=d[section]._components.map(r=>d[r.__id__]).find(o=>o.__type__==='cc.UITransform');height._contentSize.height=body.sectionHeights[at];
  const row=u.node('VibrationRow',section,460,84,0,battle?120:116),caption=u.label('VibrationRowCaption',row,'连线震动',240,60,-90,0,38,'#633C24');d[caption.c]._horizontalAlign=0;body.bodyLabels.push(ref(caption.c));const toggle=u.node('VibrationToggle',row,144,62,132,0);body.toggleRoots.push(ref(toggle));
  body.dividers.push(ref(u.image('VibrationRowDivider',section,'assets/bundles/dialog-ui/common/settings_divider.png',440,22,0,battle?73:63).c));
 }
 fs.writeFileSync(settingsFile,JSON.stringify(finish(u,start),null,2)+'\n');
}
console.log('Guide and independent default-on vibration controls saved into native shared-shell Prefabs.');
