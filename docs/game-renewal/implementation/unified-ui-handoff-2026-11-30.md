# 新版统一 UI 实施交接

2026-11-30。用于在新对话中，沿用已确认的设计方向开始 Cocos 原生 UI 实施。本次交接只创建开发分支、整理文档和保存基线，没有开始替换游戏界面。

## 开发分支与工作区

- 项目：`/Users/jia/Documents/workplaces/co/guolianmeng`。
- 新开发分支：`feat/unified-ui-2026-11-30`，已在当前项目目录切换。
- 来源分支：`feat/gameapi-integration`。
- 分支起点：`fce969fa9662824abe52d2a95e755def07f93774`。
- 创建分支时已有 60 个修改或未跟踪文件，全部保留；没有自动提交、暂存、清理或重置。这些改动涉及营地、花种、构建与微信包等，不能算作新版 UI 的开发成果。
- 文件级记录见[工作区基线](../../../art-handoff/ui-implementation-handoff-2026-11-30/workspace-baseline.json)，设计文件记录见[设计基线](../../../art-handoff/ui-implementation-handoff-2026-11-30/design-baseline.json)。基线记录路径和 SHA-256，不包含环境变量或文件正文。

分支只隔离提交历史；当前未提交改动仍留在同一个工作区，没有独立存入分支提交。新对话先检查 `git status`，保留这些改动，按实际差异继续工作。

设计文件所在的 `art-handoff/`、验证截图所在的 `output/` 被 Git 忽略。新对话应继续使用本项目目录；新克隆或新建 worktree 不会自动带上这些文件，需要先复制本地设计资料。后续提交时只选择本次实施的文件或修改块，不能直接全量暂存现有工作区。

## 从哪里开始看

1. 阅读项目 `AGENTS.md`、[Cocos UI 架构规范](../../../.codex/skills/cocos-ui-architecture/SKILL.md)和适用的 `code-engineering-standards` skill。
2. 打开[当前设计评审](../../../art-handoff/unified-design-review-2026-11-30/index.html)，以 [review.json](../../../art-handoff/unified-design-review-2026-11-30/review.json) 的 `images` 列表为当前有效稿清单。评审已从 31 项整理为 22 项，原编号保留。
3. 实际查看对应图片，不能只读提示词或文件名后凭印象实现。先看 28 号主页面、26 号世界、29 号入口、30 号无限地图、23 号战斗整屏，再看相关状态稿。
4. 阅读[当前页面与入口总览](../../../art-handoff/unified-design-review-2026-11-30/page-coverage.html)、[统一规则](../../../art-handoff/unified-design-review-2026-11-30/design-specification.txt)、[地图与房屋范围说明](../../../art-handoff/unified-design-review-2026-11-30/world-style-alignment-notes.html)、[战斗与无限地图状态](../../../art-handoff/unified-design-review-2026-11-30/battle-map-state-review.html)。

本地评审地址为 `http://127.0.0.1:64939/`，只在对应本地服务运行时可用；上面的文件入口长期可用。如服务已退出，可在空闲端口运行：

```sh
python3 -m http.server 64939 --bind 127.0.0.1 --directory art-handoff/unified-design-review-2026-11-30
```

旧稿 03、04、07、12、14、18、19、24 及重复引用 02 已移出当前评审。它们留在磁盘用于历史追溯，不能因为能搜索到就重新采用。02 的原图与当前 28 号字节一致，当前入口统一使用 28。

## 已确定的方向与边界

用户认可整体温暖童话风格及指定的主页面方向，希望按新版设计开始实施。22 项是当前有效设计参考，不意味着图中的所有功能合并、商品下线或示例数值都已获准执行。

### 视觉和公共框架

