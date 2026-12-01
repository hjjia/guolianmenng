import { PresentationStyle, PRESENTATION_STYLES } from '../../themes/PresentationCatalog';
import { Color, Graphics, Label, LabelOutline, Node, Sprite, SpriteFrame, tween, Tween, UITransform, Vec3 } from 'cc';
import { applyGameFont, isEditorUI } from './EditorUI';

interface GameSkin { panel: SpriteFrame; plaque: SpriteFrame; primary: SpriteFrame; secondary: SpriteFrame; modal: SpriteFrame; star: SpriteFrame; starEmpty:SpriteFrame; energy:SpriteFrame; presentation:PresentationStyle; }
let skin: GameSkin | null = null;

/** The active screen installs its skin after loading its own asset bundle. */
export function installGameSkin(value: GameSkin | null): void { skin = value; }

export function gameStyle():PresentationStyle{return skin?.presentation||PRESENTATION_STYLES.fruit;}

function paletteColor(hex:string):string{
    if(!skin)return hex;const style=gameStyle();
    if(['#713D1E','#6D3415','#6C3414','#80512A','#814725','#815026','#8C5724','#79522B','#713D1E','#77401C'].includes(hex))return style.ink;
    if(['#977044','#AA7B3E','#9A7D46','#A47943','#95602D','#A27F47'].includes(hex))return style.muted;
    if(['#8A9D66','#8A9A59','#92A46B','#587E47','#5F8A48','#71964B','#7D9A55','#AD864B','#A76A25','#A8894F','#A27C48'].includes(hex))return style.muted;
    if(['#DCE4BA','#8FC15B'].includes(hex))return hex==='#8FC15B'?style.energy:style.rim;
    if(['#ECF2CF','#ECF3D2','#DDF5ED'].includes(hex))return style.face;
    if(['#FFF3CC','#FFF3D0','#FFF0C5','#FFF2CE','#FFF7DE','#FFEDBA'].includes(hex))return style.face;
    if(['#E9AD55','#D5AA54','#D99443','#EAC67C','#DBBD77'].includes(hex))return style.rim;
    return hex;
}

export function color(hex: string, alpha = 255): Color {
    const number = parseInt(paletteColor(hex).replace('#', ''), 16);
    return new Color(number >> 16 & 255, number >> 8 & 255, number & 255, alpha);
}

export function uiNode(name: string, parent: Node, width: number, height: number, x = 0, y = 0): Node {
    const existing = parent.children.find(child => child.name === name && isEditorUI(child));
    if (existing) { existing.active = true; return existing; }
    const node = new Node(name); node.layer = parent.layer; parent.addChild(node);
    node.addComponent(UITransform).setContentSize(width, height); node.setPosition(x, y, 0);
    return node;
}

export function roundRect(node: Node, width: number, height: number, fill: string, radius = 20, alpha = 255,
    stroke?: string): Graphics {
    const graphics = node.getComponent(Graphics) || node.addComponent(Graphics); graphics.clear();
    if (isEditorUI(node)) { const box=node.getComponent(UITransform)!; width=box.width; height=box.height; }
    graphics.fillColor = color(fill, alpha);
    graphics.roundRect(-width / 2, -height / 2, width, height, radius); graphics.fill();
    if (stroke) {
        graphics.lineWidth = 1.5; graphics.strokeColor = color(stroke);
        graphics.roundRect(-width / 2, -height / 2, width, height, radius); graphics.stroke();
    }
    return graphics;
}

export function card(name: string, parent: Node, width: number, height: number, x: number, y: number,
    fill = '#FFF3CC', radius = 22): Node {
    const node = uiNode(name, parent, width, height, x, y);
    roundRect(uiNode('Shadow', node, width, height, 0, -4), width, height, '#754018', radius, 65);
    roundRect(uiNode('Rim', node, width, height), width, height, '#E9AD55', radius, 255, '#FFF5CB');
    roundRect(uiNode('Surface', node, width - 5, height - 5, 0, 1), width - 5, height - 5, fill, Math.max(2, radius - 2), 255, '#FFF9E5');
    for(const name of ['Surface','Rim','Shadow'])node.getChildByName(name)!.setSiblingIndex(0);
    return node;
}

