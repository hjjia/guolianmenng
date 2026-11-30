import { Node, screen, UITransform, view } from 'cc';
import type { ButtonRect } from '../../gameplay/platform/gameapi/wechat';

/** Native authorization hit areas use CSS pixels; Cocos screen dimensions use physical pixels. */
export function wechatProfileButtonRect(node: Node): ButtonRect {
    const rect = node.getComponent(UITransform)!.getBoundingBoxToWorld();
    const visible = view.getVisibleSize(), window = screen.windowSize, pixelRatio = screen.devicePixelRatio;
    const width = window.width / pixelRatio, height = window.height / pixelRatio;
    return { left: rect.x / visible.width * width, top: (visible.height - rect.y - rect.height) / visible.height * height,
        width: rect.width / visible.width * width, height: rect.height / visible.height * height };
}
