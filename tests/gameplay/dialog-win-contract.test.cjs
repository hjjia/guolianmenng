const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.resolve(__dirname,'../../assets/bundles/dialog-ui/dialogs/DialogWin.prefab');
const data=JSON.parse(fs.readFileSync(file)),body=data.find(n=>n.sectionSkinMasks);
const component=(node,type)=>node._components.map(r=>data[r.__id__]).find(c=>c.__type__===type);
const find=(node,name)=>node._name===name?node:node._children.map(r=>find(data[r.__id__],name)).find(Boolean);
test('every victory skin provides the live result labels, reward interaction and navigation targets',()=>{
 for(const [skin,name]of ['adventure','fruit','forest','ocean'].entries()){
  const index=body.sectionSkinMasks.findIndex((mask,i)=>body.sectionStates[i]===0&&(mask&(1<<skin)));
  assert.ok(index>=0,name);const section=data[body.sections[index].__id__];
  for(const key of ['RewardKind','ScoreValue','CoinValue','ExperienceValue'])assert.ok(component(find(section,key),'cc.Label'),name+': '+key);
  for(const key of ['ExperienceReward','Next','Replay','ReturnMap']){
   const node=find(section,key);assert.ok(node,name+': missing '+key);assert.ok(component(node,'cc.UITransform'),name+': '+key+' has no hit area');
  }
  const reward=find(section,'ExperienceReward');
  assert.ok(find(reward,'ExperienceIcon'),name+': experience icon must belong to the clickable reward');
  assert.ok(find(reward,'ExperienceValue'),name+': experience amount must belong to the clickable reward');
 }
});
test('the ocean reward binding preserves its approved icon and amount positions',()=>{
 const section=data[body.sections[body.sectionSkinMasks.indexOf(8)].__id__],rewards=find(section,'Rewards');
 const relative=(node)=>node===rewards?{x:0,y:0}:(()=>{const parent=relative(data[node._parent.__id__]);return {x:parent.x+node._lpos.x,y:parent.y+node._lpos.y};})();
 assert.deepEqual(relative(find(section,'ExperienceIcon')),{x:70,y:0});
 assert.deepEqual(relative(find(section,'ExperienceValue')),{x:177,y:0});
});
