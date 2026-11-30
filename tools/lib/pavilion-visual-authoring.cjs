/** Offline-only authoring for the approved jade components. Never bundled with gameplay. */
const A=require('./growth-ui-editor.cjs');
const {EditorUI,fs,folder,script,frame,ref,color,vec,art}=A;
const read=f=>JSON.parse(fs.readFileSync(f));
const write=(f,d)=>fs.writeFileSync(f,JSON.stringify(d,null,2)+'\n');
const file=n=>folder+'/prefabs/'+n+'.prefab';
const component=(p,n,type)=>p.u.d[n]._components.find(r=>p.u.d[r.__id__].__type__===type);
const child=(p,n,name)=>p.u.d[n]._children.map(r=>r.__id__).find(i=>p.u.d[i]._name===name);
class Pavilion extends EditorUI {
 text(name,parent,value,x,y,w,h,size=28,light=false,wrap=false){const n=super.text(name,parent,value,x,y,w,h,size,!light,wrap);this.u.d[component(this,n,'cc.Label').__id__]._color=color(light?'#FFF5D6':'#234B34');return n;}
 left(n){this.u.d[component(this,n,'cc.Label').__id__]._horizontalAlign=0;return n;}
 muted(n){this.u.d[component(this,n,'cc.Label').__id__]._color=color('#6D8661');return n;}
 skin(name,parent,key,x,y,w,h,card=false){const n=this.image(name,parent,key,x,y,w,h,'sliced');if(card){const s=this.u.d[component(this,n,script('GrowthImageSlot')).__id__],a=this.u.d[s.artwork.__id__],row=read(folder+'/catalog.json').assets.find(r=>r.id===key),k=Math.min(w/row.width,h/row.height);s.fitSlicedCorners=true;this.box(a.node.__id__)._contentSize={__type__:'cc.Size',width:w/k,height:h/k};this.u.d[a.node.__id__]._lscale=vec(k,k,1);}return n;}
 card(name,parent,x,y,w,h){const n=this.node(name,parent,x,y,w,h),bg=this.skin('Card',n,'PAV-card',0,0,w,h,true);this.widget(bg,45);return n;}
 capsule(name,parent,x,y,w,h,primary=false){return this.skin(name,parent,primary?'PAV-primary':'PAV-secondary',x,y,w,h);}
 pill(name,parent,x,y,w,h){return this.skin(name,parent,'PAV-quantity',x,y,w,h);}
 button(name,parent,text,x,y,w,h,primary=false,size=30){const n=this.node(name,parent,x,y,w,h),face=this.capsule('Face',n,0,0,w,h,primary),label=this.text('Caption',n,text,7,0,w-14,h,size,primary);this.widget(face,45);this.widget(label,45,{_left:7,_right:7});this.u.button(n);this.u.comp(n,script('GrowthButtonState'),{grayscaleWhenDisabled:true});return n;}
 tab(name,parent,text,x,y,w,h=60,icon){const n=this.button(name,parent,text,x,y,w,h,false,29),face=child(this,n,'Face'),caption=child(this,n,'Caption');this.u.comp(n,script('GrowthSelectionStyle'),{faceSlot:component(this,face,script('GrowthImageSlot')),caption:component(this,caption,'cc.Label'),selectedFace:frame(art('PAV-primary')),normalFace:frame(art('PAV-secondary')),selectedInk:color('#FFF5D6'),normalInk:color('#234B34')});if(icon){this.image('Icon',n,icon,13,(h-34)/2,34,34);Object.assign(this.u.d[component(this,caption,'cc.Widget').__id__],{_left:50,_right:10});}return n;}
 line(name,parent,x,y,w,h=1,ink='#A8C59B'){const a=this.u.image(name,parent,'assets/bundles/garden-map-ui/common/solid.png',w,h,x,-y,ink);this.u.anchor(a.n,0,1);return a.n;}
 kind(name,parent,text,x,y,w=270){const n=this.node(name,parent,x,y,w,32);this.line('LeftRule',n,5,15,48,2,'#98B78A');this.line('RightRule',n,w-53,15,48,2,'#98B78A');for(const [name,px]of [['LeftDiamond',53],['RightDiamond',w-53]]){const d=this.line(name,n,px,16,5,5,'#98B78A');this.u.anchor(d,.5,.5);this.u.d[d]._euler.z=45;this.u.d[d]._lrot={__type__:'cc.Quat',x:0,y:0,z:Math.sin(Math.PI/8),w:Math.cos(Math.PI/8)};}this.text('Kind',n,text,58,0,w-116,32,25);return n;}
 progress(name,parent,x,y,w,h=24){const n=this.node(name,parent,x,y,w,h);this.skin('Track',n,'PAV-track',0,0,w,h);const a=this.u.image('Fill',n,art('PAV-fill'),w-6,h-6,3,-3,'#FFFFFF');this.u.anchor(a.n,0,1);this.u.d[a.c]._type=3;this.u.d[a.c]._fillRange=.5;return n;}
 worlds(parent,x=0,y=0,w=656){const n=this.node('WorldTabs',parent,x,y,w,62);for(const [i,[id,label,icon]]of [['world.fruit','果园','VS-fruit'],['world.pet','森林','VS-forest'],['world.ocean','海洋','VS-ocean']].entries())this.tab('World_'+id,n,label,i*(w+12)/3,0,(w-24)/3,62,icon);return n;}
 round(name,parent,text,x,y,size=44){const n=this.node(name,parent,x,y,size,size),mask=this.node('RoundFace',n,3,3,size-6,size-6);this.u.comp(mask,'cc.Mask',{_type:1,_segments:64,_inverted:false});this.line('Emerald',mask,0,0,size-6,size-6,'#258E45');this.image('GoldRim',n,'PAV-portrait-rim',0,0,size,size);this.text('Caption',n,text,0,0,size,size,31,true);this.u.button(n);this.u.comp(n,script('GrowthButtonState'),{grayscaleWhenDisabled:false});return n;}
 save(){const f=file(this.u.name),old=fs.existsSync(f)?read(f):null;super.save();const d=read(f);if(old)d[d[1]._prefab.__id__].fileId=old[old[1]._prefab.__id__].fileId;write(f,d);}
}
module.exports={...A,Pavilion,read,write,file,component,child};
