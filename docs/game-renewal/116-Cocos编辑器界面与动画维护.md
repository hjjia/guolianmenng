# Cocos编辑器界面与动画维护

商店已接入竖向分类和完整单商品Prefab，当前商店维护入口以[117](117-商店分类与商品Prefab维护.md)为准。下文三拱展架和双格货架描述保留早期实施记录；背包、营地、工坊与动画的维护方式继续有效。

上一版Shop、Backpack、Camp由GrowthPainter在运行时拼出节点，动画使用Tween。这种实现已撤换。本轮界面的固定节点保存到场景/Prefab，物品由物品Prefab实例化，排布使用Layout/Widget，新增动画使用Cocos AnimationClip。

## 打开与预览

双击以下场景，无需运行游戏即可看到已保存的UI节点：

| 场景 | Canvas下的界面根节点 | 对应界面Prefab |
| --- | --- | --- |
| `assets/scenes/Shop.scene` | `ShopUI` | `assets/bundles/growth-ui/prefabs/ShopUI.prefab` |
| `assets/scenes/Backpack.scene` | `BackpackUI` | `assets/bundles/growth-ui/prefabs/BackpackUI.prefab` |
| `assets/scenes/Camp.scene` | `CampUI` | `assets/bundles/growth-ui/prefabs/CampUI.prefab` |

选中界面根节点，在Inspector的`GrowthEditorView → Preview Page`切换预览。Shop可选补给、工坊、旧藏工坊、收藏；Camp可选营地、花轮、任务、委托、礼物、纪念。此选项仅用于编辑器预览，玩家进入哪个页面仍由导航与存档决定。

展开`Screen/Header`可调整标题、金币、体力、返回按钮；`Screen/Page_*`是各页内容；底部导航在`ShopNavigation`、`GlobalNavigation`。推荐双击对应Prefab编辑公共外观，也可在场景中做需要的实例覆盖。

图片、字体、字号、颜色、控件尺寸和位置均存放在这些节点或其组件中。界面已统一为游戏原生720宽设计坐标，所有Label继续使用同一份title.ttf，避免把390宽的小字号纹理整体放大。数字、库存、名称、拥有状态等数据节点由代码绑定实际数据。节点名用于绑定，请保留既有绑定节点的名称。

## 物品与可变数量

`assets/bundles/growth-ui/prefabs/`目前有31个Prefab。

| 内容 | 编辑的Prefab |
| --- | --- |
| 单件道具、补给礼包及每排货架 | `ToolItem`、`PackItem`、`PackShelfItem` |
| 合成原料与托盘 | `IngredientItem` |
| 头像选择格 | `AvatarChoiceItem` |
| 背包物品格、选中边框、旧藏标记 | `BagItem` |
| 委托纸、礼物卡 | `CommissionItem`、`GiftItem` |
| 旧配方、外观商品 | `LegacyOfferItem`、`CosmeticItem` |
| 营地四个入口 | `CampEntryItem` |

界面中的示例物品为这些Prefab的嵌套实例，保留模板关联；正式数量与内容由数据决定。修改物品模板会影响运行时生成的物品，业务代码不会重新设置它们的位置、字号或大小。

列表节点的`GrowthList → Item Template`指定模板；同节点上的Layout控制列数、间距、边距与排列方向。`GrowthFrameFit`用于背包柜和委托告示板的可变高度。商店改用完整三拱展架及双格货架，每排礼包由PackShelfItem承载；增加礼包时新增一排完整货架。背景使用一张BG-01，内容单独滚动，上部花园和下部地板按宽度保持比例。

图片槽使用`GrowthImageSlot`保持比例；调整槽位节点的UITransform尺寸，内部Artwork负责等比适配。按钮的九宫格和平铺也由组件配置处理。选中/未选中状态在`GrowthSelectionStyle`中配置图片与文字颜色；禁用时是否置灰在`GrowthButtonState`中配置。

## 弹框与适配

确认、详情、成功与体力弹框分别是`PurchaseDialog`、`LegacyDialog`、`CraftDialog`、`CraftSuccessDialog`、`AvatarDialog`、`RedeemDialog`、`SourceDialog`、`CosmeticDialog`、`StaminaDialog`、`CoinLifeDialog`。

每个弹框包含真实的遮罩、`ModalPanel`、完整纸框、标题、关闭按钮、ScrollView和内容节点。横向商品卡使用UI-07整图，较高弹框使用独立UI-07-portrait整图，不再拼接五块纸面。短屏由`GrowthModalFit`限制最大高度，过长内容在框内滚动。