- 暖木、象牙白纸感、柔和叶绿、琥珀色主按钮、清晰深棕中文。房屋、道具、按钮与面板使用一致的圆润比例和手绘材质。
- 底部顺序固定为商店、营地、背包、世界；选中样式和图标统一。世界与关卡地图均选中世界。
- 世界根页面左侧为头像，关卡地图和子页面为返回。头部、底部和弹框都要适配设备安全区与微信胶囊。
- 减少当前大绿面板、密集金边对正文的干扰；保留稿中场景氛围，同时让文字、交互区和主操作有清楚层级。
- 图片中的文案、价格、库存、时间和进度仅用于示意。实际显示取自当前数据与业务规则，不能照抄图片改经济系统。

### 日常入口只在两种地图增加

- 新增签到、任务、活动三项组合入口，只在世界地图和关卡地图显示。
- 使用 29 号独立浅木圆底按钮，图标在上、文字在下；两种地图保持同款大小、间距和位置，不改成连续长条工具栏。
- 商店、营地、背包不加这排入口；战斗与弹框也不加。
- 营地原有合成工坊、每日任务、营地日常仍保留原位及功能。地图任务和营地任务读取同一状态，不能重复发奖励。

### 小狐的家和花圃

- 28 号是商店、营地、背包的主视觉与布局依据，尤其保留小狐的家、原有设施和相对宽松的头部。
- 05、06、13 号补充花圃滚动、选种、订单和家园状态，不得用它们覆盖 28 号主页面或删掉工坊等入口。
- 保留 18 块地，三列连续滚动；保留已存在的播种、成长、浇水、施肥、收获、开垦、订单和小屋拖放等能力。
- 六种花不变：月露花、晨露雏菊、星铃花、玉露兰、云霞牡丹、霜雪莲。花期、返种、价格、赠种和交付收益沿用现有规则。
- 不能把全部花田缩小塞进一屏。第一块、中间段、最后一块都需要可读、可点，固定操作不能覆盖滚动区域。

### 世界地图和房屋

- 世界总体按 26，解锁和当前状态按 27，房屋形态按 31。
- 近景果园、中景森林、中上部海洋，三个大园之间距离收紧，海洋不能贴住头部。
- 果屋、叶顶树屋、贝壳房子保持同一套材质、暖木门窗、灯光、比例和花草细节。
- 海洋必须是房屋本体为贝壳的建筑：壳体同时形成屋顶与墙面，木门和圆窗嵌入壳体。不要在普通屋顶上再叠一个大贝壳，不加顶部珍珠，也不要做成没有门窗的独立开口贝壳。
- 解锁与当前状态只改变状态呈现，不随意挪动地标。三个大园分别作为当前目的地时，都要能完整显示。
- 继续冒险与底部导航分开，显示真实目的地，读取现有续局规则。

### 无限关卡地图

- 以 30 号为当前场景与路线依据，入口组件以 29 为准。
- 同一世界持续编号，向上探索、向下回看；不设固定总关数、完成百分比或景段重新从 1 开始。
- 当前关加 20 是前方可见迷雾边界，不是游戏终点。推进后继续延伸。
- 地图内容滚动，头部、日常入口、定位、主操作与导航保持固定；历史回看不能改变真实当前关。
- 主操作优先继续真实未完成对局，否则进入实际当前关。四至六位关号需要完整可读。
- 三个主题的景段、路线和节点应连续衔接；复用节点时不残留上次的编号、状态或主题。

### 战斗界面

- 整屏参考 23，果园状态参考 20，森林参考 21，海洋参考 22，状态转换参考 25。
- 金币、关号或支线标题、世界难度、暂停、收集目标、评分、剩余步数均保留；中心区域按实际玩法切换。
- 覆盖植物、连桥、灌溉、救援、围困、森林机关、珍珠、潮门、珊瑚、海螺和气泡等已有机制。不能统一成一条泛化进度条。
- 灌溉完成后可能仍需采收；三星不等于所有目标完成；救援完成后可以继续可选寻宝，也可以主动完成本关；潮门倒数单位为连线次数。
- 战斗不显示主导航或地图日常入口。目标和低步数提示必须易读，头部不能因文字增长挤占棋盘；棋盘尺寸、格数和玩法沿用现有实现，不照抄示意图重做规则。

