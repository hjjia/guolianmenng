/** Readable icon scale, clear pedestals and editable dialog title alignment. */
const assert = require('node:assert/strict');

async function checkPavilionDensity(page, name) {
    const evidence = await page.evaluate(name => {
        const {cc}=f;
        const bounds = n => {
            const t=n.getComponent(cc.UITransform);
            const a=t.convertToWorldSpaceAR(new cc.Vec3(-t.width*t.anchorX,-t.height*t.anchorY));
            const b=t.convertToWorldSpaceAR(new cc.Vec3(t.width*(1-t.anchorX),t.height*(1-t.anchorY)));
            return {left:a.x,right:b.x,bottom:a.y,top:b.y,width:b.x-a.x,height:b.y-a.y};
        };
        const contained = (a,b) => a.left>=b.left-1&&a.right<=b.right+1&&a.bottom>=b.bottom-1&&a.top<=b.top+1;
        const artAboveDish = (icon,dish) => bounds(icon).bottom>=bounds(dish).top-1;
        const descendant = (n,name) => f.nodes(n).find(n=>n.name===name);
        if(name==='tools'||name==='backpack') {
            const rows=name==='tools'?f.find('Products').children:f.find('BagItems').children.filter(n=>!n.getChildByName('PortraitRim'));
            return {items:rows.map(n=>{const icon=n.getChildByName('Icon'),dish=n.getChildByName(name==='tools'?'ItemDish':'Dish');return {
                compact:bounds(icon).width<bounds(n).width*.55,
                artAboveDish:artAboveDish(icon,dish),
                iconInsideCard:contained(bounds(icon),bounds(n))
            };})};
        }
        if(name==='stamina') return {items:f.h().root.getComponentsInChildren('ShopProductItem').filter(c=>c.node.activeInHierarchy).map(c=>{
            const art=c.illustrations.find(n=>n.active).getChildByName('OfferArt');return {
                compact:bounds(art).height<bounds(c.node).height*.7,
                artAboveDish:artAboveDish(art,c.node.getChildByName('ItemDish'))
            };
        })};
        if(name==='daily') return {items:f.find('Entries').children.map(n=>({
            compact:bounds(n.getChildByName('Icon')).height<bounds(n).height*.8,
            insideRow:contained(bounds(n.getChildByName('Icon')),bounds(n))
        }))};
        if(name==='tasks') {
            const shell=f.h().modal.getComponent('GrowthDialogShell'),frame=shell.frame;
            const art=f.nodes(frame.node).find(n=>n.name==='CloudTitle'),a=bounds(art),t=bounds(frame.titleLabel.node);
            return {titleInsidePlaque:contained(t,a),titleAboveTassel:(t.top+t.bottom)/2>a.bottom+a.height*.55};
        }
        return {};
    }, name);
    if(evidence.items)assert.ok(evidence.items.length&&evidence.items.every(r=>Object.values(r).every(Boolean)),JSON.stringify(evidence));
    else assert.ok(Object.values(evidence).every(Boolean),JSON.stringify(evidence));
    if(name==='tasks') {
        const kept=await page.evaluate(()=>{
            const frame=f.h().modal.getComponent('GrowthDialogShell').frame;
            const original={x:frame.titleOffset.x,y:frame.titleOffset.y,font:frame.titleLabel.fontSize};
            const before=frame.titleArea.position.clone();frame.titleOffset.x+=4;frame.titleOffset.y+=3;frame.titleLabel.fontSize+=1;
            frame.rebuild();f.h().editorView.flush();frame.rebuild();
            const kept=Math.abs(frame.titleArea.position.x-before.x-4)<.01&&Math.abs(frame.titleArea.position.y-before.y-3)<.01&&frame.titleLabel.fontSize===original.font+1;
            frame.titleOffset.set(original.x,original.y);frame.titleLabel.fontSize=original.font;frame.rebuild();return kept;
        });
        assert.ok(kept,'Inspector title offset and font edits must survive shell reflow.');
        evidence.authoredOffsetAndFontPreserved=true;
    }
    return {page:name,check:'compact-artwork-and-clear-spacing',status:'passed',evidence};
}
module.exports={checkPavilionDensity};