export function woodPanel(name: string, parent: Node, width: number, height: number, x = 0, y = 0): Node {
    const node = uiNode(name, parent, width, height, x, y);
    // Keep text surfaces opaque even where the generated frame's center has translucent pixels.
    roundRect(uiNode('CreamBacking', node, width - 12, height - 12), width - 12, height - 12, '#FFF0C5', Math.min(24, height / 4));
    if (skin) {
        slicedPicture('WoodFrame', node, skin.panel, width, height, 192);
    } else roundRect(node, width, height, '#FFF2CE', 28, 255, '#D99443');
    return node;
}

export function plaque(name: string, parent: Node, width: number, height: number, x = 0, y = 0): Node {
    const node = uiNode(name, parent, width, height, x, y);
    if (skin) {
        // Flowers, shells and carved ornaments belong to the illustration, including its center.
        // Nine-slicing that center stretches the artwork even when the end caps are preserved.
        containedPicture('WoodSign', node, skin.plaque, width, height);
    }
    else roundRect(node, width, height, '#FFC972', 18, 255, '#C78435');
    return node;
}

/** Quiet score/reward backing; decorative title artwork must never become a thin score strip. */
export function scorePlate(name: string, parent: Node, width: number, height: number, x = 0, y = 0): Node {
    const node = uiNode(name, parent, width, height, x, y);
    if (skin) {
        const bounds=node.getComponent(UITransform)!;width=bounds.width;height=bounds.height;
        const scale = height / skin.secondary.originalSize.height;
        const face = picture('ScoreFace', node, skin.secondary, width / scale, skin.secondary.originalSize.height);
        face.node.getComponent(UITransform)!.setContentSize(width/scale,skin.secondary.originalSize.height);
        face.type = Sprite.Type.SLICED;face.node.setScale(scale, scale, 1);
    } else roundRect(node, width, height, '#FFF3CC', height / 2);
    return node;
}

/** Stretch the plain shelf center while preserving illustrated end caps at a uniform scale. */
export function shelfPicture(name:string,parent:Node,frame:SpriteFrame,width:number,height:number,x=0,y=0):Sprite{
    const existing=parent.getChildByName(name);
    if(existing&&isEditorUI(existing)){const box=existing.getComponent(UITransform)!;width=box.width*existing.scale.x;height=box.height*existing.scale.y;}
    const scale=height/frame.originalSize.height;
    const face=picture(name,parent,frame,width/scale,frame.originalSize.height,x,y);
    face.node.getComponent(UITransform)!.setContentSize(width/scale,frame.originalSize.height);
    face.node.setScale(scale,scale,1);face.type=Sprite.Type.SLICED;return face;
}

export function softPanel(name: string, parent: Node, width: number, height: number, x = 0, y = 0): Node {
    const node = uiNode(name, parent, width, height, x, y);
    roundRect(uiNode('SoftShadow', node, width - 8, height - 8, 0, -5), width - 8, height - 8, '#704321', 30, 65);
    roundRect(uiNode('CreamFace', node, width - 14, height - 14), width - 14, height - 14, '#FFF3D0', 30);
    if (skin) slicedPicture('PetalRim', node, skin.modal, width, height, 224);
    for(const name of ['CreamFace','SoftShadow'])node.getChildByName(name)!.setSiblingIndex(0);
    return node;
}

