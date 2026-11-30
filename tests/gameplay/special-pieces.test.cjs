const test=require('node:test'),assert=require('node:assert/strict');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {bridgeOpenCount}=require('../../temp/gameplay-tests/gameplay/model/BoardState.js');
const {getCell}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {specialLinkIndices}=require('../../temp/gameplay-tests/gameplay/systems/SpecialPieces.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_LEVELS}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const level=(extra={})=>({id:'special.test',rulesVersion:'local-v2',rows:5,cols:5,steps:20,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:999}],...extra});
const snake=n=>Array.from({length:n},(_,i)=>'r'+Math.floor(i/5)+'c'+(Math.floor(i/5)%2?4-i%5:i%5));
const storage=()=>({values:new Map(),fail:false,writes:0,getItem(key){return this.values.get(key)??null},setItem(key,value){if(this.fail)throw Error('quota');this.writes++;this.values.set(key,value)}});

test('original generation milestones are 6/10/14/18/22 and stack in one connection',()=>{
 assert.deepEqual(specialLinkIndices(5),[]);assert.deepEqual(specialLinkIndices(22),[5,9,13,17,21]);
 const game=new LevelSession(level(),71),move=game.submit(snake(22)),after=game.snapshot();
 assert.equal(move.generated.length,5);assert.ok(['horizontal','vertical'].includes(move.generated[0].effect));
 assert.deepEqual(move.generated.slice(1).map(item=>item.effect),['cross','burst','cross','burst']);
 assert.equal(move.score,17*50+1000+2000+3000+2000+3000);
 assert.equal(new Set(move.generated.map(item=>item.pieceId)).size,5);
 for(const award of move.generated){assert.equal(getCell(after,award.target).piece.id,award.pieceId);assert.equal(getCell(after,award.target).piece.effect,award.effect)}
 assert.equal(validateSnapshot(after,level()),true);
});

test('a six-link awards a line effect with original creation score and stable reload',()=>{
 const definition=level(),game=new LevelSession(definition,2),move=game.submit(snake(6));
 assert.equal(move.score,1250);assert.equal(move.generated.length,1);assert.equal(move.generated[0].source,snake(6)[5]);
 const restored=new LevelSession(definition,0,game.snapshot());
 assert.deepEqual(restored.snapshot(),game.snapshot());
 const next=game.hint();assert.deepEqual(restored.submit(next),game.submit(next));
});

test('cross/line/range chain reactions deduplicate pieces and charge only the direct connection',()=>{
 const definition=level(),saved=new LevelSession(definition,5).snapshot();
 getCell(saved,'r1c1').piece.effect='horizontal';getCell(saved,'r1c3').piece.effect='vertical';getCell(saved,'r3c3').piece.effect='cross';getCell(saved,'r3c1').piece.effect='burst';
 const game=new LevelSession(definition,0,saved),move=game.submit(['r1c0','r1c1','r1c2']),after=game.snapshot();
 assert.equal(move.triggered.length,4);assert.equal(new Set(move.cleared).size,move.cleared.length);
 assert.equal(after.objectives[0].remaining,999-move.cleared.length);assert.equal(after.bridge.energy,3);assert.equal(after.steps,19);
 assert.deepEqual(move.energySources,['r1c0','r1c1','r1c2']);
 assert.equal(move.pieceScores.reduce((sum,item)=>sum+item.value,0),move.score);
 assert.equal(move.score,(move.cleared.length-4)*50+500+500+1000+1500);
 assert.equal(validateSnapshot(after,definition),true);
});

test('range effect follows the original Manhattan radius two and respects inactive cells',()=>{
 const definition=level({inactiveCells:['r2c3']}),saved=new LevelSession(definition,9).snapshot();getCell(saved,'r2c2').piece.effect='burst';
 const game=new LevelSession(definition,0,saved),move=game.hammer('r2c2'),after=game.snapshot();
 assert.equal(move.cleared.length,12);assert.ok(!move.cleared.includes('r2c3'));assert.ok(!move.cleared.includes('r0c0'));
 assert.equal(after.steps,20);assert.equal(after.bridge.energy,0);assert.equal(move.generated.length,0);assert.equal(move.triggered[0].effect,'burst');
 assert.deepEqual(move.energySources,[]);
});

test('progressive bridge opens the configured path prefix, persists partial growth, and finishes once',()=>{
 const definition=level({rows:5,cols:5,inactiveCells:['r0c3','r1c3','r2c3','r3c3','r4c3'],bridgeCells:['r1c3','r2c3','r3c3'],bridgeThreshold:8});
 const game=new LevelSession(definition,1);
 assert.deepEqual(game.submit(['r0c0','r0c1','r0c2']).activated,['r1c3']);
 assert.equal(bridgeOpenCount(game.snapshot().bridge),1);assert.equal(game.snapshot().bridge.activated,false);
 const restored=new LevelSession(definition,0,game.snapshot());
 const second=['r1c0','r1c1','r1c2'];assert.deepEqual(restored.submit(second),game.submit(second));
 assert.equal(bridgeOpenCount(game.snapshot().bridge),2);
 assert.deepEqual(game.submit(['r2c0','r2c1','r2c2']).activated,['r3c3']);
 assert.equal(game.snapshot().bridge.activated,true);assert.deepEqual(game.submit(game.hint()).activated,[]);
 assert.equal(validateSnapshot(game.snapshot(),definition),true);
});

test('invalid special types and forged partial bridge topology are rejected',()=>{
 const definition=level({inactiveCells:['r1c3','r2c3'],bridgeCells:['r1c3','r2c3'],bridgeThreshold:8});
 const board=new LevelSession(definition,1).snapshot();getCell(board,'r0c0').piece.effect='unknown';assert.equal(validateSnapshot(board,definition),false);
 delete getCell(board,'r0c0').piece.effect;getCell(board,'r1c3').active=true;assert.equal(validateSnapshot(board,definition),false);
});

test('upgrading an unfinished old run preserves economy, moves, score, goals and completed records',()=>{
 const oldBoard=level({rulesVersion:undefined,inactiveCells:['r1c3','r2c3','r3c3'],bridgeCells:['r1c3','r2c3','r3c3'],bridgeThreshold:8});
 const content={id:oldBoard.id,worldId:'world.fruit',chapterId:'chapter.test',defaultThemeId:'fruit',seed:5,board:oldBoard,rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[600,1000]};
 const store=storage(),old=new LocalPlaySession(store,[content]);old.start(content.id);old.submit(['r0c0','r0c1','r0c2']);const before=old.snapshot();
 const modern={...content,board:{...oldBoard,rulesVersion:'local-v2'}};
 const current=new LocalPlaySession(store,[modern]),after=current.snapshot();
 for(const field of ['wallet','inventory','levels','character','nextRunSequence'])assert.deepEqual(after[field],before[field]);
 for(const field of ['steps','turn','score','objectives'])assert.deepEqual(after.activeRun.board[field],before.activeRun.board[field]);
 assert.equal(after.activeRun.context.rulesVersion,'local-v2');assert.equal(bridgeOpenCount(after.activeRun.board.bridge),1);
 const writes=store.writes;assert.deepEqual(new LocalPlaySession(store,[modern]).snapshot(),after);assert.equal(store.writes,writes);
});

test('a failed active-run upgrade never overwrites the recoverable archive',()=>{
 const board=level({rulesVersion:undefined});const content={id:board.id,worldId:'world.fruit',chapterId:'chapter.test',defaultThemeId:'fruit',seed:1,board,rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[600,1000]};
 const store=storage();new LocalPlaySession(store,[content]).start(content.id);const raw=store.getItem(LOCAL_PLAY_SAVE_KEY);store.fail=true;
 assert.throws(()=>new LocalPlaySession(store,[{...content,board:{...board,rulesVersion:'local-v2'}}]),/quota/);assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY),raw);
});

