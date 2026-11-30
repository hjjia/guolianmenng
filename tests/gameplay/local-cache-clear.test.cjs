const test = require('node:test');
const assert = require('node:assert/strict');
const {LocalPlaySession, LOCAL_PLAY_SAVE_KEY} = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN} = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {durableProfile} = require('../../temp/gameplay-tests/gameplay/application/GameTransactions.js');

test('clearing guest board cache preserves earned assets and an unsuccessful write preserves the whole archive', async () => {
    const values=new Map();let fail=false;
    const disk={getItem:key=>values.get(key)||null,setItem:(key,value)=>{if(fail)throw Error('quota');values.set(key,value);}};
    const app=new LocalPlaySession(disk,LOCAL_CAMPAIGN);
    app.claimSignIn();app.start('fruit.intro.001');app.submit(app.hint());
    const permanent=durableProfile(app.snapshot()),before=disk.getItem(LOCAL_PLAY_SAVE_KEY);
    fail=true;await assert.rejects(app.clearLocalCache());
    assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY),before);
    fail=false;await app.clearLocalCache();
    const restored=new LocalPlaySession(disk,LOCAL_CAMPAIGN);
    assert.equal(restored.snapshot().activeRun,null);
    assert.deepEqual(durableProfile(restored.snapshot()),permanent);
});
