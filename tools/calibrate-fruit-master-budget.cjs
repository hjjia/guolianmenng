const fs=require('node:fs');
const {evaluateCase}=require('./lib/fruit-evaluation-case.cjs');
const {evaluationIdentity}=require('./lib/fruit-evaluation-report.cjs');
const {FRUIT_V10_DIFFICULTY_MOVES}=require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaignV10.js');
const values=FRUIT_V10_DIFFICULTY_MOVES.hard['crate-bridge'],original=values[2],rows=[];
try {
    for(const budget of [10,11,12,13]) {
        values[2]=budget;
        const row=evaluateCase({tier:'master',difficulty:'hard',family:'crate-bridge',strategy:'planning',seeds:32,offset:1024});
        rows.push({budget,...row});console.log(JSON.stringify({budget,wins:row.wins,runs:row.runs}));
    }
} finally {values[2]=original}
const chosen=[...rows].sort((a,b)=>Math.abs(a.wins/a.runs-.45)-Math.abs(b.wins/b.runs-.45)||a.budget-b.budget)[0].budget;
fs.writeFileSync('temp/gameplay-checks/fruit-current/master-budget-screen.json',JSON.stringify({humanRates:false,
    sourceIdentity:evaluationIdentity(),seedCount:32,offset:1024,target:.45,originalBudget:original,chosen,
    method:'Actual deadline, process-local budget override; source files and other simulations are unchanged',cases:rows},null,2)+'\n');
console.log(JSON.stringify({chosen}));
