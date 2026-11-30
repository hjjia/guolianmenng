const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
function walk(directory){return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{const file=path.join(directory,entry.name);return entry.isDirectory()?walk(file):file.endsWith('.js')?[file]:[]})}
function engineIdentity(compiled) {
    const files=['gameplay/LevelSession.js','gameplay/model','gameplay/systems','gameplay/mechanics','shared']
        .flatMap(name=>{const file=path.join(compiled,name);return fs.statSync(file).isDirectory()?walk(file):[file]}).sort();
    return digest(process.version+'\n'+files.map(file=>path.relative(compiled,file)+':'+digest(fs.readFileSync(file))).join('\n'));
}
function caseIdentity(compiled,{tier,family,difficulty},count,offset) {
    const {localLevel}=require(path.join(compiled,'gameplay/levels/LocalLevelCatalog.js'));
    const {formalFruitRecipe}=require(path.join(compiled,'gameplay/levels/fruit/FruitCampaign.js'));
    const {FRUIT_PRESSURE}=require(path.join(compiled,'gameplay/levels/fruit/FruitStagePlanner.js'));
    const hash=crypto.createHash('sha256');
    for(let index=0;index<count;index++) {
        const sequence=offset+index,stage=61+sequence%6*30+sequence%7;
        const seed=(123456^Math.imul(sequence+1,0x9E3779B1))>>>0;
        const base={...localLevel(`fruit.${tier}.${String(stage).padStart(3,'0')}`),seed:(seed^0x5A5A5A5A)>>>0};
        const level=formalFruitRecipe(base,{version:10,ordinal:200+sequence,learned:127,
            plan:{family,difficulty,shape:sequence%18,pressure:FRUIT_PRESSURE[difficulty]}});
        hash.update(JSON.stringify({seed,definition:level.board})+'\n');
    }
    return hash.digest('hex');
}
module.exports={caseIdentity,engineIdentity};