/** Small HUD targets use a quiet count tag; dialog targets retain their larger badge. */
export function goalToken(name: string, parent: Node, frame: SpriteFrame, remaining: number,
    x: number, y: number, size = 112, progressText?: string): Node {
    const node = uiNode(name, parent, size, size, x, y);
    picture('Fruit', node, frame, size);
    const compact = size <= 90, value = progressText ?? (remaining === 0 ? '✓' : String(remaining));
    const badgeSize = size > 130 ? 42 : 32;
    const width = compact ? Math.max(26, value.length * 9 + 10) : badgeSize;
    const height = compact ? 22 : badgeSize;
    const badge = uiNode('RemainingBadge', node, width, height, size * (compact ? .28 : .22), -size * (compact ? .2 : .22));
    if (compact) {
        const style = gameStyle(), g = badge.getComponent(Graphics) || badge.addComponent(Graphics);
        g.clear();g.fillColor = color(style.shadow, 35);
        g.roundRect(-width / 2, -height / 2 - 1.5, width, height, 7);g.fill();
        g.fillColor = color(remaining === 0 ? '#447B3D' : '#FFF8E7');
        g.roundRect(-width / 2, -height / 2, width, height, 7);g.fill();
        g.strokeColor = color(remaining === 0 ? '#396C35' : style.rim, 175);g.lineWidth = .8;
        g.roundRect(-width / 2, -height / 2, width, height, 7);g.stroke();
    } else roundRect(badge, width, height, remaining === 0 ? '#6BAF36' : '#FFF7DE', badgeSize/2, 255, '#D5AA54');
    const count = text('Remaining', badge, value, 0, compact ? 0 : 1, compact ? 16 : size>130?25:20, compact ? width - 6 : width,
        remaining === 0 ? '#FFFFFF' : '#815026');
    if (compact) {count.node.getComponent(UITransform)!.setContentSize(width - 6, height);count.lineHeight = 20;}
    return node;
}

export function text(name: string, parent: Node, value: string, x: number, y: number, size = 22,
    width = 300, ink = '#713D1E', align = Label.HorizontalAlign.CENTER): Label {
    const height = Math.max(size * 1.8, (size + 6) * value.split('\n').length);
    const node=uiNode(name,parent,width,height,x,y),existing=node.getComponent(Label);
    const label = existing || node.addComponent(Label);
    label.string = value;
    if (!isEditorUI(node)) { label.fontSize = size; label.lineHeight = size + 8; }
    if (!isEditorUI(node)) {
        label.color = color(ink);
        label.horizontalAlign = align; label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.SHRINK;
    }
    return applyGameFont(label);
}

export function outlined(label: Label, ink = '#70401C', width = 2): Label {
    const outline = label.node.getComponent(LabelOutline) || label.node.addComponent(LabelOutline); outline.color = color(ink); outline.width = width;
    return label;
}

export function picture(name: string, parent: Node, frame: SpriteFrame | null, width: number, height = width,
    x = 0, y = 0): Sprite {
    const node=uiNode(name,parent,width,height,x,y);
    const sprite = node.getComponent(Sprite) || node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false; sprite.spriteFrame = frame;
    return sprite;
}

/** Fit authored icons inside a bounding box without turning wide tools into square sprites. */
const authoredImageBounds=new WeakMap<Node,{width:number;height:number}>();
export function containedPicture(name: string, parent: Node, frame: SpriteFrame, width: number, height = width,
    x = 0, y = 0): Sprite {
    const existing=parent.getChildByName(name);
    if(existing&&isEditorUI(existing)){
        let bounds=authoredImageBounds.get(existing);
        if(!bounds){const box=existing.getComponent(UITransform)!;bounds={width:box.width,height:box.height};authoredImageBounds.set(existing,bounds);}
        const scale=Math.min(bounds.width/frame.originalSize.width,bounds.height/frame.originalSize.height);
        const sprite=picture(name,parent,frame,width,height,x,y);
        existing.getComponent(UITransform)!.setContentSize(frame.originalSize.width*scale,frame.originalSize.height*scale);
        return sprite;
    }
    const original = frame.originalSize;
    const scale = Math.min(width / original.width, height / original.height);
    return picture(name, parent, frame, original.width * scale, original.height * scale, x, y);
}

