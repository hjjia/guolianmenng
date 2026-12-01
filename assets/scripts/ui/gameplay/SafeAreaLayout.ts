import { Node, sys, UITransform, view, Widget } from 'cc';
import { screenInsets, ScreenInsets } from './SafeAreaGeometry';

interface WechatWindow {
    getWindowInfo?: () => { windowWidth: number; windowHeight: number };
    getSystemInfoSync?: () => { windowWidth: number; windowHeight: number };
    getMenuButtonBoundingClientRect?: () => { bottom: number; height: number };
}

export function currentScreenInsets(): ScreenInsets {
    const size = view.getVisibleSize(), safe = sys.getSafeAreaRect();
    const wx = (globalThis as unknown as { wx?: WechatWindow }).wx;
    try {
        const window = wx?.getWindowInfo?.() || wx?.getSystemInfoSync?.();
        return screenInsets(size, safe, window && { width: window.windowWidth, height: window.windowHeight }, wx?.getMenuButtonBoundingClientRect?.());
    } catch { return screenInsets(size, safe); }
}

/** Fixed HUD artwork has transparent edge padding; reclaim it while retaining notch and gesture clearance. */
export function currentHudInsets(): ScreenInsets {
    const insets = currentScreenInsets(), size = view.getVisibleSize(), safe = sys.getSafeAreaRect();
    const notchTop = Math.max(0, size.height - safe.y - safe.height);
    return { ...insets, top: Math.max(notchTop, insets.top - 16), bottom: Math.max(insets.bottom / 2, insets.bottom - 32) };
}

const authoredOffsets = new WeakMap<Widget, ScreenInsets>();
const authoredTitleOffsets = new WeakMap<Node, number>();
function releaseWidget(node: Node): void {
    const widget = node.getComponent(Widget); if (!widget) return;
    // Cocos updateAlignment() also aligns disabled ancestors; clear the constraints before taking ownership.
    widget.enabled = false;
    widget.isAlignTop = widget.isAlignBottom = widget.isAlignLeft = widget.isAlignRight = false;
    widget.isAlignHorizontalCenter = widget.isAlignVerticalCenter = false;
}
/** Keep authored spacing and avoid accumulating offsets on resize or scene refresh. */
export function insetWidget(node: Node | null, insets = currentScreenInsets()): void {
    const widget = node?.getComponent(Widget); if (!widget || !node) return;
    let base = authoredOffsets.get(widget);
    if (!base) { base = { top: widget.top, bottom: widget.bottom, left: widget.left, right: widget.right }; authoredOffsets.set(widget, base); }
    if (widget.isAlignTop) widget.top = base.top + insets.top;
    if (widget.isAlignBottom) widget.bottom = base.bottom + insets.bottom;
    if (widget.isAlignLeft) widget.left = base.left + insets.left;
    if (widget.isAlignRight) widget.right = base.right + insets.right;
    node.getComponentsInChildren(Widget).forEach(child => child.updateAlignment());
}

/** Move only fixed map controls; terrain and scroll viewports keep their full-screen coverage. */
export function layoutMapSafeArea(canvas: Node): void {
    const header = canvas.getComponentInChildren('MapHeaderView') as { fullSafeArea?: boolean } | null;
    const insets = header?.fullSafeArea ? currentScreenInsets() : currentHudInsets(), roots = new Set<Node>();
    for (const name of ['MapHeaderView', 'MapContinueView', 'MapSideActionsView'])
        canvas.getComponentsInChildren(name).forEach(component => roots.add(component.node));
    for (const name of ['AtlasHeading', 'LocateProgress']) { const node = canvas.getChildByName(name); if (node) roots.add(node); }
    const status = canvas.getChildByPath('FixedUI/GardenMapStatus'); if (status) roots.add(status);
    roots.forEach(node => insetWidget(node, insets));
}

/** Fit a shop/backpack's authored 720×1280 content inside the safe area, extending its backdrop to the screen. */
export function layoutSafePage(root: Node, backgroundName: string): void {
    const size = view.getVisibleSize(), insets = currentHudInsets();
    const width = size.width - insets.left - insets.right, height = size.height - insets.top - insets.bottom;
    const scale = Math.min(1, width / 720, height / 1280);
    releaseWidget(root);
    root.setScale(scale, scale, 1);
    root.setPosition((insets.left - insets.right) / 2, (insets.bottom - insets.top) / 2);
    root.getComponent(UITransform)!.setContentSize(720, height / scale);
    root.getComponentsInChildren(Widget).forEach(child => child.updateAlignment());
    const background = root.getChildByName(backgroundName);
    if (background) {
        releaseWidget(background);
        background.setPosition(-root.position.x / scale, -root.position.y / scale);
        background.getComponent(UITransform)!.setContentSize(size.width / scale, size.height / scale);
        // The sliced backdrop preserves its 435px top artwork. Anchor the title to that wooden sign.
        const title = root.getChildByName(backgroundName.replace('Background', 'Title'));
        const titleBox = title?.getComponent(UITransform), titleWidget = title?.getComponent(Widget);
        if (title && titleBox) {
            let down = authoredTitleOffsets.get(title);
            if (down === undefined) {
                down = (titleWidget?.top ?? 281) + titleBox.height * (1 - titleBox.anchorY);
                authoredTitleOffsets.set(title, down);
            }
            releaseWidget(title);
            title.setPosition(background.position.x, background.position.y + size.height / scale / 2 - down);
        }
    }
}
