# 将池管理说明

本文描述仓库当前已实现的将池管理功能，仅覆盖本地读取、校验、备份、JSON 导入导出与批量修改。

## 入口与前提

- 在小抄「设置」页点击「将池管理」打开独立弹窗，由 `mountGeneralPool`（`src/ui/generalPool.js`）动态注入，与「打开福利窗口」并排。
- 弹窗复用 `bindDraggableDialog`（`src/ui/draggableWindow.js`）支持按住标题栏拖动；打开时自动读取当前大厅将池，切换场景（`dxc-switch-scene`）会清空旧快照和预览。
- 仅在**游戏大厅**可用。处于对局（`sceneManager?.IsGameScene`）时提示返回大厅；方案未加载时提示先打开游戏原生将池，再点击「刷新」。
- 支持选择**将池一至三**。切换将池只改变查询和写入目标，不会切换游戏当前的场次绑定方案。

## 模块分工

| 文件 | 主要职责 / 导出 |
| --- | --- |
| `src/runtime/gameAdapter.js` | `laya.shield()`、`laya.own()`、`laya.getPoolEnvironment()` 按需定位大厅环境、管理器与可见原生将池窗口 |
| `src/types/global.d.ts` | 定义 `GeneralPoolEnvironment` 等宿主定位类型 |
| `src/generalPool/host.js` | `field`、`positiveId`、`flag`、`shadow` 与白名单只读调用封装 `query` |
| `src/generalPool/scope.js` | `resolvePoolMode` 解析场次（自动识别或手选）并捕获本场模式配置 VO |
| `src/generalPool/reader.js` | `readPoolState`、`readGeneralPool`、`exportGeneralPool` 读取、核对开关与人数、导出名单 |
| `src/generalPool/local.js` | `readPoolFile`、`validatePoolData`、`previewPool`、`applyPool` 校验、差异预览与批量写入复核 |
| `src/generalPool/backups.js` | `listPoolBackups`、`savePoolBackup`、`renamePoolBackup`、`deletePoolBackup` 管理 IndexedDB 备份 |
| `src/ui/generalPool.js` | `mountGeneralPool` 渲染弹窗、搜索列表、备份管理、差异预览与嵌套确认框 |
| `src/ui/generalPool.css` | 弹窗与确认框样式（确认框内容过长时可滚动） |
| `src/dom.js` | 在加载界面后调用 `mountGeneralPool` 注入入口 |

## 读取与核实

### 定位宿主对象

`laya.getPoolEnvironment()` 仅在打开面板、手动刷新、切换场次、导入导出及复核时按需调用，不放入每帧更新或协议分发，也不会主动发请求、写开关或自动加载方案：

- `shield`（方案管理器）：从 `WindowManager.proxy`（无值时回退缓存的 `ServerProxy`）的 `decodeShieldGeneralAllData` 事件监听者中取首个未销毁且含 `GetShieldGeneralGameModelNode` 的对象。
- `own`（自有武将管理器）：从同一代理的 `decodeUpGeneralPoolData` 事件监听者中取首个未销毁且含 `selfGeneralDict` 与 `getOwnGeneral` 的对象。
- `poolWindow`：仅接受当前舞台上唯一可见的 `ModeGeneralPoolWindow` 实例；存在多个可见窗口时 `ambiguous` 为真并停止读取。
- `modeVO`：读取可见窗口的 `modeVO` / `modeVo` / `vo` / `_vo` 作为备用配置。

实机样本中，上述两个事件分别对应游戏管理器实例，`shield` 与 `own` 不依赖按猜测类名调用 `laya.get()`。所有宿主查询方法均通过 `host.js` 的 `query()` 执行：仅允许已知查询白名单，并通过函数源码检查拦截明显写操作或请求调用；异常或签名不符时保留未知状态，不视为 `false` 或空名单。

### 区分三种方案编号

| 名称 | 字段 | 来源 | 用途 |
| --- | --- | --- | --- |
| 场次绑定方案 | `bound` | `GetShieldGeneralGameModelNode(mode, section)` | 确定游戏计数器使用的基准方案 |
| 来源方案 | `sourceScheme` | JSON / 备份文件 | 记录导出时的方案号，不决定写入目标 |
| 目标将池 | `target` | 弹窗中选择的 1、2、3 | 读取、差异预览与批量提交共用 |

### 场次识别与配置捕获

下拉框提供三个选项：「自动识别场次（需打开原生将池）」「军八 74/4」「斗地主练习 161/3」。

