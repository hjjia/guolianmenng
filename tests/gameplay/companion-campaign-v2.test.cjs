const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,localLevel}=require(root+'gameplay/levels/LocalLevelCatalog.js');
const {generateGardenLevel}=require(root+'gameplay/levels/InfiniteGardenLevels.js');
const {completeOtherGardenLesson,validOtherGardens}=require(root+'gameplay/levels/OtherGardenCampaign.js');
const {COMPANION_FEATURES,constructCompanionLevel,companionFeatureMask,companionCandidate}=require(root+'gameplay/levels/CompanionCandidates.js');
const {COMPANION_CANDIDATES}=require(root+'gameplay/levels/CompanionCandidateData.js');
const {COMPANION_LESSON_AT,validCompanionRecipe,companionCourse}=require(root+'gameplay/levels/CompanionCampaign.js');
const {LevelSession,validateSnapshot}=require(root+'gameplay/LevelSession.js');
const {PET_APPEARANCES}=require(root+'themes/PetAppearances.js'),{OCEAN_APPEARANCES}=require(root+'themes/OceanAppearances.js');
const id=(w,n)=>`${w}.intro.${String(n).padStart(3,'0')}`;
function disk(){const data=new Map();return{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}
const source={...LOCAL_CAMPAIGN,stamina:false,gardenAccess:()=>true};
test('all new companion candidates have reproducible natural wins with 5-7 colors and at most 24 moves',()=>{
 const rows=JSON.parse(fs.readFileSync('docs/game-renewal/inventory/companion-candidates-2026-11-22.json')).candidates;
 assert.equal(rows.length,COMPANION_CANDIDATES.length);assert.ok(rows.length>200);
 for(const row of rows){const c=row.candidate;assert.ok(c.steps<=24);assert.ok([5,6,7].includes(c.colors));assert.notEqual(c.difficulty,'rest');
  for(const seed of [undefined,271828]){const l=constructCompanionLevel(generateGardenLevel(`chapter.${c.world}.intro`,200),c,undefined,seed),g=new LevelSession(l.board,c.seed);
   if(seed===undefined)assert.equal(crypto.createHash('sha256').update(JSON.stringify({...l.board,id:'canonical'})).digest('hex'),row.definitionSha256);
   for(const a of row.reference.actions){assert.ok((a?g.submit(a):g.finishExploration()).accepted,c.id);assert.ok(validateSnapshot(g.snapshot(),l.board));}
   assert.equal(g.snapshot().status,'won',c.id);
  }
 }
});
for(const world of ['pet','ocean'])test(`${world}: 500 assumed sequential clears spread five rules, protect prerequisites, rotate appearances and keep normal/hard/trial pacing`,()=>{
 const p=new LocalPlaySession(disk(),source).snapshot();p.character.experience=1000000;const lessons=[],practices=[],colors=new Set(),palettes=new Set();let previousHigh=false;
 for(let n=1;n<=500;n++){
  const key=id(world,n);source.prepare(p,localLevel(key,p));const level=localLevel(key,p),ref=p.otherGardens.recipes[key],r=ref.companion,c=companionCandidate(r.candidate);
  assert.ok(validOtherGardens(p.otherGardens),key);assert.ok(validCompanionRecipe(ref,key));assert.ok(level.board.kinds.length>=5&&level.board.kinds.length<=7);assert.ok(level.board.steps<=24);
  assert.equal(companionFeatureMask(world,c.features)&(r.known|(r.lesson?1<<COMPANION_FEATURES[world].indexOf(r.lesson):0)),companionFeatureMask(world,c.features));
  if(r.lesson){lessons.push([n,r.lesson]);assert.equal(level.companion.difficulty,'normal');assert.equal(c.colors,5);}
  if(r.practice){practices.push(n);assert.equal(level.companion.difficulty,'normal');assert.equal(c.colors,5);}
  const high=level.companion.difficulty!=='normal';assert.ok(!previousHigh||!high,'high difficulty must have ordinary levels between it');previousHigh=high;
  assert.equal(Object.keys(level.piecePalette).length,c.colors===7?7:6);
  const catalog=world==='pet'?PET_APPEARANCES:OCEAN_APPEARANCES;for(const value of Object.values(level.piecePalette))assert.ok(catalog.some(a=>a.id===value));
  if(c.colors===7)assert.equal(new Set(Object.values(level.piecePalette)).size,7);
  colors.add(c.colors);palettes.add(JSON.stringify(ref.variety.state.palette));
  completeOtherGardenLesson(p,level);p.levels[key]={clears:1,bestStars:2,bestScore:3000};
 }
 assert.deepEqual(lessons,COMPANION_LESSON_AT.map((n,i)=>[n,COMPANION_FEATURES[world][i]]));
 assert.deepEqual(practices,COMPANION_LESSON_AT.flatMap(n=>[n+1,n+2]));assert.deepEqual([...colors].sort(),[5,6,7]);assert.ok(palettes.size>10);assert.equal(companionCourse(p,world).known,31);
});
test('new companion retries and archive reloads preserve the same candidate, opening, palette and RNG',()=>{
 for(const world of ['pet','ocean']){const s=disk();let app=new LocalPlaySession(s,source);const p=app.snapshot();p.character.experience=1000000;s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(s,source);
  app.start(id(world,1));const first=app.snapshot();assert.ok(first.otherGardens.recipes[id(world,1)].companion);app.submit(app.hint());const played=app.snapshot();
  assert.deepEqual(new LocalPlaySession(s,source).snapshot(),played);app.start(id(world,1));const next=app.snapshot();assert.deepEqual(next.activeRun.board,first.activeRun.board);assert.deepEqual(next.initialBoard,first.initialBoard);
  assert.deepEqual(next.otherGardens.recipes[id(world,1)],first.otherGardens.recipes[id(world,1)]);
 }
});
test('new-rule knowledge, rewards and practice commit atomically only after a real victory',()=>{
 const rows=[...JSON.parse(fs.readFileSync('docs/game-renewal/inventory/companion-candidates-2026-11-22.json')).candidates,...JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rescue-candidates-2026-11-25.json')).candidates];
 for(const world of ['pet','ocean']){const s=disk(),write=s.setItem;let fail=false;s.setItem=(k,v)=>{if(fail)throw Error('quota');write(k,v);};
  let app=new LocalPlaySession(s,source),p=app.snapshot();p.character.experience=1000000;
  for(let n=1;n<9;n++)p.levels[id(world,n)]={clears:1,bestStars:2,bestScore:3000};
  p.otherGardens={version:1,recipes:{},companionCourses:{[world]:{version:1,known:0}}};s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
  app=new LocalPlaySession(s,source);app.start(id(world,9));const opening=app.snapshot(),ref=opening.otherGardens.recipes[id(world,9)],actions=rows.find(r=>r.candidate.id===ref.companion.candidate).reference.actions;
  assert.equal(companionCourse(opening,world).known,0);
  for(const a of actions.slice(0,-1))assert.equal(app.submit(a).accepted,true);
  const before=app.snapshot(),bytes=s.getItem(LOCAL_PLAY_SAVE_KEY);fail=true;assert.throws(()=>app.submit(actions.at(-1)),/quota/);
  assert.deepEqual(app.snapshot(),before);assert.equal(s.getItem(LOCAL_PLAY_SAVE_KEY),bytes);fail=false;assert.equal(app.submit(actions.at(-1)).accepted,true);
  const won=app.snapshot();assert.equal(won.activeRun.board.status,'won');assert.equal(companionCourse(won,world).known,1);assert.equal(companionCourse(won,world).lessonAt,9);
  assert.deepEqual(new LocalPlaySession(s,source).snapshot(),won);app.start(id(world,10));const next=app.level(id(world,10));
  assert.equal(next.companion.recipe.practice,COMPANION_FEATURES[world][0]);assert.equal(next.companion.difficulty,'normal');assert.equal(next.board.kinds.length,5);
 }
});
test('persisted published forest/ocean definitions stay immutable when the new course is installed',()=>{
 // The candidate table is exported separately; historical reconstruction is also checked by the full legacy suite.
 const candidates=require(root+'gameplay/levels/ChallengeCandidateData.js').CHALLENGE_CANDIDATES;
 for(const world of ['pet','ocean']){const c=candidates.find(c=>c.world===world),s=disk();let app=new LocalPlaySession(s,source),p=app.snapshot();p.character.experience=1000000;
  const plan={difficulty:c.difficulty,route:c.route,symmetry:c.symmetry,pressure:c.pressure,mechanics:c.family.split('-').filter(Boolean),...(c.rescues?{rescues:c.rescues}:{})};
  const ref={version:world==='pet'?10:9,ordinal:200,layout:0,candidate:c.id,colorSeed:31,...(world==='pet'?{forestPlan:plan,bridgeReady:true,featureReady:15}:{oceanPlan:plan})};
  p.otherGardens={version:1,recipes:{[id(world,1)]:ref},forestBridgeLearned:true,forestBridgePracticed:true,forestDevicesLearned:15};s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(s,source);
  const before=app.level(id(world,1));app.start(id(world,1));assert.deepEqual(app.snapshot().otherGardens.recipes[id(world,1)],ref);assert.deepEqual(app.level(id(world,1)).board,before.board);assert.equal(app.level(id(world,1)).companion,undefined);
 }
});
test('legacy catch-up practice ignores retired-garden clear ordinals',()=>{
 const p=new LocalPlaySession(disk(),source).snapshot();for(let n=1;n<=20;n++)p.levels[id('pet',n)]={clears:1,bestStars:2,bestScore:3000};
 p.otherGardens={version:1,forestBridgeLearned:true,forestBridgePracticed:true,recipes:{[id('pet',4)]:{version:8,ordinal:500,layout:0,lesson:'bridge'}}};
 p.otherGardens.recipes[id('pet',21)]={version:2,ordinal:501,layout:0};
 assert.equal(companionCourse(p,'pet').lessonAt,4);source.prepare(p,localLevel(id('pet',21),p));assert.equal(p.otherGardens.recipes[id('pet',21)].ordinal,21);assert.equal(p.otherGardens.recipes[id('pet',21)].companion.lesson,'mushroom');
 delete p.otherGardens.recipes[id('pet',21)];delete p.otherGardens.companionCourses;
 p.otherGardens.recipes[id('pet',20)]={version:8,ordinal:501,layout:0,lesson:'bridge-rescue'};
 assert.equal(companionCourse(p,'pet').lessonAt,20);source.prepare(p,localLevel(id('pet',21),p));assert.equal(p.otherGardens.recipes[id('pet',21)].companion.practice,'bridge');
});
test('invalid course masks, unknown candidates, unlearned combinations and foreign seven-color palettes are rejected',()=>{
 const p=new LocalPlaySession(disk(),source).snapshot();source.prepare(p,localLevel(id('pet',1),p));const ref=p.otherGardens.recipes[id('pet',1)];
 const copy=()=>JSON.parse(JSON.stringify(ref));let r=copy();r.companion.candidate='missing';assert.equal(validCompanionRecipe(r,id('pet',1)),false);
 r=copy();r.companion.known=32;assert.equal(validCompanionRecipe(r,id('pet',1)),false);
 const seven=COMPANION_CANDIDATES.find(c=>c.world==='pet'&&c.colors===7);r=copy();r.companion.candidate=seven.id;r.companion.known=31;assert.equal(validCompanionRecipe(r,id('pet',1)),false);
 const feature=COMPANION_CANDIDATES.find(c=>c.world==='pet'&&c.features.length);r=copy();r.companion.candidate=feature.id;assert.equal(validCompanionRecipe(r,id('pet',1)),false);
 r=copy();r.companion.lesson='';assert.equal(validCompanionRecipe(r,id('pet',1)),false);
 assert.equal(validOtherGardens({version:1,recipes:{'pet.advanced.001':ref}}),false);
});