function slicedPicture(name: string, parent: Node, frame: SpriteFrame, width: number, height: number, referenceWidth: number): Sprite {
    // Nine-slice borders are source pixels in Creator. Normalize their scale for large generated masters.
    const scale = referenceWidth / frame.originalSize.width;
    const sprite = picture(name, parent, frame, width / scale, height / scale);
    sprite.type = Sprite.Type.SLICED; if(!isEditorUI(sprite.node))sprite.node.setScale(scale, scale, 1); return sprite;
}

/** Native bevel for badges and secondary controls. The primary action uses an authored sprite. */
export function jewel(node: Node, width: number, height: number, tone: 'aqua' | 'gold' | 'green' = 'aqua', radius = 18): void {
    const style=gameStyle();
    const colors = tone === 'aqua' ? [style.shadow, style.accent, style.glow]
        : tone === 'green' ? ['#2B8C13', '#62D82C', '#DBFF8D'] : ['#CF7C21', '#FFCD5A', '#FFF6B8'];
    roundRect(uiNode('Depth', node, width, height, 0, -3), width, height, colors[0], radius, 255, '#FFF5CF');
    roundRect(uiNode('Color', node, width - 5, height - 5, 0, 1), width - 5, height - 5, colors[1], radius - 2, 255, colors[2]);
    roundRect(uiNode('Gloss', node, width - 14, height * 0.36, 0, height * 0.23), width - 14, height * 0.36, colors[2], Math.min(radius - 4, height * 0.17), 125);
    for(const name of ['Gloss','Color','Depth'])node.getChildByName(name)!.setSiblingIndex(0);
}

const presses=new WeakMap<Node,{start:()=>void;cancel:()=>void;end:()=>void}>();
export function pressable(node: Node, action: () => void, enabled = true): void {
    const previous=presses.get(node);
    if(previous){node.off(Node.EventType.TOUCH_START,previous.start);node.off(Node.EventType.TOUCH_CANCEL,previous.cancel);node.off(Node.EventType.TOUCH_END,previous.end);}
    const reset = (): void => { Tween.stopAllByTarget(node); node.setScale(1, 1, 1); };
    const start=():void=>{if(enabled){reset();node.setScale(.96,.96,1);}},end=():void=>{reset();if(enabled)action();};
    presses.set(node,{start,cancel:reset,end});
    node.on(Node.EventType.TOUCH_START,start);node.on(Node.EventType.TOUCH_CANCEL,reset);node.on(Node.EventType.TOUCH_END,end);
}

