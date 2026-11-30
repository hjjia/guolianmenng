#!/usr/bin/env node
const fs = require('node:fs');
const { evaluationIdentity } = require('./lib/fruit-evaluation-report.cjs');
const { seedClusterInterval } = require('./lib/fruit-statistics.cjs');
const root='temp/gameplay-checks/fruit-current/', identity=evaluationIdentity();
const reports=['goals','long','planning'].map(strategy=>JSON.parse(fs.readFileSync(root+`final-validation-${strategy==='planning'?'representative':'full'}-${strategy}-4096.json`)));
for(const report of reports) {
    if(!report.complete||report.calibrate||report.seedCount<256||report.offset<32
        ||JSON.stringify(report.identity)!==JSON.stringify(identity))throw Error('Incomplete or stale independent validation');
}
const key=row=>`${row.tier}/${row.family}/${row.difficulty}`;
const common=new Set(reports[2].cases.map(key));
function aggregate(rows) {
    const runs=rows.reduce((sum,row)=>sum+row.runs,0),wins=rows.reduce((sum,row)=>sum+row.wins,0);
    return {runs,wins,rate:wins/runs,seedClusterInterval95:seedClusterInterval(rows),simulations:rows.reduce((sum,row)=>sum+row.simulations,0)};
}
const comparisons=[];
for(const row of reports[2].cases)for(const report of reports.slice(0,2)) {
    const other=report.cases.find(other=>key(other)===key(row));
    if(!other||row.samples.some((sample,index)=>sample.seed!==other.samples[index]?.seed))throw Error('Unpaired validation seeds');
    let planningOnly=0,otherOnly=0;
    row.samples.forEach((sample,index)=>{planningOnly+=Number(sample.won&&!other.samples[index].won);otherOnly+=Number(!sample.won&&other.samples[index].won)});
    comparisons.push({case:key(row),against:report.strategy,planningOnly,otherOnly,pairedDifference:(planningOnly-otherOnly)/row.runs});
}
const output={humanRates:false,identity,trainingSeeds:{offset:0,count:32},validationSeeds:{offset:4096,count:256},
    retunedCase:{tier:'master',family:'crate-bridge',difficulty:'hard',calibrationOffset:1024,validationOffset:8192,count:256},
    note:'Completion rates describe these deterministic automatic policies and seeds, not human completion probabilities.',
    intervals:'Individual configurations: Wilson 95%; pooled summaries: 2000 percentile bootstrap resamples of paired seed blocks, independent offset groups sampled separately.',
    coverage:reports.map(report=>({strategy:report.strategy,scope:report.scope,cases:report.cases.length,seconds:report.seconds,search:report.search,
        all:aggregate(report.cases),pairedRepresentative:aggregate(report.cases.filter(row=>common.has(key(row)))),
        byTier:['intro','advanced','master'].map(tier=>({tier,...aggregate(report.cases.filter(row=>common.has(key(row))&&row.tier===tier))})),
        commonNormalByTier:['intro','advanced','master'].map(tier=>({tier,...aggregate(report.cases.filter(row=>row.tier===tier&&row.difficulty==='normal'
            &&['collect','crate','bridge','plant','ice','crate-bridge','ice-plant'].includes(row.family)))})),
        cases:report.cases.map(({samples,moves,...row})=>row)})),comparisons};
const destination='docs/game-renewal/inventory/fruit-v10-simulation.json';
fs.writeFileSync(destination,JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify(output.coverage.map(({strategy,all,pairedRepresentative})=>({strategy,all,pairedRepresentative})),null,2));
