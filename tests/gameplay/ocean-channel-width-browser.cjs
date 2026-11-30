const {managedBrowser}=require('./helpers/managed-browser.cjs'),{tap}=require('./browser-helpers.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const url=process.env.COCOS_GAMEPLAY_URL||'http://127.0.0.1:8879/',out='temp/gameplay-checks/ocean-channel-width';fs.mkdirSync(out,{recursive:true});
(async()=>{
    const session=await managedBrowser({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-webgl']});
    const errors=[],measurements=[];
    try{
        const page=await session.browser.newPage({viewport:{width:720,height:1280},hasTouch:true});page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
        page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Ignored attempt to cancel'))errors.push(m.text());});
        await page.goto(url+'?gardenTest=ocean-coral-relay',{waitUntil:'networkidle'});
        await page.evaluate(async()=>{const cc=await System.import('cc');window.f={cc,scene:()=>cc.director.getScene(),b:()=>cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller};});
        await page.waitForFunction(()=>f.scene()?.getComponentInChildren('LaunchScreen')?.ready);await page.evaluate(()=>f.scene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='intro');await tap(page,'StartLevel');
        await page.waitForFunction(()=>f.b()?.board&&!f.b().busy&&f.b().dialogs.kind==='none');
        for(const family of ['water','dry']){
            const rects=await page.evaluate(family=>{
                const {uiNode,picture,color}=System.get('chunks:///_virtual/GameUI.ts'),b=f.b(),cc=f.cc;
                const root=uiNode('ChannelWidthProbe',b.node,680,300),bg=root.addComponent(cc.Graphics);bg.fillColor=color('#000000');bg.rect(-340,-150,680,300);bg.fill();
                // A white opaque texture exposes the production material's geometry independently of painted bank details.
                const canvas=document.createElement('canvas');canvas.width=canvas.height=2;const ctx=canvas.getContext('2d');ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,2,2);
                const source=new cc.ImageAsset(canvas),texture=new cc.Texture2D();texture.image=source;const frame=new cc.SpriteFrame();frame.texture=texture;frame.packable=false;
                const straight=picture('StraightProbe',root,frame,200,200,-150,0),corner=picture('CornerProbe',root,frame,200,200,150,0);
                straight.customMaterial=family==='water'?b.art.oceanFlow:b.art.oceanDryFlow;corner.customMaterial=family==='water'?b.art.oceanCurve:b.art.oceanDryCurve;
                window.widthProbe={root,source,texture,frame};
                const visible=cc.view.getVisibleSize(),surface=document.querySelector('canvas').getBoundingClientRect();
                const bounds=node=>{const r=node.getComponent(cc.UITransform).getBoundingBoxToWorld();return {x:surface.left+r.x/visible.width*surface.width,y:surface.top+(visible.height-r.y-r.height)/visible.height*surface.height,width:r.width/visible.width*surface.width,height:r.height/visible.height*surface.height};};
                return {straight:bounds(straight.node),corner:bounds(corner.node)};
            },family);
            await page.waitForTimeout(120);const screenshot=await page.screenshot({path:out+'/'+family+'-mask.png'});
            const metrics=await page.evaluate(async({png,rects})=>{
                const bitmap=await createImageBitmap(await(await fetch('data:image/png;base64,'+png)).blob()),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
                const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
                const lit=(x,y)=>{const i=(Math.floor(y)*canvas.width+Math.floor(x))*4;return Math.max(rgba[i],rgba[i+1],rgba[i+2])>100;};
                const width=(r,edge)=>{const n=Math.round(edge==='top'?r.width:r.height);let total=0;for(let i=0;i<n;i++)total+=Number(edge==='top'?lit(r.x+i+.5,r.y+2):lit(r.x+r.width-3,r.y+i+.5));return total;};
                const s=width(rects.straight,'top'),top=width(rects.corner,'top'),right=width(rects.corner,'right');
                let first=null,last=null;for(let i=0;i<=1000;i++){const radius=i/1000*1.3,x=rects.corner.x+(1-radius/Math.SQRT2)*rects.corner.width,y=rects.corner.y+radius/Math.SQRT2*rects.corner.height;
                    if(radius<=Math.SQRT2&&lit(x,y)){if(first===null)first=radius;last=radius;}}
                bitmap.close();return {straight:s,inlet:top,outlet:right,inletRatio:top/s,outletRatio:right/s,diagonalRatio:(last-first)*rects.corner.width/s};
            },{png:screenshot.toString('base64'),rects});
            measurements.push({family,...metrics});
            await page.evaluate(()=>{const p=widthProbe;p.root.active=false;p.root.destroy();p.frame.destroy();p.texture.destroy();p.source.destroy();delete window.widthProbe;});
        }
        fs.writeFileSync(out+'/report.json',JSON.stringify({measurements,errors},null,2));console.log(JSON.stringify({measurements,errors}));
        for(const m of measurements)for(const ratio of [m.inletRatio,m.outletRatio,m.diagonalRatio])assert.ok(ratio>.97&&ratio<1.03,'uniform channel width: '+JSON.stringify(m));
        assert.deepEqual(errors,[]);
    }finally{await session.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
