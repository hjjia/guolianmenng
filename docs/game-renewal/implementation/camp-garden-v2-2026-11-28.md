# 营地种植第二版与共享后台事务

当前已升级为[六种花与隔天回访](camp-garden-v3-2026-11-28.md)，增加长周期花和施肥上限；以下为三种花版本的交付记录。

2026-11-28 已完成本地实现、Cocos Web 构建和真实本地 API 联调。本版保留连续18块地、逐块开垦、小狐陪伴、小屋自由拖放，以及工坊／每日任务／营地日常入口。

## 玩家流程和数值

领取月露花种 → 选花 → 播种 → 免费浇水 → 等待或施肥 → 收获 → 选择花束订单。订单没有倒计时，不枯萎，不要求在线等待。每株收获1朵花并返还1粒同类花种。

| 花种 | 普通成长 | 解锁 | 商店每包3粒 |
| --- | --- | --- | --- |
| 月露花 | 2小时 | 邀请小狐，领取初始花种 | 90金币 |
| 晨露雏菊 | 30分钟 | 完成「第一束花」 | 60金币 |
| 星铃花 | 6小时 | 完成「初见花束」 | 180金币 |

整个存档的第一株仍为浇水后5分钟；旧档已经种下、尚未浇水或正在成长的花保留旧规则5分钟／30分钟，成熟时间不重算。每株可施肥一次，减少原成长时长的三分之一。花肥每包3份，90金币，也可通过订单获得。

花种来源为首次领取3粒月露花种、领取之后每个新增主线首通1粒月露花种、收获返还、解锁订单赠送和商店购买。重玩与领取前的历史首通不补发种子。花种、鲜花和花肥在背包材料页查看；不同花种分别显示数量。

同时显示3张花束订单：

| 位置／订单 | 交付 | 奖励 | 后续 |
| --- | --- | --- | --- |
| 1：第一束花 | 月露花1 | 60金币、花肥1、雏菊种3 | 一次性，解锁雏菊，替换为月露花束 |
| 1：月露花束 | 月露花3 | 270金币、花肥1 | 可重复 |
| 2：晨光小束 | 雏菊3 | 90金币、花肥1 | 第一束花后开放，可重复 |
| 3：初见花束 | 月露花2、雏菊2 | 300金币、花肥2、星铃种2 | 一次性，解锁星铃花，替换为星夜花束 |
| 3：星夜花束 | 星铃花2 | 420金币、花肥2 | 可重复 |

旧版交付次数保留为历史记录；新版两个解锁订单各有独立凭据，不因重新打开面板或重试重复发奖。

## 代码与原生界面

- `assets/scripts/gameplay/application/CampGardenCatalog.ts`：本地和后台共用的花种、价格、订单、解锁条件。
- `CampGarden.ts`：带修订号的业务指令、状态投影和v2数据校验；`CampGardenLegacy.ts`保留旧档校验。
- `LocalPlaySession.campGardenCommand`：统一本地／云端事务入口，保留旧`campGardenAction`适配。
- `assets/bundles/growth-ui/prefabs/CampHomePage.prefab`：实际营地页面；内嵌花田、三张选种卡片、花束订单和花种商店按钮。
- `CampGarden.prefab`、`CampGardenPlot.prefab`：花田和地块模板。页面内嵌实例也需在Creator中维护。
- `GardenOrdersDialog.prefab`：复用现有`DialogShell`与`GrowthDialogShell`，原生3张订单卡片；由`CampGardenOrdersView`绑定数据与交付动作。
- `shop-catalog.json`：新增「花种」分类，购买继续使用已有`PurchaseDialog`。运行时价格、库存、解锁条件来自共享规则。

位置、字体、底板、花朵各阶段与动画由Prefab持有。View只设置文案、显示状态和交互。三种开花图分别绑定原生节点，幼苗／花苞共用现有素材；原始生成图保存在`art-handoff/camp-garden-v2-2026-11-28/masters/`，新增运行时WebP合计62,412字节。补充字体时保留原有字形和度量。

`tools/author-camp-garden-v2.cjs`和`tools/prepare-camp-garden-v2-art.cjs`是已执行的一次性迁移工具，会拒绝覆盖已迁移资产；日后调整通过Creator维护。

## 后台接口约定

沿用现有`POST /gameapi/v1/games/{game_id}/state/commands`，无需新增种植专用路由或数据库表。客户端`CloudPlayTransactions`负责写入租约、待确认请求与重试；后台在同一数据库事务中写档案、资产流水、奖励权益和操作凭据。

