#!/usr/bin/env node
/** Create the editable forest rescue actor and its idle clip once; preserve later editor edits. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {UI,ref,asset,script,frame,metaUuid}=require('./lib/cocos-ui-authoring.cjs');
const directory='assets/bundles/theme-pet/rescue';fs.mkdirSync(directory,{recursive:true});
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
function meta(file,importer,ver,files=[],userData={}){
    if(!fs.existsSync(file+'.meta'))write(file+'.meta',{ver,importer,imported:true,uuid:crypto.randomUUID(),files,subMetas:{},userData});
}
meta(directory,'directory','1.2.0');
for(const file of ['assets/scripts/themes/ForestRescueAppearances.ts','assets/scripts/ui/gameplay/mechanics/forest/ForestRescueActorView.ts'])meta(file,'typescript','4.0.24');
const animationFile=directory+'/ForestRescueIdle.anim',actorFile=directory+'/ForestRescueActor.prefab';
if(!fs.existsSync(animationFile)){
    const duration=2.8,times=[0,.7,1.4,2.1,2.8],data=[{__type__:'cc.AnimationClip',_name:'ForestRescueIdle',_objFlags:0,_native:'',sample:60,speed:1,wrapMode:2,enableTrsBlending:false,_duration:duration,_hash:0,_tracks:[],_exoticAnimation:null,_events:[]}];
    const add=o=>data.push(o)-1;
    for(const [property,values]of [['scale',[[1,1.025,1,.985,1],[1,1.04,1,1.015,1],[1,1,1,1,1]]],
        ['position',[[0,0,0,0,0],[0,2.6,0,-1.2,0],[0,0,0,0,0]]],['eulerAngles',[[0,0,0,0,0],[0,0,0,0,0],[-2,0,2,0,-2]]]]){
        const channels=values.map(values=>{
            const curve=add({__type__:'cc.RealCurve',_times:times,_values:values.map(value=>({__type__:'cc.RealKeyframeValue',interpolationMode:2,tangentWeightMode:0,value,rightTangent:0,rightTangentWeight:0,leftTangent:0,leftTangentWeight:0,easingMethod:0})),preExtrapolation:1,postExtrapolation:1});
            return ref(add({__type__:'cc.animation.Channel',_curve:ref(curve)}));
        });
        const hierarchy=add({__type__:'cc.animation.HierarchyPath',path:'IdleMotion'}),binding=add({__type__:'cc.animation.TrackPath',_paths:[ref(hierarchy),property]});
        data[0]._tracks.push(ref(add({__type__:'cc.animation.VectorTrack',_binding:{__type__:'cc.animation.TrackBinding',path:ref(binding)},_channels:channels,_nComponents:3})));
    }
    write(animationFile,data);meta(animationFile,'animation-clip','2.0.3',['.cconb'],{name:'ForestRescueIdle'});
}
if(!fs.existsSync(actorFile)){
    const ui=new UI('ForestRescueActor',100,100),root=ui.root;
    const rim=ui.image('RescueFrame',root,'assets/bundles/theme-pet/ui/forest_waiting_v2.webp',106,106);
    const waiting=ui.node('WaitingAnimal',root,100,100),motion=ui.node('IdleMotion',waiting,100,100);
    const portrait=ui.image('Portrait',motion,'assets/bundles/theme-pet/pieces/fox.png',111.8,111.8,0,-1);
    const star=ui.image('RescuedStar',root,'assets/bundles/theme-pet/ui/star.webp',83,83,0,-1);ui.d[star.n]._active=false;
    const clip=asset(metaUuid(animationFile),'cc.AnimationClip');
    const animation=ui.comp(waiting,'cc.Animation',{playOnLoad:false,_clips:[clip],_defaultClip:clip});
    const characters=['fox','red_panda','squirrel','raccoon','koala','panda','otter','capybara','hedgehog','ferret','chinchilla','rabbit','sheep','chick']
        .map(id=>({__type__:'ForestRescueCharacter',id,frame:frame('assets/bundles/theme-pet/pieces/'+id+'.png')}));
    ui.comp(root,script('mechanics/forest/ForestRescueActorView'),{characters,portrait:ref(portrait.c),frame:ref(rim.c),
        waitingFrame:frame('assets/bundles/theme-pet/ui/forest_waiting_v2.webp'),rescuedFrame:frame('assets/bundles/theme-pet/ui/forest_rescued_v2.webp'),
        waitingActor:ref(waiting),rescuedStar:ref(star.n),idle:ref(animation)});
    write(actorFile,ui.finish());meta(actorFile,'prefab','1.1.45',['.json']);
}
console.log('ForestRescueActor.prefab and ForestRescueIdle.anim are ready.');
