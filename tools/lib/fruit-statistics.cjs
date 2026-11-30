// Paired configurations share seeds: resample seed blocks, not individual case outcomes.
function seedClusterInterval(rows, resamples=2000) {
    const groups=new Map();let observations=0;
    for(const row of rows) {
        const offset=row.samples[0]?.sequence;if(offset===undefined)continue;
        if(!groups.has(offset))groups.set(offset,new Array(row.runs).fill(0));
        const totals=groups.get(offset);if(totals.length!==row.runs)throw Error('Unequal seed blocks');
        row.samples.forEach((sample,index)=>{totals[index]+=Number(sample.won)});observations+=row.runs;
    }
    if(!observations)return null;
    let state=0xC0FFEE;const draws=[];
    const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
    for(let sample=0;sample<resamples;sample++) {
        let wins=0;for(const totals of groups.values())for(let index=0;index<totals.length;index++)wins+=totals[Math.floor(random()*totals.length)];
        draws.push(wins/observations);
    }
    draws.sort((a,b)=>a-b);return [draws[Math.floor(resamples*.025)],draws[Math.min(resamples-1,Math.floor(resamples*.975))]];
}
module.exports={seedClusterInterval};
