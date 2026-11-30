const fs=require('node:fs');
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const {formalFruitRecipe}=require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const {localLevel}=require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {LevelSession}=require('../temp/gameplay-tests/gameplay/LevelSession.js');
const {FRUIT_PRESSURE}=require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const {fruitConnection}=require('./lib/fruit-autoplay-v9.cjs');
const {planFruitConnection}=require('./lib/fruit-planning-player.cjs');
const {evaluationIdentity,wilson}=require('./lib/fruit-evaluation-report.cjs');
if(!isMainThread)parentPort.on('message',({stage,strategy})=>{
    const definition=formalFruitRecipe(localLevel('fruit.intro.'+String(stage).padStart(3,'0')),
        {version:10,calibration:1,ordinal:stage,learned:0,plan:{family:'collect',difficulty:'normal',shape:stage%18,pressure:FRUIT_PRESSURE.normal}}).board;
    let wins=0;const attempts=[];
    for(let index=0;index<32;index++){
        const seed=(123456^Math.imul(index+1,0x9E3779B1))>>>0,game=new LevelSession(definition,seed);let moves=0;
        while(game.snapshot().status==='ready'){
            const board=game.snapshot(),path=strategy==='planning'?planFruitConnection(board,definition).path:fruitConnection(board,strategy);
            if(!game.submit(path||game.hint()).accepted)throw Error('Invalid opening move');moves++;
        }
        const won=game.snapshot().status==='won';wins+=Number(won);attempts.push({seed,won,moves});
    }
    parentPort.postMessage({stage,strategy,kinds:definition.kinds.length,steps:definition.steps,runs:32,wins,winInterval95:wilson(wins,32),attempts});
});else{
    const tasks=Array.from({length:8},(_,index)=>['goals','long','planning'].map(strategy=>({stage:index+1,strategy}))).flat();
    const jobs=Number(process.argv.find(arg=>arg.startsWith('--jobs='))?.slice(7)||6);
    if(!Number.isInteger(jobs)||jobs<1||jobs>8)throw Error('Invalid worker count');
    const rows=[],workers=[],identity=evaluationIdentity();let cursor=0;
    for(let index=0;index<jobs;index++){
        const worker=new Worker(__filename);workers.push(worker);
        worker.on('message',row=>{rows.push(row);if(rows.length===tasks.length){
            fs.writeFileSync('temp/gameplay-checks/fruit-current/opening.json',JSON.stringify({humanRates:false,identity,complete:true,cases:rows.sort((a,b)=>a.stage-b.stage||a.strategy.localeCompare(b.strategy))},null,2)+'\n');
            console.log(JSON.stringify(rows.map(({attempts,winInterval95,...row})=>row)));workers.forEach(worker=>worker.terminate());
        }else if(cursor<tasks.length)worker.postMessage(tasks[cursor++])});
        worker.on('error',error=>{console.error(error);workers.forEach(worker=>worker.terminate());process.exitCode=1});
        worker.postMessage(tasks[cursor++]);
    }
}
