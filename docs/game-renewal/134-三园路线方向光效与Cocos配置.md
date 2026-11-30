# 森林救援与果园灌溉路线流光：Cocos 配置

2026-11-22：将确认的跨格连续流光接入森林救援与果园灌溉。光效位于道路底板之上、棋子与机关之下；两条浅暖白细光纹沿道路移动，穿过格间缝隙，在转弯处连续衔接。减少柔光，取消原来的箭头与起终点光环。海洋使用已有水道流水，不再叠加额外路线引导。

不修改存档、解锁、关卡、消除、机关或奖励规则；不新增教学弹窗。森林仍按现有规则寻找待救动物到营地的建议路线，灌溉仍只沿真实渠道指向未通水果树。完成、失败或不需要引导时关闭对应光效。

## Cocos 调整入口

| 内容 | 编辑入口 |
| --- | --- |
| 棋盘层级及光效与棋子的遮挡关系 | `assets/bundles/gameplay-ui/battle/GameBoardLayers.prefab`，`RouteFlow` 位于 `Tiles` 与 `Pieces` 之间；固定节点引用由 `BoardLayersView` 绑定 |
| 直路／转弯模板、主题材质、转弯半径 | `assets/bundles/gameplay-ui/route-guidance/RouteGuidance.prefab` 的 `RouteGuidanceView` |
| 直路覆盖范围、颜色叠加、偏移、角度与缩放 | `RouteGuideSegment.prefab` 的 UITransform、Transform、Sprite |
| 转弯覆盖范围、颜色叠加、偏移、角度与缩放 | `RouteGuideCorner.prefab` 的 UITransform、Transform、Sprite |
| 森林／灌溉颜色与总体强度 | 同目录 `ForestRouteGlow.mtl`、`BrookRouteGlow.mtl` 的 `flowColor` |
| 流速、亮段间距、未通路亮度、初始相位 | 材质 `flowParams` 的 x／y／z／w |
| 两条光纹距道路中心距离、亮芯宽度平方、柔光宽度平方、轻微摆动幅度 | 材质 `strandParams` 的 x／y／z／w |
| 亮芯强度、柔光强度、最低亮度、亮段收窄指数 | 材质 `lightParams` 的 x／y／z／w |
| 摆动频率、两侧相位差、整条路线两端渐隐长度、最高透明度 | 材质 `waveParams` 的 x／y／z／w |

材质距离单位为直路模板宽度，当前为 100，等于一格。默认流速约每秒半格，转弯半径为 49。调色、流速、线宽、光晕无需修改 TypeScript。只在整条路线起终点渐隐，不在每个格子或渲染分段处渐隐。

## 界面与逻辑边界

- `GameBoardLayers.prefab` 持有棋盘容器及其顺序，代码不再运行时拼装这组固定层级。
- 原生直路与转弯 Prefab 承载 Sprite，`RouteFlow.effect` 使用 GPU 时间驱动动画。没有运行时 Graphics 绘制、动态图片、序列帧或逐帧创建节点。
- `RouteFlowGeometry` 只计算道路几何、圆弧衔接和累计距离。共用直路在重叠端点处分段，避免多只动物共用路线时重复增亮。
- `RouteGuidanceView` 只实例化／复用原生模板、定位动态路段、绑定累计距离及通路状态。颜色、速度、强度等材质作者参数不由脚本覆盖。
- 转弯和直路的累计距离连续；共享路段对齐相位并只绘制一次；重绘及路线更新尽量保留已存在段的相位。
- 棋子、机关和道路光层使用真实节点遮挡，不再通过人工圆形遮罩避让动物。
- `GameplayAssets` 负责加载及持有新增 Prefab；Sprite 管理自身材质实例，场景销毁时随节点释放。

`tools/author-route-guidance.cjs` 仅负责离线原生资产准备。它识别旧箭头 schema 并迁移一次，保留资产 UUID；后续运行不覆盖编辑器已修改的 Prefab 或材质。旧海洋流水资产没有修改。

## 验证

- `npm run gameplay:typecheck`：规则与 Cocos 组件类型检查通过。
- `npm run test:gameplay`：583 项通过；新增连续距离、双向圆弧、紧邻转弯、通路状态及部分重合路段去重验证。
- `npm run gameplay:build`：Cocos 网页构建通过，构建使用隔离项目，不覆盖源资产元数据。
- `npm run test:route-guidance:browser`：森林第 20／133 关、灌溉第 171 关真实渲染通过。直路与圆弧的实际节点接点相位连续；海洋原流水存在且不叠加新光效。
- 修改原生模板高度、Sprite 色、偏移、角度、缩放、转弯半径、材质速度与颜色后，重绘、复用及 360／390／430 宽度切换仍保留修改。
- 隔离其他棋盘层后，GPU 流光自身产生真实像素变化；鼠标连线仍能推进实际一回合；测试存档哨兵保持不变，无脚本异常或资源请求失败。
- 重复运行离线资产工具后，已存在原生资产的内容保持不变。

真实录屏、截图和检查报告位于 `output/route-native-flow/`。本次只更新实现及网页测试构建，没有重新交付微信发布包。