### 功能、账号和玩家资产

- 本次先做视觉与交互落地，保留现有物资用途、头像、头像框、背景、兑换、旅途纪念和奖励记录。
- 10／11 号涉及兑换或页面合并的部分仍属提案。商品精简、花轮下线、券补偿、删功能与改奖励均不随视觉更新执行。
- 沿用现有静默登录、后台同步和按需资料授权。开始冒险不被登录失败或同步等待挡住；用户主动编辑资料时才调用微信头像昵称能力。
- 拒绝头像昵称选择或没有资料时使用当前默认资料，不影响游玩。本次不重新改账号标识、同步冲突规则、登录刷新策略、接口环境或 `.env` 配置。
- 独立工坊、纪念、日常等页面不能因为主稿未画全就消失。保留现有路由与业务，按已确认的公共样式适配；涉及主要布局或流程的新设计先出稿，再动对应页面。

用户后续明确要求优先；出现稿间差异时，先遵循本节确定的范围，再采用对应主稿与补充状态稿。

## 当前有效稿完整索引

| 范围 | 设计稿 | 实施用途 |
| --- | --- | --- |
| 世界 | [26 紧凑世界](../../../art-handoff/unified-design-review-2026-11-30/26-world-compact-unified.png) | 当前世界构图 |
| 世界 | [27 解锁与当前状态](../../../art-handoff/unified-design-review-2026-11-30/27-world-unlock-states.png) | 地标状态切换 |
| 世界 | [31 三种房子](../../../art-handoff/unified-design-review-2026-11-30/31-landmarks-style-family.png) | 果屋、树屋、贝壳房子形态 |
| 地图 | [30 无限地图](../../../art-handoff/unified-design-review-2026-11-30/30-infinite-maps-common-style.png) | 三主题连续路线与场景 |
| 地图 | [29 地图日常入口](../../../art-handoff/unified-design-review-2026-11-30/29-map-daily-entry-master.png) | 仅两种地图使用的组件 |
| 主页面 | [28 商店、营地、背包](../../../art-handoff/unified-design-review-2026-11-30/28-main-pages-restored.png) | 三页主视觉、头尾、原入口 |
| 花圃 | [05 18 块地滚动](../../../art-handoff/unified-design-review-2026-11-30/05-garden-18-plots.png) | 多地块与滚动状态 |
| 花圃 | [06 选种](../../../art-handoff/unified-design-review-2026-11-30/06-seed-selection.png) | 选种、库存与确认 |
| 营地 | [13 花圃、订单与小屋](../../../art-handoff/unified-design-review-2026-11-30/13-garden-orders-home.png) | 补充状态，不替换主布局 |
| 日常 | [08 签到与礼物](../../../art-handoff/unified-design-review-2026-11-30/08-signin-benefits.png) | 签到、累计纪念与礼物 |
| 日常 | [09 任务与活动](../../../art-handoff/unified-design-review-2026-11-30/09-tasks-activities.png) | 入口、任务状态与现有活动 |
| 外观 | [10 装扮与材料](../../../art-handoff/unified-design-review-2026-11-30/10-appearance-exchange.png) | 视觉参考，功能合并未授权 |
| 旅程 | [11 个人旅程与纪念](../../../art-handoff/unified-design-review-2026-11-30/11-profile-journey.png) | 资料、纪念与记录 |
| 战斗 | [23 三主题整屏](../../../art-handoff/unified-design-review-2026-11-30/23-battle-header-full-states.png) | 棋盘、头部、道具栏关系 |
| 战斗 | [20 果园头部](../../../art-handoff/unified-design-review-2026-11-30/20-battle-header-fruit.png) | 果园机制与多目标 |
| 战斗 | [21 森林头部](../../../art-handoff/unified-design-review-2026-11-30/21-battle-header-forest.png) | 救援、机关、可选寻宝 |
| 战斗 | [22 海洋头部](../../../art-handoff/unified-design-review-2026-11-30/22-battle-header-ocean.png) | 投递、潮门、珊瑚与气泡 |
| 战斗 | [25 头部状态切换](../../../art-handoff/unified-design-review-2026-11-30/25-battle-header-transitions.png) | 完成、混合目标、支线标题 |
| 结算 | [15 胜败、暂停与继续](../../../art-handoff/unified-design-review-2026-11-30/15-battle-results.png) | 现有结算和继续流程 |
| 公共 | [01 头尾与交互](../../../art-handoff/unified-design-review-2026-11-30/01-shared-frame.png) | 通用控件，地图入口以 29 为准 |
| 弹框 | [16 常用弹框](../../../art-handoff/unified-design-review-2026-11-30/16-common-dialogs.png) | 购买、体力、来源与空状态 |
| 账号 | [17 启动、设置与资料](../../../art-handoff/unified-design-review-2026-11-30/17-launch-settings-account.png) | 沿用现有登录和按需授权 |

