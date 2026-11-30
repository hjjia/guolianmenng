const fs=require('node:fs');
const {LevelSession}=require('../temp/gameplay-tests/gameplay/LevelSession.js');
const {localLevel}=require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {GARDEN_WORLDS,gardenLevelId}=require('../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
const {areAdjacent}=require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {bestConnection}=require('../tests/gameplay/helpers/garden-autoplay.cjs');
const {growthConnection}=require('../tests/gameplay/helpers/fruit-growth-autoplay.cjs');
const players={'fruit-growth':growthConnection};
const results=[];
for(const world of GARDEN_WORLDS)for(const district of world.districts){
 const stages=[];
 for(const stage of [1,2,3,4,5,6,7,8,9,10,11,20,21,101]){
  const level=localLevel(gardenLevelId(district.id,stage));let wins=0,totalMoves=0;
  for(let seed=1;seed<=12;seed++){
   const run=new LevelSession(level.board,(level.seed^Math.imul(seed,0x9E3779B1))>>>0);
   while(run.snapshot().status==='ready'){
    const board=run.snapshot(),player=players[board.mechanic?.kind]||bestConnection;
    const path=player(board,areAdjacent)||run.hint();
    if(!path)throw Error('No legal move: '+level.id);
    run.submit(path);
   }
   if(run.snapshot().status==='won')wins++;totalMoves+=run.snapshot().turn;
  }
  stages.push({stage,rows:level.board.rows,cols:level.board.cols,moves:level.board.steps,colors:level.board.kinds.length,targets:level.board.objectives.length,wins,losses:12-wins,attempts:12,averageMoves:+(totalMoves/12).toFixed(1)});
 }
 results.push({garden:district.id,stages});
}
fs.mkdirSync('temp/gameplay-checks/infinite-gardens',{recursive:true});
fs.writeFileSync('temp/gameplay-checks/infinite-gardens/balance.json',JSON.stringify({method:'Bounded target-aware player, no boosters; diagnostic sample, not human win rates',results},null,2)+'\n');
console.log(JSON.stringify(results));
if(results.some(r=>r.stages.some(s=>s.wins===0)))process.exitCode=1;
