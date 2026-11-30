# 商店分类与商品Prefab维护

商品展示与弹框已按[118](118-开放托盘与肖像商品卡及公共弹框.md)调整：普通商品采用开放托盘，头像使用独立肖像卡，弹框嵌套复用世界地图DialogShell。下文的封闭木质商品卡描述保留前轮记录；分类、固定筛选、字体与维护原则继续有效。

本轮把竖向分类商店接入正式Shop场景。商品卡的内壁、托台和信息牌周围也统一为木质；花园、拱门、灯笼、金边和已确认的弧形铭牌继续沿用。商店展示道具、体力、头像、头像框和背景，购买后加入背包或收藏，装备和目标管理留在独立收藏界面。

## 在Cocos中编辑

| 修改内容 | 编辑入口 |
| --- | --- |
| 商店大背景、标题、钱包、页面整体 | `assets/bundles/growth-ui/prefabs/ShopUI.prefab` |
| 左侧分类、右侧列表、间距、滚动范围 | `assets/bundles/growth-ui/prefabs/ShopCatalog.prefab` |
| 一件商品的完整外观 | `assets/bundles/growth-ui/prefabs/ShopProductItem.prefab` |
| 一个侧栏分类的完整外观 | `assets/bundles/growth-ui/prefabs/ShopCategoryTab.prefab` |
| 背包内的工坊与收藏入口 | `assets/bundles/growth-ui/prefabs/BackpackDestinations.prefab` |
| 分类顺序、商品归类与展示文案 | `assets/bundles/growth-ui/shop-catalog.json` |

先在ShopUI根节点将`GrowthEditorView → Preview Page`选为商店补给。随后双击嵌套的ShopCatalog，选中其根节点，在`ShopCatalogView → Preview Category`填入`tools`、`stamina`、`avatars`、`frames`或`backgrounds`，直接在当前区域预览对应分类。

**所有分类共用同一个商品列表，不需要把五份界面分别摆到屏幕外。** 商品位置、列数、间距、边距由列表上的Cocos Layout保存；分类与商品各有独立的ScrollView。各分类和头像世界筛选分别记住浏览位置。

实际层级为：

```text
ShopUI
  Screen
    GardenBackdrop
    Page_supply
      ShopCatalog                 ← 嵌套Prefab，当前显示区域
        CategoryScroll
          Content                 ← Layout + GrowthList
            ShopCategoryTab …
        CatalogArea
          WorldFilters            ← 固定世界筛选，只有头像分类显示
          ProductScroll
            Content               ← 纵向Layout
              Products            ← 双列Layout + GrowthList
                ShopProductItem …
              EmptyState
    Page_workshop / Page_legacy / Page_collection
    Header
```

工坊、旧藏与收藏仍保留原场景身份和原页面，可用原预览选项切换；页面根节点都在同一原点，通过激活状态切换。商店商品页隐藏混合的底部导航。背包新增明确的「合成工坊」「旅途收藏」入口，进入后返回会恢复背包和原商店的状态。

右侧重复的分类标题和商品总数已移除。头像的世界筛选是ProductScroll的同级节点，滚动商品时保持固定。CatalogArea上的`GrowthViewportFit`根据筛选栏是否显示，为滚动区留出空间；间距保存在Inspector中，关闭该组件即可自行维护Widget约束。

## 一个商品只维护一个Prefab

ShopProductItem包含自己的完整Background、商品Icon、名称Name、数量Quantity、说明Summary、购买按钮Buy、货币图标和价格。外层列表不再承担商品的背景，也没有单件道具、礼包和整排货架之间的分离关系。

`ShopProductItem`组件用Inspector字段直接引用名称、图标、数量、说明、货币、价格和按钮。可以在Prefab里调整图片、尺寸、位置、字体或分组；保持这些引用有效即可。数量、名称、价格和拥有状态由真实数据更新，代码不会把调整过的字号、位置或控件尺寸改回去。

要修改重复商品的共同外观，直接编辑源ShopProductItem。列表中的示例是嵌套实例，运行时由同一源Prefab实例化。不要把单个示例上的动态价格当作经济配置；正式道具价格来自FeatureEconomy，头像成本和外观价格来自GrowthCatalog，体力价格来自已有阶梯规则。

