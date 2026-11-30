const fs=require('node:fs'),crypto=require('node:crypto');
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const {evaluateCase}=require('./lib/fruit-evaluation-case.cjs');
const {evaluationIdentity}=require('./lib/fruit-evaluation-report.cjs');
if(!isMainThread)parentPort.on('message',job=>{try{parentPort.postMessage({row:evaluateCase(job)})}catch(error){parentPort.postMessage({error:error.stack})}});
else {
    const arg=(name,fallback)=>process.argv.find(value=>value.startsWith('--'+name+'='))?.slice(name.length+3)??fallback;
    const file=arg('file',''),jobs=Number(arg('jobs','6')),previousJobs=Number(arg('previous-jobs','3'));
    const report=JSON.parse(fs.readFileSync(file));
    if(report.complete){console.log('Already complete');return}
    if(report.scope!=='diagnostic'||report.strategy!=='mcts'||report.calibrate||JSON.stringify(report.identity)!==JSON.stringify(evaluationIdentity())
        ||!Number.isInteger(jobs)||jobs<1||jobs>8)throw Error('Only an unchanged interrupted MCTS diagnostic can be resumed');
    const key=row=>[row.tier,row.family,row.difficulty].join('/'),rows=new Map(report.cases.map(row=>[key(row),row]));
    const all=['intro','advanced','master'].flatMap(tier=>[['crate-plant','hard'],['ice-plant','trial'],['crate-bridge-plant','trial'],['ice-crate-plant','trial']]
        .map(([family,difficulty])=>({tier,family,difficulty,strategy:'mcts',seeds:report.seedCount,offset:report.offset,search:report.search})));
    const remaining=all.filter(job=>!rows.has(key(job))),workers=[],initial=rows.size,started=Date.now();let cursor=0,failed=false;
    if(!remaining.length)throw Error('All rows present but completion marker missing');
    const priorSeconds=report.seconds,priorPhases=report.executionPhases||[{workers:previousJobs,completedCases:initial,seconds:priorSeconds}];
    const persist=complete=>fs.writeFileSync(file,JSON.stringify({...report,complete,cases:all.map(job=>rows.get(key(job))).filter(Boolean),
        seconds:priorSeconds+(Date.now()-started)/1000,
        continuationSha256:crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'),
        executionPhases:[...priorPhases,{workers:jobs,completedCases:rows.size-initial,seconds:(Date.now()-started)/1000}]},null,2)+'\n');
    const stop=()=>workers.forEach(worker=>worker.terminate());persist(false);
    for(let index=0;index<Math.min(jobs,remaining.length);index++) {
        const worker=new Worker(__filename);workers.push(worker);
        worker.on('message',result=>{
            if(failed)return;
            if(result.error){failed=true;persist(false);stop();console.error(result.error);process.exitCode=1;return}
            rows.set(key(result.row),result.row);persist(rows.size===all.length);console.log(JSON.stringify({completed:rows.size,total:all.length}));
            if(rows.size===all.length)stop();else if(cursor<remaining.length)worker.postMessage(remaining[cursor++]);
        });
        worker.on('error',error=>{failed=true;persist(false);stop();console.error(error);process.exitCode=1});
        worker.postMessage(remaining[cursor++]);
    }
}