```json
{
  "operation_id": "同一次操作和重试始终使用同一个标识",
  "expected_version": 12,
  "write_generation": 1,
  "rules_version": "服务端与客户端共享规则的SHA256",
  "command": {
    "name": "campGardenCommand",
    "args": [{
      "type": "buy",
      "revision": 8,
      "productId": "garden.seed.moon",
      "catalogVersion": 1,
      "coins": 90
    }]
  }
}
```

指令及必要参数：

| type | 其他参数（均带revision） |
| --- | --- |
| claimSeeds | 无 |
| open / water / fertilize / harvest | plot，0～17 |
| plant | plot、cropId：moon / daisy / bell |
| deliver | orderId：welcome / moon / daisy / mixed / bell |
| buy | productId、catalogVersion、coins报价 |

客户端不提交产量、奖励或时间。服务端使用自身时钟和共享目录校验报价、库存、花种解锁、地块、成熟时间与修订号。余额不足、尚未解锁、重复交付解锁单、过时报价等返回`result:false`，不改变资产；协议版本、账号归属及写入租约冲突沿用已有错误。HTTP响应失败时客户端不确认获得资源，保留待确认操作，重进先查询同一操作凭据。

资产流水中的`garden.seeds`和`garden.flowers`继续表示月露花，新增`garden.seeds.daisy`／`garden.flowers.daisy`和`.bell`，不把总数再记一遍。花肥使用`garden.fertilizer`。两个一次性权益为`garden-order-v2:welcome`与`garden-order-v2:mixed`。

后台共享包位于相邻`gameapi/internal/games/guolianmeng/economy.bundle.js`及`.json`，同步生成客户端`CloudRulesVersion.ts`：

```sh
node ../gameapi/scripts/build-guolianmeng-rules.mjs
```

本次规则版本为`73e95d55536b72f9129fc2479d5c31f715c5200f4879384f21e10a31bd673f9a`。更新共享业务后需重建两端并重启后台；正式发布时须协调客户端与后台规则版本。当前尚未打微信加固包或发布。

## 存档兼容

顶层存档标识仍是`guolianmeng.local.play.v1`；花田内部升级为`campGarden.version=2`。v1资源映射为月露花分类，保留旧计数、订单历史、已开地块和每株的成长时间。读取只做内存投影，首次成功业务操作才写v2；失败不迁移、不扣资源。新增花种分项账、购买包数、订单计数和历史计数均有平衡校验。明确损坏档案仍按S04报告并保留原文，不清空或补发起始资源。

进行中的本地棋盘、住处坐标和其他业务状态保持原样。云端仅上传局摘要，不上传完整棋盘；清空本机缓存后恢复已确认资产和种植进度，不恢复中途棋盘。未来再改成长配置时需增加明确的存档兼容规则，不能直接改目录数值后使既存v2校验失效。

## 本地试玩与验证

Web试玩：<http://127.0.0.1:8779/>；本次独立预览后台为`127.0.0.1:8088`，数据库在相邻后台的`var/preview/camp-garden-v2-20261128.db`。原8080服务与数据库未替换。Creator原项目配置仍指向8080，使用Creator预览时需重启该后台使其载入新共享规则。

预览后台启动（在`gameapi`目录）：

```sh
APP_ENV=development HTTP_ADDR=127.0.0.1:8088 PUBLIC_URL=http://127.0.0.1:8088 DATABASE_PATH=var/preview/camp-garden-v2-20261128.db DEV_PLAYER_ACCOUNT=developer ./scripts/go.sh run ./cmd/gameapi
```

Web构建时可以仅覆盖副本中的开发接口，源配置不变；此覆盖只接受本地回环HTTP地址，正式发布构建禁止使用：

```sh
GAMEAPI_DEVELOPMENT_BASE_URL=http://127.0.0.1:8088 npm run gameplay:build
```

已通过：

- Cocos类型检查，全部700项逻辑测试，其中17项种植专项；891个原生Label字体审计。
- Cocos Web实际构建，10组原生界面浏览器检查：三种花完整解锁、订单交付、商店购买、18号地滚动开垦、背包数量、小屋触摸拖放与返回。
- 360×640、393×852、430×932三种屏幕；重复渲染和尺寸切换后保留编辑过的字体和花朵位置。
- 相邻`gameapi`全部Go测试；新增API集成测试覆盖旧计时迁移、报价及解锁校验、幂等流水、一次性订单、服务端时钟与数据库失败回滚。
- 真后台＋Cocos浏览器6组联调：旧档及本地棋盘保留、订单／购买、已提交但响应丢失后的恰好一次恢复、清缓存恢复、提前收获／伪造时间拒绝、请求不携带棋盘。

日志、截图和回执位于`output/camp-garden-v2-2026-11-28/`。浏览器界面检查使用注入时钟快速覆盖成长阶段；联网测试使用真实服务端时钟。尚未执行本轮微信真机验证。
