#!/usr/bin/env node
/** Old effects lacked root prefab identities, causing Cocos warnings after repeated instantiation. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(p,e.name)):[path.join(p,e.name)]);
let repaired=0;
for(const file of walk('assets/bundles/gameplay-effects').filter(p=>p.endsWith('.prefab'))){
 const data=JSON.parse(fs.readFileSync(file)),root=data[0].data.__id__,node=data[root];if(node._prefab)continue;
 node._prefab={__id__:data.length};data.push({__type__:'cc.PrefabInfo',root:{__id__:root},asset:{__id__:0},
  fileId:crypto.createHash('sha256').update('effect-root-v1:'+file).digest('hex').slice(0,22),instance:null,targetOverrides:null,nestedPrefabInstanceRoots:null});
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');repaired++;
}
console.log(`Repaired ${repaired} effect prefab root identities`);
