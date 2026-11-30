#!/usr/bin/env node
/** Certify combined harvest/irrigation openings using visible-board policies, then freeze their exact seeds. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),compiled=path.join(root,'temp/gameplay-tests');
const {LevelSession}=require(path.join(compiled,'gameplay/LevelSession'));
const {irrigationBoard}=require(path.join(compiled,'gameplay/levels/fruit/FruitIrrigationCampaign'));
const {FRUIT_IRRIGATION_CANDIDATES:existing}=require(path.join(compiled,'gameplay/levels/fruit/FruitIrrigationCandidateData'));
const {SeededRandom}=require(path.join(compiled,'shared/random/SeededRandom'));
const {bestConnection}=require('../tests/gameplay/helpers/garden-autoplay.cjs');
const {areAdjacent}=require(path.join(compiled,'gameplay/systems/BoardTopology'));
const output=path.join(root,'docs/game-renewal/inventory/fruit-irrigation-v1.json');
const id='fruit.irrigation.certificate';
function play(candidate,policy){
 const game=new LevelSession(irrigationBoard(id,candidate),candidate.seed),actions=[];
 while(game.snapshot().status==='ready'){
  const board=game.snapshot();
  const action=policy==='harvest-first'&&board.objectives.some(goal=>goal.remaining)?bestConnection(board,areAdjacent)||game.hint():game.hint();
  if(!action||!game.submit(action).accepted)return null;actions.push(action);
 }
 return game.snapshot().status==='won'?{policy,actions,score:game.snapshot().score}:null;
}
if(existing.length){
 if(!process.argv.includes('--verify-only'))throw Error('候选已建立，不能原地覆盖；扩库须使用新内容版本。');
 const report=JSON.parse(fs.readFileSync(output,'utf8'));
 for(const row of report.candidates){const game=new LevelSession(irrigationBoard(id,row.candidate),row.candidate.seed);
  for(const action of row.reference.actions)assert.equal(game.submit(action).accepted,true,row.candidate.id);
  assert.equal(game.snapshot().status,'won',row.candidate.id);}
 console.log('灌溉采收候选重放通过：'+report.candidates.length);process.exit(0);
}
const definitions=[];
for(const difficulty of ['normal','hard','trial'])for(const family of ['irrigation','irrigation-crate','irrigation-ice','irrigation-crate-ice'])for(let variant=0;variant<4;variant++)
 definitions.push({id:`irrigation.v1.${difficulty}.${family}.${variant}`,family,difficulty,layout:[0,1,2,5][variant],mirror:variant%2===1,colors:6,amount:difficulty==='normal'?16:difficulty==='hard'?18:20});
for(let variant=0;variant<3;variant++)definitions.push({id:`irrigation.v1.teaching.${variant}`,family:'irrigation',difficulty:'teaching',layout:[0,2,1][variant],mirror:false,colors:4,amount:10});
for(let variant=0;variant<2;variant++)definitions.push({id:`irrigation.v1.practice.${variant}`,family:'irrigation',difficulty:'normal',layout:[0,2][variant],mirror:false,colors:5,amount:12,practice:true});
const candidates=[];const random=new SeededRandom(2026112108);
for(const definition of definitions){
 let selected;
 for(let attempt=0;attempt<180&&!selected;attempt++){
  const candidate={...definition,seed:Math.floor(random.next()*0xFFFFFFFF)>>>0,steps:28};
  const policies=['irrigation-first','harvest-first'].map(policy=>play(candidate,policy)).filter(Boolean).sort((a,b)=>a.actions.length-b.actions.length);
  const reference=policies[0];if(!reference)continue;
  const minimum=definition.difficulty==='trial'?11:definition.difficulty==='hard'?8:definition.difficulty==='teaching'||definition.practice?3:6;
  if(reference.actions.length<minimum)continue;
  const margin=definition.difficulty==='normal'?3:definition.difficulty==='hard'?2:definition.difficulty==='trial'?1:4;
  candidate.steps=reference.actions.length+margin;if(candidate.steps>28)continue;
  const game=new LevelSession(irrigationBoard(id,candidate),candidate.seed);
  for(const action of reference.actions)assert.equal(game.submit(action).accepted,true);
  assert.equal(game.snapshot().status,'won');
  selected={candidate,reference,evaluations:policies.map(item=>({policy:item.policy,moves:item.actions.length}))};
 }
 if(!selected)throw Error('未找到满足预算的候选：'+definition.id);
 candidates.push(selected);console.log(definition.id+' '+selected.reference.actions.length+'+'+(selected.candidate.steps-selected.reference.actions.length)+' steps');
}
fs.writeFileSync(path.join(root,'assets/scripts/gameplay/levels/fruit/FruitIrrigationCandidateData.ts'),
 "import type { FruitIrrigationCandidate } from './FruitIrrigationCampaign';\n\n/** Immutable v1 openings, verified against the complete harvest and irrigation goals. */\nexport const FRUIT_IRRIGATION_CANDIDATES:readonly FruitIrrigationCandidate[]=\n"+JSON.stringify(candidates.map(row=>row.candidate),null,2)+';\n');
fs.writeFileSync(output,JSON.stringify({version:1,policies:'visible board only; no future RNG, no boosters',candidates},null,2)+'\n');
console.log('已验证并固定 '+candidates.length+' 个灌溉采收候选。');
