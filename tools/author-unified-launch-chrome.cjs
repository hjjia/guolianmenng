#!/usr/bin/env node
/** Native launch/account decoration; login, consent and start commands are retained. */
const fs=require('node:fs');
const {edit,save,write,imageFile,ink}=require('./lib/unified-ui-authoring.cjs');
const {script,frame,ref}=require('./lib/cocos-ui-authoring.cjs');
const marker='art-handoff/unified-ui-implementation-2026-11-30/native-launch.json';
const a=edit('assets/bundles/launch-ui/layouts/LaunchUI.prefab'),{p,d,find,component}=a,v=d.find(o=>o.__type__===script('LaunchScreen'));
if(fs.existsSync(marker)||v.useAuthoredAccountChrome)throw Error('启动原生装饰已制作，请保留 Creator 调整。');
v.useAuthoredAccountChrome=true;v.consentGraphic=null;
const image=(name,parent,key,w,h,x=0,y=0)=>p.u.image(name,parent,imageFile(key),w,h,x,y,'#FFFFFF',true).n;
const glyph=(name,parent,value,w,h,size)=>{const row=p.u.label(name,parent,value,w,h,0,0,size,ink);Object.assign(d[row.c],{_font:null,_isSystemFontUsed:true,_fontFamily:'Arial'});return row.n;};
const panel=find('AccountPanel');component(panel,'cc.Sprite')._spriteFrame=frame(imageFile('panel'));component(panel,'cc.Sprite')._type=1;
const title=find('Title'),t=d[title]._lpos,b=component(title,'cc.UITransform')._contentSize,sign=image('TitlePlaque',panel,'title',Math.min(410,b.width+50),88,t.x,t.y);d[panel]._children=[ref(sign),...d[panel]._children.filter(r=>r.__id__!==sign)];a.label(title,38);
const close=find('CloseAccount');a.remove(close,'cc.Graphics');image('Face',close,'round',58,58);glyph('CloseGlyph',close,'×',56,56,40);
const cross=find('Cross');if(cross>=0)d[cross]._active=false;
for(const key of ['WechatLogin','PhoneLogin']){const n=find(key),face=a.child(n,'Face');component(face,'cc.Sprite')._spriteFrame=frame(imageFile(key==='WechatLogin'?'primary':'secondary'));component(face,'cc.Sprite')._type=1;const icon=a.child(n,'Icon');a.remove(icon,'cc.Graphics');glyph('Glyph',icon,key==='WechatLogin'?'微':'☎',54,54,38);}
for(const key of ['StartAdventure','WechatLogin','PhoneLogin']){const root=find(key),face=key==='StartAdventure'?a.child(a.child(a.child(root,'Visual'),'Idle'),'Face'):a.child(root,'Face'),box=component(face,'cc.UITransform')._contentSize,scale=d[face]._lscale,source=require('./lib/unified-ui-authoring.cjs').read(imageFile(key==='PhoneLogin'?'secondary':'primary')+'.meta').subMetas.f9941.userData,next=box.height*scale.y/source.height,width=box.width*scale.x;box.height=source.height;box.width=width/next;scale.x=scale.y=next;}
const square=find('Square');a.remove(square,'cc.Graphics');image('Face',square,'secondary',28,28);const check=glyph('Checked',square,'✓',26,28,25);v.consentMark=ref(check);d[check]._active=false;
save(a);write(marker,{prefab:a.file,staticGlyphs:'Native sprites and labels',accountBehaviorChanged:false});console.log('Saved native launch chrome and consent state.');
