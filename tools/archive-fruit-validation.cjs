const fs=require('node:fs');
const {evaluationIdentity}=require('./lib/fruit-evaluation-report.cjs');
const directory='temp/gameplay-checks/fruit-current/',target='docs/game-renewal/inventory/',identity=evaluationIdentity();
const read=name=>JSON.parse(fs.readFileSync(directory+name+'.json'));
const route=read('fresh-all-gardens-planning'),opening=read('opening');
if(!route.complete||!opening.complete||JSON.stringify(route.identity)!==JSON.stringify(identity)
    ||JSON.stringify(opening.identity)!==JSON.stringify(identity))throw Error('Route or opening report is incomplete or stale');
const stages=route.stages.map(stage=>({id:stage.id,attempts:stage.attempts.map(({moves,...attempt})=>({...attempt,
    connections:moves.length,simulations:moves.reduce((sum,move)=>sum+move.simulations,0),
    progress:moves.reduce((out,move)=>{out.crates+=move.progress.crates;out.ice+=move.progress.ice;
        out.feeding+=move.progress.plants.reduce((sum,plant)=>sum+plant.fed,0);out.bridgeOpenings+=Number(move.progress.bridgeOpened);return out},
        {crates:0,ice:0,feeding:0,bridgeOpenings:0})}))}));
const compact={...route,stages};
fs.writeFileSync(target+'fruit-v10-route.json',JSON.stringify(compact,null,2)+'\n');
fs.writeFileSync(target+'fruit-v10-opening.json',JSON.stringify(opening,null,2)+'\n');
const fit=read('fitted-moves');
const screen=read('master-budget-screen');
const {FRUIT_V10_NORMAL_MOVES,FRUIT_V10_DIFFICULTY_MOVES}=require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaignV10.js');
fs.writeFileSync(target+'fruit-v10-fit.json',JSON.stringify({...fit,
    validationIdentity:identity,finalMoveTables:{normal:FRUIT_V10_NORMAL_MOVES,...FRUIT_V10_DIFFICULTY_MOVES},
    postScreeningOverrides:[{tier:'master',family:'crate-bridge',difficulty:'hard',before:screen.originalBudget,after:screen.chosen,
        calibrationOffset:1024,calibrationCount:32,independentValidationOffset:8192,independentValidationCount:256}],
    postScreeningChanges:'Opening stages 1–8 protection; equivalent Set-to-array conversion for Cocos; unreleased archive calibration marker.'},null,2)+'\n');
const economy=read('economy-ledger');
if(economy.measuredG!==route.income.meanCoins||JSON.stringify(economy.sourceIdentity)!==JSON.stringify(identity))throw Error('Economic ledger has a stale income source');
const strip=({ledger,...summary})=>summary;
fs.writeFileSync(target+'fruit-v10-economy.json',JSON.stringify({...economy,
    fullLedger:'temp/gameplay-checks/fruit-current/economy-ledger.json',scenarios:economy.scenarios.map(({current,legacy})=>({current:strip(current),legacy:strip(legacy)}))},null,2)+'\n');
console.log(JSON.stringify({stages:stages.length,openingCases:opening.cases.length,economyScenarios:economy.scenarios.length,G:route.income.meanCoins}));
