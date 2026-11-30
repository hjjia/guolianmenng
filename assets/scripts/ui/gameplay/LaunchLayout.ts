export interface LaunchInsets { top: number; bottom: number; left?: number; right?: number; }
export interface LaunchFrame { width: number; height: number; }

/** Fit editor-authored stages; individual positions, sizes and styles stay in the prefab. */
export function launchLayout(viewport: LaunchFrame, landscape: LaunchFrame, content: LaunchFrame,
    insets: LaunchInsets, maximumContentScale: number) {
    const left = Math.max(0, insets.left || 0), right = Math.max(0, insets.right || 0);
    const top = Math.max(0, insets.top), bottom = Math.max(0, insets.bottom);
    const width = Math.max(1, viewport.width - left - right), height = Math.max(1, viewport.height - top - bottom);
    return {
        landscapeScale: Math.max(viewport.width / landscape.width, viewport.height / landscape.height),
        contentScale: Math.min(maximumContentScale, width / content.width, height / content.height),
        contentX: (left - right) / 2,
        contentY: (bottom - top) / 2,
    };
}
