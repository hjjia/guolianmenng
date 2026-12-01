/** Compare every shipped candidate with the original after official protection and ES5 lowering. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {managedBrowser}=require('./helpers/managed-browser.cjs');
const {wechatWebHost}=require('./helpers/wechat-web-host.cjs');
const {CANDIDATE_FILES}=require('../../tools/lib/wechat-candidate-packing.cjs');
const directory=process.env.COCOS_WECHAT_EXPORT||'build/local-wechatgame-official-protected/wechatgame';
const output=process.env.WECHAT_CANDIDATES_OUTPUT||'output/wechat-candidate-tables';
const expected=CANDIDATE_FILES.map(file=>{
    const name=/export const (\w+)/.exec(fs.readFileSync(file,'utf8'))[1];
    const source=require(path.resolve(file.replace('assets/scripts/','temp/gameplay-tests/').replace(/\.ts$/,'.js')))[name];
    return {module:'chunks:///_virtual/'+path.basename(file),name,count:source.length,sha256:crypto.createHash('sha256').update(JSON.stringify(source)).digest('hex')};
});
(async()=>{
    fs.mkdirSync(output,{recursive:true});
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const checks=[];let page;
    try{
        for(const es5 of [false,true]){
            process.env.WECHAT_HUB_ES5=es5?'1':'0';
            const host=await wechatWebHost(directory),context=await session.browser.newContext({viewport:{width:393,height:852}});
            try{
                page=await context.newPage();page.setDefaultTimeout(45000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
                await page.goto(host.url,{waitUntil:'networkidle'});
                await page.evaluate(async()=>{window.cc=await System.import('cc');});
                await page.waitForFunction(()=>cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
                const actual=await page.evaluate(async rows=>{
                    const result=[];
                    for(const row of rows){
                        const loaded=await System.import(row.module),values=loaded[row.name];
                        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(values)));
                        result.push({module:row.module,name:row.name,count:values.length,sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')});
                    }
                    return result;
                },expected);
                assert.deepEqual(actual,expected);assert.deepEqual(errors,[]);
                checks.push({es5,tables:actual,entries:actual.reduce((n,row)=>n+row.count,0),errors});
            }finally{await context.close();await host.close();}
        }
        fs.writeFileSync(output+'/report.json',JSON.stringify({status:'passed',export:path.resolve(directory),scope:'Actual protected business modules loaded in Cocos WebGL1; each candidate array hash includes order and optional fields.',checks},null,2)+'\n');
        console.log('Protected and ES5 exports retain all 1,992 candidates exactly.');
    }catch(error){await page?.screenshot({path:output+'/failure.png'}).catch(()=>{});throw error;}
    finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
