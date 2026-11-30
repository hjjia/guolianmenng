/** Geometry and native-animation invariants from the annotated design review. */
const assert = require('node:assert/strict');

async function checkPavilionPage(page, name) {
    const data = await page.evaluate(name => {
        const { cc } = f;
        const rect = node => {
            const t = node.getComponent(cc.UITransform);
            const lo = t.convertToWorldSpaceAR(new cc.Vec3(-t.anchorX*t.width, -t.anchorY*t.height));
            const hi = t.convertToWorldSpaceAR(new cc.Vec3((1-t.anchorX)*t.width, (1-t.anchorY)*t.height));
            return { left:lo.x, right:hi.x, bottom:lo.y, top:hi.y, width:hi.x-lo.x, height:hi.y-lo.y };
        };
        const within = (node, parent) => {
            const a=rect(node), b=rect(parent);
            return a.left>=b.left-1 && a.right<=b.right+1 && a.top<=b.top+1 && a.bottom>=b.bottom-1;
        };
        const below = (a,b) => rect(a).top <= rect(b).bottom+1;
        const child = (node,name) => f.nodes(node).find(n=>n.name===name);
        const slotRatio = node => {
            const slot=node.getComponent('GrowthImageSlot'), size=slot.artwork.spriteFrame.originalSize;
            const bounds=slot.artwork.node.getComponent(cc.UITransform);
            return Math.abs(bounds.width/bounds.height-size.width/size.height)<.02;
        };
        const animated = node => {
            const animation=node.getComponent(cc.Animation);
            return !!animation?.getState(animation.defaultClip.name)?.isPlaying;
        };
        if(name==='stamina') {
            const status=f.find('StaminaStatus'), meter=status.getComponent('StaminaMeterView');
            const heading=child(status,'StaminaHeading'), count=child(status,'StaminaCount');
            const rows=f.h().root.getComponentsInChildren('ShopProductItem').filter(c=>c.node.activeInHierarchy);
            return {sameLine:Math.abs(rect(heading).top-rect(count).top)<8,
                fiveSlots:meter.slots.length===5, emptySlots:meter.slots.filter(s=>s.grayscale).length,
                cards:rows.map(row=>({detail:!!row.detailButton, buttonInside:within(row.buyButton.node,row.node),
                    buttonRight:rect(row.buyButton.node).left>rect(row.productName.node).left,
                    art:row.illustrations.filter(n=>n.active).map(n=>n.name)}))};
        }
        if(name==='avatars') {
            const row=f.h().root.getComponentsInChildren('ShopProductItem').find(c=>c.node.activeInHierarchy);
            return {exchange:row.buyCaption.string, kind:row.kindLabel.string,
                separatePrice:!row.buyButton.node.isChildOf(row.price.node.parent),
                priceAboveButton:below(row.buyButton.node,row.price.node),
                portraitRound:slotRatio(row.productIcon.node)};
        }
        if(name==='frames'||name==='backgrounds') {
            const row=f.h().root.getComponentsInChildren('ShopProductItem').find(c=>c.node.activeInHierarchy);
            return {noStrayDish:!child(row.node,'ItemDish'), artRatio:slotRatio(row.productIcon.node),
                textBelowArt:below(row.productName.node,row.productIcon.node),
                priceBelowKind:below(row.buyButton.node,row.kindLabel.node)};
        }
        if(name==='workshop') {
            const tray=f.find('CraftAltar'), title=f.find('OutputTitle'), quantity=f.find('CraftOutputCount');
            const hero=f.find('CraftShowcase'), viewport=f.find('CommerceScroll'), footer=f.find('CraftFooter');
            return {trayRatio:slotRatio(tray), titleBelowTray:below(title,tray),
                titleSameBaseline:Math.abs(rect(quantity).top-rect(f.find('CraftOutputName')).top)<1,
                animation: animated(hero), footerBelowScroll:below(footer,viewport),
                materials:f.find('Ingredients').children.map(n=>({dish:!!child(n,'MaterialDish'),
                    ratio:slotRatio(child(n,'Icon')), countBelowIcon:below(child(n,'Count'),child(n,'Icon'))}))};
        }
        if(name==='collection') {
            const first=f.find('Collections').children[0], viewport=f.find('CommerceScroll');
            return {firstRowNotClipped:rect(first).top<=rect(viewport).top+1,
                kind:child(first,'Kind').getComponent(cc.Label).string,
                currency:child(first,'StatusIcon').activeInHierarchy,
                titleBelowPortrait:below(child(first,'Name'),child(first,'Icon'))};
        }
        if(name==='gifts') {
            return {cards:f.find('Gifts').children.map(n=>({dish:!!child(n,'GiftDish'),
                titleLeftAligned:child(n,'Name').getComponent(cc.Label).horizontalAlign===cc.Label.HorizontalAlign.LEFT,
                progressInside:within(child(n,'Progress'),child(n,'GiftProgress')),
                claimInside:within(f.nodes(n).find(n=>n.name.startsWith('ClaimGift_')),n)}))};
        }
        if(name==='tasks') {
            const rows=f.nodes(f.h().modal).filter(n=>/^QuestRow_/.test(n.name));
            return {jadeCards:rows.length===3&&rows.every(n=>
                child(n,'Card').getComponent('GrowthImageSlot').fitSlicedCorners)};
        }
        if(name==='daily') {
            const days=Array.from({length:7},(_,i)=>f.find('SignDay_'+i));
            const current=child(days[2],'Today');
            return {claimed:days.map(n=>child(n,'Claimed').active), today:days.map(n=>child(n,'Today').active),
                widerLastRow:rect(days[4]).width>rect(days[0]).width*1.25,
                sameLastBaseline:Math.abs(rect(days[4]).top-rect(days[6]).top)<1,
                animation:animated(current), cleanRibbon:slotRatio(f.find('SignRibbon')),
                rewardCentered:days.every(n=>child(n,'ClaimedRewards').children.filter(n=>n.active).every(slot=>{
                    const icon=slot.children.find(n=>/^Reward\d/.test(n.name)),a=rect(icon),b=rect(slot);
                    return Math.abs((a.left+a.right)-(b.left+b.right))<1;
                })),
                cleanEntries:f.find('Entries').children.every(n=>n.children.filter(n=>/Note|Chances/.test(n.name)).every(n=>!n.active)),
                sevenDayArt:!!f.find('FrameReward').getComponent('GrowthImageSlot').artwork.spriteFrame};
        }
        return {};
    }, name);
    if(name==='stamina') {
        assert.ok(data.sameLine&&data.fiveSlots&&data.emptySlots===2,JSON.stringify(data));
        assert.deepEqual(data.cards.map(c=>c.art),[['Illustration_coins'],['Illustration_video']]);
        assert.ok(data.cards.every(c=>c.detail&&c.buttonInside&&c.buttonRight),JSON.stringify(data));
    } else if(name==='avatars') {
        assert.equal(data.exchange,'兑换');assert.equal(data.kind,'永久头像');
        assert.ok(data.separatePrice&&data.priceAboveButton&&data.portraitRound,JSON.stringify(data));
    } else if(name==='frames'||name==='backgrounds') {
        assert.ok(Object.values(data).every(Boolean),JSON.stringify(data));
    } else if(name==='workshop') {
        assert.ok(data.trayRatio&&data.titleBelowTray&&data.titleSameBaseline&&data.animation&&data.footerBelowScroll,JSON.stringify(data));
        assert.ok(data.materials.every(c=>c.dish&&c.ratio&&c.countBelowIcon),JSON.stringify(data));
        const opacity=()=>page.evaluate(()=>f.find('WorkshopMagic').getChildByName('Spark0').getComponent(f.cc.UIOpacity).opacity);
        const a=await opacity();await page.waitForTimeout(220);assert.notEqual(await opacity(),a,'Workshop spark must animate.');
    } else if(name==='collection') {
        assert.equal(data.kind,'永久头像');assert.ok(data.firstRowNotClipped&&data.currency&&data.titleBelowPortrait,JSON.stringify(data));
    } else if(name==='gifts') {
        assert.ok(data.cards.length&&data.cards.every(c=>Object.values(c).every(Boolean)),JSON.stringify(data));
    } else if(name==='tasks') assert.ok(data.jadeCards);
    else if(name==='daily') {
        assert.deepEqual(data.claimed,[true,true,false,false,false,false,false]);
        assert.deepEqual(data.today,[false,false,true,false,false,false,false]);
        for(const key of ['widerLastRow','sameLastBaseline','animation','cleanRibbon','rewardCentered','cleanEntries','sevenDayArt'])assert.ok(data[key],key+': '+JSON.stringify(data));
    }
    return {page:name,status:'passed',evidence:data};
}
async function checkPavilionScrollMigration(page) {
    const checks=[];
    const open=async scene=>{
        await page.evaluate(scene=>f.nav.loadAdventureScene(scene),scene);
        await page.waitForFunction(()=>f.h()?.ready&&!f.h().loadingPageArt&&!f.h().busy);
        await page.waitForTimeout(180);
    };
    for(const scene of ['Shop','Camp']) {
        await open(scene);
        const before=await page.evaluate(()=>f.h().app.snapshot());
        await page.evaluate(scene=>{
            const key='guolianmeng.growth.ui.v1', all=JSON.parse(f.cc.sys.localStorage.getItem(key)||'{}');
            all[scene]=JSON.parse(JSON.stringify(f.h().state));
            all[scene].layoutRevision=0;all[scene].scrolls={'obsolete-layout':900};
            f.cc.sys.localStorage.setItem(key,JSON.stringify(all));
        },scene);
        await open(scene==='Shop'?'Camp':'Shop');await open(scene);
        assert.ok(await page.evaluate(()=>f.h().state.layoutRevision===f.h().editorView.layoutRevision&&!('obsolete-layout'in f.h().state.scrolls)));
        assert.deepEqual(await page.evaluate(()=>f.h().app.snapshot()),before,'Layout migration must preserve the gameplay archive.');
        await page.evaluate(scene=>{const h=f.h();h.state.page=scene==='Shop'?'supply':'collection';h.state.shopCategory='avatars';h.state.collectionTab='avatars';h.state.world='world.fruit';h.state.scrolls={};h.render();},scene);
        await page.waitForFunction(()=>!f.h().loadingPageArt);await page.waitForTimeout(300);
        const offset=await page.evaluate(()=>{const h=f.h();h.scroll.scrollToBottom(0);h.saveState();return h.scroll.getScrollOffset().y;});
        assert.ok(offset>100,'Long portrait grids must remain scrollable.');
        await open(scene==='Shop'?'Camp':'Shop');await open(scene);
        assert.ok(Math.abs(await page.evaluate(()=>f.h().scroll.getScrollOffset().y)-offset)<2,'New scroll positions must restore after the one-time migration.');
        checks.push({scene,status:'passed',oldOffsetDiscarded:true,gameplayArchivePreserved:true,newOffsetRestored:true});
    }
    return checks;
}
module.exports={checkPavilionPage,checkPavilionScrollMigration};
