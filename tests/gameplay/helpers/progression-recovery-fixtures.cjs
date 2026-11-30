const root='../../../temp/gameplay-tests/gameplay/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require(root+'levels/LocalLevelCatalog.js');
const {LevelSession}=require(root+'LevelSession.js');
const {initialFruitVariety}=require(root+'levels/fruit/FruitVariety.js');
const {fruitConnection}=require('../../../tools/lib/fruit-autoplay-v9.cjs');
function seed(legacy=false){
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const source=legacy?{...LOCAL_CAMPAIGN,migrateProfile:undefined,prepare(){}}:LOCAL_CAMPAIGN;
 let app=new LocalPlaySession(storage,source),p=app.snapshot();
 for(let n=1;n<=70;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};
 p.character.experience=6270;p.wallet.coins=14800;p.inventory={hint:2,hammer:0,shuffle:5};
 p.fruitCampaign={version:1,learned:127,recipes:{}};
 if(legacy){
  p.fruitCampaign.lastLesson='dual';p.fruitCampaign.lessonAt=120;
  p.fruitCampaign.variety={...initialFruitVariety(),unlocked:9,lastChangedAt:120,nextAt:145};
  p.fruitCampaign.recipes['fruit.intro.071']={version:1,ordinal:121,learned:0};
  for(let n=1;n<=50;n++)p.levels['fruit.advanced.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};
 }
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(storage,source);app.start('fruit.intro.071');
 return{app,storage};
}
function legacyVictory71(){
 const{app,storage}=seed(true);
 for(let turn=0;turn<60&&app.snapshot().activeRun.board.status==='ready';turn++)
  app.submit(fruitConnection(app.snapshot().activeRun.board,'goals',{expansions:500})||app.hint());
 if(app.snapshot().activeRun.board.status!=='won')throw Error('Legacy 71 victory fixture must complete through real moves');
 app.acknowledgeDiscoveries(app.snapshot().discoveries?.pending||[]);
 return JSON.parse(storage.getItem(LOCAL_PLAY_SAVE_KEY));
}
function deadBoard71(){
 const{app,storage}=seed(),p=app.snapshot(),run=p.activeRun,b=run.board,definition=app.runLevel(run).board;
 if(b.kinds.length<4)throw Error('Deadlock fixture needs at least four kinds');
 b.turn=definition.steps;b.steps=0;b.status='lost';b.score=b.turn*300;run.boardRevision=b.turn;run.validConnections=b.turn;
 for(const cell of b.cells)if(cell.piece){cell.piece.kind=b.kinds[(cell.row+2*cell.col)%b.kinds.length];delete cell.piece.effect;}
 const checked=new LevelSession(definition,run.context.seed,b);if(checked.hint()!==null)throw Error('Fixture must have no legal path');
 p.stamina.lives=4;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 new LocalPlaySession(storage,LOCAL_CAMPAIGN);return p;
}
module.exports={legacyVictory71,deadBoard71};