## 实施入口与架构要求

项目使用 Cocos Creator 3.8。以下是已存在的入口，实施前仍要追踪实际引用，尤其是场景内嵌的 Prefab 实例，避免只改模板却没有改变正式页面。

| 领域 | 原生资产入口 | 逻辑入口 |
| --- | --- | --- |
| 营地 | `assets/scenes/Camp.scene`；`assets/bundles/growth-ui/prefabs/` 下的 `CampUI`、`CampHomePage`、`CampGarden`、`CampGardenPlot`、`GardenOrdersDialog` | `CampController.ts`、`CampHomeView.ts`、`CampGardenView.ts`、`CampGardenPlotView.ts`、`CampGardenOrdersView.ts` |
| 商店、背包 | `assets/scenes/Shop.scene`、`Backpack.scene`；`growth-ui/prefabs/` 下的 `ShopUI`、`ShopCatalog`、`ShopProductItem`、`BackpackUI`、`BackpackPage` | `GrowthHubController.ts`、`GrowthHubView.ts`、`GrowthHubState.ts`、`GrowthInventoryData.ts` |
| 世界 | `assets/scenes/AtlasMapV4.scene`；`assets/bundles/atlas-map-ui/` 下的 `AtlasHeader`、`AtlasDock`、`AtlasCommonUI` | `AtlasMapView.ts`、`AtlasMapModel.ts` |
| 无限地图 | `assets/scenes/GardenMapOrchard.scene`、`GardenMapForest.scene`、`GardenMapOcean.scene`；`assets/bundles/garden-map-ui/`、`garden-map-art/` | `GardenMapController.ts`、`GardenMapContentView.ts`、`GardenMapNavigationView.ts`、`GardenMapThemeView.ts`、`GardenMapModel.ts` |
| 战斗 | `assets/scenes/Battle.scene`；`assets/bundles/gameplay-ui/layouts/BattleHUD.prefab` | `GameplayHud.ts`、`BoardGoals.ts`、`BattleBridgeView.ts`、`mechanics/` 下的各主题呈现组件 |
| 通用弹框 | `assets/bundles/dialog-ui/layouts/DialogShell.prefab`；`growth-ui/prefabs/` 下的购买、来源、兑换等弹框 | `DialogRuntime.ts`、`DialogSkinFrame.ts`、`GrowthDialogShell.ts`、`dialogs/` |
| 营地独立功能 | `assets/bundles/camp-scenes/` 的 `CampWorkshop`、`CampServices`、`CampCollection`、`CampMilestones`、`CampGifts` 场景与页面 | `CampSceneRoutes.ts`、对应页面组件 |
| 启动、账号、导航 | `assets/scenes/Launch.scene` 和当前资料弹框资产 | `LaunchScreen.ts`、`GameAccountEntry.ts`、`GameAccountDialog.ts`、`WechatProfileButton.ts`、`SceneNavigation.ts` |

