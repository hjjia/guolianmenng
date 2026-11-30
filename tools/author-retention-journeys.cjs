#!/usr/bin/env node
/** Add native, editable journey UI once. Reruns preserve subsequent author adjustments. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {UI,ref,script}=require('./lib/cocos-ui-authoring.cjs');
const backup='output/retention-345-2026-11-23/before';
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');
for(const name of ['gameplay/application/WorldExperience','gameplay/application/JourneyGoals','ui/gameplay/WorldExperienceEntry']){
    const file='assets/scripts/'+name+'.ts.meta';
    if(!fs.existsSync(file))write(file,{ver:'4.0.24',importer:'typescript',imported:true,uuid:crypto.randomUUID(),files:[],subMetas:{},userData:{}});
}
function edit(file,change){
    const ui=new UI(path.basename(file,'.prefab'),720,1280);ui.d=JSON.parse(fs.readFileSync(file));
    if(!change(ui))return;
    const saved=path.join(backup,file);fs.mkdirSync(path.dirname(saved),{recursive:true});
    if(!fs.existsSync(saved))fs.copyFileSync(file,saved);
    const size=ui.d.length;
    for(let i=1;i<size;i++){
        const o=ui.d[i],fileId=crypto.createHash('sha256').update('retention-journey:'+file+':'+i).digest('hex').slice(0,22);
        if(o.__type__==='cc.Node'&&!o._prefab)o._prefab=ref(ui.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));
        else if(o.node&&!o.__prefab)o.__prefab=ref(ui.add({__type__:'cc.CompPrefabInfo',fileId}));
    }
    write(file,ui.d);console.log(file);
}
const find=(ui,name)=>ui.d.findIndex(o=>o.__type__==='cc.Node'&&o._name===name);
const comp=(ui,index,type)=>ui.d[index]._components.map(r=>ui.d[r.__id__]).find(c=>c.__type__===type);
function clone(ui,source,parent,rename=name=>name){
    const ids=new Set();
    const visit=id=>{if(ids.has(id))return;ids.add(id);for(const c of ui.d[id]._components||[])ids.add(c.__id__);for(const c of ui.d[id]._children||[])visit(c.__id__);};
    visit(source);const map=new Map([...ids].map((id,i)=>[id,ui.d.length+i]));
    const remap=value=>{
        if(!value||typeof value!=='object')return value;
        if(Number.isInteger(value.__id__))return ref(map.get(value.__id__)??value.__id__);
        if(Array.isArray(value))return value.map(remap);
        return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,remap(v)]));
    };
    const copies=[...ids].map(id=>remap(ui.d[id]));
    for(const o of copies){if(o.__type__==='cc.Node'){o._name=rename(o._name);o._prefab=null;}else if(o.node)o.__prefab=null;}
    ui.d.push(...copies);const root=map.get(source);ui.d[root]._parent=ref(parent);ui.d[parent]._children.push(ref(root));return root;
}
edit('assets/bundles/dialog-ui/dialogs/DialogLocked.prefab',ui=>{
    if(find(ui,'ExperienceActions')>=0)return false;
    const content=find(ui,'Content_locked_15'),row=ui.node('ExperienceActions',content,570,74,0,-354);
    const source=find(ui,'Dismiss'),view=ui.d.find(o=>o.__type__===script('DialogContentView'));
    for(const [name,x,width]of [['DismissExperience',-145,250],['WorldExperience',140,280]]){
        const root=clone(ui,source,row,n=>n.replace(/^Dismiss/,name));
        ui.d[root]._lpos={__type__:'cc.Vec3',x,y:0,z:0};
        comp(ui,root,'cc.UITransform')._contentSize.width=width;
        const face=comp(ui,find(ui,name+'Face'),'cc.Sprite'),label=comp(ui,find(ui,name+'Caption'),'cc.Label');
        comp(ui,find(ui,name+'Face'),'cc.UITransform')._contentSize.width=width;
        comp(ui,find(ui,name+'Caption'),'cc.UITransform')._contentSize.width=width-12;
        label._fontSize=label._actualFontSize=25;label._lineHeight=32;
        label._string=name==='WorldExperience'?'免费体验一关':'知道了';
        (name==='WorldExperience'?view.primaryButtons:view.secondaryButtons).push(ref(ui.d.indexOf(face)));
        (name==='WorldExperience'?view.lightLabels:view.bodyLabels).push(ref(ui.d.indexOf(label)));
    }
    ui.d[row]._active=false;return true;
});
for(const file of ['assets/bundles/atlas-map-ui/AtlasDock.prefab'])edit(file,ui=>{
    if(find(ui,'JourneyProgress')>=0)return false;
    const label=ui.label('JourneyProgress',1,'旅途纪念 · 晨露初遇 0/10\n再首通10关收录纪念 · 20关开放工坊',650,72,0,177,23,'#FFF4DA');
    ui.d[label.c]._enableWrapText=true;ui.d[label.c]._lineHeight=32;ui.outline(label.n,'#234C38',2);
    ui.d.find(o=>o.__type__===script('MapContinueView')).journey=ref(label.c);
    return true;
});
for(const theme of ['Fruit','Forest','Ocean'])edit('assets/bundles/garden-map-ui/layouts/GardenStart'+theme+'.prefab',ui=>{
    const index=find(ui,'JourneyProgress'),view=ui.d.find(o=>o.__type__===script('MapContinueView'));
    if(index<0)return false;
    const node=ui.d[index],label=comp(ui,index,'cc.Label');
    if(!node._active&&!view.journey&&!label._string)return false;
    node._active=false;label._string='';view.journey=null;return true;
});
edit('assets/bundles/dialog-ui/dialogs/DialogWin.prefab',ui=>{
    if(find(ui,'JourneyGoal')>=0)return false;
    for(const section of ui.d.filter(o=>o.__type__==='cc.Node'&&/^Content_win_/.test(o._name||''))){
        const root=ui.d.indexOf(section);
        const label=ui.label('JourneyGoal',root,'旅途纪念 · 晨露初遇 1/10\n再首通9关收录纪念',500,62,0,-206,23,'#75502F');
        ui.d[label.c]._enableWrapText=true;ui.d[label.c]._lineHeight=29;
        for(const r of section._children){const n=ui.d[r.__id__];if(n._name==='Next')n._lpos.y=-291;if(n._name==='Replay'||n._name==='ReturnMap')n._lpos.y=-378;}
    }
    const view=ui.d.find(o=>o.__type__===script('DialogContentView'));
    view.sectionHeights=view.sectionHeights.map(height=>height+44);
    return true;
});
edit('assets/bundles/growth-ui/prefabs/CampHomePage.prefab',ui=>{
    if(find(ui,'FirstJourney')>=0){
        const section=ui.d[find(ui,'FirstJourney')];
        if(section.__editorExtras__?.journeyCardVersion===2)return false;
        comp(ui,find(ui,'FirstJourneyProgress'),'cc.Label')._color={__type__:'cc.Color',r:110,g:66,b:38,a:255};
        comp(ui,find(ui,'FirstJourneyNote'),'cc.Label')._color={__type__:'cc.Color',r:133,g:99,b:66,a:255};
        section.__editorExtras__={...section.__editorExtras__,journeyCardVersion:2};return true;
    }
    const parent=find(ui,'Content'),section=ui.node('FirstJourney',parent,638.769,138);
    ui.anchor(section,0,1);
    const children=ui.d[parent]._children,added=children.pop();children.splice(1,0,added);
    ui.image('JourneyCard',section,'assets/bundles/growth-ui/art/AT-CARD-V6.webp',638,130,319,-65);
    ui.d[section].__editorExtras__={journeyCardVersion:2};
    const heading=ui.label('FirstJourneyProgress',section,'七日旅途 · 累计签到 0/7 天',410,42,218,-31,26,'#6E4226');
    ui.d[heading.c]._horizontalAlign=0;
    const note=ui.label('FirstJourneyNote',section,'累计七日，领取永久月桂肖像框',596,42,319,-92,23,'#856342');
    ui.d[note.c]._horizontalAlign=0;
    const face=ui.image('ClaimFirstJourney',section,'assets/bundles/world-map-ui/ui/button_plate.webp',184,64,538,-36);
    ui.button(face.n);ui.label('Caption',face.n,'等待相聚',170,58,0,0,25,'#FFF3CC');
    return true;
});
edit('assets/bundles/dialog-ui/dialogs/DialogWin.prefab',ui=>{
    if(find(ui,'ExperienceScenery')>=0)return false;
    const locked=JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/dialogs/DialogLocked.prefab'));
    const parent=locked.find(o=>o.__type__==='cc.Node'&&o._name==='LockedScenery');
    const box=parent._components.map(r=>locked[r.__id__]).find(o=>o.__type__==='cc.UITransform')._contentSize;
    const scale=Math.min(370/box.width,182/box.height);
    for(const section of ui.d.filter(o=>o.__type__==='cc.Node'&&/^Content_win_/.test(o._name||''))){
        const root=ui.node('ExperienceScenery',ui.d.indexOf(section),370,182,0,-86);ui.d[root]._active=false;
        for(const [name,art]of [['ForestVisit','forest'],['OceanVisit','ocean']]){
            const source=locked.find(o=>o.__type__==='cc.Node'&&o._name===(art==='forest'?'ForestEntrance':'OceanEntrance'));
            const size=source._components.map(r=>locked[r.__id__]).find(o=>o.__type__==='cc.UITransform')._contentSize;
            const image=ui.image(name,root,'assets/bundles/world-route-art/'+art+'-entrance.png',size.width*scale,size.height*scale,source._lpos.x*scale,source._lpos.y*scale);
            ui.d[image.n]._active=art==='forest';
        }
    }
    return true;
});
edit('assets/bundles/growth-ui/prefabs/MilestonePage.prefab',ui=>{
    if(find(ui,'Milestone_50')>=0)return false;
    const parent=find(ui,'Content'),source=find(ui,'Milestone_30');
    for(const step of [50,100,200])clone(ui,source,parent,name=>name.replace(/_30$/, '_'+step));
    return true;
});
