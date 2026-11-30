const fs=require('node:fs'),crypto=require('node:crypto');
const {LevelSession,validateSnapshot}=require('../temp/gameplay-tests/gameplay/LevelSession.js');
const {generateGardenLevel}=require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {oceanLevel}=require('../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {areAdjacent}=require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {mechanicConnection}=require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const results=[];
for(const ordinal of [10,12,14,20,40,80,1000])for(const tier of ['intro','advanced','master']){
    const row={ordinal,tier,games:0,wins:0,corals:[],turns:0,layouts:{}};
    for(const layout of [0,4,8])for(let trial=1;trial<=8;trial++){
        const l=oceanLevel(generateGardenLevel('chapter.ocean.'+tier,ordinal),{version:6,ordinal,layout});
        const seed=(l.seed^Math.imul(trial+layout*37,0x9e3779b1))>>>0,s=new LevelSession(l.board,seed);
        while(s.snapshot().status==='ready'){
            const path=mechanicConnection(s.snapshot(),areAdjacent);if(!path||!s.submit(path).accepted)throw Error('No legal coral action');
            if(!validateSnapshot(s.snapshot(),l.board))throw Error('Invalid coral settlement');
        }
        const b=s.snapshot();row.games++;row.wins+=Number(b.status==='won');row.turns+=b.turn;
        row.layouts[layout]||={games:0,wins:0};row.layouts[layout].games++;row.layouts[layout].wins+=Number(b.status==='won');
        if(!row.corals.includes(l.board.mechanic.corals.length))row.corals.push(l.board.mechanic.corals.length);
    }
    row.meanTurns=row.turns/row.games;delete row.turns;results.push(row);console.log(JSON.stringify(row));
}
const files=['tools/check-ocean-coral.cjs','tests/gameplay/helpers/garden-mechanics-autoplay.cjs',
    'assets/scripts/gameplay/levels/ocean/OceanCampaignV6.ts','assets/scripts/gameplay/mechanics/ocean/OceanCoralRules.ts',
    'assets/scripts/gameplay/mechanics/ocean/OceanDeliveryRules.ts','assets/scripts/gameplay/mechanics/ocean/OceanRoutes.ts'];
fs.writeFileSync('docs/game-renewal/inventory/ocean-v6-simulation.json',JSON.stringify({note:'独立有界搜索，无道具，不代表真人通关率。',games:results.reduce((n,r)=>n+r.games,0),
    sourceSha256:Object.fromEntries(files.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')])),results},null,2)+'\n');
if(results.some(r=>r.ordinal<=12&&r.wins===0))process.exitCode=1;
