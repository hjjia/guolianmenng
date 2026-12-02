# 果连萌

`package.json` 保留日常开发、发布和关键验证入口；执行 `npm run` 查看全部命令。常用命令如下：

| 用途 | 命令 |
| --- | --- |
| 检查后台环境配置 | `npm run gameplay:env` |
| 检查 Creator 构建环境 | `npm run gameplay:doctor` |
| 构建 Web 调试包 | `npm run gameplay:build` |
| 启动 Web 预览服务 | `npm run gameplay:preview` |
| 构建微信调试包 | `npm run gameplay:build:wechat` |
| 构建微信官方加固包 | `npm run gameplay:build:wechat:release` |
| 检查 TypeScript 类型 | `npm run gameplay:typecheck` |
| 编译并运行全部玩法单元测试 | `npm run test:gameplay` |

专题浏览器测试、关卡诊断和素材制作工具分别保留在 `tests/gameplay/`、`tools/`，按需直接运行，例如 `node tests/gameplay/backpack-browser.cjs`、`node tools/refresh-launch-ui.cjs`。独立运行 `.test.cjs` 前先执行 `npm run test:gameplay` 编译规则。历史交付文档中的旧 npm 快捷名称保留为当时的执行记录，当前用法以本页和脚本文件为准。

后台 API 统一使用 `/gameapi/v1`；入口定义维护在 [`../gameapi/api/endpoints.json`](../gameapi/api/endpoints.json)，由 gameapi 生成并同步到 `assets/scripts/gameplay/platform/gameapi/endpoints.ts`。修改前缀后先执行 gameapi 的 `make routes` 和 SDK 同步，再重新导入、构建游戏。`launch.json` 的 `baseUrl` 仍只填服务地址，例如 `http://127.0.0.1:8080`，不附加接口前缀。

启动页绘制完第一帧后，客户端自动恢复会话并同步云存档，不主动弹出游戏自己的账号窗口。有缓存凭据时先通过 `wx.checkSession` 检查微信会话，再用已有后台令牌读取资料；访问令牌过期或返回 401 时先刷新，微信会话失效或后台拒绝续期时才重新调用 `wx.login`。普通网络错误保留缓存并后台重试。微信体验版和开发版显示登录、同步失败原因。微信正式版或版本识别失败时，客户端在后台记录诊断，玩家可以直接继续游戏。「开始冒险」立即读取本机存档。首次安装或清除缓存后也可离线开局。云档到达时，空闲的世界地图会更新金币、经验和关卡；对局中则留到下一个安全的场景切换点。默认头像昵称即可游玩；需要设置资料时，从「个人旅程 → 账号与存档」点击「设置微信头像昵称」主动授权。打开资料页或完成登录均不自动申请授权，拒绝后仍可在此重试；已有微信资料时可主动更新，保存期间也可关闭页面继续游戏。

原生头像昵称按钮只在玩家打开账号资料页、且本次启动已确认会话可用后创建；未验证的缓存账号不作为授权依据，启动页不创建资料授权按钮。玩家可在会话检查、刷新或登录期间继续游戏。轮换刷新请求结果未知时，为防重放旧刷新令牌，保留玩家资料并在下次尝试中重新微信登录。

资料页中的微信原生授权区域跟随 Cocos 中作者配置的设置按钮范围，坐标从引擎物理像素换算为逻辑像素，避免高像素比设备出现点击区域偏移。授权回归使用像素比 3 的浏览器和真实触摸命中测试，同时检查多种窗口尺寸、拒绝后重试、保存中退出及存档保留；微信 API 在浏览器中使用模拟实现，平台弹窗仍需真机验证。

开局、道具、结算等操作先与可玩存档一起写入本机持久化队列，再后台按顺序提交；断网、超时和重启保留队列，联网后先查结果未知操作的收据，避免重复扣款或发奖。服务器继续校验资产和奖励；跨设备共享资源不足等真实业务冲突保留原操作记录，以已确认结果恢复，不能按整份存档时间戳覆盖余额。同步回来的数据在启动前或场景切换时应用，不中途替换正在玩的棋盘。

