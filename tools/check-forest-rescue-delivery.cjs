#!/usr/bin/env node
/** Execute the shipped, officially protected production entry and rescue rules without touching player storage. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const output=process.env.WECHAT_DELIVERY_OUTPUT||'output/wechat-forest-production-rescue-2026-11-25',read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const protection=read('temp/wechat-official-protection-report.json'),directory=protection.output;
const code=fs.readFileSync(path.join(directory,protection.file),'utf8');assert.equal(sha(code),protection.afterSha256);
assert.equal(sha(fs.readFileSync(path.join('build/local-wechatgame-official-release/wechatgame',protection.file))),protection.beforeSha256);
const inputs=read(output+'/build-input.json');
const packingFile='temp/wechat-candidate-packing-report.json';
const packedFiles=fs.existsSync(packingFile)?read(packingFile).files:[];
for(const {file,sha256}of inputs.files){
    assert.equal(sha(fs.readFileSync(file)),sha256,'Source changed after the build was prepared: '+file);
    if(file.startsWith('assets/')){
        const packed=packedFiles.find(item=>item.file===file);
        if(packed)assert.equal(packed.beforeSha256,sha256,'Packed source differs: '+file);
        const isolated=fs.readFileSync(path.join('temp/gameplay-build-project',file));
        const prepared=inputs.preparedAssets?.find(item=>item.file===file);
        if(prepared){
            assert.ok(file.endsWith('.prefab'),'Only native editor previews can be stripped here');
            const expected=JSON.parse(fs.readFileSync(file),(key,value)=>['previewTemplates','previewIcons'].includes(key)?[]:value);
            assert.deepEqual(JSON.parse(isolated),expected,'Unexpected authored prefab change: '+file);
        }
        assert.equal(sha(isolated),prepared?.buildSha256||packed?.afterSha256||sha256,'Isolated source differs: '+file);
    }
}
const definitions=new Map(),cache=new Map(),subscribers=new Map(),anonymous=[],prefix='chunks:///_virtual/';
const context=vm.createContext({System:{register:(name,deps,declare)=>{
    if(typeof name==='string')definitions.set(name,{deps,declare});else anonymous.push(deps);
}}},
    {codeGeneration:{strings:false,wasm:false}});
vm.runInContext(fs.readFileSync(path.join(directory,'src/chunks/bundle.js'),'utf8'),context,{timeout:10000});
vm.runInContext(code,context,{timeout:10000});
const businessModules=definitions.size;
for(const declare of anonymous)declare(()=>{},{meta:{url:'chunks:///'}}).execute();
const cc={cclegacy:{_RF:{push(){},pop(){}}}};
function load(name){
    if(name==='cc')return cc;
    if(cache.has(name))return cache.get(name);
    const entry=definitions.get(name);assert(entry,'Missing shipped module: '+name);
    const values={};cache.set(name,values);
    const publish=(key,value)=>{
        const exports=typeof key==='string'?{[key]:value}:key;let changed=false;
        for(const [field,result]of Object.entries(exports))if(values[field]!==result){values[field]=result;changed=true;}
        if(changed)for(const setter of subscribers.get(name)||[])setter(values);
        return typeof key==='string'?value:key;
    };
    const module=entry.declare(publish,{meta:{url:name}});
    (module.setters||[]).forEach((setter,index)=>{
        const dep=entry.deps[index],resolved=dep.startsWith('.')?new URL(dep,name).href:dep;
        if(!subscribers.has(resolved))subscribers.set(resolved,new Set());subscribers.get(resolved).add(setter);
        setter(load(resolved));
    });
    module.execute();return values;
}
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=load(prefix+'LocalPlaySession.ts');
const {LOCAL_CAMPAIGN}=load(prefix+'LocalLevelCatalog.ts');
const {GARDEN_PLAYTEST}=load(prefix+'WorldCatalog.ts');assert(Object.values(GARDEN_PLAYTEST).every(value=>!value));
let packedCandidates=0;
for(const item of packedFiles){
    const name=/export const (\w+)/.exec(fs.readFileSync(item.file,'utf8'))[1];
    const values=load(prefix+path.basename(item.file))[name];
    assert.equal(sha(JSON.stringify(values)),item.dataSha256,'Shipped candidate inputs changed: '+item.file);
    packedCandidates+=values.length;
}
const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
const blank=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();blank.character.experience=1000000;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(blank));
const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);app.start('pet.intro.001');
const before=app.snapshot(),ref=before.otherGardens.recipes['pet.intro.001'];assert.equal(ref.version,14);
assert(Object.values(before.activeRun.board.mechanic.vines).every(hp=>hp===1));
const rows=read('docs/game-renewal/inventory/forest-rescue-candidates-2026-11-25.json').candidates;
const row=rows.find(row=>row.candidate.id===ref.companion.candidate);assert(row?.candidate.forestRescue);
for(const action of row.reference.actions)assert((action?app.submit(action):app.finishExploration()).accepted);
const won=app.snapshot();assert.equal(won.activeRun.board.status,'won');
assert(Object.values(won.activeRun.board.mechanic.vines).every(hp=>hp===0));
assert.equal(JSON.stringify(won.inventory),JSON.stringify(before.inventory));

const {LevelSession,validateSnapshot}=load(prefix+'LevelSession.ts');
const {constructCompanionLevel}=load(prefix+'CompanionCandidates.ts');
const {generateGardenLevel}=load(prefix+'InfiniteGardenLevels.ts');
const {reachableTrailCells,rescuePath}=load(prefix+'ForestTrailGraph.ts');
const candidate=rows.find(row=>row.candidate.colors===5&&!row.candidate.features.length).candidate;
const level=constructCompanionLevel(generateGardenLevel('chapter.pet.intro',200),candidate),board=new LevelSession(level.board,candidate.seed).snapshot();
const state=board.mechanic,fixtureCells=new Set([state.camp,...state.animals.map(a=>a.cell)]);
for(const cell of board.cells){delete cell.obstacle;delete cell.cover;if(cell.active&&!fixtureCells.has(cell.id)&&!cell.piece)cell.piece={id:board.nextPieceId++,kind:board.kinds[0]};}
assert(validateSnapshot(board,level.board));const animal=state.animals[0];
assert(reachableTrailCells(board,state).includes(animal.cell));assert.equal(rescuePath(board,animal.id),null);
const [r,c]=animal.cell.slice(1).split('c').map(Number),adjacent=board.cells.find(cell=>cell.piece&&Math.abs(cell.row-r)+Math.abs(cell.col-c)===1);assert(adjacent);
const game=new LevelSession(level.board,0,board);assert(game.hammer(adjacent.id).accepted);
assert.equal(game.snapshot().mechanic.vines[animal.id],0);assert.equal(game.snapshot().status,'won');

const report={passed:true,version:inputs.version,sourceHead:inputs.head,sourceInputs:inputs.files.length,businessModules,registeredModules:definitions.size,
    productionRecipeVersion:ref.version,productionCandidate:ref.companion.candidate,legalProductionVictory:true,packedCandidates,
    roadOpenWithIntactVinesCannotRescue:true,realAdjacentClearReleasesVines:true,inventoryPreserved:true,
    officialBusinessSha256:protection.afterSha256,debugFlags:GARDEN_PLAYTEST};
fs.writeFileSync(output+'/protected-production-verification.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
