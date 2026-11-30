const test=require('node:test'),assert=require('node:assert/strict');
const {AD_ENTRY_DIMENSIONS,AdSceneOffer}=require('../../temp/gameplay-tests/gameplay/application/AdSceneAnalytics.js');
const {RewardedAdService}=require('../../temp/gameplay-tests/gameplay/application/RewardedAds.js');
const {WechatRewardedAds}=require('../../temp/gameplay-tests/gameplay/platform/WechatRewardedAds.js');
const config=require('../../assets/bundles/gameplay-ui/configs/advertising.json').wechat;
function port(){let sequence=1,pending;return{claims:0,failSave:false,snapshot:()=>({adRewards:{pending}}),staminaStatus:()=>({enabled:true,lives:4,maximum:5,adRemaining:5}),canContinueWithAd:()=>true,prepareAdReward(placement){return pending={sequence:sequence++,placement,day:'2026-11-18'};},cancelAdReward(){pending=undefined;},redeemAdReward(){if(this.failSave)throw Error('quota');pending=undefined;this.claims++;return true;}};}
function sdk(){const reports=[],shows=[];let close;const video={loads:0,load(){this.loads++;return Promise.resolve();},show(scene){shows.push(scene);return Promise.resolve();},onClose:f=>close=f,offClose:f=>{if(close===f)close=null;},onError(){},offError(){}};let creates=0;return{reports,shows,video,close:r=>close?.(r),creates:()=>creates,api:{createRewardedVideoAd:()=>{creates++;return video;},reportUserBehaviorBranchAnalytics:e=>reports.push(e)}};}
const turn=()=>new Promise(r=>setImmediate(r));
test('configured backend branches match the two supplied scenarios while preserving the shared ad unit',()=>{
 assert.equal(config.rewardedBranches.continue,'BCBgAAoXHx5d1EEnnxKlR4');assert.equal(config.rewardedBranches.stamina,'BCBgAAoXHx5d1EEnnxKlR7');assert.equal(config.rewarded.stamina,config.rewarded.continue);
 assert.deepEqual(AD_ENTRY_DIMENSIONS,{AtlasMap:'1',GardenMap:'2',Battle:'3',Shop:'4',Camp:'5',Backpack:'6'});
});

test('own analytics counts actual display once across SDK retry and never recounts an earned reward',async()=>{
 const app=port(),f=sdk(),observations=[];
 f.video.show=scene=>{f.shows.push(scene);return f.shows.length===1?Promise.reject(Error('not ready')):Promise.resolve();};
 const analytics={start(placement,entry,provider){const attempt={placement,entry,provider,events:[]};observations.push(attempt);return{record(kind,errorCode){attempt.events.push([kind,errorCode]);}};}};
 const s=new RewardedAdService(new WechatRewardedAds(f.api,config.rewarded,8000,config.rewardedBranches),analytics);
 const offer=new AdSceneOffer('stamina','Camp');offer.expose(s);offer.expose(s);
 const request=s.watch(app,'stamina','Camp');await turn();assert.equal(await s.watch(app,'stamina','Camp'),'busy');
 app.failSave=true;f.close({isEnded:true});assert.equal(await request,'save-failed');
 app.failSave=false;assert.equal(await s.watch(app,'stamina','Camp'),'granted');
 assert.deepEqual(observations.map(a=>[a.placement,a.entry,a.provider]),[['stamina','Camp','wechat'],['stamina','Camp','wechat']]);
 assert.deepEqual(observations.map(a=>a.events.map(e=>e[0])),[['exposure'],['click','show','complete']]);assert.equal(app.claims,1);
});
test('loading and attempting show are not successful display; cancellations and failed preparation stay separate',async()=>{
 const f=sdk(),records=[];let resolveShow;
 f.video.show=scene=>{f.shows.push(scene);return new Promise(resolve=>resolveShow=resolve);};
 const analytics={start(){return{record:(kind,code)=>records.push([kind,code])};}};
 const s=new RewardedAdService(new WechatRewardedAds(f.api,config.rewarded,8000,config.rewardedBranches),analytics),app=port();
 const request=s.watch(app,'continue','Battle');await turn();assert.deepEqual(records,[['click',undefined]]);
 f.close({isEnded:false});assert.equal(await request,'cancelled');resolveShow();await turn();
 assert.deepEqual(records,[['click',undefined],['show',undefined],['cancel',undefined]]);assert.equal(app.claims,0);
 records.length=0;
 const unavailable=new RewardedAdService({platform:'test',available:()=>true,prepare:async()=>false,show:async()=>{throw Error('must not show');}},analytics);
 assert.equal(await unavailable.watch(app,'stamina','Shop'),'unavailable');assert.deepEqual(records,[['click',undefined],['error','unavailable']]);
});
test('own analytics storage or observer failures cannot alter ad completion or rewards',async()=>{
 for(const phase of ['start','record']){
  const f=sdk(),app=port(),analytics={start(){if(phase==='start')throw Error('storage');return{record(){throw Error('storage')}};}};
  const s=new RewardedAdService(new WechatRewardedAds(f.api,config.rewarded,8000,config.rewardedBranches),analytics);
  new AdSceneOffer('stamina','Camp').expose(s);const pending=s.watch(app,'stamina','Camp');await turn();f.close({isEnded:true});
  assert.equal(await pending,'granted');assert.equal(app.claims,1);
 }
});

