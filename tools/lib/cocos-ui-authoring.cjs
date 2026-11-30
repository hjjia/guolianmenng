#!/usr/bin/env node
/** Shared Cocos prefab constructors for current UI authoring tools. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '../..');
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const read = p => JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const ref = i => ({__id__:i}), asset = (id,type) => ({__uuid__:id,__expectedType__:type});
const vec = (x=0,y=0,z=0) => ({__type__:'cc.Vec3',x,y,z});
const color = (hex='#FFFFFF',a=255) => {const n=parseInt(hex.slice(1),16);return {__type__:'cc.Color',r:n>>16&255,g:n>>8&255,b:n&255,a};};
const metaUuid = p => read(p+'.meta').uuid;
const frame = p => asset(metaUuid(p)+'@f9941','cc.SpriteFrame');
const compressed = value => {
    const hex=value.replace(/-/g,''),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out=hex.slice(0,5);
    for(let i=5;i<32;i+=3){const n=parseInt(hex.slice(i,i+3),16);out+=alphabet[n>>6]+alphabet[n&63];}
    return out;
};
const script = name => compressed(metaUuid('assets/scripts/ui/gameplay/'+name+'.ts'));
class UI {
    constructor(name,w,h){this.name=name;this.d=[{__type__:'cc.Prefab',_name:name,_objFlags:0,__editorExtras__:{},_native:'',data:ref(1),optimizationPolicy:0,persistent:false}];this.root=this.node(name,null,w,h);}
    add(o){return this.d.push(o)-1;}
    node(name,parent,w,h,x=0,y=0){const n=this.add({__type__:'cc.Node',_name:name,_objFlags:0,__editorExtras__:{},_parent:parent===null?null:ref(parent),_children:[],_active:true,_components:[],_prefab:null,_lpos:vec(x,y),_lrot:{__type__:'cc.Quat',x:0,y:0,z:0,w:1},_lscale:vec(1,1,1),_mobility:0,_layer:33554432,_euler:vec(),_id:''});if(parent!==null)this.d[parent]._children.push(ref(n));this.comp(n,'cc.UITransform',{_contentSize:{__type__:'cc.Size',width:w,height:h},_anchorPoint:{__type__:'cc.Vec2',x:.5,y:.5}});return n;}
    comp(node,type,extra={}){const i=this.add({__type__:type,_name:'',_objFlags:0,__editorExtras__:{},node:ref(node),_enabled:true,__prefab:null,...extra,_id:''});this.d[node]._components.push(ref(i));return i;}
    image(name,parent,file,w,h,x=0,y=0,hex='#FFFFFF',sliced=false){const n=this.node(name,parent,w,h,x,y);const c=this.comp(n,'cc.Sprite',{_visFlags:0,_customMaterial:null,_srcBlendFactor:2,_dstBlendFactor:4,_color:color(hex),_spriteFrame:frame(file),_type:sliced?1:0,_fillType:0,_sizeMode:0,_fillCenter:{__type__:'cc.Vec2',x:0,y:0},_fillStart:0,_fillRange:1,_isTrimmedMode:false,_useGrayscale:false,_atlas:null});return {n,c};}
    label(name,parent,value,w,h,x,y,size,hex='#FFF3CC',brush=false){const n=this.node(name,parent,w,h,x,y);const c=this.comp(n,'cc.Label',{_visFlags:0,_customMaterial:null,_srcBlendFactor:2,_dstBlendFactor:4,_color:color(hex),_string:value,_horizontalAlign:1,_verticalAlign:1,_actualFontSize:size,_fontSize:size,_fontFamily:'Ma Shan Zheng',_lineHeight:size+8,_overflow:2,_enableWrapText:false,_font:asset(metaUuid('assets/bundles/gameplay-ui/fonts/title.ttf'),'cc.TTFFont'),_isSystemFontUsed:false,_isItalic:false,_isBold:false,_isUnderline:false,_underlineHeight:0,_cacheMode:0});return {n,c};}
    outline(node,hex,width=1){return this.comp(node,'cc.LabelOutline',{_color:color(hex),_width:width});}
    button(node){return this.comp(node,'cc.Button',{clickEvents:[],_interactable:true,_transition:3,_normalColor:color(),_hoverColor:color(),_pressedColor:color(),_disabledColor:color('#777777'),_normalSprite:null,_hoverSprite:null,_pressedSprite:null,_disabledSprite:null,_duration:.1,_zoomScale:.97,_target:ref(node)});}
    widget(node,flags,extra={}){this.comp(node,'cc.Widget',{_alignFlags:flags,_target:null,_left:0,_right:0,_top:0,_bottom:0,_horizontalCenter:0,_verticalCenter:0,_isAbsLeft:true,_isAbsRight:true,_isAbsTop:true,_isAbsBottom:true,_isAbsHorizontalCenter:true,_isAbsVerticalCenter:true,_originalWidth:0,_originalHeight:0,_alignMode:2,_lockFlags:0,...extra});}
    anchor(node,x,y){const t=this.d[node]._components.map(r=>this.d[r.__id__]).find(o=>o.__type__==='cc.UITransform');t._anchorPoint={__type__:'cc.Vec2',x,y};}
    finish(){const len=this.d.length;for(let i=1;i<len;i++){const item=this.d[i];if(item.__type__==='cc.Node'){if(!item._prefab)item._prefab=ref(this.add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId:hash(this.name+':n'+i).slice(0,22),instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null}));}else if(item.node)item.__prefab=ref(this.add({__type__:'cc.CompPrefabInfo',fileId:hash(this.name+':c'+i).slice(0,22)}));}return this.d;}
}

module.exports={UI,ref,asset,script,frame,metaUuid,color,vec};