表中的脚本文件默认位于 `assets/scripts/ui/gameplay/`。具体业务价格、花期、奖励和存档规则继续由现有 application／levels 模块持有。

实施时遵循以下约束：

1. 场景、Prefab、材质和动画持有视觉配置；可调整参数在所属组件的序列化属性中暴露。View 绑定数据和状态，Controller 协调流程。
2. 使用 Cocos 原生控件、独立文字、按钮、滚动容器及可复用地块。不能把整屏设计图贴上去，再覆盖透明点击区交差。
3. 静态界面不能在玩家运行时用 `new Node`、Graphics 或写死的布局数字重新拼装。离线制作工具可以生成原生资产，最终资产必须在 Creator 可编辑。
4. 更新库存、关号、目标和解锁状态不能重设作者配置的字体、颜色、位置和缩放。必要的地图循环、列表复用与安全区适配由所属 View 管理，参数来自原生资产。
5. 复用同语义的公共控件；避免为统一皮肤把所有页面塞进一个万能组件。规则和奖励只有一个来源。
6. 新图先备份高分辨率原图；替换前保存旧图及 `.meta`。按显示尺寸制作运行派生图，记录尺寸、编码、质量、大小与 SHA-256，保留有效 UUID 和引用关系。
7. 原图、候选图、过程图与备份留在 `assets` 和资源包之外。按需使用 `imagegen` skill 制作独立素材，继承当前稿的形态与风格，不重新发明整页设计。

## 分阶段实施

### 第一阶段 公共框架与可操作营地

先完成 28 号营地及它实际需要的公共头部、资源条、底部导航、按钮和面板。同步覆盖 05／06／13 的地块滚动、选种、订单、小屋和原有三项设施入口，绑定真实库存、花期、进度与条件。

第一阶段应交付完整可操作的营地页面，不只交一套空组件。用当前实机截图和 28 号在相同视口对照，确认场景、角色、文字和操作密度。先完成这一页并验证实机观感，再把相同组件推广到其余页面。

### 第二阶段 商店、背包与相关弹框

按 28 号完成商店和背包，覆盖原有商品、分类、购买、物品详情、来源、兑换及不足状态。保留现有内容与条件，统一购买、体力和确认弹框。

### 第三阶段 世界与无限关卡地图

按 26／27／31 完成紧凑世界及三种房屋，按 29 实现仅地图可见的日常入口，按 30 完成三主题无限路线。检查全部解锁状态、实际目的地、续局、历史回看、远端预览和大关号。

### 第四阶段 战斗与结算

按 20／21／22／23／25 迁移战斗头部和道具栏，再统一 15／16 的暂停、续玩与结算。以已有玩法状态驱动原生资产，逐项核对真实目标和状态转换。

### 第五阶段 日常、资料和其余独立页面

覆盖签到、任务、活动、启动、设置、个人资料、纪念和现有营地独立页面。采用 08／09／10／11／17 的适用视觉；仍待确认的功能合并维持现状。按页面总览逐项核对入口，不能以四个主页面完成代替全量完成。

各阶段都记录实际完成项、对照截图、验证结果和余项。常规实现与验证可持续推进；遇到需要改变已确认布局、玩家资产或业务流程的决定，再给出具体设计与影响供用户确认。

## 验收要求

### 视觉与可操作性

- 至少覆盖 `360×640`、`390×844`、`430×932`，检查微信胶囊和底部安全区。标题、资源数、主按钮不挤压、不遮挡。
- 所有图标有清楚的语义和点击区域；选中、禁用、锁定、空状态和红点状态可辨认。长商品名、大库存、四至六位关号均使用真实文字验证。
- 花圃覆盖首段、中段、末段及状态复用，检查滚动与固定控件无误触、无覆盖。
- 世界三个目的地分别作为当前时完整可见；地图连续滚动、回看和定位正确。
- 战斗复杂目标、低步数、混合机制、可选结算和支线标题不遗漏；棋盘及道具操作可用。

