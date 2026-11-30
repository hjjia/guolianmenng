/** Qualify new forest/ocean content without changing any published V10/V9 candidates. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const compiled='../temp/gameplay-tests/';
const {constructCompanionLevel,COMPANION_FEATURES,COMPANION_MAX_STEPS,COMPANION_MARGINS}=require(compiled+'gameplay/levels/CompanionCandidates.js');
const {generateGardenLevel}=require(compiled+'gameplay/levels/InfiniteGardenLevels.js');
const {LevelSession,validateSnapshot}=require(compiled+'gameplay/LevelSession.js');
const {planForestConnection,forestCandidates}=require('./lib/forest-planning-player.cjs');
const {mechanicConnection}=require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const {areAdjacent}=require(compiled+'gameplay/systems/BoardTopology.js');
const hash=o=>crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
function play(c,policy){
 const l=constructCompanionLevel(generateGardenLevel(`chapter.${c.world}.intro`,200),c),g=new LevelSession(l.board,c.seed),actions=[];
 while(g.snapshot().status==='ready'){
  if(g.canFinishExploration()){g.finishExploration();actions.push(null);break;}
  const b=g.snapshot(),move=c.world==='pet'?(policy===0?planForestConnection(b,l.board,{candidates:4,samples:2}).path:forestCandidates(b,1)[0]):mechanicConnection(b,areAdjacent,policy===0?'mechanic':'longest');
  if(!move||!g.submit(move).accepted)throw Error('Invalid candidate action: '+c.id);actions.push(move);
  if(!validateSnapshot(g.snapshot(),l.board))throw Error('Invalid candidate snapshot: '+c.id);
 }
 return{won:g.snapshot().status==='won',turns:g.snapshot().turn,actions};
}
function qualify(job){
 const accepted=[],rejected=[];
 for(let attempt=0;attempt<60&&accepted.length<job.count;attempt++){
  const {world,features,difficulty,colors,familyIndex}=job;
  const seed=(20261122^Math.imul(familyIndex+1,104729)^Math.imul(attempt+1,0x9e3779b1)^Math.imul(colors,7919)^{normal:1,hard:2,trial:3}[difficulty]^(world==='pet'?0xf120:0x0ce10))>>>0;
  const route=world==='pet'?(difficulty==='normal'?['short','bend'][attempt%2]:difficulty==='hard'?['bend','long'][attempt%2]:'long')
   :features.includes('bubble')?'long':features.includes('coral')?(difficulty==='normal'||attempt%2===0?'bend':'dual'):['short','bend','long','dual'][attempt%4];
  const pressure=features.length<2?0:attempt%3;
  const c={id:`${world}-20261122-${features.join('-')||'route'}-${difficulty}-${colors}-${attempt}`,world,features,difficulty,colors,route,symmetry:attempt%4,pressure,seed,steps:36,
   ...(world==='pet'&&!features.includes('gates')&&features.length>=2&&attempt%3===2?{rescues:2}:{})};
  const outcomes=[play(c,0),play(c,1)],wins=outcomes.filter(o=>o.won).sort((a,b)=>a.turns-b.turns),best=wins[0];
  const min=difficulty==='hard'?7:difficulty==='trial'?9:features.length===0||colors===5?3:5;
  if(!best||best.turns<min||best.turns+COMPANION_MARGINS[difficulty]>COMPANION_MAX_STEPS){rejected.push({id:c.id,turns:best?.turns,reason:!best?'no-reference':best.turns<min?'too-short':'too-long'});continue;}
  c.steps=best.turns+COMPANION_MARGINS[difficulty];
  const level=constructCompanionLevel(generateGardenLevel(`chapter.${world}.intro`,200),c),g=new LevelSession(level.board,c.seed);
  let supported=true;for(const action of best.actions){if(!(action?g.submit(action):g.finishExploration()).accepted){supported=false;break;}if(!validateSnapshot(g.snapshot(),level.board))throw Error('Invalid shipping snapshot: '+c.id);}
  if(!supported||g.snapshot().status!=='won'){rejected.push({id:c.id,reason:'budget-replay'});continue;}
  accepted.push({candidate:c,reference:best,policies:outcomes.map(({actions,...o})=>o),definitionSha256:hash({...level.board,id:'canonical'})});
 }
 return{...job,accepted,rejected};
}
if(!isMainThread)parentPort.postMessage(qualify(workerData));
else (async()=>{
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
 const rules=walk('assets/scripts/gameplay').filter(p=>p.endsWith('.ts')&&!p.endsWith('CandidateData.ts')).sort();
 const cacheKey=hash([__filename,...rules,path.resolve('tools/lib/forest-planning-player.cjs'),
  path.resolve('tests/gameplay/helpers/garden-mechanics-autoplay.cjs')].map(p=>fs.readFileSync(p,'utf8'))).slice(0,12);
 const folder=path.resolve('temp/companion-candidates-'+cacheKey);fs.mkdirSync(folder,{recursive:true});
 const jobs=[];for(const world of ['pet','ocean']){
  const names=COMPANION_FEATURES[world],families=[];
  for(let mask=0;mask<32;mask++){const features=names.filter((_,i)=>mask&(1<<i));if(features.length>3||features.includes('bubble')&&features.includes('coral'))continue;families.push(features);}
  families.forEach((features,familyIndex)=>{
   if(features.length<=1)jobs.push({world,features,familyIndex,difficulty:'normal',colors:5,count:features.length?3:4});
   for(const difficulty of ['normal','hard','trial'])for(const colors of difficulty==='normal'?[6]:[6,7])
    jobs.push({world,features,familyIndex,difficulty,colors,count:difficulty==='normal'?3:2});
  });
 }
 const rows=[],started=Date.now();let cursor=0;
 async function run(){while(cursor<jobs.length){const job=jobs[cursor++],file=path.join(folder,`${job.world}-${job.familyIndex}-${job.difficulty}-${job.colors}.json`);let row;
  if(fs.existsSync(file))row=JSON.parse(fs.readFileSync(file));else{row=await new Promise((resolve,reject)=>{const w=new Worker(__filename,{workerData:job});w.on('message',resolve);w.on('error',reject);w.on('exit',c=>{if(c)reject(Error('Qualification worker failed'));});});fs.writeFileSync(file,JSON.stringify(row));}
  rows.push(row);if(rows.length%10===0||rows.length===jobs.length)console.log(JSON.stringify({complete:rows.length,total:jobs.length,accepted:rows.reduce((n,r)=>n+r.accepted.length,0),seconds:Math.round((Date.now()-started)/1000)}));
 }}
 await Promise.all([run(),run(),run(),run()]);
 rows.sort((a,b)=>a.world.localeCompare(b.world)||a.familyIndex-b.familyIndex||a.difficulty.localeCompare(b.difficulty)||a.colors-b.colors);
 const accepted=rows.flatMap(r=>r.accepted),candidates=accepted.map(r=>r.candidate);
 for(const world of ['pet','ocean'])for(const feature of ['',...COMPANION_FEATURES[world]])if(!candidates.some(c=>c.world===world&&c.difficulty==='normal'&&c.colors===5&&c.features.join('-')===feature))throw Error('Missing introduction coverage: '+world+'/'+feature);
 const dataPath='assets/scripts/gameplay/levels/CompanionCandidateData.ts',reportPath='docs/game-renewal/inventory/companion-candidates-2026-11-22.json';
 let published;try{published=JSON.parse(execFileSync('git',['show','HEAD:'+reportPath],{encoding:'utf8',stdio:['ignore','pipe','ignore']}));}catch(error){if(error.status!==128)throw error;}
 if(published)for(const previous of published.candidates){const next=accepted.find(r=>r.candidate.id===previous.candidate.id);
  if(!next||JSON.stringify(next.candidate)!==JSON.stringify(previous.candidate)||next.definitionSha256!==previous.definitionSha256)throw Error('Published candidate changed: '+previous.candidate.id);}
 fs.writeFileSync(dataPath,"import type { CompanionCandidate } from './CompanionCandidates';\n/** Offline qualified; do not mutate published IDs or canonical inputs. */\nexport const COMPANION_CANDIDATES: readonly CompanionCandidate[] = [\n"+candidates.map(c=>'    '+JSON.stringify(c)).join(',\n')+'\n];\n');
 fs.writeFileSync(reportPath,JSON.stringify({version:1,humanRates:false,futureRandomRead:false,hintUsed:false,maxSteps:24,margins:COMPANION_MARGINS,candidates:accepted})+'\n');
 console.log(JSON.stringify({status:'qualified',candidates:candidates.length,missing:rows.filter(r=>!r.accepted.length).map(r=>({world:r.world,family:r.features.join('-'),difficulty:r.difficulty,colors:r.colors}))}));
})().catch(e=>{console.error(e);process.exitCode=1;});
