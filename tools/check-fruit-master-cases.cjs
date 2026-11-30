const fs=require('node:fs');
const {evaluateCase}=require('./lib/fruit-evaluation-case.cjs');
const {evaluationIdentity}=require('./lib/fruit-evaluation-report.cjs');
const root='temp/gameplay-checks/fruit-current/',identity=evaluationIdentity(),cases=[],started=Date.now();
const persist=complete=>fs.writeFileSync(root+'master-cases.json',JSON.stringify({complete,humanRates:false,identity,
    seedCount:256,offset:4096,strategy:'planning',cases,seconds:(Date.now()-started)/1000},null,2)+'\n');
persist(false);
for(const [family,difficulty] of [['crate-bridge','hard'],['crate-bridge','trial'],['bridge-plant','trial']]) {
    cases.push(evaluateCase({tier:'master',family,difficulty,strategy:'planning',seeds:256,offset:4096}));
    persist(false);console.log(JSON.stringify({family,difficulty,wins:cases.at(-1).wins,runs:256}));
}
persist(true);
const baselines=['goals','long'].map(strategy=>JSON.parse(fs.readFileSync(root+'validation-full-'+strategy+'-4096.json')));
const compact=cases.map(({samples,moves,...row})=>({...row,baselines:baselines.map(report=>{
    const other=report.cases.find(other=>other.tier===row.tier&&other.family===row.family&&other.difficulty===row.difficulty);
    if(!report.complete||JSON.stringify(report.identity)!==JSON.stringify(identity))throw Error('Stale baseline');
    return {strategy:report.strategy,wins:other.wins,runs:other.runs,winInterval95:other.winInterval95};
})}));
fs.writeFileSync('docs/game-renewal/inventory/fruit-v10-master-cases.json',JSON.stringify({complete:true,humanRates:false,identity,
    seedCount:256,offset:4096,cases:compact,seconds:(Date.now()-started)/1000},null,2)+'\n');
