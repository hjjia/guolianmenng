const test = require('node:test'), assert = require('node:assert/strict');
const { configureWechatSharing, useInvitationShare, WECHAT_SHARE_TITLES, WECHAT_SHARE_IMAGES } = require('../../temp/gameplay-tests/gameplay/platform/WechatSharing.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
function sdk(overrides = {}) {
    const calls = { friend: 0, timeline: 0, menus: [] };
    const api = { onShareAppMessage(f) { calls.friend++; calls.friendPayload = f; },
        onShareTimeline(f) { calls.timeline++; calls.timelinePayload = f; },
        showShareMenu(options) { calls.menus.push(options); }, ...overrides };
    return { api, calls };
}

test('the visible PK card supplies the friend menu with its board and expires when its view closes', () => {
    const { api, calls } = sdk();
    configureWechatSharing({ wx: api });
    const first = { title: '同盘挑战', query: 'friendPk=pk_one', imageUrl: 'wxfile://one.png' };
    const next = { ...first, query: 'friendPk=pk_two', imageUrl: 'wxfile://two.png' };
    const closeFirst = useInvitationShare(first);
    assert.deepEqual(calls.friendPayload(), first);
    const closeNext = useInvitationShare(next);
    closeFirst();
    assert.deepEqual(calls.friendPayload(), next);
    assert.notEqual(calls.timelinePayload().imageUrl, next.imageUrl);
    closeNext();
    assert.equal(calls.friendPayload().query, 'source=friend');
});

test('friend cards rotate three paired WeChat covers across scenes independently from the square Moments cover', () => {
    const { api, calls } = sdk();
    const covers = new Map(WECHAT_SHARE_IMAGES.friend.map(image => [image.imageUrl, image.imageUrlId]));
    assert.equal(covers.size, 3);
    let previous;
    for (let round = 0; round < 4; round++) {
        const seen = new Set();
        for (let i = 0; i < covers.size; i++) {
            configureWechatSharing({ wx: api });
            const { imageUrl, imageUrlId } = calls.friendPayload();
            assert.ok(covers.has(imageUrl)); assert.equal(covers.get(imageUrl), imageUrlId);
            assert.notEqual(imageUrl, previous);
            previous = imageUrl; seen.add(imageUrl);
            const timeline = calls.timelinePayload();
            assert.equal(timeline.imageUrl, WECHAT_SHARE_IMAGES.timeline.imageUrl);
            assert.equal(timeline.imageUrlId, WECHAT_SHARE_IMAGES.timeline.imageUrlId);
        }
        assert.equal(seen.size, 3);
    }
});

test('WeChat friends and Moments handlers register once across repeated scene entries and return fresh channel payloads', () => {
    const { api, calls } = sdk();
    for (let n = 0; n < 30; n++) configureWechatSharing({ wx: api });
    assert.equal(calls.friend, 1); assert.equal(calls.timeline, 1); assert.equal(calls.menus.length, 1);
    assert.deepEqual(calls.menus[0].menus, ['shareAppMessage', 'shareTimeline']);
    for (const [channel, callback] of [['friend', calls.friendPayload], ['timeline', calls.timelinePayload]]) {
        const payload = callback(); assert.match(payload.title, /果连萌/);
        assert.equal(new URLSearchParams(payload.query).get('source'), channel);
        assert.deepEqual(Object.keys(payload).sort(), ['imageUrl', 'imageUrlId', 'query', 'title']);
        assert.equal(new URL(payload.imageUrl).host, 'mmocgame.qpic.cn');
        assert.ok(payload.imageUrlId);
        payload.title = 'SDK mutation'; assert.notEqual(callback().title, payload.title);
    }
});

test('each channel rotates every title once per round without repeating at round boundaries or resetting on scene changes', () => {
    const { api, calls } = sdk(); configureWechatSharing({ wx: api });
    for (const [channel, callback] of [['friend', calls.friendPayload], ['timeline', calls.timelinePayload]]) {
        const titles = WECHAT_SHARE_TITLES[channel]; let previous;
        assert.equal(titles.length, 8); assert.equal(new Set(titles).size, titles.length);
        for (let round = 0; round < 12; round++) {
            const observed = [];
            for (let index = 0; index < titles.length; index++) {
                configureWechatSharing({ wx: api });
                const payload = callback(); assert.notEqual(payload.title, previous); previous = payload.title;
                assert.equal(new URLSearchParams(payload.query).get('source'), channel);
                observed.push(payload.title);
            }
            assert.deepEqual([...observed].sort(), [...titles].sort());
        }
    }
    assert.deepEqual([calls.friend, calls.timeline, calls.menus.length], [1, 1, 1]);
});

test('friend and Moments title rotations advance independently and payload mutations cannot alter later titles', () => {
    const { api, calls } = sdk(); configureWechatSharing({ wx: api });
    const timeline = [];
    for (let index = 0; index < 8; index++) {
        timeline.push(calls.timelinePayload().title);
        for (let friend = 0; friend < index + 1; friend++) {
            const payload = calls.friendPayload(); payload.title = 'SDK mutation'; payload.imageUrl = 'untrusted.jpg';
        }
    }
    assert.deepEqual([...timeline].sort(), [...WECHAT_SHARE_TITLES.timeline].sort());
    const next = calls.friendPayload(); assert.ok(WECHAT_SHARE_TITLES.friend.includes(next.title));
    assert.ok(WECHAT_SHARE_IMAGES.friend.some(image => image.imageUrl === next.imageUrl && image.imageUrlId === next.imageUrlId));
});

test('desktop previews, non-WeChat hosts and older SDKs remain usable with only supported native menus', () => {
    for (const host of [{}, { wx: {} }, { wx: { showShareMenu() {} } }]) assert.doesNotThrow(() => configureWechatSharing(host));
    const other = sdk(); configureWechatSharing({ wx: other.api, tt: {} }); assert.equal(other.calls.friend, 0);
    for (const overrides of [{ onShareTimeline: undefined }, { canIUse: name => name !== 'onShareTimeline' },
        { canIUse() { throw Error('unsupported'); } }, { onShareTimeline() { throw Error('unsupported'); } }]) {
        const { api, calls } = sdk(overrides); configureWechatSharing({ wx: api });
        assert.equal(calls.friend, 1); assert.equal(calls.timeline, 0);
        assert.deepEqual(calls.menus[0].menus, ['shareAppMessage']);
    }
});

test('unsupported Moments menus fall back to friends once for both thrown errors and asynchronous SDK failures', () => {
    for (const thrown of [true, false]) {
        const { api, calls } = sdk({ showShareMenu(options) {
            calls.menus.push(options);
            if (options.menus.includes('shareTimeline') && thrown) throw Error('unsupported menu');
        } });
        configureWechatSharing({ wx: api }); if (!thrown) calls.menus[0].fail();
        for (let n = 0; n < 10; n++) configureWechatSharing({ wx: api });
        assert.deepEqual(calls.menus.map(o => o.menus), [['shareAppMessage', 'shareTimeline'], ['shareAppMessage']]);
        calls.menus[0].fail(); assert.equal(calls.menus.length, 2);
    }
});

test('a temporarily unavailable friend registration or menu retries without breaking scene initialization', () => {
    let attempts = 0;
    const { api, calls } = sdk({ onShareAppMessage(f) {
        if (!attempts++) throw Error('not ready'); calls.friend++; calls.friendPayload = f;
    }, onShareTimeline: undefined });
    configureWechatSharing({ wx: api }); assert.equal(calls.menus.length, 0);
    configureWechatSharing({ wx: api }); assert.equal(calls.friend, 1); assert.equal(calls.menus.length, 1);
    calls.menus[0].fail(); configureWechatSharing({ wx: api }); assert.equal(calls.menus.length, 2);
    configureWechatSharing({ wx: api }); assert.equal(calls.menus.length, 2);
});

test('opening, cancelling or returning from native sharing cannot alter the active board, wallet or rewards', () => {
    const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
    const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN); app.start('fruit.intro.001'); app.submit(app.hint().slice(0, 3));
    const before = app.snapshot(), bytes = storage.getItem(LOCAL_PLAY_SAVE_KEY), { api, calls } = sdk();
    configureWechatSharing({ wx: api });
    for (let n = 0; n < 10; n++) { calls.friendPayload(); calls.timelinePayload(); configureWechatSharing({ wx: api }); }
    assert.deepEqual(app.snapshot(), before); assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), bytes);
    assert.deepEqual(new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot(), before);
});
