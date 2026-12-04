const assert=require('node:assert/strict');
const {DevelopmentAccount}=require('../../temp/gameplay-tests/gameplay/platform/gameapi/browser-preview.js');
const {CloudPlayTransactions}=require('../../temp/gameplay-tests/gameplay/application/CloudPlayTransactions.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {planFruitConnection}=require('../../tools/lib/fruit-planning-player.cjs');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const api=process.env.LOCAL_API_URL||'http://127.0.0.1:8098';
const values=new Map(),disk={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
(async()=>{
 const legacy=new LocalPlaySession(disk,LOCAL_CAMPAIGN);legacy.claimSignIn();legacy.start('fruit.intro.001');legacy.submit(legacy.hint());
 const board=JSON.stringify(legacy.snapshot().activeRun.board);
 const account=await DevelopmentAccount.connect({enabled:true,environment:'development',baseUrl:api,gameCode:'guolianmeng',identity:'cloudtest'},disk);await account.signIn();
 let cloud=new CloudPlayTransactions(account.client,disk);await cloud.connect();let app=new LocalPlaySession(cloud.storage,LOCAL_CAMPAIGN);
 assert.equal(app.snapshot().wallet.coins,40);assert.equal(JSON.stringify(app.snapshot().activeRun.board),board);
 for(let i=0;i<80&&!app.settlement();i++){
  if(app.canFinishExploration())await app.transact(()=>app.finishExploration());else{const frame=app.snapshot().activeRun;const path=planFruitConnection(frame.board,app.level(frame.context.levelId).board)?.path||app.hint();assert.ok(path);await app.transact(()=>app.submit(path));}
 }
 console.log('settlement',app.settlement());assert.equal(app.settlement()?.outcome,'won');
 await cloud.flush();
 const before=app.snapshot();assert.ok(await app.transact(()=>app.purchaseOffer('hint.single',before.features.purchaseSequence,{version:2,coins:90})));
 const bought=app.snapshot();assert.equal(bought.wallet.coins,before.wallet.coins-90);assert.equal(bought.inventory.hint,before.inventory.hint+1);
 await cloud.flush();
 values.clear();const restoredAccount=await DevelopmentAccount.connect({enabled:true,environment:'development',baseUrl:api,gameCode:'guolianmeng',identity:'cloudtest'},disk);await restoredAccount.signIn();
 cloud=new CloudPlayTransactions(restoredAccount.client,disk);await cloud.connect();app=new LocalPlaySession(cloud.storage,LOCAL_CAMPAIGN);
 assert.equal(app.snapshot().wallet.coins,bought.wallet.coins);assert.equal(app.snapshot().inventory.hint,bought.inventory.hint);assert.equal(app.snapshot().levels['fruit.intro.001'].clears,1);assert.equal(app.snapshot().activeRun,null);
 // Crash before sending a command, followed by a deployment rejecting that old
 // rule fingerprint: preserve evidence and allow the next login to recover.
 const snapshotKey=[...values.keys()].find(key=>key.endsWith(':snapshot'));
 const prefix=snapshotKey.slice(0,-':snapshot'.length),state=JSON.parse(values.get(snapshotKey));
 const pending={request:{operation_id:'rejected_old_rules_operation',expected_version:state.version,write_generation:state.write_generation,rules_version:'0'.repeat(64),command:{name:'setEquipment',args:[{avatar:'girl'}]}},raw:values.get(LOCAL_PLAY_SAVE_KEY),previous:values.get(LOCAL_PLAY_SAVE_KEY),result:true};
 values.set(prefix+':pending',JSON.stringify(pending));
 // Emulate a genuine pre-upgrade installation, before the v2 journal existed.
 for(const key of [...values.keys()])if(key.startsWith('gameapi.outbox.v2:'))values.delete(key);
 cloud=new CloudPlayTransactions(restoredAccount.client,disk);
 await cloud.connect();
 assert.equal(values.get(prefix+':pending'),'');
 assert.ok([...values.keys()].some(key=>key.endsWith(':legacy-pending')));
 assert.equal(cloud.syncStatus().pending,0);
 await cloud.connect();assert.equal(app.snapshot().wallet.coins,bought.wallet.coins);
 console.log('真实 API 迁移、通关、购买及清除本地全部数据后的恢复通过。');
})().catch(error=>{console.error(error);process.exitCode=1;});
