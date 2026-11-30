const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { formalFruitRecipe } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { localLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { FRUIT_FAMILIES_V10, FRUIT_PRESSURE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { fruitConnection } = require('../../tools/lib/fruit-autoplay-v9.cjs');
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/';
(async () => {
    const session = await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const fixtures=[];
    for(const tier of ['intro','advanced','master'])for(const family of FRUIT_FAMILIES_V10)
        for(const difficulty of ['rest','normal','hard','trial'])for(const stage of [151,1000001]) {
            const id=`fruit.${tier}.${String(stage).padStart(3,'0')}`;
            const ref={version:10,calibration:1,ordinal:200,learned:127,plan:{family,difficulty,shape:5,pressure:FRUIT_PRESSURE[difficulty]}};
            const definition=formalFruitRecipe(localLevel(id),ref).board, game=new LevelSession(definition,123456);
            const opening=game.snapshot(),path=fruitConnection(opening)||game.hint(); game.submit(path); game.finishVictory();
            fixtures.push({id,ref,path,definition,opening,after:game.snapshot()});
        }
    for(let ordinal=1;ordinal<=8;ordinal++) {
        const id='fruit.intro.'+String(ordinal).padStart(3,'0');
        const ref={version:10,calibration:1,ordinal,learned:0,plan:{family:'collect',difficulty:'normal',shape:ordinal%18,pressure:FRUIT_PRESSURE.normal}};
        const definition=formalFruitRecipe(localLevel(id),ref).board,game=new LevelSession(definition,123456),opening=game.snapshot();
        const path=fruitConnection(opening)||game.hint();game.submit(path);game.finishVictory();
        fixtures.push({id,ref,path,definition,opening,after:game.snapshot()});
    }
    try {
        const page=await session.browser.newPage(),errors=[]; page.setDefaultTimeout(60000);page.on('pageerror',error=>errors.push(error.message));
        if(process.env.COCOS_WECHAT_CODE) {
            const code=fs.readFileSync(process.env.COCOS_WECHAT_CODE,'utf8');
            await page.route('**/assets/main/index.js',route=>route.fulfill({contentType:'application/javascript',body:'(function () {\n'+code+'\n}).call(globalThis);\n'}));
        }
        await page.goto(url,{waitUntil:'networkidle'});
        await page.evaluate(async()=>{window.__guolianmengParityCC=await System.import('cc')});
        await page.waitForFunction(()=>__guolianmengParityCC.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        const actual=await page.evaluate(fixtures=>{
            const {formalFruitRecipe}=System.get('chunks:///_virtual/FruitCampaign.ts');
            const {localLevel}=System.get('chunks:///_virtual/LocalLevelCatalog.ts');
            const {LevelSession}=System.get('chunks:///_virtual/LevelSession.ts');
            return fixtures.map(({id,ref,path})=>{
                const definition=formalFruitRecipe(localLevel(id),ref).board,game=new LevelSession(definition,123456),opening=game.snapshot();
                const result=game.submit(path); if(!result.accepted)throw Error('Rejected parity move');game.finishVictory();
                return JSON.parse(JSON.stringify({definition,opening,after:game.snapshot()}));
            });
        },fixtures.map(({id,ref,path})=>({id,ref,path})));
        fixtures.forEach(({definition,opening,after,id,ref},index)=>assert.deepEqual(actual[index],JSON.parse(JSON.stringify({definition,opening,after})),`${id}/${ref.plan.family}/${ref.plan.difficulty}`));
        assert.deepEqual(errors,[]);
        const report={passed:true,cases:fixtures.length,stages:[151,1000001],protected:!!process.env.COCOS_WECHAT_CODE};
        fs.writeFileSync('temp/gameplay-checks/fruit-current/model-parity'+(report.protected?'-official':'')+'.json',JSON.stringify(report,null,2)+'\n');
        console.log(JSON.stringify(report));
    } finally {await session.close()}
})().then(()=>process.exit(0),error=>{console.error(error);process.exit(1)});
