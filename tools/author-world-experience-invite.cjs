#!/usr/bin/env node
/** Native invitation and compact result copy. Existing editor changes survive reruns. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {UI,ref,script,color}=require('./lib/cocos-ui-authoring.cjs');
const out='output/world-experience-invite-2026-11-23';fs.mkdirSync(out,{recursive:true});
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');
function meta(file,importer){if(!fs.existsSync(file+'.meta'))write(file+'.meta',{ver:importer==='typescript'?'4.0.24':'1.1.45',importer,imported:true,uuid:crypto.randomUUID(),files:importer==='typescript'?[]:['.json'],subMetas:{},userData:{}});}
meta('assets/scripts/ui/gameplay/dialogs/WorldExperienceInviteDialog.ts','typescript');
const winFile='assets/bundles/dialog-ui/dialogs/DialogWin.prefab',win=JSON.parse(fs.readFileSync(winFile));
let changed=false;
for(const n of win.filter(n=>n.__type__==='cc.Node'&&n._name==='JourneyGoal')){
    if(n.__editorExtras__?.compactJourneyVersion===1)continue;
    const components=n._components.map(r=>win[r.__id__]),label=components.find(c=>c.__type__==='cc.Label'),box=components.find(c=>c.__type__==='cc.UITransform');
    label._fontSize=label._actualFontSize=20;label._lineHeight=26;label._enableWrapText=false;label._string='旅途纪念 · 晨露初遇 1/10';label._color=color('#99714A');
    box._contentSize.height=30;n._lpos.y=-214;n.__editorExtras__={...n.__editorExtras__,compactJourneyVersion:1};changed=true;
}
if(changed){const backup=path.join(out,'before',winFile);fs.mkdirSync(path.dirname(backup),{recursive:true});if(!fs.existsSync(backup))fs.copyFileSync(winFile,backup);write(winFile,win);}

const target='assets/bundles/dialog-ui/dialogs/DialogWorldExperience.prefab';
if(!fs.existsSync(target)){
    const ui=new UI('DialogWorldExperience',720,1280);ui.d=JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/dialogs/DialogLocked.prefab'));
    ui.d[0]._name=ui.d[1]._name='DialogWorldExperience';
    const find=name=>ui.d.findIndex(o=>o.__type__==='cc.Node'&&o._name===name);
    const component=(n,type)=>ui.d[n]._components.map(r=>ui.d[r.__id__]).find(c=>c.__type__===type);
    const body=ui.d.find(o=>o.__type__===script('DialogContentView')),frame=ui.d.find(o=>o.__type__===script('DialogSkinFrame'));
    const old=body.sections[0].__id__,parent=ui.d[old]._parent.__id__,sourceButton=find('Dismiss');
    ui.d[parent]._children=ui.d[parent]._children.filter(r=>r.__id__!==old);
    for(const key of Object.keys(body))if(Array.isArray(body[key]))body[key]=[];
    for(const key of ['primaryButtons','secondaryButtons','valueButtons','rowBackgrounds','dividers','stars','bodyLabels','mutedLabels','toggleRoots'])frame[key]=[];
    body.uniformPanelHeight=0;body.uniformContentY=0;
    const content=ui.node('Content_experience_invite',parent,560,620);
    Object.assign(body,{sections:[ref(content)],sectionStates:[0],sectionSkinMasks:[15],sectionHeights:[620],sectionTitles:['新园免费体验'],sectionKeys:['experience-invite'],sectionClosable:[true]});
    const intro=ui.label('InviteIntro',content,'换一片风景，开启新的冒险',520,50,0,230,28,'#75502F');body.bodyLabels.push(ref(intro.c));
    const cards=ui.node('WorldChoices',content,520,300,0,35);
    ui.comp(cards,'cc.Layout',{_layoutType:1,_resizeMode:1,_cellSize:{__type__:'cc.Size',width:245,height:300},_startAxis:0,
        _paddingLeft:0,_paddingRight:0,_paddingTop:0,_paddingBottom:0,_spacingX:30,_spacingY:0,_verticalDirection:1,_horizontalDirection:0,
        _constraint:0,_constraintNum:0,_affectedByScale:false,_isAlign:false,_layoutSize:{__type__:'cc.Size',width:520,height:300}});
    function cloneButton(name,parent,x,y,width,height,primary){
        const ids=new Set();const visit=id=>{if(ids.has(id))return;ids.add(id);for(const c of ui.d[id]._components||[])ids.add(c.__id__);for(const c of ui.d[id]._children||[])visit(c.__id__);};visit(sourceButton);
        const map=new Map([...ids].map((id,i)=>[id,ui.d.length+i]));
        const copy=v=>{if(!v||typeof v!=='object')return v;if(Number.isInteger(v.__id__))return ref(map.get(v.__id__)??v.__id__);if(Array.isArray(v))return v.map(copy);return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)]));};
        const rows=[...ids].map(id=>copy(ui.d[id]));for(const row of rows){if(row.__type__==='cc.Node'){row._name=row._name.replace(/^Dismiss/,name);row._prefab=null;}else if(row.node)row.__prefab=null;}
        ui.d.push(...rows);const root=map.get(sourceButton);ui.d[root]._parent=ref(parent);ui.d[parent]._children.push(ref(root));ui.d[root]._lpos={__type__:'cc.Vec3',x,y,z:0};
        component(root,'cc.UITransform')._contentSize={__type__:'cc.Size',width,height};
        const faceNode=find(name+'Face'),captionNode=find(name+'Caption'),face=component(faceNode,'cc.Sprite'),caption=component(captionNode,'cc.Label');
        component(faceNode,'cc.UITransform')._contentSize={__type__:'cc.Size',width,height};
        component(captionNode,'cc.UITransform')._contentSize={__type__:'cc.Size',width:width-16,height:height-4};
        caption._fontSize=caption._actualFontSize=26;caption._lineHeight=34;
        (primary?body.primaryButtons:body.secondaryButtons).push(ref(ui.d.indexOf(face)));
        (primary?body.lightLabels:body.bodyLabels).push(ref(ui.d.indexOf(caption)));
        return caption;
    }
    const scenery=find('LockedScenery'),bounds=component(scenery,'cc.UITransform')._contentSize,scale=Math.min(245/bounds.width,180/bounds.height);
    for(const [name,art,title,note]of [['Forest','forest','绒绒森境','连线清路，救回伙伴'],['Ocean','ocean','珊瑚幻海','打通水路，送出珍珠']]){
        const card=ui.node(name+'Card',cards,245,300);
        const picture=ui.node(name+'Picture',card,245,180,0,62),original=ui.d[find(name+'Entrance')],size=component(ui.d.indexOf(original),'cc.UITransform')._contentSize;
        ui.image(name+'Scenery',picture,'assets/bundles/world-route-art/'+art+'-entrance.png',size.width*scale,size.height*scale,original._lpos.x*scale,original._lpos.y*scale);
        const titleLabel=ui.label(name+'Name',card,title,245,40,0,-44,28,'#75502F'),noteLabel=ui.label(name+'Note',card,note,245,34,0,-80,20,'#99714A');
        body.bodyLabels.push(ref(titleLabel.c));body.mutedLabels.push(ref(noteLabel.c));
        cloneButton('Visit'+name,card,0,-135,236,70,true)._string=name==='Forest'?'体验森林':'体验海洋';
    }
    const note=ui.label('ExperienceNote',content,'免费体验一关 · 保留探险进度',530,36,0,-183,20,'#99714A');body.mutedLabels.push(ref(note.c));
    cloneButton('ContinueAdventure',content,0,-244,390,72,false)._string='先继续闯关';
    // Retain only the shared native shell and the new section, including nested prefab overrides.
    const live=new Set();const visit=v=>{if(!v||typeof v!=='object')return;if(Number.isInteger(v.__id__)){if(live.has(v.__id__))return;live.add(v.__id__);visit(ui.d[v.__id__]);return;}if(Array.isArray(v))v.forEach(visit);else Object.values(v).forEach(visit);};
    visit(ref(0));const indices=[...live].sort((a,b)=>a-b),map=new Map(indices.map((id,i)=>[id,i]));
    const remap=v=>{if(!v||typeof v!=='object')return v;if(Number.isInteger(v.__id__))return ref(map.get(v.__id__));if(Array.isArray(v))return v.map(remap);return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)]));};
    const data=indices.map(i=>remap(ui.d[i])),size=data.length;
    for(let i=1;i<size;i++){
        const o=data[i],fileId=crypto.createHash('sha256').update('experience-invite:'+i).digest('hex').slice(0,22);
        if(o.__type__==='cc.Node'&&!o._prefab)o._prefab=ref(data.push({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null})-1);
        else if(o.node&&!o.__prefab)o.__prefab=ref(data.push({__type__:'cc.CompPrefabInfo',fileId})-1);
    }
    write(target,data);meta(target,'prefab');
}
// Migrate once to authored single-world and two-world layouts. Later editor edits are retained.
{
    const data=JSON.parse(fs.readFileSync(target)),version=1;
    if(data[0].__editorExtras__?.experienceEmphasisVersion!==version){
        const backup=path.join('output/world-experience-emphasis-2026-11-23/before',target);
        fs.mkdirSync(path.dirname(backup),{recursive:true});if(!fs.existsSync(backup))fs.copyFileSync(target,backup);
        const body=data.find(o=>o.__type__===script('DialogContentView')),original=body.sections[0].__id__;
        const ids=new Set(),visit=id=>{if(ids.has(id))return;ids.add(id);for(const c of data[id]._components||[])ids.add(c.__id__);for(const c of data[id]._children||[])visit(c.__id__);};visit(original);
        const map=new Map([...ids].map((id,i)=>[id,data.length+i]));
        const copy=v=>{if(!v||typeof v!=='object')return v;if(Number.isInteger(v.__id__))return ref(map.get(v.__id__)??v.__id__);if(Array.isArray(v))return v.map(copy);return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)]));};
        const rows=[...ids].map(id=>copy(data[id]));
        for(const row of rows){if(row.__type__==='cc.Node')row._prefab=null;else if(row.node)row.__prefab=null;}
        data.push(...rows);const single=map.get(original),parent=data[original]._parent.__id__;
        data[single]._name='Content_experience_single';data[parent]._children.push(ref(single));
        for(const key of ['sections','primaryButtons','secondaryButtons','bodyLabels','mutedLabels','lightLabels']){
            body[key].push(...body[key].filter(r=>map.has(r.__id__)).map(r=>ref(map.get(r.__id__))));
        }
        body.sectionStates.push(1);body.sectionSkinMasks.push(15);body.sectionHeights.push(620);
        body.sectionTitles.push('新园免费体验');body.sectionKeys.push('experience-invite');body.sectionClosable.push(true);
        const find=(root,name)=>{if(data[root]._name===name)return root;for(const c of data[root]._children||[]){const n=find(c.__id__,name);if(n!==undefined)return n;}};
        const component=(id,type)=>data[id]._components.map(r=>data[r.__id__]).find(c=>c.__type__===type);
        const size=(id,w,h)=>Object.assign(component(id,'cc.UITransform')._contentSize,{width:w,height:h});
        const caption=(id,font)=>{const c=component(id,'cc.Label');c._fontSize=c._actualFontSize=font;c._lineHeight=font+8;};
        function button(root,name,width,height,font,y){
            const n=find(root,name);size(n,width,height);data[n]._lpos.y=y;
            size(find(root,name+'Face'),width,height);size(find(root,name+'Caption'),width-16,height-4);caption(find(root,name+'Caption'),font);
        }
        for(const [root,alone] of [[original,false],[single,true]]){
            const intro=find(root,'InviteIntro');data[intro]._lpos.y=255;size(intro,520,40);caption(intro,26);
            const choices=find(root,'WorldChoices'),layout=component(choices,'cc.Layout'),width=alone?380:260;
            data[choices]._lpos.y=25;size(choices,alone?380:544,450);layout._spacingX=24;layout._cellSize.width=width;layout._cellSize.height=450;
            for(const name of ['Forest','Ocean']){
                size(find(root,name+'Card'),width,450);
                const picture=find(root,name+'Picture');size(picture,width,240);data[picture]._lpos.y=85;
                const scenery=find(root,name+'Scenery'),box=component(scenery,'cc.UITransform')._contentSize,factor=alone?(name==='Forest'?1.65:1.9):1.45;
                size(scenery,box.width*factor,box.height*factor);data[scenery]._lpos.x*=factor;data[scenery]._lpos.y*=factor;
                const title=find(root,name+'Name'),note=find(root,name+'Note');size(title,width,42);size(note,width,34);
                data[title]._lpos.y=-75;data[note]._lpos.y=-113;caption(title,alone?32:30);caption(note,alone?22:20);
                button(root,'Visit'+name,alone?360:260,alone?100:96,alone?32:28,-174);
            }
            const note=find(root,'ExperienceNote');data[note]._lpos.y=-218;size(note,530,28);caption(note,20);
            button(root,'ContinueAdventure',228,56,22,-270);
        }
        const length=data.length;
        for(let i=0;i<length;i++){
            const row=data[i],fileId=crypto.createHash('sha256').update('experience-single:'+i).digest('hex').slice(0,22);
            if(row.__type__==='cc.Node'&&!row._prefab)row._prefab=ref(data.push({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null})-1);
            else if(row.node&&!row.__prefab)row.__prefab=ref(data.push({__type__:'cc.CompPrefabInfo',fileId})-1);
        }
        data[0].__editorExtras__={...data[0].__editorExtras__,experienceEmphasisVersion:version};write(target,data);
    }
}
console.log('Native world invitation and compact result copy are ready.');