### 功能与数据

- 所有原入口可达并能返回，多个任务入口共用状态。购买、播种、收获、交付、奖励、兑换和续玩不因视觉更新重复执行。
- 新旧玩家、六种花、18 块地、解锁、小屋、物品、外观与纪念记录保持兼容。
- 沿用现有离线可玩、恢复联网后台同步及按需资料授权，保留拒绝授权时的正常游玩。
- 页面查看、滚动、重进与尺寸变化不能修改玩家进度。测试样例使用隔离存档，不能重置实际玩家存档来通过验证。

### Cocos 与包体验证

- 做“编辑器调整保留”验证：改有代表性的 Prefab 字体、颜色、位置或所属组件属性，触发多次数据刷新、状态切换、场景重进和节点复用，确认改动仍生效。
- 使用当前 `package.json` 的命令完成类型检查、相关功能测试、Creator 构建和必要浏览器回归。已有布局断言如因新设计变更而调整，仍需保持数据不变、安全区和可操作性等约束，不能简单删测试。
- 最终按需求构建微信官方加固包，核对包内资源与入口。浏览器模拟不能代替微信真机验收；交付明确写出实际覆盖的平台和未验证项。
- 评审图已存在不表示素材已导入；分支已切换不表示微信包已更新。报告必须指向这次实际构建的产物。

常用命令以执行时 `package.json` 为准，目前为：

```sh
git status --short --branch
npm run gameplay:doctor
npm run gameplay:typecheck
npm run test:gameplay
npm run gameplay:build
npm run gameplay:preview
node tests/gameplay/camp-home-layout-browser.cjs
node tests/gameplay/camp-garden-browser.cjs
```

浏览器测试需要相应构建、预览服务和 Playwright 等环境，先阅读对应脚本或 README 配置；阶段性验证只运行与改动有关的项目。账号和同步受影响时，按现有 `test:wechat-account:browser`、`test:offline-sync:browser` 等命令回归。

最终微信加固构建命令为 `npm run gameplay:build:wechat:release`，包审核命令为 `npm run gameplay:audit:wechat`。本次交接没有执行这些构建或测试。

已有实装和测试可参考[连续花田](camp-ui-2026-11-26.md)、[六种花与隔天回访](camp-garden-v3-2026-11-28.md)、`tests/gameplay/camp-home-layout-browser.cjs`、`tests/gameplay/camp-garden-browser.cjs`、`tests/gameplay/wechat-account-browser.cjs`；当前实机截图位于 `output/camp-redesign-2026-11-30/`。它们是功能与现状依据，旧截图不覆盖本交接指定的新设计。

## 粘贴到新对话的开场指令

```text
继续在 /Users/jia/Documents/workplaces/co/guolianmeng 项目中开发。
当前分支应为 feat/unified-ui-2026-11-30。

先完整阅读 docs/game-renewal/implementation/unified-ui-handoff-2026-11-30.md，
遵循 AGENTS.md 和相关 skill，并实际查看文档中指定的设计图片。
按当前有效的新设计稿开始实施 Cocos 原生 UI，先完成第一阶段的公共框架和完整可操作营地，
验证通过后按文档阶段推进其他页面。

保留工作区已有改动、原有功能、玩家资产和业务规则；不要重画已确认的主布局，
不要执行尚未批准的功能删减。布局与样式由 Cocos 场景和 Prefab 持有，
不能用整屏贴图覆盖透明按钮来代替实现。
按真实数据、短屏、微信安全区、18块花圃和编辑器修改保留要求验收，
交付实际截图、完成范围、验证结果和剩余事项。
```