export function button(name: string, parent: Node, value: string, x: number, y: number, width: number, height: number,
    action: () => void, options: { primary?: boolean; enabled?: boolean; fontSize?: number; aqua?: boolean;
        icon?: 'play' | 'retry' | 'map' | 'back' | 'next'; iconRight?:boolean;face?:SpriteFrame } = {}): Node {
    const enabled = options.enabled !== false;
    const node = uiNode(name, parent, width, height, x, y);
    const bounds=node.getComponent(UITransform)!;width=bounds.width;height=bounds.height;
    if (enabled && skin && !options.aqua) {
        // Match source height, then stretch only the center. End caps retain their original circular proportions.
        const frame = options.face || (options.primary ? skin.primary : skin.secondary);
        const scale = height / frame.originalSize.height;
        const face = picture('Face', node, frame, width / scale, frame.originalSize.height);
        face.node.getComponent(UITransform)!.setContentSize(width/scale,frame.originalSize.height);
        face.type = Sprite.Type.SLICED;face.node.setScale(scale, scale, 1);
    } else if (enabled && options.aqua) jewel(node, width, height, 'aqua', Math.min(height / 2, 22));
    else {
        const radius = Math.min(21, height / 2);
        roundRect(uiNode('Depth', node, width, height - 2, 0, -4), width, height - 2, enabled ? '#B7803C' : '#AAA899', radius, 255, '#FFF5DA');
        roundRect(uiNode('Face', node, width - 3, height - 9, 0, 2), width - 3, height - 9, enabled ? '#FFE4A1' : '#D5D3C2', radius - 1, 255, '#DFA757');
        roundRect(uiNode('Highlight', node, width - 13, height * 0.29, 0, height * 0.25), width - 13, height * 0.29, '#FFF9DF', 12, 180);
    }
    const label = text('Label', node, value, 0, 2, options.fontSize || 28, width - 30,
        !enabled ? '#88836E' : options.primary || options.aqua ? '#FFFFFF' : '#814725');
    if (enabled && (options.primary || options.aqua)) outlined(label, gameStyle().shadow, 2);
    if (options.icon) {
        // Measure the actual localized caption. Icon and text form one centered group.
        label.overflow = Label.Overflow.NONE; label.updateRenderData(true);
        const transform = label.node.getComponent(UITransform)!;
        const textWidth = Math.min(transform.width, Math.max(1, width - 86));
        label.overflow = Label.Overflow.SHRINK; transform.setContentSize(textWidth, transform.height);
        const groupWidth = textWidth + 42;
        label.node.setPosition(options.iconRight?-21:21, 2, 0);
        const icon = uiNode('ActionIcon', node, 30, 30, options.iconRight?groupWidth/2-15:-groupWidth / 2 + 15, 2);
        icon.setPosition(options.iconRight?groupWidth/2-15:-groupWidth/2+15,2,0);
        actionGlyph(icon, options.icon, options.primary || options.aqua ? '#FFFFFF' : '#915C2C');
    }
    pressable(node, action, enabled);
    return node;
}

const glyphGraphics=new WeakMap<Node,Graphics>();
export function actionGlyph(node: Node, kind: 'play' | 'retry' | 'map' | 'back' | 'next', ink = '#FFFFFF'): void {
    let g=glyphGraphics.get(node);
    if(!g||!g.isValid){const target=node.getComponent(Graphics)?uiNode('Glyph',node,30,30):node;g=target.addComponent(Graphics);glyphGraphics.set(node,g);}
    g.clear();g.fillColor=color(ink); g.strokeColor=color(ink); g.lineWidth=4;
    g.lineJoin=Graphics.LineJoin.ROUND;g.lineCap=Graphics.LineCap.ROUND;
    if(kind==='play'){g.moveTo(-9,-13);g.lineTo(13,0);g.lineTo(-9,13);g.close();g.fill();}
    else if(kind==='retry'){
        // Explicit points keep a full circular arrow independent of the renderer's arc direction.
        for(let step=0;step<=24;step++){
            const angle=Math.PI/4+step*Math.PI*1.5/24,x=Math.cos(angle)*11,y=Math.sin(angle)*11;
            if(step===0)g.moveTo(x,y);else g.lineTo(x,y);
        }
        g.stroke();g.moveTo(12,-3);g.lineTo(1,-5);g.lineTo(9,-14);g.close();g.fill();
    }
    else if(kind==='map'){for(const x of [-13,0,13]){g.moveTo(x,x===0?-12:-7);g.lineTo(x,x===0?9:14);}g.moveTo(-13,-7);g.lineTo(0,-12);g.lineTo(13,-7);g.moveTo(-13,14);g.lineTo(0,9);g.lineTo(13,14);g.stroke();}
    else{const sign=kind==='back'?-1:1;g.moveTo(-sign*10,0);g.lineTo(sign*10,0);g.moveTo(0,10);g.lineTo(sign*10,0);g.lineTo(0,-10);g.stroke();}
}

export function displayText(label:Label):Label{
    return applyGameFont(label);
}

