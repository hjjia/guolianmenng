export interface ScreenInsets { top: number; bottom: number; left: number; right: number; }
export interface ScreenSize { width: number; height: number; }
export interface ScreenRect extends ScreenSize { x: number; y: number; }

/** Cocos uses design units and a bottom-left origin; WeChat's capsule uses window pixels from the top. */
export function screenInsets(size: ScreenSize, safe: ScreenRect, windowSize?: ScreenSize, capsule?: { bottom: number; height: number }): ScreenInsets {
    const edge = (value: number, limit: number): number => Number.isFinite(value) ? Math.max(0, Math.min(limit, value)) : 0;
    const insets = { top: edge(size.height - safe.y - safe.height, size.height), bottom: edge(safe.y, size.height),
        left: edge(safe.x, size.width), right: edge(size.width - safe.x - safe.width, size.width) };
    if (windowSize && windowSize.height > 0 && capsule && capsule.height > 0 && capsule.bottom > 0 && capsule.bottom < windowSize.height) {
        insets.top = Math.max(insets.top, (capsule.bottom + 2) * size.height / windowSize.height);
    }
    return insets;
}
