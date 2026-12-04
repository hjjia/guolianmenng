const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.resolve(__dirname,'../../assets/bundles/dialog-ui/dialogs/DialogWin.prefab');
const data=JSON.parse(fs.readFileSync(file)),body=data.find(n=>n.sectionSkinMasks);
const component=(node,type)=>node._components.map(r=>data[r.__id__]).find(c=>c.__type__===type);
const find=(node,name)=>node._name===name?node:node._children.map(r=>find(data[r.__id__],name)).find(Boolean);
test('every victory skin provides the live result labels, reward interaction and navigation targets',()=>{
 for(const [skin,name]of ['adventure','fruit','forest','ocean'].entries()){
  const index=body.sectionSkinMasks.findIndex((mask,i)=>body.sectionStates[i]===0&&(mask&(1<<skin)));
  assert.ok(index>=0,name);const section=data[body.sections[index].__id__];
  for(const key of ['ScoreHeading','ScoreValue','RewardKind','BestScore','CoinValue','DewValue','ExperienceValue'])assert.ok(component(find(section,key),'cc.Label'),name+': '+key);
  for(const key of ['ExperienceReward','Next','Replay','ReturnMap']){
   const node=find(section,key);assert.ok(node,name+': missing '+key);assert.ok(component(node,'cc.UITransform'),name+': '+key+' has no hit area');
  }
  const reward=find(section,'ExperienceReward');
  assert.ok(find(reward,'ExperienceIcon'),name+': experience icon must belong to the clickable reward');
  assert.ok(find(reward,'ExperienceValue'),name+': experience amount must belong to the clickable reward');
 }
});
test('each victory skin can center just the rewards earned in this run',()=>{
 for(const entry of body.sections){
  const section=data[entry.__id__], row=find(section,'Rewards');
  const layout=component(row,'cc.Layout');
  assert.equal(layout._layoutType,1,'horizontal layout');
  assert.equal(layout._resizeMode,1,'container follows visible children');
  assert.deepEqual(row._children.map(ref=>data[ref.__id__]._name),['CoinReward','DewReward','ExperienceReward']);
  for(const kind of ['Coin','Dew','Experience']){
   const tile=find(row,kind+'Reward');
   for(const suffix of ['Icon','Value','Caption'])assert.ok(find(tile,kind+suffix));
  }
  assert.equal(find(section,'JourneyGoal'),undefined);
 }
});