test('one offer reports one exposure across refreshes; reopening creates a new logical offer',()=>{
 const events=[],s=new RewardedAdService({platform:'test',available:()=>true,show:async()=> 'completed',reportScene:(...args)=>events.push(args)}),offer=new AdSceneOffer('stamina','Camp');
 for(let n=0;n<20;n++)offer.expose(s);assert.deepEqual(events,[['stamina','5',1]]);new AdSceneOffer('stamina','Camp').expose(s);assert.equal(events.length,2);
 new AdSceneOffer('stamina','UnknownScene').expose(s);assert.equal(events.length,2);
});
test('shared SDK instance attributes each actual show to the selected scene and entry',async()=>{
 const f=sdk(),p=new WechatRewardedAds(f.api,config.rewarded,8000,config.rewardedBranches),s=new RewardedAdService(p);
 assert.equal(f.creates(),0);assert.equal(f.video.loads,0);
 for(const [placement,entry]of [['continue','Battle'],['stamina','GardenMap']]){const app=port();new AdSceneOffer(placement,entry).expose(s);const pending=s.watch(app,placement,entry);await turn();f.close({isEnded:true});assert.equal(await pending,'granted');assert.equal(app.claims,1);}
 assert.equal(f.creates(),1);assert.deepEqual(f.shows,[{branchId:config.rewardedBranches.continue,branchDim:'3'},{branchId:config.rewardedBranches.stamina,branchDim:'2'}]);
 assert.deepEqual(f.reports.map(e=>[e.branchId,e.branchDim,e.eventType]),[[config.rewardedBranches.continue,'3',1],[config.rewardedBranches.continue,'3',2],[config.rewardedBranches.stamina,'2',1],[config.rewardedBranches.stamina,'2',2]]);
});
test('display retry keeps the same branch attribution and records only one user click',async()=>{
 const f=sdk();f.video.show=scene=>{f.shows.push(scene);return f.shows.length===1?Promise.reject(Error('not ready')):Promise.resolve();};
 const s=new RewardedAdService(new WechatRewardedAds(f.api,config.rewarded,8000,config.rewardedBranches)),pending=s.watch(port(),'continue','Battle');await turn();assert.equal(f.shows.length,2);assert.deepEqual(f.shows[0],f.shows[1]);assert.equal(f.reports.length,1);assert.equal(f.reports[0].eventType,2);f.close({isEnded:true});assert.equal(await pending,'granted');
});
test('concurrent attempts and earned-reward retries cannot inflate ad clicks or display a second video',async()=>{
 const app=port(),events=[],shows=[];let finish;const s=new RewardedAdService({platform:'test',available:()=>true,reportScene:(...e)=>events.push(e),show:async(...e)=>{shows.push(e);return new Promise(r=>finish=r);}});
 const request=s.watch(app,'stamina','Backpack');await turn();assert.equal(await s.watch(app,'stamina','Backpack'),'busy');app.failSave=true;finish('completed');assert.equal(await request,'save-failed');app.failSave=false;assert.equal(await s.watch(app,'stamina','Backpack'),'granted');assert.deepEqual(events,[['stamina','6',2]]);assert.deepEqual(shows,[['stamina','6']]);assert.equal(app.claims,1);
});
test('analytics exceptions and unavailable reporting API never affect completion or grant a duplicate reward',async()=>{
 for(const broken of [false,true]){const app=port(),f=sdk();if(broken)f.api.reportUserBehaviorBranchAnalytics=()=>{throw Error('telemetry offline');};else delete f.api.reportUserBehaviorBranchAnalytics;
 const s=new RewardedAdService(new WechatRewardedAds(f.api,config.rewarded,8000,config.rewardedBranches));new AdSceneOffer('stamina','Shop').expose(s);const pending=s.watch(app,'stamina','Shop');await turn();f.close({isEnded:true});assert.equal(await pending,'granted');assert.equal(app.claims,1);assert.equal(f.shows.length,1);}
});
test('invalid or missing backend dimensions are omitted instead of sending the empty template placeholder',async()=>{
 for(const dimension of [undefined,'','0','101','1.5','Camp']){const f=sdk(),p=new WechatRewardedAds(f.api,config.rewarded,8000,config.rewardedBranches);p.reportScene('stamina',dimension,1);const pending=p.show('stamina',dimension);await turn();assert.deepEqual(f.reports,[]);assert.deepEqual(f.shows,[undefined]);f.close({isEnded:false});assert.equal(await pending,'cancelled');}
});
test('failed preparation still records the explicit click, without creating a reward token or show',async()=>{
 const app=port(),before=app.snapshot(),events=[];let shows=0;const s=new RewardedAdService({platform:'test',available:()=>true,prepare:async()=>false,reportScene:(...e)=>events.push(e),show:async()=>{shows++;return 'completed';}});
 assert.equal(await s.watch(app,'stamina','AtlasMap'),'unavailable');assert.deepEqual(events,[['stamina','1',2]]);assert.equal(shows,0);assert.deepEqual(app.snapshot(),before);assert.equal(app.claims,0);
});

test('authored map variants use the same scene dimensions for WeChat and own analysis',async()=>{
 const reports=[],observed=[],s=new RewardedAdService({platform:'wechat',available:()=>true,reportScene:(...args)=>reports.push(args),show:async(_p,_d,shown)=>{shown?.();return 'completed';}},
  {start(placement,entry){observed.push([placement,entry]);return{record(){}};}});
 for(const scene of ['AtlasMapV4','GardenMapOrchard','GardenMapForest','GardenMapOcean']){
  const canonical=scene==='AtlasMapV4'?'AtlasMap':'GardenMap';new AdSceneOffer('stamina',scene).expose(s);
  assert.equal(await s.watch(port(),'stamina',scene),'granted');assert.deepEqual(observed.slice(-2),[['stamina',canonical],['stamina',canonical]]);
 }
 assert.deepEqual(reports.map(e=>e[1]),['1','1','2','2','2','2','2','2']);
});
