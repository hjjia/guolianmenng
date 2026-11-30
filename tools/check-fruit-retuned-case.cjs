const fs=require('node:fs');
const {evaluateCase}=require('./lib/fruit-evaluation-case.cjs');
const {evaluationIdentity}=require('./lib/fruit-evaluation-report.cjs');
const identity=evaluationIdentity(),cases=[],started=Date.now();
const save=complete=>fs.writeFileSync('temp/gameplay-checks/fruit-current/retuned-case.json',JSON.stringify({complete,humanRates:false,
    identity,seedCount:256,offset:8192,cases,seconds:(Date.now()-started)/1000},null,2)+'\n');
save(false);
for(const strategy of ['goals','long','planning']) {
    const row=evaluateCase({tier:'master',family:'crate-bridge',difficulty:'hard',strategy,seeds:256,offset:8192});
    cases.push(row);save(false);console.log(JSON.stringify({strategy,wins:row.wins,runs:256,budget:row.averageBudget}));
}
save(true);
