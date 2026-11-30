const fs=require('node:fs'),crypto=require('node:crypto');
const {LevelSession,validateSnapshot}=require('../temp/gameplay-tests/gameplay/LevelSession.js');
const {generateGardenLevel}=require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {oceanLevel}=require('../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {planOceanStage}=require('../temp/gameplay-tests/gameplay/levels/ocean/OceanStagePlanner.js');
const {areAdjacent}=require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {mechanicConnection}=require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const rows=[];
for(const ordinal of [21,40,80,1000])for(const tier of ['intro','advanced','master']){
    const results={};for(let choice=1;choice<=12;choice++){
        const base=generateGardenLevel('chapter.ocean.'+tier,ordinal+choice-1),plan=planOceanStage(ordinal+choice-1,base.seed);
        const level=oceanLevel(base,{version:7,ordinal:ordinal+choice-1,layout:0,oceanPlan:plan});
        const row=results[plan.difficulty]||={difficulty:plan.difficulty,games:0,wins:0,turns:0,steps:0};
        for(let trial=1;trial<=4;trial++){
            const s=new LevelSession(level.board,(level.seed^Math.imul(trial,0x9e3779b1))>>>0);
            while(s.snapshot().status==='ready'){
                const path=mechanicConnection(s.snapshot(),areAdjacent);if(!path||!s.submit(path).accepted)throw Error('No legal move');
                if(!validateSnapshot(s.snapshot(),level.board))throw Error('Invalid ocean state');
            }
            const b=s.snapshot();row.games++;row.wins+=Number(b.status==='won');row.turns+=b.turn;row.steps+=level.board.steps;
        }
    }
    const group=Object.values(results).map(r=>({...r,meanTurns:r.turns/r.games,meanSteps:r.steps/r.games}));rows.push({ordinal,tier,results:group});console.log(JSON.stringify(rows.at(-1)));
}
const sources=['assets/scripts/gameplay/levels/ocean/OceanCampaignV7.ts','assets/scripts/gameplay/levels/ocean/OceanStagePlanner.ts','assets/scripts/gameplay/levels/CampaignRhythm.ts','tests/gameplay/helpers/garden-mechanics-autoplay.cjs','tools/check-ocean-v7.cjs'];
const report={note:'独立有界路径搜索、无道具。结果用于检查明显死局，不代表真人通关率。',games:rows.flatMap(g=>g.results).reduce((n,r)=>n+r.games,0),rows,
    sourceSha256:Object.fromEntries(sources.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]))};
fs.writeFileSync('docs/game-renewal/inventory/ocean-v7-simulation.json',JSON.stringify(report,null,2)+'\n');
