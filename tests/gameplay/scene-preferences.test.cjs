const test = require('node:test');
const assert = require('node:assert/strict');
const {SETTINGS_KEY, defaultPreferences, loadPreferences, savePreferences} = require('../../temp/gameplay-tests/ui/gameplay/controllers/AdventurePreferences.js');

test('rule acknowledgements persist independently from completion and reject unknown or duplicated preference values',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const p=defaultPreferences();p.seenBattleLessons=['fruit.crate','fruit.bridge'];assert.equal(savePreferences(storage,p),true);
 assert.deepEqual(loadPreferences(storage).seenBattleLessons,p.seenBattleLessons);
 values.set(SETTINGS_KEY,JSON.stringify({seenBattleLessons:['fruit.crate','invalid',7,'fruit.crate','ocean.coral']}));
 assert.deepEqual(loadPreferences(storage).seenBattleLessons,['fruit.crate','ocean.coral']);
 assert.deepEqual([...values.keys()],[SETTINGS_KEY]);
});

test('scene routing preferences preserve the language, active page, dialog history and valid garden anchors', () => {
    const value = {...defaultPreferences(), language:'en', sound:false, location:'game', introRunId:'run.4',
        resultRunId:'run.3', guideSeen:true, mapWorldId:'world.pet', mapDistrictId:'chapter.pet.advanced'};
    const reads = [];
    const storage = {getItem:key => {reads.push(key);return JSON.stringify(value);}, setItem:() => assert.fail('loading preferences must not write')};
    assert.deepEqual(loadPreferences(storage), value);
    assert.deepEqual(reads, [SETTINGS_KEY]);
});

test('corrupt preferences recover independently and never read or clear the gameplay archive', () => {
    for(const raw of ['{broken', 'null', JSON.stringify({language:'fr', sound:'yes', location:'result', mapWorldId:'unknown', mapDistrictId:'missing'})]) {
        const reads = [];
        const storage = {getItem:key => {reads.push(key);return raw;}, setItem:() => assert.fail('recovery must not replace any archive')};
        assert.deepEqual(loadPreferences(storage), defaultPreferences());
        assert.deepEqual(reads, [SETTINGS_KEY]);
    }
    assert.deepEqual(loadPreferences({getItem:() => {throw Error('storage unavailable');}, setItem:() => {}}), defaultPreferences());
});

test('saving scene preferences writes only its existing key and preserves the caller state on quota failure', () => {
    const value = {...defaultPreferences(), mapWorldId:'world.ocean'};
    const writes = [];
    assert.equal(savePreferences({getItem:() => null, setItem:(key,raw) => writes.push([key,JSON.parse(raw)])}, value), true);
    assert.deepEqual(writes, [[SETTINGS_KEY,value]]);
    const before = structuredClone(value), previous = console.warn;
    try {
        console.warn = () => {};
        assert.equal(savePreferences({getItem:() => null, setItem:() => {throw Error('quota');}}, value), false);
        assert.deepEqual(value, before);
    } finally {console.warn = previous;}
});

test('both free portraits persist with scene preferences while legacy and unknown portraits keep the default', () => {
    for (const avatar of ['boy', 'girl']) {
        const value = {...defaultPreferences(), avatar, location:'game', introRunId:'local.7'}, values = new Map();
        const storage = {getItem:key => values.get(key) ?? null, setItem:(key,raw) => values.set(key,raw)};
        assert.equal(savePreferences(storage, value), true);
        assert.deepEqual(loadPreferences(storage), value);
        assert.deepEqual([...values.keys()], [SETTINGS_KEY]);
    }
    for (const saved of [{language:'en'}, {avatar:'unknown'}]) {
        const preferences = loadPreferences({getItem:() => JSON.stringify(saved)});
        assert.equal(preferences.avatar, 'boy');
    }
});