云存档按服务端声明的操作协议判断写入兼容性，每笔操作仍由服务端按当前规则校验并记录实际规则指纹。当前客户端也支持线上使用订单解锁花种的旧版后台。依赖新里程碑提前购买或种植雏菊、星铃花时，这笔操作和后续操作保存在本机，兼容后台就绪后按顺序补传。遇到未知操作协议时，仍可在没有待提交操作的情况下恢复能通过校验的已有云档。

清空本机数据后，同一账号可恢复云端已确认的进度、金币、道具、材料及装备，中途棋盘和未提交队列无法从云端找回。共享 SDK、服务端配置和其他小游戏复用方法见 [账号接入](../gameapi/docs/小游戏微信登录与用户资料接入.md)及[云存档与经济接入](../gameapi/docs/小游戏云存档与经济接入.md)。

直接在 Creator 浏览器预览中联调本地接口：在 `../gameapi` 配置 `.env` 中 `APP_ENV=development`，执行 `make run`，再从 `Launch.scene` 运行预览。客户端默认使用 `developer` 开发者账号连接 `http://127.0.0.1:8080`，与该地址的管理后台共用开发数据库；登录后的资料、会话与业务逻辑共用正式实现。客户端后台配置统一修改项目根目录的 `.env` 文件；微信资料授权需要在微信环境验证。

环境文件按 `.env` → `.env.local` → `.env.<mode>` → `.env.<mode>.local` 加载，后者覆盖前者，进程环境变量优先级最高。`.local` 文件已忽略 Git；只支持字面量 `KEY=value`、单行引号及注释，不执行命令或展开 `${变量}`。

| 文件 | 配置 |
| --- | --- |
| `.env` | 公共配置，例如微信 AppID |
| `.env.development` | 本地 API 地址、游戏编码、开发者身份 |
| `.env.production` | 正式 API 地址、游戏 ID、微信登录应用 ID |
| `.env.development.local` | 本机端口或开发者身份覆盖，按需创建 |
| `.env.production.local` | 本机正式配置覆盖，按需创建 |

`.env.production` 的 API 地址为 `https://api.kv-pair.com`；游戏和应用 ID 使用后台登记的 `GAMEAPI_GAME_ID`、`GAMEAPI_APPLICATION_ID`。这是公开客户端配置，不是微信 AppSecret，也不能代替服务端应用登记。

Creator 项目扩展 `game-environment` 在打开项目及 `.env` 文件变化时自动同步开发配置，刷新浏览器预览后生效。首次加入扩展后需在「扩展 → 扩展管理器 → 项目」确认它已启用，或重新打开项目。`launch.json` 的 `account`、`developmentAccount`、`showAccountEntry` 由环境配置生成，不再手动切换；标题、公告和其他作者配置保留。必要时可执行 `npm run gameplay:env -- --sync-preview` 手动同步。

```sh
npm run gameplay:env                         # 检查本地开发配置
npm run gameplay:env -- --mode production    # 检查正式配置（不访问服务器）
npm run gameplay:build                      # Web 调试，自动 development
npm run gameplay:build:wechat               # 微信调试，自动 production
npm run gameplay:build:wechat:release       # 微信正式构建和加固，自动 production
# 新建 .env.test，填入测试后台配置后：
npm run gameplay:build:wechat -- --mode=test
```

Web 调试默认 `development`，发布构建和小游戏默认 `production`；`--mode` 或进程变量 `GAMEPLAY_MODE` 可显式选择其他环境，环境与构建平台分别选择。命令行构建只写隔离工程；Creator 构建面板可填写「后台环境」，同一加载器将配置写入导出的引擎 settings，保留源工程的开发配置。两种构建均不打包 `.env` 原文件。

正式账号启用时必须同时配置 `GAMEAPI_BASE_URL`、`GAMEAPI_GAME_ID`、`GAMEAPI_APPLICATION_ID`，地址须为 HTTPS；配置错误在构建前报错。仅在明确需要本机离线包时设置 `GAMEAPI_ENABLED=false`。开发者登录仅允许 `development` 下的本地 Web 调试，发布和小游戏构建会关闭；客户端配置不切换服务端数据库。

