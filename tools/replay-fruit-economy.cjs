#!/usr/bin/env node
// Economic scenarios replay measured first-clear receipts; demand is an explicit assumption, not player telemetry.
const fs = require('node:fs');
const economy = require('../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const { LocalPlaySession } = require('../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_LEVELS } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const source = process.argv.find(arg => arg.startsWith('--source='))?.slice(9)
    || (fs.existsSync('temp/gameplay-checks/fruit-current/fresh-all-gardens-planning.json')
        ? 'temp/gameplay-checks/fruit-current/fresh-all-gardens-planning.json' : 'docs/game-renewal/inventory/fruit-v10-route.json');
const route = JSON.parse(fs.readFileSync(source));
if (!route.complete || !route.income?.ordinarySamples?.length) throw Error('A complete formal route with ordinary first-clear receipts is required');
const samples = route.income.ordinarySamples, assets = ['coins', 'hint', 'shuffle', 'hammer'];
const measuredRoute = route.stages.map(stage => {
    const attempt=stage.attempts.at(-1);
    if(attempt.settlement?.outcome!=='won'||!attempt.settlement.firstClear)throw Error('Expected measured first-clear receipt');
    return {coins:attempt.settlement.coins,stars:attempt.settlement.stars,connections:attempt.connections??attempt.moves.length};
});
const gardenAt=['intro','advanced','master'].map(tier=>route.stages.findIndex(stage=>stage.id===`fruit.${tier}.006`)+1);
if(gardenAt.some(at=>at===0))throw Error('The route must cover all three gardens');
const empty = () => Object.fromEntries(assets.map(id => [id, 0]));
const current = { offers: economy.SHOP_OFFERS, signin: economy.SIGN_IN_REWARDS, prizes: economy.SPIN_PRIZES, quests: economy.DAILY_QUESTS };
const legacy = {
    offers: [ ['hint.single',30,1], ['hint.pack',120,5], ['shuffle.single',70,1], ['shuffle.pack',300,5], ['hammer.single',180,1], ['hammer.pack',500,3] ]
        .map(([id,coins,count]) => ({ id, coins, reward: { [id.split('.')[0]]: count } })),
    signin: [{coins:50},{shuffle:1},{coins:80},{hammer:1},{coins:100},{shuffle:2},{coins:150,hammer:1}],
    prizes: [ [2500,{coins:30}], [2500,{coins:60}], [2000,{coins:100}], [500,{coins:200}], [1200,{shuffle:1}], [800,{hammer:1}], [400,{shuffle:2}], [100,{hammer:2}] ]
        .map(([weight,reward]) => ({weight,reward})),
    quests: [{coins:20},{coins:30},{coins:40}],
};
const demandProfiles = { light: {hint:.1,shuffle:.02,hammer:.005}, regular: {hint:.2,shuffle:.08,hammer:.02}, stress: {hint:.5,shuffle:.4,hammer:.2} };
function replay(config, days, dailyClears, camp, demand) {
    const fresh = new LocalPlaySession({getItem:()=>null,setItem:()=>{}}, LOCAL_LEVELS).snapshot();
    const opening = {coins:fresh.wallet.coins,...fresh.inventory}, balance = {...opening}, ledger = [], total = empty();
    let clears = 0, stars = 0, signin = 0, pendingTickets = 0, spinSequence = 0;
    const gifts = new Set(), demandCarry = {hint:0,shuffle:0,hammer:0};
    for (let day = 1; day <= days; day++) {
        const row = {day, opening:{...balance}, sources:{mainline:empty(),quests:empty(),signin:empty(),spin:empty(),gifts:empty()},
            purchased:empty(), spent:0, used:empty(), unmet:empty(), closing:null,
            tickets:{opening:pendingTickets,earned:0,used:0,closing:0}};
        const grant = (source, reward) => { for (const id of assets) { const amount=reward[id]||0; balance[id]+=amount; row.sources[source][id]+=amount; } };
        let connections = 0;
        for (let level=0;level<dailyClears;level++) {
            const sample=clears<measuredRoute.length?measuredRoute[clears]:samples[(clears-measuredRoute.length)%samples.length];
            grant('mainline',{coins:sample.coins});
            connections+=sample.connections; stars+=sample.stars; clears++;
        }
        // Quests are automatic even when the player never opens camp.
        if (clears>=2 && dailyClears>=2) grant('quests',{coins:config.quests[0].coins});
        if (clears>=2 && dailyClears>=3) grant('quests',{coins:config.quests[1].coins});
        if (clears>=2 && connections>=12) grant('quests',{coins:config.quests[2].coins});
        if (dailyClears>=3 && connections>=12) { pendingTickets++; row.tickets.earned++; }
        const visiting=camp==='full'||camp==='partial'&&day%2===1;
        if (visiting) {
            grant('signin',config.signin[signin++%7]);
            const rolls=camp==='full'?1+Number(pendingTickets>0):1;
            if (rolls===2) { pendingTickets--; row.tickets.used++; }
            for(let roll=0;roll<rolls;roll++) {
                // Paired deterministic draws compare the two reward pools with identical participation.
                let draw=((Math.imul(++spinSequence,2654435761)>>>0)/4294967296)*10000;
                const prize=config.prizes.find(prize=>(draw-=prize.weight)<0); grant('spin',prize.reward);
            }
            const claim=(id,ready,reward)=>{if(ready&&!gifts.has(id)){gifts.add(id);grant('gifts',reward)}};
            claim('welcome',clears>=1,{coins:100});
            gardenAt.forEach((at,index)=>claim('garden'+index,clears>=at,{coins:150,shuffle:1}));
            for(const gift of economy.STAR_GIFTS)claim('stars'+gift.stars,stars>=gift.stars,gift.reward);
        }
        for(const id of ['hint','shuffle','hammer']) {
            demandCarry[id]+=dailyClears*demandProfiles[demand][id];
            const wanted=Math.floor(demandCarry[id]+1e-9); demandCarry[id]-=wanted;
            let needed=wanted;
            while(needed>0) {
                const used=Math.min(needed,balance[id]); balance[id]-=used; needed-=used; row.used[id]+=used;
                if(!needed)break;
                const forecast=Math.min(7,days-day+1)*dailyClears*demandProfiles[demand][id];
                const candidates=config.offers.filter(offer=>Object.keys(offer.reward).length===1&&offer.reward[id]
                    &&offer.coins<=balance.coins&&(offer.reward[id]===1||forecast>=offer.reward[id]&&balance.coins-offer.coins>=economy.SHOP_REFERENCE_COINS))
                    .sort((a,b)=>a.coins/a.reward[id]-b.coins/b.reward[id]);
                const offer=candidates[0]; if(!offer){row.unmet[id]+=needed;break;}
                balance.coins-=offer.coins; row.spent+=offer.coins; balance[id]+=offer.reward[id]; row.purchased[id]+=offer.reward[id];
            }
        }
        row.closing={...balance};
        row.tickets.closing=pendingTickets;
        if(row.tickets.opening+row.tickets.earned-row.tickets.used!==pendingTickets)throw Error('Ticket ledger does not balance');
        for(const id of assets) {
            const incoming=Object.values(row.sources).reduce((sum,reward)=>sum+reward[id],0);
            const expected=row.opening[id]+incoming+row.purchased[id]-row.used[id]-(id==='coins'?row.spent:0);
            if(balance[id]!==expected||!Number.isSafeInteger(balance[id])||balance[id]<0)throw Error('Ledger does not balance');
            total[id]+=incoming;
        }
        ledger.push(row);
    }
    // Value both supplies at the same current single-item prices so counts and prices are not confounded.
    const unitPrices=Object.fromEntries(['hint','shuffle','hammer'].map(id=>[id,current.offers.find(offer=>offer.id===id+'.single').coins]));
    const campSupply=ledger.reduce((out,row)=>{for(const source of ['quests','signin','spin','gifts'])for(const id of assets)out[id]+=row.sources[source][id];return out},empty());
    return {days,dailyClears,camp,demand,opening,closing:balance,tickets:pendingTickets,incoming:total,campSupply,
        campReplacementValue:campSupply.coins+['hint','shuffle','hammer'].reduce((sum,id)=>sum+campSupply[id]*unitPrices[id],0),
        spent:ledger.reduce((sum,row)=>sum+row.spent,0),unmet:ledger.reduce((out,row)=>{for(const id of assets)out[id]+=row.unmet[id];return out},empty()),ledger};
}
const scenarios=[];
for(const days of [7,30])for(const daily of [5,15,30])for(const camp of ['none','partial','full'])for(const demand of Object.keys(demandProfiles))
    scenarios.push({current:replay(current,days,daily,camp,demand),legacy:replay(legacy,days,daily,camp,demand)});
