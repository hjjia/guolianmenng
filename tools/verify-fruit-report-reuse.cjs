// Reuse a result only when every input board/seed, the rule engine and the policies are byte-identical.
// Keep original provenance; the retuned case is rerun on a fresh, separately recorded holdout pool.
const fs=require('node:fs'),path=require('node:path');
const {evaluationIdentity}=require('./lib/fruit-evaluation-report.cjs');
const {engineIdentity,caseIdentity}=require('./lib/fruit-case-identity.cjs');
const root='temp/gameplay-checks/fruit-current/',read=name=>JSON.parse(fs.readFileSync(root+name+'.json'));
const frozen=path.resolve(root+'before-retune/compiled'),current=path.resolve('temp/gameplay-tests');
const original=JSON.parse(fs.readFileSync(root+'before-retune/identity.json')),identity=evaluationIdentity();
const runtime=JSON.parse(fs.readFileSync(root+'before-retune/runtime.json'));
if(runtime.node!==process.version||runtime.platform!==process.platform||runtime.arch!==process.arch)throw Error('Runtime changed; rerun simulations');
const {FRUIT_V10_NORMAL_MOVES,FRUIT_V10_DIFFICULTY_MOVES,FRUIT_V10_ASSIST}=require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaignV10.js');
const engine=engineIdentity(current);
if(engine!==engineIdentity(frozen)||identity.evaluatorSha256!==original.evaluatorSha256||identity.harnessSha256!==original.harnessSha256)
    throw Error('Engine or evaluator changed; rerun all simulations');
const retuned=read('retuned-case');
if(!retuned.complete||JSON.stringify(retuned.identity)!==JSON.stringify(identity))throw Error('Retuned case validation incomplete');
const cache=new Map(),proofs=[];
function verify(row,source,count,offset) {
    if(JSON.stringify(source)===JSON.stringify(identity))return {...row,seedOffset:offset,sourceIdentity:source,verification:{kind:'fresh-simulation'}};
    if(JSON.stringify(source)!==JSON.stringify(original))throw Error('Unexpected source rules');
    const key=[row.tier,row.family,row.difficulty,count,offset].join('/');
    let definitions=cache.get(key);
    if(!definitions){
        definitions=caseIdentity(frozen,row,count,offset);
        if(definitions!==caseIdentity(current,row,count,offset))throw Error('Changed input requires rerun: '+key);
        cache.set(key,definitions);proofs.push({case:key,definitionsSha256:definitions});
    }
    return {...row,seedOffset:offset,sourceIdentity:source,
        verification:{kind:'identical-inputs-engine-and-policy',definitionsSha256:definitions,engineSha256:engine}};
}
const isRetuned=row=>row.tier==='master'&&row.family==='crate-bridge'&&row.difficulty==='hard';
const names=['validation-full-goals-4096','validation-full-long-4096','validation-representative-planning-4096',
    'search-planning','search-mcts-24','search-mcts-64','search-mcts-128','master-cases']
    .filter(name=>!process.argv.includes('--validation-only')||name.startsWith('validation-')||name==='master-cases');
const finalReports=new Map();
for(const name of names) {
    const report=read(name);if(!report.complete)throw Error('Incomplete report: '+name);
    if(report.totalCases!==undefined&&report.cases.length!==report.totalCases)throw Error('Missing cases: '+name);
    const cases=report.cases.map(row=>{
        if(row.runs!==report.seedCount||row.samples.length!==row.runs||row.wins!==row.samples.filter(sample=>sample.won).length
            ||row.samples.some((sample,index)=>sample.sequence!==report.offset+index
                ||sample.seed!==((123456^Math.imul(report.offset+index+1,0x9E3779B1))>>>0)))throw Error('Invalid sample ledger: '+name);
        if(isRetuned(row)) {
            const replacement=retuned.cases.find(candidate=>candidate.strategy===row.strategy);
            if(!replacement)throw Error('Missing retuned policy');
            return {...replacement,seedOffset:retuned.offset,sourceIdentity:identity,verification:{kind:'fresh-simulation'}};
        }
        return verify(row,report.identity,report.seedCount,report.offset);
    });
    const output={...report,identity,sourceIdentity:report.identity,sourceParameters:report.parameters,cases,
        parameters:{normalMoves:FRUIT_V10_NORMAL_MOVES,difficultyMoves:FRUIT_V10_DIFFICULTY_MOVES,assist:FRUIT_V10_ASSIST},
        verification:{engineSha256:engine,meaning:'Unchanged cases retain measured outcomes after exact input/engine/policy equality; changed case rerun on seeds 8192–8447.'}};
    fs.writeFileSync(root+'final-'+name+'.json',JSON.stringify(output,null,2)+'\n');finalReports.set(name,output);
}
const master=finalReports.get('master-cases');
master.cases=master.cases.map(({samples,moves,...row})=>({...row,baselines:['goals','long'].map(strategy=>{
    const baseline=finalReports.get('validation-full-'+strategy+'-4096').cases.find(candidate=>candidate.tier===row.tier&&candidate.family===row.family&&candidate.difficulty===row.difficulty);
    return {strategy,wins:baseline.wins,runs:baseline.runs,winInterval95:baseline.winInterval95,seedOffset:baseline.seedOffset};
})}));
fs.writeFileSync('docs/game-renewal/inventory/fruit-v10-master-cases.json',JSON.stringify(master,null,2)+'\n');
fs.writeFileSync('docs/game-renewal/inventory/fruit-v10-reuse-proof.json',JSON.stringify({identity,original,runtime,reports:names,engineSha256:engine,
    methodology:'SHA-256 over every seed and complete LevelDefinition, identical engine bytecode and evaluator source. Changed case excluded and independently rerun.',proofs},null,2)+'\n');
console.log(JSON.stringify({verifiedUnchangedCases:proofs.length,retunedSeeds:retuned.offset,count:retuned.seedCount}));