export function deviceGlyph(parent:Node,x=0,y=0,size=28):Node{
    if(skin)return containedPicture('DeviceEnergyGlyph',parent,skin.energy,size,size,x,y).node;
    const node=uiNode('SproutGlyph',parent,size,size,x,y),g=node.addComponent(Graphics),s=size/28;
    g.lineWidth=2.5*s;g.strokeColor=color('#739C3D');g.moveTo(0,-10*s);g.lineTo(0,7*s);g.stroke();
    g.fillColor=color('#8BC64D');g.ellipse(-6*s,2*s,7*s,4*s);g.fill();
    g.fillColor=color('#C2E782');g.ellipse(6*s,8*s,7*s,4*s);g.fill();return node;
}

/** Compatibility for the historical demo. Active UI uses the owning park's device glyph. */
export const sproutGlyph=deviceGlyph;

export function lockGlyph(parent:Node,x=0,y=0,size=28):Node{
    const node=uiNode('LockGlyph',parent,size,size,x,y),g=node.addComponent(Graphics),s=size/28;
    g.strokeColor=color('#FFF7D4');g.lineWidth=3.5*s;g.arc(0,5*s,6*s,0,Math.PI,false);g.stroke();
    g.fillColor=color('#FFF2BC');g.strokeColor=color('#9DA787');g.lineWidth=1.3*s;
    g.roundRect(-9*s,-11*s,18*s,16*s,4*s);g.fill();g.stroke();
    g.fillColor=color('#89967B');g.circle(0,-2*s,2.1*s);g.fill();g.roundRect(-1*s,-7*s,2*s,5*s,s);g.fill();return node;
}

/** Preferences are rows with small value controls, leaving the large buttons for navigation. */
export function settingRow(name: string, parent: Node, label: string, value: string, y: number,
    action: () => void, toggle?: boolean): Node {
    const node = uiNode(name, parent, 464, 64, 0, y);
    roundRect(node, 464, 64, '#FFEDBA', 17, 255, '#EAC67C');
    text('SettingLabel', node, label, -100, 1, 23, 218, '#80512A', Label.HorizontalAlign.LEFT);
    const control = uiNode('ValueControl', node, 122, 42, 154, 1);
    if (toggle !== undefined) {
        roundRect(control, 84, 38, toggle ? gameStyle().accent : '#C3B796', 19, 255, '#FFF8DA');
        const knob = uiNode('ToggleKnob', control, 32, 32, toggle ? 21 : -21, 1);
        roundRect(knob, 32, 32, '#FFFEF0', 16, 255, '#E1D2A1');
    } else {
        // The bundled Ma Shan Zheng font includes ASCII >, but not U+203A.
        text('SettingValue', control, value + '  >', 0, 1, 20, 136, '#AA7B3E');
    }
    pressable(node, action); return node;
}

export function star(name: string, parent: Node, x: number, y: number, radius: number, lit: boolean): Node {
    const node = uiNode(name, parent, radius * 2, radius * 2, x, y);
    if (skin) {
        if (lit) {
            const halo = uiNode('StarGlow', node, radius * 3, radius * 3).addComponent(Graphics);
            for (let ring = 6; ring > 0; ring--) {
                halo.fillColor = color(gameStyle().glow, 5 + (6 - ring) * 3);
                halo.circle(0, 0, radius * (.65 + ring * .12)); halo.fill();
            }
            halo.strokeColor = color('#FFF8D6', 155); halo.lineWidth = Math.max(1, radius * .025);
            for (const [dx, dy] of [[-.9, .7], [.85, .8], [.92, -.55]]) {
                const sx = dx * radius, sy = dy * radius, length = radius * .12;
                halo.moveTo(sx - length, sy); halo.lineTo(sx + length, sy);
                halo.moveTo(sx, sy - length); halo.lineTo(sx, sy + length);
            }
            halo.stroke();
        }
        containedPicture('SoftStar', node, lit?skin.star:skin.starEmpty, radius * 2);
    }
    return node;
}

export function appear(node: Node, delay = 0, scale = 1): void {
    node.setScale(0.85 * scale, 0.85 * scale, 1);
    tween(node).delay(delay).to(0.28, { scale: new Vec3(scale, scale, 1) }, { easing: 'backOut' }).start();
}