test('all 54 garden stages keep valid identities and snapshots through mixed special clears and progressive growth',()=>{
 for(const entry of LOCAL_LEVELS)for(let seed=0;seed<20;seed++){
  const game=new LevelSession(entry.board,seed);
  while(game.snapshot().status==='ready'){
   const path=game.hint();assert.ok(path);game.submit(path);const board=game.snapshot();assert.equal(validateSnapshot(board,entry.board),true);
   const pieces=board.cells.filter(cell=>cell.active).map(cell=>cell.piece);assert.equal(new Set(pieces.map(piece=>piece.id)).size,pieces.length);
  }
 }
});

test('a settled legacy run stays unchanged under the new rules and the next attempt uses v2',()=>{
 const board=level({rulesVersion:undefined,objectives:[{kind:'red',count:3}]});
 const content={id:board.id,worldId:'world.fruit',chapterId:'chapter.test',defaultThemeId:'fruit',seed:1,board,rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[600,1000]};
 const store=storage(),old=new LocalPlaySession(store,[content]);old.start(content.id);old.submit(['r0c0','r0c1','r0c2']);
 const before=old.snapshot(),writes=store.writes,current=new LocalPlaySession(store,[{...content,board:{...board,rulesVersion:'local-v2'}}]);
 assert.deepEqual(current.snapshot(),before);assert.deepEqual(current.settlement(),before.activeRun.settlement);assert.equal(store.writes,writes);
 current.start(content.id);assert.equal(current.snapshot().activeRun.context.rulesVersion,'local-v2');assert.equal(current.snapshot().wallet.coins,100);
});
