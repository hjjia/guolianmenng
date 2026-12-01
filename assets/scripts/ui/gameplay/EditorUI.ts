import { Font, instantiate, isValid, Label, Node, Prefab, Widget } from 'cc';

// Prefabs own geometry and type sizes; runtime labels use the same project font.
const authored = new WeakSet<Node>();
const templates = new Map<string, Prefab>();
let titleFont: Font | null = null;
const awaitingFont=new Set<Label>();

export function markEditorUI(root: Node): void {
    authored.add(root);
    for (const child of root.children) markEditorUI(child);
}
export function isEditorUI(node: Node): boolean { return authored.has(node); }
export function installEditorTemplate(name: string, prefab: Prefab): void { templates.set(name, prefab); }
export function installTitleFont(font: Font): void {
    titleFont = font;
    for(const label of Array.from(awaitingFont))if(isValid(label,true)&&label.node&&isValid(label.node,true))applyGameFont(label);
    awaitingFont.clear();
}
export function editorTitleFont(): Font | null { return titleFont; }
/** Static prefabs and labels created at runtime share the same font and natural weight. */
export function applyGameFont(label:Label):Label{
    label.isBold=false;
    if(titleFont){label.font=titleFont;label.useSystemFont=false;label.fontFamily='Ma Shan Zheng';}
    else if(!awaitingFont.has(label)){
        awaitingFont.add(label);
        label.node.once(Node.EventType.NODE_DESTROYED,()=>awaitingFont.delete(label));
    }
    return label;
}
export function editorTemplate(name: string, parent: Node): Node | null {
    const prefab = templates.get(name); if (!prefab) return null;
    const root = instantiate(prefab);
    if(name.startsWith('DialogFrame'))root.name='DialogPanel';
    parent.addChild(root); markEditorUI(root); return root;
}
export function clearGeneratedUI(parent: Node): void {
    for (const child of parent.children.slice()) {
        if(isEditorUI(child))clearGeneratedUI(child);
        else { child.active = false; child.removeFromParent(); child.destroy(); }
    }
}
/** A mechanic changes its data/state; authored children remain available for the next render. */
export function prepareMechanicHeader(root: Node): void {
    clearGeneratedUI(root);
    root.children.forEach(child => { child.active = false; });
}
export function alignEditorUI(root: Node): void {
    root.getComponentsInChildren(Widget).forEach(widget => widget.updateAlignment());
}
