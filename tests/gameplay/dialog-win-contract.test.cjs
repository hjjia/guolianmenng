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
test('all victory rewards use native columns with independently editable icons and amounts',()=>{
 for(const row of body.sections){
  const section=data[row.__id__],columns=find(section,'RewardColumns');assert.ok(component(columns,'cc.Layout'));
  assert.deepEqual(columns._children.map(r=>data[r.__id__]._name),['CoinReward','DewReward','ExperienceReward']);
  for(const kind of ['Coin','Dew','Experience']){const column=find(columns,kind+'Reward'),icon=find(column,kind+'Icon'),value=find(column,kind+'Value');assert.ok(icon&&value);assert.ok(icon._lpos.y>data[value._parent.__id__]._lpos.y);assert.ok(component(value,'cc.Label')._fontSize>=30);}
 }
});
