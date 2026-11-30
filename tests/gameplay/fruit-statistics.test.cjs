const test=require('node:test'),assert=require('node:assert/strict');
const {seedClusterInterval}=require('../../tools/lib/fruit-statistics.cjs');
test('duplicating a perfectly correlated configuration does not manufacture a narrower confidence interval',()=>{
    const row={runs:16,samples:Array.from({length:16},(_,index)=>({sequence:4096+index,won:index<4}))};
    const interval=seedClusterInterval([row]);
    assert.deepEqual(seedClusterInterval(new Array(10).fill(row)),interval);
    assert(interval[1]-interval[0]>.2);
});
test('paired bootstrap preserves zero differences and supports signed improvements',()=>{
    for(const difference of [-1,0,1]) {
        const row={runs:16,samples:Array.from({length:16},(_,index)=>({sequence:index,won:difference}))};
        assert.deepEqual(seedClusterInterval([row]),[difference,difference]);
    }
});