const expected=config=>config.prizes.reduce((out,prize)=>{for(const id of assets)out[id]+=(prize.reward[id]||0)*prize.weight/10000;return out},empty());
const output='temp/gameplay-checks/fruit-current/economy-ledger.json';
fs.writeFileSync(output,JSON.stringify({humanData:false,economyVersion:economy.FEATURE_ECONOMY_VERSION,source,
    sourceIdentity:route.identity,
    measuredG:route.income.meanCoins,referenceG:economy.SHOP_REFERENCE_COINS,sampleCount:samples.length,
    assumptions:{demandProfiles,openingGiftsAt:gardenAt,measuredRouteLength:measuredRoute.length,
        partial:'Odd days: sign-in, one free spin, ready gifts',full:'Daily sign-in, free spin, one ticket spin, ready gifts',
        income:'Measured full-route first-clear receipts first; then ordinary reference receipts cycle. No replay farming, adverts or real-money purchases',
        buying:'Only cover demand; packs require a seven-day forecast and one G coin reserve',
        valuation:'Both pools use current single-item prices for replacement value; it is diagnostic, not credited coins'},
    spinExpected:{current:expected(current),legacy:expected(legacy)},offers:economy.SHOP_OFFERS,scenarios},null,2)+'\n');
console.log(JSON.stringify({output,scenarios:scenarios.length,G:route.income.meanCoins,spinExpected:expected(current)}));