- 有可见原生将池窗口时，从窗口及其 `vo` / `info` / `modeVO` 中提取唯一场次；检测到多个场次或与手选项冲突时停止读取。
- 无可见窗口时，自动识别提示打开原生将池或手选场次。
- 在继承 `shield` 的临时对象上截取 `GetHasGeneralNumByModeIdAndSectionByVO` 回调捕获模式配置 VO（包含 `Id`、`InFactGeneralList`、`CantCloseGeneralList`、`MinGOpen`），不替换宿主方法。

### 开关、归属与校验条件

- 目标方案需存在于 `clientSchemeList`（或 `GetShieldGeneralSChemeNode(target)`），且 `locked` / `is_locked` / `isLocked` 均不为真。
- 在临时对象上观察 `GetNowOpenGeneralCntById(modeId)` 对 `GetShieldGeneralState` 的调用，自动识别方案参数位置（`schemeArgument` 为第 1 或第 2 个参数）。目标与绑定不同时，以目标方案重跑计数器获取开启数，并逐项读取 `GetShieldGeneralState`。
- 归属与可用性通过遍历 `own.SelfGeneralDict` / `own.selfGeneralDict`（最多 30000 节点）并结合 `getOwnGeneral(id)`、`IsForever`、`HasGeneral(id)`、`CanUse`、`CheckIsClosed(target)` 获取。强制开启武将按开启处理。
- 满足以下全部条件才视为「已核实」（`issues` 为空），否则禁用导出、备份及应用预览：
  - `mode === 161 && section === 3` 时存在有效的 `minimum` 且强制名单非空；其他场次若模式强制名单为空但原生窗口 `cantCloseList` 非空，视为未加载完整。
  - 已确认方案参数位置 `schemeArgument`。
  - 场内无归属未知的武将，且无「永久拥有、非强制但 `GetShieldGeneralState` 开关未知」的武将。
  - 永久拥有数与 `GetHasGeneralNumByModeIdAndSection(mode, section)` 一致。
  - 开启数与目标方案的 `GetNowOpenGeneralCntById(modeId)` 一致。

### 切换将池时的快照复用

同一弹窗、同一场次模式且当前 `stage` 未变时，若上次快照已核实，切换将池（`readPoolState`）会复用上次的宿主环境引用与武将归属、可用性；**每次仍重新查询目标方案的锁定状态、参数位置、开关、永久拥有计数和目标开启计数**。

若场次、模式 ID、绑定方案、拥有计数、武将集合或强制名单发生变化，将自动回退到完整重新定位与读取。相同人数下的归属互换或可用性变化，需要点击「刷新」完整重读。关闭弹窗、切换场景会清空快照；手动「刷新」、切换场次、导出、备份、预览导入和写入复核始终完整重新读取。

## 本地备份与 JSON 文件

### 文件契约（`sgsol-pool/v1`）

```json
{
  "format": "sgsol-pool/v1",
  "mode": 74,
  "section": 4,
  "sourceScheme": 2,
  "enabledIds": [1, 7, 18]
}
```

- **导出 JSON**：导出前完整重读当前将池，若与界面快照不同则中止。导出内容仅含本模式内永久拥有且已开启的武将（含永久强制武将），按 ID 升序排列。文件名格式：`sgsol-{mode}-{section}-{sourceScheme}-{enabledIds.length}.json`。
- **导入限制**：文件上限 256 KiB。`validatePoolData`（JSON 与备份共用）校验：`format` 为 `sgsol-pool/v1`、`mode` 为正安全整数、`section` 为非负安全整数、`sourceScheme` 为正安全整数、`enabledIds` 为非空无重复的 1–7 位正整数数组。不写入完整库存、游戏对象或账号信息。

### 浏览器本地备份

- 使用 IndexedDB 数据库 `dxc-general-pool`（版本 1）的对象仓库 `backups`，以自增 `id` 存储 `{ createdAt, data, name? }`。
- 每次「保存本地备份」都会重读当前将池校验一致性，并新增一条记录保留历史版本。
- 展开「本地备份」支持「预览导入」「下载」「重命名」「删除」。重命名留空保存可恢复默认时间显示；名称仅用于本地展示，不写入 JSON 文件。
- 备份不包含账号信息，但同一浏览器当前站点下的账号共享，清除站点数据会删除备份。IndexedDB 不可用时仍可使用 JSON 文件。

## 差异预览、提交与复核