Cocos Creator 3.8.0，竖屏设计分辨率 720×1280。当前正式场景为：

`Launch → AtlasMapV4 → GardenMapOrchard／GardenMapForest／GardenMapOcean → Battle`，以及 `Shop`、`Backpack`、`Camp`。旧 `AtlasMap.scene`、`GardenMap.scene` 及其专属资源已备份移出项目；代码中的 `AtlasMap`／`GardenMap` 继续作为逻辑导航名称，由 `SceneNavigation` 映射到当前场景。

在 Cocos 中打开 `assets/scenes/Launch.scene` 预览。启动页、地图、对局、商店与背包均使用原生可编辑场景／Prefab；素材保留原有 UUID。

登录页沿用原有 Logo 和绿色按钮素材，主按钮尺寸为 520×132 设计单位。呼吸动画只作用于按钮内部视觉节点，点击区域固定，Logo 保持静态。在 Creator 打开 `launch-ui/layouts/LaunchUI.prefab`，选中 `StartAdventure`，可在 Animation 面板调整 `StartButtonBreathe.anim`（3 秒呼吸）；按压反馈在 Button 的缩放过渡中调整。`node tools/refresh-launch-ui.cjs` 可更新指定节点绑定，保留已在编辑器调整过的按钮动画。

Apple Silicon Mac 使用 Creator 3.8.0 时，HDR、FBX 导入工具需要 Rosetta。可先运行 `npm run gameplay:doctor` 检查；若提示 Intel 工具无法执行，按 [Apple 官方说明](https://support.apple.com/en-us/102527) 运行 `softwareupdate --install-rosetta` 并确认许可，完成后重新打开 Creator。构建脚本会提前检查该环境，并将资源导入失败视为构建失败。

```sh
npm run gameplay:typecheck
npm run test:gameplay
npm run gameplay:build
npm run gameplay:preview
```

游戏预览：[http://127.0.0.1:8767/](http://127.0.0.1:8767/)。执行 `node tools/build-park-map-preview.cjs` 后，可通过同一服务的 `/maps/` 从世界地图直接预览。

构建场景统一配置在 `tools/config/gameplay-build.json`。微信正式发布使用 `npm run gameplay:build:wechat:release`，一条命令自动完成发布构建、微信官方三级混淆与水印、包体检查，最终输出 `build/local-wechatgame-official-protected/wechatgame/`。本机公钥已经绑定，保留 `local/wechat-code-fortify-credentials/` 中的专用密钥即可复用；构建需要联网调用微信官方服务，服务失败时命令以失败结束。`npm run gameplay:audit:wechat` 默认复核最终官方加固包。本轮主包 3.76 MiB、总包 27.06 MiB，共 17 个分包；实际大小随版本变化。

`npm run gameplay:build:wechat` 保留调试导出，不调用官方加固；`npm run gameplay:build:wechat -- --release` 保留本地静态混淆的备用发布流程。AppID 可通过 `WECHAT_APP_ID` 指定。以上命令均不上传或发布。直接在 Cocos 构建面板导出不会经过这套自动加固流程。接入、密钥与验证范围见[微信代码加固](docs/game-renewal/75-微信代码加固与分享素材.md)。

打包启动图使用 `settings/splash.png`，独立于登录页素材配置。隔离构建同步微信启动模板，Logo 按屏幕宽度等比显示；更新启动图后需重新构建。

微信基础库选择配置在 `build-templates/wechatgame/project.config.json`，使用 `"libVersion": "widelyUsed"`。构建脚本同步此项覆盖旧引擎的 `"game"` 默认值，并检查导出配置；AppID 仍由环境变量或项目配置决定。

微信构建会将导出图片的 `.webp` 后缀适配为白名单允许的 `.png`，同步 Cocos ImageAsset 格式记录；图片内容保留现有压缩数据，源码与 Web 导出仍使用 WebP。包体检查会拦截遗漏的 `.webp` 文件，防止被微信过滤后报资源不存在。

微信导出字体统一使用无空格且一致的内部名称，避免旧版 Cocos 在真机上拼接字体描述时退回默认字体；字形与度量数据保留，授权文件随包提供。包体检查会验证字体命名与 TrueType 校验和，源字体和 Web 构建保留原样。

浏览器回归使用 Playwright；可通过 `PLAYWRIGHT_MODULE` 指定已安装的模块路径。先运行 `npm run test:gameplay` 和 `npm run gameplay:build`，在另一个终端保持 `npm run gameplay:preview` 运行，再执行：

```sh
export COCOS_GAMEPLAY_URL=http://127.0.0.1:8767/
npm run test:wechat-account:browser  # 模拟微信接口，检查静默登录、可选授权和默认资料
npm run test:local-api:browser       # 临时后台和数据库，检查开发登录及断网进入
npm run test:offline-sync:api        # 临时后台和数据库，检查离线队列、收据及资源冲突
npm run test:offline-sync:browser    # 真实导出界面，检查断网游玩、重启和恢复
```

后三个集成测试依赖同级 `../gameapi` 工程，并自动启动临时服务、使用独立测试数据库；浏览器集成测试使用该工程已安装的 Playwright。微信授权测试使用模拟接口，原生授权仍需微信真机验证。专题测试按对应功能和版本选择；地图测试可设 `PARK_MAP_PREVIEW_URL=http://127.0.0.1:8767/maps/`。

六个场景共用安全区适配：顶部避开刘海与微信胶囊，底部避开手势条，背景铺满屏幕；窗口变化和回到前台时重新布局。`node tests/gameplay/safe-area-browser.cjs` 覆盖手机、平板及反复缩放，检查控件与弹框边界、棋盘空间和存档保留。

花圃首页在 `growth-ui/prefabs/CampHomePage.prefab` 中编辑。左侧小狐和右侧「小狐的心愿」共用一行，按钮随邀请、领种、送花和回信状态更新。花笺使用 `GardenWishDialog.prefab`，其他订单沿用 `GardenOrdersDialog.prefab`。十八块花地保留原图和纵向滚动。点空地打开花种袋，可原地购买花种或花肥，购买后回到同一块地。底栏「世界」回到进入花圃时的地图，工坊和每日任务可从「日常」进入。`tests/gameplay/camp-home-layout-browser.cjs` 检查手机尺寸、安全区、编辑器样式及存档，`tests/gameplay/camp-garden-browser.cjs` 验证触屏种植、送花和补种。

商店首次打开会在原页面准备场景及当前分类所需资源，准备完成后再切换；普通补给不等待工坊头像与配方。直接进入商店时保留背景、加载提示和返回入口。`node tests/gameplay/shop-loading-browser.cjs` 覆盖冷加载、按需工坊加载、返回、失败重试和取消跳转。

界面文案、数值和按钮统一使用 `gameplay-ui/fonts/title.ttf`，字号保留各自的信息层级，禁止混入系统字体和合成粗体。`npm run gameplay:fonts` 检查全部原生场景／Prefab，运行时文字通过 `GameUI.text`／`applyGameFont` 使用同一字体。原始飘分位图数字属于特效素材。

丰收播放只为实际消除的波次安排演出，连锁已清空的预定目标不占等待时间；补棋在最后一轮消失动画完成后开始，粒子尾效并行结束。`node tests/gameplay/harvest-refill-browser.cjs` 检查第 15 关真实通关后的空盘时长、最终棋子及对战／开局／结算字体。

地图绘制后会预取推荐小园，关卡地图绘制后会预取当前关卡的对战资源；预取不创建或修改对局。地图背景、雾层和按钮并行加载，对战资源复用同一请求，非首屏弹框按需加载；移除了已经没有显示用途的旧地图背景加载。补棋保留存活棋子与未变化的地格，收集特效与落子并行完成。共享资源持有独立引用，避免地图卸载时释放后续对战需要的图片。

`npm run gameplay:profile -- latest` 以全新浏览器测量“大园 → 小园 → 可操作对战 → 消除补棋”。默认连接 Creator 的 `http://127.0.0.1:7456/`，可用 `FLOW_URL` 修改；模拟 4 倍 CPU 降速、60 ms 延迟和 1 MiB/s 下载，结果保存在 `temp/gameplay-checks/performance-latest.json`。这是可复现的预览测量，真机体验仍需在手机上复测。切回 Creator 等待脚本编译结束后再扫码刷新，避免测到旧脚本。

[本次对比记录](docs/game-renewal/inventory/runtime-loading-profile.json)：上述模拟条件下，小园冷加载 12.78 → 9.00 秒，对战冷加载 25.26 → 8.46 秒，普通消除补棋 1.19 → 0.78 秒；30 个棋子中复用 27 个节点。

三个大园按探险等级解锁：晴风果乡 1 级、绒绒森境 26 级、珊瑚幻海 56 级；每个大园沿原第一小园的关卡进度无限延伸，其他景段只负责换景。关卡逐关开放，地图显示到当前关卡之后 20 关。保留原经验曲线与首次通关经验奖励，重复通关不重复获得经验。`GARDEN_PLAYTEST.unlockAll=false`；显式本地全开放测试使用独立存档，不改变正式存档和产品解锁规则。

每次进入世界地图定位当前花园，从关卡地图返回时定位刚离开的花园；每次进入关卡地图定位未完成对局或当前进度，商店返回也使用此规则。历史滚动位置不再覆盖定位。

世界地图和三个大园的关卡地图共用 `AtlasHeader`、`AtlasDock` 和 `AtlasCommonUI`。日常和活动分别在地图左上、右上。活动中心按玩家的解锁进度列出旅途礼物、幸运花轮和果园挑战。从岛牌可进入对应的关卡地图，从旅程卡可开始当前关或继续未完成的对局。底栏依次为商店、花圃、背包和世界。

点击地图左上角的等级入口打开“我的旅程”，展示原有徽章、等级、经验、通关与星星统计；对战中也可从“设置 → 个人旅程”查看。头像统一在背包中更换，已有选择保持不变。`node tests/gameplay/journey-profile-browser.cjs` 验证旅程布局、统计、清除确认的取消和对战返回。

地图底部的“背包”进入独立 `Backpack.scene`。头像、道具、物资共用分类、物品网格和详情区；第一版展示已有男女头像及真实道具数量，物资为空状态。点击头像先查看，再点击“使用头像”装备；道具在关卡中使用。返回地图定位当前进度，查看与装备不改动中途棋盘。设计与扩展规则见[背包场景与物品扩展设计](docs/game-renewal/69-背包场景与物品扩展设计.md)，浏览器回归为 `node tests/gameplay/backpack-browser.cjs`。

新开局使用收紧后的关卡配置：首六关为 8～12 步，后续使用 7×7／8×7 棋盘、五至六种棋子及三目标试炼，普通／小憩／试炼交替。旧对局保留原棋盘、步数和奖励，重新开局才使用新配置。`node tools/check-garden-balance.cjs` 使用固定种子的目标优先策略诊断可通关性，不代表真人胜率。

原始设计稿、弃用资源、旧场景和旧代码保留在忽略的 `art-handoff/project-cleanup-2026-11-12/`。备份内容不提交；归档内 `manifest.json` 记录原路径、目标路径与 SHA-256。运行与构建只依赖仓库中的成品资源，不需要这些原图。`node tools/prepare-launch-assets.cjs`、`node tools/prepare-garden-journeys-v3.cjs` 重建素材时会读取本地归档，也可用 `ART_SOURCE_ROOT` 指定原稿根目录。

当前资源目录约 28.5 MiB。九园原尺寸背景使用 WebP 85；203 张 UI 图片无损转为 WebP，位图字体、粒子原始纹理和收益小的小图保留原格式。资源 UUID、透明通道、九宫格参数和布局保留。`node tools/compress-game-images.cjs` 维护压缩成品，重复执行不会对现有 WebP 再次有损编码。格式变更前的图片和元数据备份到忽略的 `art-handoff/image-compression-2026-11-12/`；[压缩记录](docs/game-renewal/inventory/image-compression-applied.json) 包含各文件的输入／输出校验值。

[启动页编辑与账号接入](docs/game-renewal/64-启动场景与账号入口实现.md) · [清理结果与验证](docs/game-renewal/66-项目清理结果与验证.md)

金币与果露按关卡身份首次领取、提分补差额，同档或更低成绩重玩不再产出。果露已下调，限定兑换保持 30 果露合成一枚徽章、六枚兑换永久头像；界面不展示每关剩余额度。详见[奖励防刷与产出校准](docs/game-renewal/75-金币果露防刷与产出校准.md)。

果园新开局统一使用 V10：十五个玩法族、四种三机关组合、每株每次连线最多供养一点，以及分园分档步数表。未发布的 V9 与早期 V10 已合并，历史 V1～V8 对局继续兼容；旧试玩局重新开局时保留资产和通关记录。首八关保护段、独立种子模拟、商店价格和营地账本见[果园统一编排与经济模拟校准](docs/game-renewal/88-果园统一编排与经济模拟校准交付.md)。

微信激励视频已接入补充体力与失败续玩，两个场景共用已配置的真实广告位，真机播放待验。五格金黄／灰色闪电、三十分钟恢复一格；步数耗尽先检查视频是否可用，可用时显示独立续玩框，不可用则直接结算失败。关闭或中断可用广告后确认放弃才扣一格，续玩后再次失败也只扣一次。前八个主线首通期间免扣；广告可恢复一格或同局加三步。满体力隐藏补充广告，体力补充与对局续玩分别展示。开局标题仅显示关卡名称，金币与果露仍按首通及提分补差额结算。平台适配与奖励事务分离，配置和验证范围见[微信广告、体力与续玩交付](docs/game-renewal/76-微信激励广告体力与续玩交付.md)。

体力、果园收获、签到、花轮、藏礼、委托、奖励到账与购买确认八类功能弹框，均继承现有 [DialogShell](assets/bundles/dialog-ui/layouts/DialogShell.prefab)。标题安全区、关闭按钮、主次按钮及三园皮肤统一维护；各自的正文和业务引用保留在 `map-features/prefabs/`。`node tools/author-feature-dialog-shells.cjs` 维护版式，`node tests/gameplay/feature-dialogs-browser.cjs` 验证八类弹框、三套皮肤、三种尺寸及领取／购买流程；预览图在 `temp/gameplay-checks/feature-dialogs/`。

未用图片与压缩前原图已校验并备份到项目同级 `guolianmeng-art-backup/2026-11-13/`。图片由 22.12 MiB 降到 13.94 MiB，UUID、尺寸、透明通道及九宫格参数保留；小水果和数字纹理保持原样。`node tools/optimize-game-images.cjs` 查看候选，`node tools/optimize-game-images.cjs --apply` 先备份后应用。清理、恢复位置及微信分包配置见[清理与发布记录](docs/game-renewal/66-项目清理结果与验证.md)。

森林救援与海洋珍珠投递／预告潮汐已接通正式渐进配方，新开局使用 `local-v6`，旧局继续按原配方恢复。开发 Web 可用 `?gardenTest=forest` 或 `?gardenTest=ocean` 进入隔离试玩；发布包不会启用该入口。规则、关卡节奏、样例与验证范围见[森林与海洋交付](docs/game-renewal/78-森林救援与海洋投递交付.md)。`node tools/check-forest-ocean.cjs` 做固定种子诊断，`node tests/gameplay/forest-ocean-browser.cjs` 检查实际 Cocos 界面。

森林第二版改为清理路格草丛、拆栏和选路救援，去掉前期颜色收集任务；森林与海洋新局均使用五种棋子且无定向补棋。第一关提供实际连线指引，营地、伙伴与清理前后示例统一展示。新局为 `local-v7`，旧局保留兼容；原试玩地址自动切换一次旧测试局，正式档不重置。原因、规则和诊断见[清路玩法与教学改进](docs/game-renewal/79-森林清路玩法与教学改进.md)。

微信正式构建使用 `npm run gameplay:build:wechat:release`，自动执行官方三级加固。