地图及局内新增的金币体力操作区在`StaminaOfferControls.prefab`，拥有独立的说明、视频按钮、金币按钮和返回按钮。业务只调整两种恢复方式的优先顺序，实际排布由Layout负责。个人旅程风景显示位位于原`DialogProfile.prefab`的`ProfileScenerySlot`；地图头像框是`AvatarFrame.prefab`。

`GrowthEditorView`承担屏幕安全区与整体等比适配，`GrowthFrameFit`、`GrowthImageSlot`、`GrowthModalFit`是通用UI适配组件。它们的设计宽度、边距、最小高度、图片模式均可在Inspector调整；业务控制器不包含控件坐标、字号或动画时长。

需要手动摆放由Widget/Layout或适配组件管理的节点时，可修改约束或关闭相应组件；运行时会尊重组件的关闭状态，不再强制恢复位置。

## 动画

动画文件在`assets/bundles/growth-ui/animations/`，共15个：

| 动画 | 用途与编辑入口 |
| --- | --- |
| `PopupEnter` | 弹框出现，绑定各弹框的ModalPanel |
| `ProductPulse` | 合成成功的成品缩放 |
| `RewardBloom` | 合成、兑换成功的柔光与光环 |
| `Toast` | 提示出现、停留与淡出 |
| `RewardFlightShop`、`RewardFlightCamp` | 材料与奖励飞向背包入口 |
| `RegionalArrival` | 关卡新原料到账反馈 |
| `WheelTurn0`～`WheelTurn7` | 八个中奖位置对应的花轮旋转 |

在CampUI中展开`Page_wheel/CommerceScroll/Content/WheelContent/WheelPivot`，选中Animation组件即可打开花轮动画。可以修改时长、角度关键帧和缓动；保留8个剪辑与奖励格的对应顺序。代码根据已保存的中奖索引选择剪辑，并在播放完成后更新提示，不再通过Tween写旋转轨迹。

本次新增的界面动画已迁移。原有局内金币飞行、既有玩法特效以及资源加载失败时的历史兜底UI保留原实现，不属于本轮新增界面的编辑器迁移范围。

## 保存与验证

普通保存场景、Prefab、AnimationClip后，运行/构建会直接采用这些资源。构建流程不会重建界面。

`tools/author-growth-scenes.cjs`是一次性迁移工具，界面已存在时默认拒绝覆盖，避免抹掉编辑器中的修改。日常维护直接编辑Cocos资源；仅在明确要重置生成稿时才使用`--force`。图片导入和压缩工具不重建界面。

新增的架构检查验证场景有真实Prefab层级、列表绑定独立模板、动画轨道有效，以及生成工具不会覆盖已存在的编辑资源。浏览器检查另外验证标题的位置/字号在业务刷新后保留、模板修改作用于新物品，以及花轮停在动画文件指定的中奖位置。

- [实施与经济规则](115-商店背包与独立营地实施清单.md)
- [实际界面截图](inventory/growth-implementation-screens/index.html)
- [迁移验证报告](inventory/growth-editor-migration-validation.json)

## 微信小游戏测试包

执行 `npm run gameplay:build:wechat:unprotected` 可导出本轮界面与动画。当前可直接导入微信开发者工具的目录为 `build/local-wechatgame-unprotected-release/wechatgame`，无需ZIP；此版本使用普通压缩和本地资源分包，没有执行本地或微信官方代码加固，也未上传微信后台。

导出包主包3.16 MiB、总包29.85 MiB，共19个资源分包，包体、字体和图片兼容检查通过。七个场景、31个界面Prefab及15个原生动画已纳入构建；另外使用导出包的业务代码通过六场景切换、真实消除、分享文案轮换和存档保持检查。朋友圈沿用小游戏账号图标，未使用的历史朋友圈分享图片仅从导出包排除，源图保留。

- [微信测试包验证报告](inventory/growth-visual-repair-validation.json)

## 2026-11-17 视觉还原修复

商店恢复拱形陈列架、分排双格货架、金币图标与收藏进度；收藏分类固定在底部，恢复肖像框和锁定状态。营地恢复签到柜、纸质入口和实物陈列，委托补齐大园标识、材料与进度条，纪念使用旅行手册与10/20/30节点。完整背景、横版商品框和竖版弹框独立保存，旧背景切片和PN部件仅在设计交付目录保留。

- [修复后截图与适配验证](../../output/growth-visual-repair-v1/report.json)
- [美术补图、源文件路径和内置imagegen提示词记录](designs/growth-art-v2/repair-v1/generation-record.json)

浏览器视觉检查覆盖360×640、390×667、390×700、390×844、430×932，检查固定背景、礼包双列、收藏分类栏、短屏完整配方和操作区。业务回归继续覆盖购买、合成、兑换、领取、存档失败与地图返回。
