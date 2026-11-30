/** Reproducible V5 screening. Compile gameplay first with tools/test-gameplay.js --compile-only. */
const fs=require('node:fs'),crypto=require('node:crypto');
const {LevelSession,validateSnapshot}=require('../temp/gameplay-tests/gameplay/LevelSession.js');
const {generateGardenLevel}=require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {oceanLevel}=require('../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {areAdjacent}=require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {mechanicConnection}=require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const results=[];
for(const ordinal of [4,5,6,8,9,10,20,40,100,1000]){
    let wins=0,turns=0;
    for(let trial=0;trial<120;trial++){
        const tier=['intro','advanced','master'][trial%3],layout=Math.floor(trial/3)%12;
        const level=oceanLevel(generateGardenLevel('chapter.ocean.'+tier,ordinal),{version:5,ordinal,layout});
        const seed=(level.seed^Math.imul(trial+1,0x9e3779b1))>>>0,game=new LevelSession(level.board,seed);
        while(game.snapshot().status==='ready'){
            const path=mechanicConnection(game.snapshot(),areAdjacent);
            if(!path||!game.submit(path).accepted)throw Error(`No legal move: ${ordinal}/${tier}/${layout}/${seed}`);
            if(!validateSnapshot(game.snapshot(),level.board))throw Error('Invalid ocean settlement');
        }
        const board=game.snapshot();wins+=Number(board.status==='won');turns+=board.turn;
    }
    const result={ordinal,games:120,wins,winRate:wins/120,meanTurns:turns/120};results.push(result);console.log(JSON.stringify(result));
}
const sources=['tools/check-ocean-currents.cjs','tests/gameplay/helpers/garden-mechanics-autoplay.cjs',
    'assets/scripts/gameplay/levels/ocean/OceanCampaignV5.ts','assets/scripts/gameplay/mechanics/ocean/OceanDeliveryRules.ts',
    'assets/scripts/gameplay/mechanics/ocean/OceanRoutes.ts','assets/scripts/gameplay/LevelSession.ts',
    'assets/scripts/gameplay/systems/BoardTopology.ts'];
const report={note:'独立有界路径搜索，无道具。模拟用于筛查，不代表真人通关率；每个关卡使用不同的确定性种子。',
    games:1200,sourceSha256:Object.fromEntries(sources.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')])),results};
fs.writeFileSync('docs/game-renewal/inventory/ocean-v5-simulation.json',JSON.stringify(report,null,2)+'\n');
if(results.some(r=>r.ordinal<=9&&r.wins===0))process.exitCode=1;
