const fs=require('node:fs');
const {evaluationIdentity}=require('./lib/fruit-evaluation-report.cjs');
const {seedClusterInterval}=require('./lib/fruit-statistics.cjs');
const root='temp/gameplay-checks/fruit-current/', identity=evaluationIdentity();
const reports=['planning','mcts-24','mcts-64','mcts-128'].map(name=>({name,...JSON.parse(fs.readFileSync(root+'final-search-'+name+'.json'))}));
for(const report of reports)if(!report.complete||report.offset!==2048||report.seedCount!==32||report.scope!=='diagnostic'
    ||JSON.stringify(report.identity)!==JSON.stringify(identity))throw Error('Search report incomplete or stale');
const key=row=>`${row.tier}/${row.family}/${row.difficulty}`;
const rows=reports.map(report=>{
    const runs=report.cases.reduce((sum,row)=>sum+row.runs,0),wins=report.cases.reduce((sum,row)=>sum+row.wins,0);
    return {name:report.name,search:report.search,runs,wins,seedClusterInterval95:seedClusterInterval(report.cases),seconds:report.seconds,
        executionWorkers:report.executionPhases?.map(phase=>phase.workers)||[1],
        simulationsPerGame:report.cases.reduce((sum,row)=>sum+row.simulations,0)/runs,
        cases:report.cases.map(({samples,moves,...row})=>row)};
});
const convergence=[];
for(let index=2;index<reports.length;index++) {
    const a=reports[index-1],b=reports[index],deltas=[];let firstPathChanges=0,gained=0,lost=0,total=0;
    for(const row of b.cases) {
        const previous=a.cases.find(other=>key(other)===key(row));
        deltas.push({runs:row.runs,samples:row.samples.map((sample,index)=>({sequence:sample.sequence,won:Number(sample.won)-Number(previous.samples[index].won)}))});
        row.samples.forEach((sample,index)=>{
            const before=previous.samples[index];if(before.seed!==sample.seed)throw Error('Unpaired search seeds');
            total++;firstPathChanges+=Number(JSON.stringify(before.firstPath)!==JSON.stringify(sample.firstPath));
            gained+=Number(sample.won&&!before.won);lost+=Number(!sample.won&&before.won);
        });
    }
    convergence.push({from:a.name,to:b.name,total,firstPathChanges,gained,lost,pairedWinRateChange:(gained-lost)/total,pairedSeedInterval95:seedClusterInterval(deltas)});
}
const output={humanRates:false,identity,seeds:{offset:2048,count:32},rows,convergence,
    limitation:'Stochastic bounded search; budget stability and completion rates do not establish optimal play or human difficulty. Compare simulations/game for cost; wall time uses different worker counts and concurrent load.'};
fs.writeFileSync('docs/game-renewal/inventory/fruit-v10-search.json',JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({rows:rows.map(({cases,...row})=>row),convergence},null,2));
