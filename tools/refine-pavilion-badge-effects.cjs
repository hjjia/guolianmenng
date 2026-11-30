#!/usr/bin/env node
/** One-time authored effects and optical sizing. Runtime only binds the existing page data. */
const fs=require('node:fs'),crypto=require('node:crypto');
const A=require('./lib/pavilion-visual-authoring.cjs');
const {Pavilion,read,write,file,component:C,script,frame,ref,vec}=A;
const marker='art-handoff/pavilion-badge-effects-2026-11-26/native-changes.json';
if(fs.existsSync(marker))throw Error('已调整；请保留 Creator 中的原生编辑。');
const changes=[];

function edit(name,work){
    const p=new Pavilion(name);p.u.d=read(file(name));const start=p.u.d.length;
    const find=n=>p.u.d.findIndex(o=>o.__type__==='cc.Node'&&o._name===n);
    const rect=(n,x,y,w,h)=>{
        const old=p.box(n)._contentSize;changes.push({prefab:name,node:p.u.d[n]._name,before:{position:p.u.d[n]._lpos,size:{...old}},after:{x,y,w,h}});
        p.u.d[n]._lpos=vec(x,-y);Object.assign(old,{width:w,height:h});
        const slot=C(p,n,script('GrowthImageSlot'));
        if(slot){const s=p.u.d[p.u.d[slot.__id__].artwork.__id__],a=s.node.__id__,size=p.box(a)._contentSize,k=Math.min(w/size.width,h/size.height);Object.assign(size,{width:size.width*k,height:size.height*k});p.u.d[a]._lpos=vec(w/2,-h/2);}
    };
    const font=(n,size)=>{const l=p.u.d[C(p,n,'cc.Label').__id__];l._fontSize=l._actualFontSize=size;l._lineHeight=size*1.25;};
    work(p,{find,rect,font});
    const end=p.u.d.length;
    for(let i=start;i<end;i++){
        const o=p.u.d[i],fileId=crypto.createHash('sha256').update(name+':badge-effect:'+i).digest('hex').slice(0,22);
        if(o.__type__==='cc.Node'&&!o._prefab)o._prefab=ref(p.u.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId,instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));
        else if(o.node&&!o.__prefab)o.__prefab=ref(p.u.add({__type__:'cc.CompPrefabInfo',fileId}));
    }
    write(file(name),p.u.d);
}

