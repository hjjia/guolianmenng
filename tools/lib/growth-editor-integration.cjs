/** Add editor-owned slots to the existing profile without replacing its data bindings. */
const {fs,path,root,script,ref,vec}=require('./growth-ui-editor.cjs');
const crypto=require('crypto');
function integrateProfile(){const file=path.join(root,'assets/bundles/dialog-ui/dialogs/DialogProfile.prefab'),a=JSON.parse(fs.readFileSync(file));if(a.some(o=>o._name==='ProfileScenerySlot'))return;
 const nodeId=a.findIndex(o=>o.__type__==='cc.Node'&&o._name==='DestinationScenery'),node=a[nodeId],parent=node._parent.__id__,box=node._components.map(r=>a[r.__id__]).find(c=>c.__type__==='cc.UITransform'),sprite=node._components.find(r=>a[r.__id__].__type__==='cc.Sprite');
 const slot=a.length,transform=slot+1,binding=slot+2,info=slot+3,tInfo=slot+4,bInfo=slot+5;
 const id=x=>crypto.createHash('sha256').update('growth-profile-slot:'+x).digest('hex').slice(0,22);
 a.push({...JSON.parse(JSON.stringify(node)),_name:'ProfileScenerySlot',_children:[ref(nodeId)],_components:[ref(transform),ref(binding)],_prefab:ref(info),_id:''});
 a.push({...JSON.parse(JSON.stringify(box)),node:ref(slot),__prefab:ref(tInfo),_id:''});
 a.push({__type__:script('GrowthImageSlot'),_name:'',_objFlags:0,__editorExtras__:{},node:ref(slot),_enabled:true,__prefab:ref(bInfo),artwork:sprite,sliced:false,tiled:false,_id:''});
 a.push({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId:id('node'),instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null});
 a.push({__type__:'cc.CompPrefabInfo',fileId:id('transform')},{__type__:'cc.CompPrefabInfo',fileId:id('binding')});
 node._parent=ref(slot);node._lpos=vec();a[parent]._children=a[parent]._children.map(r=>r.__id__===nodeId?ref(slot):r);
 fs.writeFileSync(file,JSON.stringify(a,null,2)+'\n');
}
module.exports={integrateProfile};
