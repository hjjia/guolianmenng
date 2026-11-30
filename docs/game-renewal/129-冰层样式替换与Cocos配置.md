# 冰层样式替换与 Cocos 配置

按确认稿替换单层和双层冰：圆角、透明冰面、局部霜花；双层保留两片叠层和更厚的正面及右下侧壁。水果由真实棋子呈现，冰层素材不包含水果。

## 普通格子底色调整

冰层接入后，原有青色玻璃格子与冰层过于接近。果园普通格子现已改成低饱和暖米杏色，减弱玻璃高光，使普通底座和蓝白冰层更容易区分。替换资产为 `assets/bundles/theme-fruit/ui/cell.webp`，保持原有 236×234 尺寸、透明背景及 SpriteFrame UUID；颜色直接来自美术资产，脚本没有叠加染色。

只调整果园普通底座，没有修改水果、冰层、森林/海洋素材、布局或玩法。web-mobile 与 wechatgame 构建、真实破冰和配置保留浏览器回归均通过。素材由内置 image_gen 编辑生成，[完整提示词与转换记录](inventory/orchard-warm-cell-2026-11-21.json)。同一试玩局的前后截图保存在本地 `output/orchard-cell-warm-v1/before.png` 与 `after.png`。

## 原生资产与维护入口

| 修改内容 | Cocos 资产 |
| --- | --- |
| 单层贴图 | `assets/bundles/gameplay-ui/global/frost_one.webp` |
| 双层贴图 | `assets/bundles/gameplay-ui/global/frost_two.webp` |
| 层级、单/双层位置、尺寸、缩放、Sprite 颜色 | `assets/bundles/gameplay-ui/battle/IceCover.prefab` 的 `SingleLayer` / `DoubleLayer` |
| 单层冰面材质 | `assets/bundles/gameplay-ui/battle/IceSingle.mtl` |
| 双层冰面材质 | `assets/bundles/gameplay-ui/battle/IceDouble.mtl` |
| 透明冰面及边缘呈现 | `assets/bundles/gameplay-ui/battle/IceSurface.effect` |

在 Prefab 根节点的 `IceCoverView.previewLayers` 选择 Single / Double，可直接预览。两张贴图保持原有 UUID 与 SpriteFrame UUID；运行资源均为 256×256 无损 WebP。

材质参数由 Inspector 持有：

- `surfaceParams.x`：正面透明度上限，单层默认 0.24，双层默认 0.38。保留水果辨识度。
- `surfaceParams.y/z`：白色高光亮度起止值；`w`：透明边缘裁剪阈值。
- `faceBox`：正面冰层的 UV 中心及半宽高，换图时用于匹配正面区域。
- `rimParams.x/y`：侧壁增厚区起止位置；`z`：侧壁最大不透明度。

`IceCoverView` 只根据剩余 HP 切换原生节点，不写入尺寸、颜色、贴图或材质参数。棋盘按格子动态定位实例；缩略图与说明示例从原生根节点尺寸计算适配比例。棋盘、开局缩略图、破冰说明共用同一模板，旧 `drawFrozenIce` 程序绘制已删除。

资源由 `GameplayAssets` 持有、复用和释放。未改关卡、破冰规则、进度、奖励、存档格式。

## 冰层初次接入效果

以下是普通底色调整前的冰层接入截图；当前普通底色以暖米杏色版本为准。

![双层与单层冰对照，来自实际破冰说明](designs/ice-cover-v2/help.png)

![第161关实际双层冰](designs/ice-cover-v2/battle-double.png)

## 验证

`npm run test:ice-cover:browser` 在真实 Battle 场景中验证：

1. 锤子命中双层冰：HP 2 → 1，显示单层；第二次命中清除冰层。
2. 第一次命中后刷新并继续，棋盘、局次及单层状态保持一致。
3. 修改原生节点尺寸、位置、颜色和材质透明度，重复渲染、切换层数、适配 360×640 / 390×844 / 430×932 后仍保留配置，且不改变棋盘数据。
4. 破冰说明和关卡缩略图复用原生模板；冰层实例没有 Graphics 叠画。
5. 测试使用独立存档，正式存档保持不变；没有页面、材质或资源加载错误。

另已通过 563 项规则测试、Cocos 类型检查、三园正式路线浏览器回归、web-mobile 和 wechatgame 本地构建。微信版本尚未上传。

本地冰层试玩：<http://127.0.0.1:8789/?orchardTest=frozen>，点击“开始游戏”，再点“继续冒险”。

## 素材生成记录

工具：内置 `image_gen`，以已确认的加厚预览为参考，每种冰层单独生成，均启用 `transparent_background: true`。本地原始产物位于 `output/ice-layer-v2/frost_one-source.png` 和 `frost_two-source.png`；项目实际消费上述 WebP。使用 `cwebp -lossless -q 100 -exact -resize 256 256` 转换运行格式。

最终提示词要求：

> 生成可直接覆盖真实水果棋子的空冰层素材。参考确认稿，正面视角、圆角正方形、浅蓝透明玻璃冰面、休闲游戏手绘质感、左上白色高光、少量角落霜花。单张透明画布，主体占中央约 88%，保留约 6% 外边距。不得包含水果、叶子、文字、棋盘、背景、地面、金属或大颗冰晶。冰面中心低透明度，侧壁和高光更实。

> 单层：提取参考图左侧冰层，薄而精致的单圈边缘，窄侧壁，右上和左下少量霜花，不增加第二圈。

> 双层：提取参考图右侧冰层，加厚正面与侧壁，底部和右侧明确显示两片叠层，约为单层厚度的两倍，保持相同轮廓和圆角；不得增加第三片或密集裂纹。