const tracks=[];
const opacity=(path,values,times=[0,2.4,4.8,7.2,9.6])=>tracks.push({path,component:'cc.UIOpacity',property:'opacity',times,values:[values]});
const spin=(path,turns)=>tracks.push({path,property:'eulerAngles',times:[0,9.6],values:[[0,0],[0,0],[0,360*turns]]});
A.animation('PavilionBadgeShimmer',4.8,[
    {path:'Shine',property:'position',times:[0,1.2,2.4,3.6,4.8],values:[[-110,0,110,110,-110],[0,0,0,0,0],[0,0,0,0,0]]},
    {path:'Shine',component:'cc.UIOpacity',property:'opacity',times:[0,1.2,2.4,3.6,4.8],values:[[0,140,0,0,0]]},
],true);
edit('WorkshopPage',(p,{find,rect})=>{
    const hero=find('CraftShowcase'),magic=find('WorkshopMagic'),halo=find('Halo');
    // Draw the backdrop under the caption and the altar, keeping the badge and text sharp.
    p.u.d[hero]._children=p.u.d[hero]._children.filter(r=>r.__id__!==magic);p.u.d[hero]._children.unshift(ref(magic));
    rect(halo,328,124,246,246);
    const sprite=p.u.d[C(p,halo,'cc.Sprite').__id__];sprite._spriteFrame=frame('assets/bundles/map-marker-fx/textures/building/rays.webp');
    sprite._dstBlendFactor=1;p.u.d[C(p,halo,'cc.UIOpacity').__id__]._opacity=135;
    opacity('WorkshopMagic/Halo',[110,175,110,175,110]);spin('WorkshopMagic/Halo',1);
    tracks.push({path:'WorkshopMagic/Halo',property:'scale',times:[0,2.4,4.8,7.2,9.6],values:[[.96,1.05,.96,1.05,.96],[.96,1.05,.96,1.05,.96],[1,1,1,1,1]]});
    const ring=p.u.image('OrbitRing',magic,'assets/bundles/map-marker-fx/textures/common/arcs.png',224,224,328,-124,'#E8BE61');
    p.u.comp(ring.n,'cc.UIOpacity',{_opacity:170});opacity('WorkshopMagic/OrbitRing',[125,200,125,200,125]);spin('WorkshopMagic/OrbitRing',-1);
    const motes=[[232,79,12],[420,139,10],[293,48,9],[386,220,11]];
    motes.forEach(([x,y,size],i)=>{
        const n=find('Spark'+i);rect(n,x,y,size,size);p.u.d[C(p,n,'cc.Sprite').__id__]._dstBlendFactor=1;
        opacity('WorkshopMagic/Spark'+i,i%2?[180,35,200,35,180]:[35,210,35,210,35]);
    });
    const front=p.node('BadgeGlints',hero,0,0,656,280);
    const output=find('CraftOutput'),index=p.u.d[hero]._children.findIndex(r=>r.__id__===output);
    p.u.d[hero]._children=p.u.d[hero]._children.filter(r=>r.__id__!==front);p.u.d[hero]._children.splice(index+1,0,ref(front));
    [[279,74,27],[389,95,24],[370,180,25],[285,175,21]].forEach(([x,y,size],i)=>{
        const star=p.u.image('RimGlint'+i,front,'assets/bundles/map-marker-fx/textures/common/spark.png',size,size,x,-y,'#FFF4CD');
        p.u.d[star.c]._dstBlendFactor=1;p.u.comp(star.n,'cc.UIOpacity',{_opacity:150});
        const pattern=i%2?[30,240,30,240,30]:[235,35,235,35,235];opacity('BadgeGlints/RimGlint'+i,pattern);
        tracks.push({path:'BadgeGlints/RimGlint'+i,property:'scale',times:[0,2.4,4.8,7.2,9.6],values:[i%2?[.55,1.1,.55,1.1,.55]:[1,.55,1,.55,1],i%2?[.55,1.1,.55,1.1,.55]:[1,.55,1,.55,1],[1,1,1,1,1]]});
    });
    const mask=p.u.node('BadgeShineMask',front,168,168,328,-124);
    p.u.comp(mask,'cc.Mask',{_type:1,_segments:64,_inverted:false});
    const shine=p.u.image('Shine',mask,'assets/bundles/map-marker-fx/textures/common/ground_glow.png',30,194,-110,0,'#FFF6C8');
    p.u.d[shine.c]._dstBlendFactor=1;p.u.comp(shine.n,'cc.UIOpacity',{_opacity:0});
    p.u.d[shine.n]._euler.z=-24;p.u.d[shine.n]._lrot={__type__:'cc.Quat',x:0,y:0,z:Math.sin(-Math.PI/15),w:Math.cos(Math.PI/15)};
    p.animation(mask,'PavilionBadgeShimmer',true);
});
A.animation('PavilionWorkshopAura',9.6,tracks,true);

edit('CampServicesPage',(p,{find,rect})=>rect(find('SignInIcon'),88,14,42,42));
edit('GiftItem',(p,{find,rect,font})=>{
    rect(find('Icon'),38,38,122,122);rect(find('GiftDish'),26,162,145,30);
    font(find('Name'),33);font(find('Source'),22);
    font(find('RewardAmount0'),26);font(find('RewardAmount1'),26);
    font(find('Progress'),21);font(find('Caption'),28);
});
edit('GiftsPage',(p,{find,font})=>font(find('GiftHeading'),27));
write(marker,{nativeChanges:changes,effect:'9.6-second rotating rays and arc halo with pulsing foreground rim glints',addedBitmapBytes:0,bitmapSources:'Existing map-marker-fx textures; original artwork and all gameplay bindings retained.'});
console.log('Strengthened the native badge aura and reduced sign-in and gift visuals.');
