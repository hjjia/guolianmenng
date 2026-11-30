const test=require('node:test'),assert=require('node:assert/strict');
const {TouchHaptics}=require('../../temp/gameplay-tests/gameplay/platform/TouchHaptics.js');
test('haptics stay silent when disabled and limit rapid real-piece pulses to short requests',()=>{
 let now=0;const calls=[],host={navigator:{vibrate:n=>{calls.push(n);return true;}}},h=new TouchHaptics(host,()=>now);
 assert.equal(h.pulse(false),false);assert.deepEqual(calls,[]);assert.equal(h.pulse(true),true);assert.deepEqual(calls,[20]);
 now=44;assert.equal(h.pulse(true),false);now=45;assert.equal(h.pulse(true),true);now=100;assert.equal(h.pulse(false),false);assert.deepEqual(calls,[20,20]);
});
test('WeChat uses one medium short pulse through either native bridge',()=>{
 for(const nativeHost of [api=>({wx:api}),api=>({GameGlobal:{wx:api}})]){
  const calls=[],api={vibrateShort(options){assert.equal(this,api);calls.push(options.type);options.fail();}};
  const h=new TouchHaptics({...nativeHost(api),navigator:{vibrate:()=>calls.push('browser')}},()=>100);
  assert.equal(h.pulse(true),true);assert.deepEqual(calls,['medium']);
 }
});
test('unsupported WeChat strength retries with the basic short pulse and remembers that choice',()=>{
 let now=0;const calls=[],results=[];
 const wx={vibrateShort(opts){calls.push(opts.type);if(opts.type)opts.fail({errMsg:'vibrateShort:fail style is not support'});else opts.success?.();}};
 const h=new TouchHaptics({wx},()=>now);
 assert.equal(h.pulse(true,accepted=>results.push(accepted)),true);assert.deepEqual(results,[true]);
 now=60;assert.equal(h.pulse(true),true);assert.deepEqual(calls,['medium',undefined,undefined]);
});
test('turning vibration off cancels a pending retry for an unsupported strength',()=>{
 const calls=[];const h=new TouchHaptics({wx:{vibrateShort(opts){calls.push(opts);}}},()=>50);
 assert.equal(h.pulse(true),true);assert.equal(h.pulse(false),false);
 calls[0].fail({errMsg:'style is not support'});assert.equal(calls.length,1);
});
test('missing, denied and throwing devices never interrupt the gesture',()=>{
 assert.equal(new TouchHaptics({}).pulse(true),false);assert.equal(new TouchHaptics({navigator:{vibrate:()=>false}}).pulse(true),false);
 assert.equal(new TouchHaptics({wx:{vibrateShort:()=>{throw Error('unsupported');}}}).pulse(true),false);
});
