const fs=require('node:fs'),crypto=require('node:crypto');
const {LevelSession,validateSnapshot}=require('../temp/gameplay-tests/gameplay/LevelSession.js');
const {generateGardenLevel}=require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {oceanLevel}=require('../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {newOtherGardenRef,completeOtherGardenLesson}=require('../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const {areAdjacent}=require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {mechanicConnection}=require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const rows=[];
for(const tier of ['intro','advanced','master']){
    const p={levels:{},otherGardens:{version:1,recipes:{}}};
    for(let n=1;n<=1011;n++){
        const base=generateGardenLevel('chapter.ocean.'+tier,n),ref=newOtherGardenRef(base,p);
        p.otherGardens.recipes[base.id]=ref;const current=oceanLevel(base,ref);
        const opening=n<=12,later=[21,40,80,1000].some(start=>n>=start&&n<start+12);
        if(opening||later)for(const version of opening?[7,8]:[8]){
            const level=version===8?current:oceanLevel(base,{...ref,version:7}),count=opening?32:16,first=opening?101:2049;
            const row={tier,n,version,difficulty:opening?'teaching':ref.oceanPlan.difficulty,plan:ref.oceanPlan,kinds:level.board.kinds.length,
                steps:level.board.steps,games:count,wins:0,turns:0,remainingOnWin:0,seeds:[first,first+count-1]};
            for(let i=first;i<first+count;i++){
                const s=new LevelSession(level.board,(level.seed^Math.imul(i,0x9e3779b1))>>>0);
                while(s.snapshot().status==='ready'){
                    const path=mechanicConnection(s.snapshot(),areAdjacent);if(!path||!s.submit(path).accepted)throw Error('No legal move '+tier+'/'+n);
                    if(!validateSnapshot(s.snapshot(),level.board))throw Error('Invalid state '+tier+'/'+n);
                }
                const b=s.snapshot();row.wins+=Number(b.status==='won');row.turns+=b.turn;if(b.status==='won')row.remainingOnWin+=b.steps;
            }
            rows.push(row);
        }
        completeOtherGardenLesson(p,current);p.levels[base.id]={clears:1,bestScore:3000,bestStars:3};
    }
    console.log(JSON.stringify({tier,done:true}));
}
const summarize=items=>{
    const games=items.reduce((a,r)=>a+r.games,0),wins=items.reduce((a,r)=>a+r.wins,0);
    return {games,wins,rate:wins/games,meanTurns:items.reduce((a,r)=>a+r.turns,0)/games,meanRemainingOnWin:items.reduce((a,r)=>a+r.remainingOnWin,0)/wins};
};
const opening=Array.from({length:12},(_,i)=>({n:i+1,before:summarize(rows.filter(r=>r.n===i+1&&r.version===7)),after:summarize(rows.filter(r=>r.n===i+1&&r.version===8))}));
const later=['rest','normal','hard','trial'].map(difficulty=>({difficulty,...summarize(rows.filter(r=>r.n>12&&r.difficulty===difficulty))}));
const sources=['assets/scripts/gameplay/levels/ocean/OceanCampaignV8.ts','assets/scripts/gameplay/levels/ocean/OceanCampaignV7.ts','assets/scripts/gameplay/levels/ocean/OceanStagePlanner.ts','assets/scripts/gameplay/levels/OtherGardenCampaign.ts','assets/scripts/gameplay/levels/AppearanceVariety.ts','assets/scripts/themes/ThemeCatalog.ts','tests/gameplay/helpers/garden-mechanics-autoplay.cjs','tools/check-ocean-v8.cjs'];
const report={note:'独立合法路径搜索，不读未来随机序列、不调用提示、不用道具；编排按累计首通推进，模拟完成率不代表真人通关率。开局复核种子与探查用的1至24不同。',
    games:rows.reduce((a,r)=>a+r.games,0),opening,later,rows,sourceSha256:Object.fromEntries(sources.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]))};
fs.writeFileSync('docs/game-renewal/inventory/ocean-v8-playtest.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({games:report.games,opening,later}));