现有31件商品统一使用此模板：7件道具与礼包、2种体力恢复、20款头像、1款头像框、1款购买背景。纪念背景继续在营地领取。增加分类只需扩展shop-catalog的categories；给商品配置categoryId后就会归入该分类。增加新的结算类型时，同时接入对应业务接口，界面骨架继续复用。

## 图片适配

完整大背景使用GrowthImageSlot的Cover模式：保持长宽比铺满屏幕，裁去超出边缘的部分。商品卡和商品图标使用Contain模式：完整等比放入各自槽位。两种模式均不会把原图横向或纵向拉扁。

修改带GrowthImageSlot的图形时，调整外层槽位的UITransform；内部Artwork由通用适配组件处理。需要手动维护内部图形时，可以关闭该适配组件。Widget和Layout管理的节点同理：修改约束或关闭对应组件后再手动摆放。

运行背景从原始PNG按比例导出为720×1126 WebP 88；商品背景为384×543 WebP 92，透明通道质量100。完整设计原图继续保存在设计目录，不放入运行包。已确认无场景、Prefab或运行代码引用的旧三拱展架及两张旧图标已排除，原交付资源保留。

最新修订把商品图标槽缩小至上一版的75%，商品名从390宽参考尺寸下的17缩小为14.5，对应720设计尺寸为26.77。两项均直接保存到ShopProductItem；运行时不重新设置。侧栏普通态与选中态改用完整雕边木牌、叶饰及金色选中提示，保存在ShopCategoryTab中，等比适配。

## 字形覆盖

原title.ttf缺少「药、师、仙、德、鲁」等字形，原生文本会对这些字使用系统字体。现在从[同款马善政上游字体](https://github.com/googlefonts/mashanzheng)按现有运行文本重新收集字形，保留字体资产UUID；原有在用字形的轮廓与度量已逐字比较。常用导航与数量符号也使用同款字体的笔画，不依赖系统缺字回退。

`npm run gameplay:fonts`现在同时检查字体绑定和实际cmap字形覆盖，并检查shop-catalog中的商品名称与说明。未来增加商品名后可以先运行它，发现缺字再用`tools/complete-game-font.py --source <完整MaShanZheng-Regular.ttf>`更新；此工具需要fontTools，完整源字体保存在本地忽略的`art-handoff/fonts/`，正常构建不会重建字体或界面。

- [字形覆盖、来源、轮廓保留与哈希记录](inventory/game-font-coverage-v3.json)

## 构建与验证

正常构建直接读取保存的场景与Prefab，**不会运行界面生成工具**。`migrate-shop-catalog.cjs`只做一次迁移，完成后会拒绝再次覆盖；日常维护请直接在Cocos中保存资源。素材重导入也不会重建布局。

```sh
npm run gameplay:typecheck
npm run test:gameplay
npm run gameplay:build
npm run test:shop-catalog:browser
```

浏览器验证覆盖真实购买、材料兑换、拥有防重、金币体力的三档价格、保存失败回滚、单数商品、空分类、分类扩展、分类与世界滚动位置、商品Prefab字号和尺寸修改，以及四种屏幕尺寸的背景与卡片长宽比。原有工坊、收藏、背包、营地和地图返回流程继续回归。

- [本轮实际商店截图与验证](../../output/shop-catalog-v2/report.json)
- [最新细节修订：固定筛选、缩小图文、侧栏木牌与字形覆盖](inventory/shop-catalog-v3-validation.json)
- [最新头像页实际截图](../../output/shop-catalog-v3/avatars-390x844.png)
- [完整验证记录：438项测试、36项浏览器检查与微信包体](inventory/shop-catalog-v2-validation.json)
- [素材来源、运行尺寸与哈希](inventory/growth-implementation-images.json)
- [内置imagegen源图与完整提示词](designs/shop-modular-v1/generation-record.json)

本地实际游戏入口为`http://127.0.0.1:8767/`。微信未加固测试包位于`build/local-wechatgame-unprotected-release/wechatgame`，未上传。

当前Web与微信构建均通过，最新修订通过439项测试、37项原生浏览器检查及669处文字的字体绑定与字形覆盖检查；微信测试包主包3.16 MiB、总包29.79 MiB。视频完成与取消已通过真实奖励服务加测试回调验证；此项不代表已验证设备上的广告展示。