### 差异预览（`previewPool`）

**导入名单代表希望保留的完整开启白名单；名单中未包含的已开启可关闭武将会被关闭。**

| 分组 | 含义 | 处理 |
| --- | --- | --- |
| `close`（需要关闭） | 永久拥有、可调整、当前开启、不在名单内 | 默认展开，提交时放入 `close` |
| `open`（需要开启） | 永久拥有、可调整、当前关闭、在名单内 | 默认展开，提交时放入 `open` |
| `fixed`（强制保留） | 永久拥有、不可关闭 | 始终保留开启 |
| `kept`（已经开启） | 永久拥有、可调整、当前开启、在名单内 | 保持开启 |
| `unowned`（未永久拥有，跳过） | 非永久拥有（含临时可用） | 跳过，不参与开关操作 |
| `unknown`（不在本场名单，跳过） | 未知或其他模式的 ID | 跳过 |

- 预计开启人数：`expected = pool.enabled + open.length - close.length`。
- 本场名单有效数：`validCount = data.enabledIds.length - groups.unknown.length`（未永久拥有的本场武将计入 `validCount` 参与最低人数检查，但不参与开关操作及 `expected` 复核）。
- 存在可调整永久武将开关未知时直接返回错误并停止预览。出现以下任一情况时标记 `blocked`，禁用应用按钮：
  - `open` 与 `close` 均为空（当前将池与名单已一致）
  - `open` 与 `kept` 均为空（没有匹配的可调整永久武将）
  - 未取得最低开启人数 `pool.minimum`
  - `expected < pool.minimum && validCount < pool.minimum`
  - 任一待开启或待关闭的武将 `usable` 不为真

### 批量提交与复核（`applyPool`）

1. 点击「应用到 …」后弹出嵌套确认框（`askPool`），展示目标场次、目标将池、开启/关闭/跳过人数和预计开启人数。确认后才进入提交流程，期间禁用弹窗控件并阻止 `Esc` 关闭。
2. **提交前重读**：校验 `stage`、`shield`、`own` 引用以及 `mode`、`section`、`modeId`、`bound`、`target`、`minimum`、`schemeArgument` 与完整 `rows` 快照；任何变化均废弃旧计划。
3. **接口检查**：`batchMethod` 沿 `shield` 原型链检查 `SendClientShieldGeneralBatchReq`，要求 3 参数且源码包含 `CLIENT_SHIELD_GENERAL_BATCH_OPERATE_REQ` 与 `{scheme_id:…,general_close_list:…,general_open_list:…}` 映射，同时确认 `shield.ShieldGeneralBatchState` 不为真。
4. **单次提交**：调用 `SendClientShieldGeneralBatchReq(target, close, open)`。同步返回 `false`、异步 reject 或 resolve `false` 视为失败，不重发。
5. **轮询复核**：依次等待 `250`、`400`、`650`、`900`、`1200`、`1600`、`2000`、`2500` ms 重读。若环境、场次、目标或武将名单（ID、归属、强制标记）变化则中止。无 `issues`、异步调用已结束、全部永久武将开关与预期一致且 `enabled === expected` **连续两次匹配**后，显示「已复核」。
6. **结果未确认**：超时或异常时提示「已提交，尚未确认结果」及未匹配数量/示例（最多 3 个 ID），**绝不自动重发或反向补偿**，需手动刷新核对。

## 当前列表筛选与手工验收要点

当前将池列表支持按武将名或 `#ID` 搜索（武将名取自 `CharacterConfig`）。弹窗与写入流程涉及游戏宿主环境，不编写 UI 自动化测试，变更后建议手工核对：

- 设置页「将池管理」与「打开福利窗口」并排且各自可用；弹窗标题栏可拖动，小窗口下确认框可滚动且关闭按钮可达。
- 切换将池一至三时，绑定方案文字与当前高亮目标独立正确；切换场景后旧快照与预览应清空。
- 分别验证「开窗自动识别」和「关窗手选」军八 `74/4`、斗地主练习 `161/3`，以及窗口与手选项冲突时的拦截。
- 验证备份保存、重命名（含取消保留原名、留空恢复默认）、下载、预览导入与删除；确认文件导入与备份预览结果一致。
- 用其他场次文件、重复 ID、缺失强制武将、低于最低人数的名单测试拦截；确认取消预览不会修改游戏。
- 实机确认批量修改后的开关与人数复核、以及超时场景下仅提示刷新核对而不自动重发。
