const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto');
const root = '../../temp/gameplay-tests/';
const { LevelSession, validateSnapshot } = require(root + 'gameplay/LevelSession.js');
const { constructCompanionLevel, companionCandidate } = require(root + 'gameplay/levels/CompanionCandidates.js');
const { generateGardenLevel } = require(root + 'gameplay/levels/InfiniteGardenLevels.js');
const { companionLevel } = require(root + 'gameplay/levels/CompanionCampaign.js');
const { LOCAL_CAMPAIGN, localLevel } = require(root + 'gameplay/levels/LocalLevelCatalog.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require(root + 'gameplay/application/LocalPlaySession.js');
const { forestPlacements } = require(root + 'gameplay/mechanics/forest/ForestDevices.js');
const { battleLessonKey, shouldExplainBattle } = require(root + 'gameplay/application/BattleLessons.js');
const source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true };
const id = 'pet.intro.001';
function disk() { const data = new Map(); return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}; }

function legacyRun(cleared = false) {
    const storage = disk(), p = new LocalPlaySession(storage,source).snapshot(); p.character.experience=1000000;
    source.prepare(p,localLevel(id,p));
    const row = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rock-candidates-2026-11-24.json')).candidates
        .find(row=>row.candidate.colors===5 && !row.candidate.features.length && row.reference.actions.length>2);
    const ref=p.otherGardens.recipes[id]; ref.version=13; ref.companion.candidate=row.candidate.id;
    if(cleared)p.levels[id]={clears:1,bestScore:3000,bestStars:2};
    const old=companionLevel(generateGardenLevel('chapter.pet.intro',1),ref);
    const oldSource={...source,prepare:undefined,migrateProfile:undefined,resolve:(key,profile)=>key===id?old:localLevel(key,profile)};
    storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const app=new LocalPlaySession(storage,oldSource);
    app.start(id); assert(app.submit(row.reference.actions[0]).accepted);
    assert.equal(app.snapshot().activeRun.board.status,'ready');
    return {storage,old,before:app.snapshot(),bytes:storage.getItem(LOCAL_PLAY_SAVE_KEY)};
}

test('production forest selects V14 and explains independent vines even when the old basics were acknowledged',()=>{
    const app=new LocalPlaySession(disk(),source);app.start(id);const p=app.snapshot(),level=app.level(id);
    assert.equal(p.otherGardens.recipes[id].version,14);
    assert(companionCandidate(p.otherGardens.recipes[id].companion.candidate).forestRescue);
    assert(p.activeRun.board.mechanic.animals.every(a=>a.enclosure.length && a.vines===1));
    assert(Object.values(p.activeRun.board.mechanic.vines).every(hp=>hp===1));
    assert.equal(battleLessonKey(level,p),'pet.rescue-vines');
    assert(shouldExplainBattle(level,p,['pet.basics']));assert(!shouldExplainBattle(level,p,['pet.rescue-vines']));
});

for(const cleared of [false,true])test(`V13 ${cleared?'replay':'first attempt'} resumes with its exact cells/RNG/identity and independent vines, then restarts on V14`,()=>{
    const {storage,before,bytes}=legacyRun(cleared),app=new LocalPlaySession(storage,source),p=app.snapshot(),a=p.activeRun,b=before.activeRun;
    assert.deepEqual(a.context,b.context);assert.deepEqual(a.board.cells,b.board.cells);
    for(const key of ['turn','score','randomState','nextPieceId','bridge'])assert.deepEqual(a.board[key],b.board[key]);
    assert.deepEqual(p.inventory,before.inventory);assert.equal(p.otherGardens.recipes[id].version,13);
    assert.equal(a.board.steps,b.board.steps+a.board.mechanic.animals.length*2);
    assert(Object.values(a.board.mechanic.vines).every(hp=>hp===1));
    assert(validateSnapshot(a.board,app.level(id).board));assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
    const path=app.hint();assert(path);assert(app.submit(path).accepted);
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY+'.before-forest-rescue-v14'),bytes);
    assert.deepEqual(new LocalPlaySession(storage,source).snapshot(),app.snapshot());
    app.start(id);assert.equal(app.snapshot().otherGardens.recipes[id].version,14);
    assert(app.snapshot().activeRun.board.mechanic.animals.every(a=>a.enclosure?.length));
});

test('a rejected migration save retains the original archive and restores in-memory vines and moves',()=>{
    const {storage,bytes}=legacyRun(),app=new LocalPlaySession(storage,source),before=app.snapshot(),write=storage.setItem;
    storage.setItem=(key,value)=>{if(key===LOCAL_PLAY_SAVE_KEY)throw Error('quota');write(key,value);};
    assert.throws(()=>app.submit(app.hint()),/quota/);assert.deepEqual(app.snapshot(),before);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
});

test('every V14 production candidate preserves device cells and wins within its qualified budget with and without palette remapping',()=>{
    const rows=JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rescue-candidates-2026-11-25.json')).candidates;
    assert.equal(rows.length,281);const shapes=new Set(),features=new Set();
    for(const row of rows){const c=row.candidate;assert.deepEqual(companionCandidate(c.id),c);assert(c.forestRescue);
        shapes.add(c.forestShape);c.features.forEach(f=>features.add(f));
        for(const colorSeed of [undefined,314159]){
            const d=constructCompanionLevel(generateGardenLevel('chapter.pet.intro',200),c,undefined,colorSeed).board,m=d.mechanic,v=m.devices;
            const protectedCells=new Set([...d.inactiveCells,...d.bridgeCells,...forestPlacements(m).map(p=>p.cell),
                ...(v?.mushroom?[v.mushroom.landing]:[]),...(v?.gates?[v.gates.button]:[]),
                ...(v?.log?[...v.log.supports,...v.log.bridge,...v.log.vacatedCells]:[])]);
            for(const animal of m.animals){assert.equal(animal.vines,1);assert(animal.enclosure.length);
                for(const cell of animal.enclosure){assert(!protectedCells.has(cell));assert(d.obstacles.some(o=>o.cell===cell));}}
            if(colorSeed===undefined)assert.equal(crypto.createHash('sha256').update(JSON.stringify({...d,id:'canonical'})).digest('hex'),row.definitionSha256);
            const game=new LevelSession(d,c.seed);
            for(const action of row.reference.actions){assert((action?game.submit(action):game.finishExploration()).accepted,c.id);assert(validateSnapshot(game.snapshot(),d),c.id);}
            assert.equal(game.snapshot().status,'won',c.id);assert(game.snapshot().turn<=c.steps && c.steps<=24);
            assert(Object.values(game.snapshot().mechanic.vines).every(hp=>hp===0));
        }
    }
    assert.equal(shapes.size,6);assert.equal(features.size,5);
});
