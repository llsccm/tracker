# 三国杀小抄项目生命周期机制

本文档说明应用整体运行周期、Room/View 挂载与销毁、局内状态流转，以及关键入口位置。
Room 内部状态所有权、行为模块与写入管线见 [`room.md`](room.md)。
**维护约定**：只引用文件路径与符号名，不绑定源码行号（避免 markdown 链接 hash 行号或 `路径:行号` 文案），避免代码移动后失效。

---

## 一、应用整体运行周期

经典版入口文件为 [`src/index.js`](../../src/index.js)，在 `/220/miniGame/` 页面跳过启动；核心流转如下：

```mermaid
graph TD
    A[Greasemonkey 注入] --> D[重写 console.log]
    D --> E[执行 INIT 初始化生命周期]
    E --> F[等待宿主环境就绪]
    F --> G[DOM 初始化与 Iframe 注入]
    G --> H[加载并解析远端配置]
    H --> I[挂载核心逻辑并监听控制台消息]
    I --> J[消息接收与过滤分发]
```

### 1. 初始化阶段 (INIT)

- **触发条件**：脚本在 `document-start` 注入后执行，劫持 `console.log`，随后调用 `main('INIT')`。Vite 开发更新通过页面刷新重新初始化。
- **执行时序与入口**：
  1. [`src/index.js`](../../src/index.js) 的 `main('INIT')` 调用 [`src/dom.js`](../../src/dom.js) 的 `Init()`。
  2. `Init()` 调用 [`src/ui/lifecycle.js`](../../src/ui/lifecycle.js) 的 `configureViewport()` 配置布局视口，并通过 `startGameSizeUpdates()` 一次性订阅统一窗口尺寸通知。订阅持续到页面销毁，中心位置立即更新，`scheduleSetGameSize()` 对连续尺寸变化进行防抖，回调执行时重新读取当前 `laya.scene` 的尺寸与最终页面变换。
  3. `waitForFrameEnvironment()` 只轮询经典版宿主依赖（`JSZipUtils`、`CtrUtil.Ctr.Ofb_Dec`、`ChannelUtils`、`#bgDiv`），就绪后结束等待。界面注入不等待 Laya 场景。
  4. `Init()` 调用 [`src/dom.js`](../../src/dom.js) 的 `initFrame()`：
     - 首次调用创建 `frameReady` Promise，后续调用共享同一结果，页面内只执行一次界面初始化；
     - `createSeatOverlay` + `addFrame()`，经 [`src/utils/htmlResource.js`](../../src/utils/htmlResource.js) 的 `loadInterfaceHtml()` 加载远端 `html/iframe.html`；
     - DOM 注入完成后立即调用 `setGameSize()`：主窗口尺寸由 `dom.js` 调整，座位覆盖层统一交给 [`src/ui/seatOverlay.js`](../../src/ui/seatOverlay.js) 的 `updateSeatOverlay()`，按当前场景的 `width` / `height` 与游戏缩放同步 `UI` 和外层 `#seatUI`；场景尚未就绪时留待座位更新或首轮消息再次同步；
     - [`src/config/ConfigManager.js`](../../src/config/ConfigManager.js) 的 `loadAndParseConfigs()` 解析远端 `Config_w.sgs`。
  5. `Init()` 完成后明确返回 `true`，入口将 `main` 推入 `window._SGSMODULE`；异步初始化失败由入口记录错误并调用 `notifyScriptError()`。

重制版 poker 由 [`src/poker/index.js`](../../src/poker/index.js) 独立启动，仅匹配 `/220/miniGame/` 页面。两个入口共用 [`src/runtime/protocolConsole.js`](../../src/runtime/protocolConsole.js) 接管控制台；poker 使用 `grant: none`，直接通过 `window` 接入宿主窗口，本地模型通过原生 `fetch` 连接支持 CORS 的服务。poker 直接注册斗地主处理器，不调用经典版 `Init()`、不修改视口、不加载经典版界面或配置。协议监听不等待 canvas；斗地主面板自行等待 canvas 后挂载。DOM 就绪后在右下角挂载“斗地主助手”，出牌提示默认开启，轮到自己决策时自动请求本地模型；技能版与 DouZero 各最多 5 个候选分别显示在左上角、右上角，可取消勾选关闭，也可通过 `window.__dxcPokerHints` 配置连接或提交完整快照。关闭提示、结束或离桌使在途提示失效，详见 [`../doudizhu.md`](../doudizhu.md)。DEV 环境先注册协议录制监听，再在助手面板中挂载录制工具；助手与记录保留到页面结束，不随单局面板清理。

poker 左右出牌提示框通过 `subscribeDoudizhuViewMount()` 与明牌框共用挂载生命周期；明牌框移除时一并移除提示框并使原在途结果失效，重新挂载时恢复提示框。右下角助手及其开关、服务地址、DEV 录制工具仍属于页面生命周期。

poker 通过 `syncUserIdentity()` 同步首次协议用户身份，并将 `ClientUserbaseinfoRep` / `ClientUserdetailRep` 交给共用的 `handleUserProfileSkin()`，按本地 `blockSkinStateSwitch` 屏蔽其他用户动态三国秀，保留自己的动态三国秀；该链路不调用经典版 `initFrame()`。

覆盖层通过 `Laya.Utils.getTransformRelativeToWindow(scene, 0, 0)` 读取场景最终的页面原点与缩放。
该变换包含场景、舞台和 Canvas 适配，以及游戏对 `window.PclobbyEnlargeNumber` 的实际应用，
无需再单独乘以游戏倍率或除以 DPR。覆盖层 CSS 尺寸使用场景尺寸乘以最终缩放，中心使用
实际原点加上显示尺寸的一半，适配游戏上下留白不相等的情况。内部座位尺寸与坐标继续使用
最终缩放乘以 DPR，提交 CSS 坐标时再除以 DPR。
明牌框的纵向偏移 `SEAT_TOP_OFFSET` 与侧边布局偏移 `UI.leftRightTop` 均使用游戏逻辑坐标，
乘以当前布局倍率后叠加，再与其他布局坐标统一换算为 CSS 坐标。

整个脚本只注册一个原生 `window.resize` 监听器，尺寸同步和拖拽窗口位置纠正通过订阅共享。
最后一个订阅取消时移除原生监听；主动触发使用 `requestWindowResize()`，仍通知宿主游戏。
当前布局通过窗口尺寸同步和已有座位更新入口刷新，读取 Laya 场景尺寸与最终页面变换。
窗口尺寸防抖时长统一由 [`src/dom.js`](../../src/dom.js) 的 `GAME_SIZE_DEBOUNCE_MS` 维护。
牌镜像省略号检查由 `setGameSize()` 在布局更新后的动画帧调用 `refreshZoneMirrorOverflow()`，
`draw.js` 不自行注册全局事件。拖拽窗口的元素 `ResizeObserver` 继续处理内容或元素自身尺寸变化。

### 2. 消息分发阶段

- **触发条件**：宿主输出日志，触发劫持后的 `console.log`。
- **执行时序与入口**：
  1. [`src/index.js`](../../src/index.js) 的 `sgsConsoleLog` 遍历 `window._SGSMODULE` 分发。
  2. `main` 提取消息对象，进入 [`src/logic.js`](../../src/logic.js) 的 `logic()`。
  3. [`src/featureFlags.js`](../../src/featureFlags.js) 的 `isRetainedLogicMessage()` 做白名单过滤。
  4. 按 `ClassName` / `className` 分发到 `src/handler/` 等处理器。

### 3. 页面刷新与销毁

- 页面内只初始化一次 UI，刷新页面后旧脚本与其 DOM、窗口监听、定时任务一起销毁，新页面重新执行 INIT。
- `frameReady` 保留成功或失败的初始化结果，初始化失败后通过刷新页面重新尝试；HTML 加载失败直接拒绝初始化，由经典版启动入口记录错误。
- 主界面窗口订阅持续到页面销毁；拖拽窗口等局部组件仍在自身销毁时取消订阅和断开观察器。页面级 UI 生命周期与下节单局 Room/View 生命周期分别管理。

---

## 二、记牌器 Room 与 View 生命周期

浏览器侧默认控制器由 [`src/tracker/runtime/bridge.ts`](../../src/tracker/runtime/bridge.ts) 创建，经 [`src/tracker/runtime/browser.ts`](../../src/tracker/runtime/browser.ts) 导出 `tracker`（`TrackerController`）。

Controller 的注入 `logger.error` 保留原对象绑定；未注入时，每次调用读取当前的
`trackerLogger.error`，使控制器创建后安装的回放诊断替身仍能捕获失败。日志开关也在调用时读取。

```mermaid
sequenceDiagram
    participant Engine as 宿主协议
    participant Logic as logic.js
    participant Handler as handler modules
    participant Overlay as ui/seatOverlay
    participant Bridge as tracker bridge/controller
    participant Room as tracker/Room.ts
    participant View as tracker/view

    Note over Engine,View: 脚本 INIT 阶段
    Logic ->> Logic: Init() / initFrame()
    Logic ->> Logic: 注入 html/iframe.html 骨架

    Note over Engine,View: 对局标识与模式预识别
    Engine ->> Logic: decodeGameRecordInitInfo
    Logic ->> Logic: Game.updateRecordInfo({ gameId, matchName })
    Note over Logic: 只更新对局信息，不重置播放状态

    Note over Engine,View: 单局开始（录像当前主路径）
    Engine ->> Logic: decodeGsClientUserSeatFlagNtf
    Logic ->> Handler: handleRecordStartGame(msg)
    Handler ->> Overlay: resetSeatOverlay()
    Handler ->> Bridge: tracker.initTrackerRoom()
    Bridge ->> Room: new Room()
    Bridge ->> Logic: Game.beginPlayback()
    Note over Logic: 每次座位开局都重置运行状态，同一录像重播也生效
    Bridge ->> Room: registerDefaultMoveEventHandlers(room)
    Handler ->> Bridge: tracker.registerTrackerPlayers(seatinfo, user.userID)
    Bridge ->> View: mount(room)
    View ->> View: 初始化固定手牌容器 / 同步可见性

    Note over Engine,View: 同局重复初始化通知（也可能在座位消息前到达）
    Engine ->> Logic: decodeGameRecordInitInfo
    Logic ->> Logic: 相同 gameId 保留座位、回合与技能状态

    Note over Engine,View: 牌堆就绪
    Engine ->> Logic: MsgGamePlayCardNtf
    Logic ->> Logic: readyTrackerGame(msg.CardList)
    Logic ->> Bridge: tracker.initTrackerDeck(paidui)
    Bridge ->> Room: initDeck(cardIDs)
    Bridge ->> View: mount(room)
    View ->> View: buildCardTypeButtons / scheduleRender

    Note over Engine,View: 先手与主视角补齐
    Engine ->> Logic: GsCFirstPhaseRole / MsgGameShowFigure
    Logic ->> Bridge: tracker.setTrackerFirstHand(SeatID)
    Bridge ->> Room: setFirstHand() / updateFixedViewIds()
    Bridge ->> Overlay: updateSeatOverlay(room)（经浏览器回调）

    Note over Engine,View: 对局运行
    Engine ->> Logic: PubGsCMoveCard / Turn / Phase / Reveal
    Logic ->> Bridge: tracker.syncTrackerMove() / scheduleTrackerRender()
    Bridge ->> Room: moveCards() / resolveConstraints()
    Bridge ->> View: scheduleRender() / dirtyRenderState

    Note over Engine,View: 单局结束
    Engine ->> Logic: MsgGameOver
    Logic ->> Handler: handleGameOver(ProtoObj)
    Engine ->> Logic: ClientLeavetableRep / ClientRecommendShopItemRep
    Logic ->> Handler: handleLeaveTable()
    Handler ->> Bridge: tracker.destroyTrackerRoom()
    Bridge ->> View: unmount()
    Bridge ->> Room: destroy()
```

### 1. 应用 INIT：只准备承载环境

- 注入外层 DOM、座位覆盖层与主面板 HTML，加载配置，建立消息分发入口。
- **不会**调用 `initTrackerRoom()`，也**不会**执行 `view.mount()`。
- 视图依赖的 `#orderAndShouPai`、`#button`、`#knownCards`、`#paiduiCards`、`#qipaiCards`、`#cardDetail` 等节点来自 INIT 加载的 `html/iframe.html`。

### 2. 单局开始：创建 Room 并注册玩家

当前代码中的协议入口：

| 协议                            | 处理                                                                             | 说明                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `decodeGsClientUserSeatFlagNtf` | [`handleRecordStartGame()`](../../src/handler/StartGame.js)                      | **当前主动路径**（录像/座位旗标）；`resetSeatOverlay` → `initTrackerRoom` → `registerTrackerPlayers` |
| `GsCModifyUserseatNtf`          | `handleStartGame()` 已导出但在 [`logic.js`](../../src/logic.js) 中**注释未调用** | 历史开局入口；`IsGameStart` 时同样走 `initTrackerRoom` + 玩家注册。恢复时需重新接通分发                                |

执行顺序（以 `handleRecordStartGame` / `handleStartGame` 为准）：

1. `resetSeatOverlay()`：清理上一局的座位数据与镜像，隐藏容器并清空旧布局。骨架跨局复用，不按人数提前显示容器。
2. `tracker.initTrackerRoom()`（[`TrackerController`](../../src/tracker/runtime/trackerController.ts)）：普通开局销毁旧 Room，创建新 Room，在注册玩家前调用其 GameState 的 `beginPlayback()`，重置本轮运行状态，再注册默认移动事件处理器。若 `SsClientVersionNtf` 已提前创建重连 Room，本次座位通知复用该 Room，不再次清空先手、轮次与牌堆。
3. `tracker.registerTrackerPlayers(infos, user.userID)`：
   - `Room.registerPlayers()` 兼容 `SeatID`/`seat_id`、`ClientID`/`user_temp_id`；
   - 按 `user.userID` 匹配主视角；匹配不到则 `Game.isRecord = true`；
   - `size` / `seatIDs` 由 Room 写入，再 `syncRoomSeats` 到 Game；
   - 若重连先手已到达，补齐 `fixedViewId` 与座位布局；牌堆已就绪时补建玩家区索引。
   - `view.mount(trackerRoom)`（牌堆未就绪时只建固定手牌容器）。

Room 重建保留已经收到的对局 ID 和模式信息。

`SsClientVersionNtf` 在首次登录和断线重连时都会到达。Controller 在没有 Room 时忽略它；
已有 Room 时通过 `beginTrackerReconnect()` 销毁旧局运行状态、提前创建 `degraded` Room，
由该 Room 接收随后到达的初始化信息、先手、轮次、牌堆及公共区移动。晚到的座位通知只消费
一次待注册标记并补注册玩家，不重复重建。连续断线会重新创建恢复用 Room；销毁 Room 时清理
待注册标记。重连完成后的普通座位开局仍重建为 `full`，不把降级状态带入下一次播放。

`decodeGameRecordInitInfo` 由 `Game.updateRecordInfo()` 处理：按 `gameId` 的无符号高低位
生成稳定键，新 ID 清理旧对局元信息再更新模式，但不重置座位、轮次、录像标记或技能状态。
有效 `matchName` 更新模式；缺省名称不清理已知模式，相同名称不覆盖牌堆协议后续确认的模式。

`gameId` 标识对局内容，当前 Room 实例标识一次运行。同一录像点击重新播放也会再次收到
`decodeGsClientUserSeatFlagNtf`；该消息经 Controller 调用 `Game.beginPlayback()`，清空回合、
主视角、手牌配置与全部 `spell` / `tracker` 暂存，并重建 Room。模式标记先恢复默认值，再根据
保留的 `matchName` 重新识别，避免上一轮牌堆推导的标记残留。重复初始化信息无论出现在座位
消息之前或之后，都不会再次重置运行状态；缺少 `gameId` 的旧数据也使用同一座位开局边界。

对局 ID 与模式名称随显式对局重置或 `Game.end()` 清理，不随 `bindRoom(null)` 清理。
初始化通知不再按相邻类名过滤。

### 3. 先手与固定视角

- `GsCFirstPhaseRole` → `tracker.setTrackerFirstHand(SeatID)`：写入 `firstID` 并执行 `updateFixedViewIds()`；浏览器装配层通过 `setTrackerSeatUIReader` 回调调用 `updateSeatOverlay(room)`，统一组织座位、同步场景尺寸、计算坐标和提交布局，场景或 DOM 尚未就绪时不提交。主视角与先手都确定后计算 `.sorderContainer` 位置，首轮前保持隐藏，局中即时刷新。
- `MsgGameShowFigure` 且 `Type == 1 && Figure === 1` 时也会 `setTrackerFirstHand`（身份/地主等）。
- `MsgGamePlayerShowStatusNtf` 读取 `SeatData` 中的 `[座位号, 状态]`，由
  `setTrackerPlayerShowStatuses` 更新 `Player.isShown`（`0` 隐藏、`1` 显示）。主面板手牌框与
  座位覆盖层按显示状态刷新，并重新计算 `fixedViewId`：沿先手座位方向对显示玩家从 1 连续
  编号，隐藏玩家的顺位清空。该消息在身份通知之后到达，先手玩家始终显示。手牌容器、武将标签和覆盖层
  同步重排；注册人数、物理座位和玩家牌区状态保留，后续通知可恢复显示。牌堆尚未就绪时也同步。
- 录像主视角还可由 `GsCUpdateRoleDataNtf`（StateID 58）、斗地主 `SmsgGameSetCharacter`、以及摸牌路径中的明牌首摸等兜底设置（见 `setTrackerMySeatID` / `gameFlowState`）。
- `MsgReconnectGameHand` 以 `SeatIndex` 明确指定旁观残局的主视角，调用
  `restoreTrackerReconnectHand(msg)` 覆盖此前的兜底推断，保留座位 `0`；同时进入降级模式，
  以 `Count` 恢复当前手牌总数，将 `CardIDs` 的正 ID 确认到该角色手牌，零 ID 保持匿名。
  主视角在牌堆初始化前也生效，手牌快照由 Room 暂存；后续兜底通知不改写已确认的主视角。

### 4. 牌堆就绪

- **协议**：`MsgGamePlayCardNtf`
- **入口**：[`readyTrackerGame()`](../../src/logic.js)
- 根据牌堆特征设置 `isGuoZhan` / `isDouDiZhu` / `isShanHeTu`，`Game.resetConfigHandCards()`，再 `tracker.initTrackerDeck(paidui)` → `Room.initDeck()` → 完整 `view.mount()`。

### 5. 视图挂载与脏渲染

入口：[`src/tracker/view/index.ts`](../../src/tracker/view/index.ts)

主视角确定手牌由 `Room.mainHand` 在投影稳定后同步，Controller 负责跨局订阅与视角切换。
`PeiXiuHandMirror.js` 通过 `runtime/browser` 的 tracker 读取/订阅；视图挂载、卸载和顺位不会决定领域快照。
视图卸载时移除保存的 `dxc-seat-overlay-layout` 监听器。

- **早期挂载**（玩家已注册、`isDeckReady === false`）：`initPlayerHandContainers`，`syncTrackerVisibility`，不访问 `CardCounter`。
- **完整挂载**（`initDeck` 之后）：`buildCardTypeButtons`，`markViewDirty` / `markFullPlayerRender`，`scheduleRender()`。
- **渲染合并**：`scheduleRender` → `requestAnimationFrame` → `flushRender`。
- **脏状态**：[`dirtyRenderState.ts`](../../src/tracker/view/dirtyRenderState.ts) 的 `collectDirtyRenderState` 决定是否重绘面板、全量或局部玩家手牌；无脏变更时跳过 DOM。
- **可见性**：[`src/ui/trackerVisibility.ts`](../../src/ui/trackerVisibility.ts) 控制记牌器显隐快捷键；`mount`/`flushRender` 会 `reapplyHiddenTrackerVisibility`。
- 玩家手牌渲染依赖 `firstID` 与全部 `fixedViewId` 就绪；未解析完座位顺序时不落手牌 DOM。

座位覆盖层由 `src/ui/seatOverlay.js` 统一管理，对外仅提供 `createSeatOverlay`、
`updateSeatOverlay`、`resetSeatOverlay`、`setSeatOverlayVisible`、`destroySeatOverlay`。
坐标计算与 DOM 提交均为模块内部实现；提交后保留 `dxc-seat-overlay-layout` 事件，通知 tracker
重新同步牌内容，内容渲染仍由 `PlayerHandView` 负责。首轮显隐直接使用当前 `Game.turn`，不维护额外的布局提交标记。

牌堆顶/底边缘镜像独立放在 `src/ui/deckEdgeOverlay.js`，节点创建与缓存清理由座位覆盖层委托，
容器随覆盖层销毁。`drawDeckEdgeUI` 当前未接通渲染调用，保持隐藏。

### 6. 对局运行

- `SsClientVersionNtf`：已有 Room 时提前创建有限模式 Room，具体初始化顺序见上文。
- `MsgReconnectGame`：`tracker.degradeTrackerRoom(msg)` → `Room.degradeTracking()`，向当前 Room 恢复快照，
  继续处理后续协议；`RoomReconnect` 恢复 `CardPileCount`、手牌总数、装备及判定快照。只有重连标记
  时保留同一 Room 的明确洗牌数量锚点；快照先于牌堆初始化时按局暂存。新 Room 默认恢复 `full`。
  没有先行版本通知的旁观残局仍由此消息降级。
- `PubGsCMoveCard`：[`handleMoveCard()`](../../src/handler/PubGsCMoveCard.js) 做预处理、特殊区域（`specialZones`）、局流状态（`gameFlowState`）、技能辅助（`spellEffects` / `skills/*`），再 `tracker.syncTrackerMove()` → `Room.moveCards()` / `shufflePile()`。
- `MsgGameTurnNtf`：`handleGameTurn` 先调用纯状态 `Game.setTurn` 并重置轮级战法 Laya 状态，首轮再调用
  `updateSeatOverlay(room)` 同步尺寸、提交布局并显示有效座位，最后 `scheduleTrackerRender`；主视角与无效容器始终由覆盖层模块隐藏。
- `GsCGamephaseNtf`：`handleGamePhase` 按 `SeatRoundState` 编排阶段消息，调用纯状态
  `Game.enter`，再处理阶段 DOM、回合结果清理与战法 Laya 状态，最后
  `scheduleTrackerRender`。
- 看牌/展示：`revealTrackerCardsInZone` 等把协议区映射为 Room 明牌输入。

### 7. 单局结束

| 协议                         | 入口                                                     | 专属行为                                                  |
| ---------------------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| `MsgGameOver`                | [`handleGameOver()`](../../src/handler/MsgGameOver.js)   | 第二次通知完成收尾，单次通知超时兜底；通过 `wait()` 获取并关闭结算窗口 |
| `ClientLeavetableRep`        | [`handleLeaveTable()`](../../src/handler/MsgGameOver.js) | 只清理对局                                                |
| `ClientRecommendShopItemRep` | `handleLeaveTable()`                                     | 当前用户退出录像时的清理兜底                              |

两个入口最终复用单局幂等的 `cleanupGame()` 完成通用清理：隐藏 `.mizhu`、`Game.end()`（立即清空本局
统一状态仓库）、销毁裴秀地图窗口、
`resetSeatOverlay()` 清空并隐藏座位覆盖层，骨架保留到脚本卸载；并由 `tracker.destroyTrackerRoom()` 依次卸载视图、销毁 Room、清空控制器中的
`trackerRoom`。

`handleGameOver(ProtoObj)` 通过 `Game.isOtherGame(ProtoObj.game_id)` 校验对局归属：
当前对局键存在且与通知的无符号高低位键不同时拒绝处理；当前键为空表示已结束，允许尝试结算收尾。
任务只保存待关闭窗口名单，不另外保存对局 ID 副本。首次通知创建任务并启动超时兜底。
第二次通知立即取消兜底，通过 `finishGameOver()` 清理尚未清理的本局并完成结算收尾；
只有一次通知时，兜底到期携带原通知执行同一收尾入口；若当前对局键已切换且与原通知不同，旧任务直接取消。
`logic.js` 不过滤连续 `MsgGameOver`，统一交由 handler 决定何时收尾。
清理后，“屏蔽MVP结算”开启时直接启动异步弹窗任务，通过
`src/utils/index.js` 的 `wait()` 获取可见窗口，再等待 `isShowWait` 结束。
窗口已 `destroyed`、仍在等待或任务失效时跳过关闭，否则调用 `laterClose()`。
按 `GameResultWindow` → `GameMvpWindow` 的顺序依次等待并尝试关闭，山河图只处理 `GameResultWindow`。
获取窗口与等待就绪分别使用独立的 `wait()` 重试次数，后一窗口在前一窗口处理结束后才开始等待。
窗口缺失、延迟出现、重试次数耗尽或关闭异常都不阻塞 `cleanupGame()`；单个窗口关闭失败时记录告警，
不影响其余窗口。所有窗口等待结束后释放任务。
窗口任务使用保存名单的 `Set`，以实例引用校验是否仍是当前任务。
对局清理与结算收尾分别保存单局幂等标记。收尾完成后，后续 `MsgGameOver` 不再清理或调度，
弹窗任务完成、重试耗尽、取消或关闭“屏蔽MVP结算”时仍保留该标记；新开局注册玩家时才重置。
新开局注册玩家调用 `cancelGameOverTask({ resetForNewGame: true })`，清除兜底定时器与幂等标记，
并使任务标识失效；进行中的 `wait()` 在下一次检查时结束，关闭前再次校验，避免跨局收尾或关闭窗口。
离桌只执行一次对局清理，保留已有结束任务的定时器与进行中的窗口等待。
两次结束通知之间离桌后，仍由后续结束通知或超时兜底完成收尾，不重复销毁 Room。
当前对局键已清空时，后续结束通知仍可进入结算收尾，对局清理不会重复执行。

---

## 三、数据流转与状态变更

### 1. 轮次 (Turn)

- `MsgGameTurnNtf` → `handleGameTurn` → `Game.setTurn(turn)`
- `Game.setTurn` 只更新轮次状态；handler 重置轮级战法 Laya 状态，首轮调用
  `updateSeatOverlay`，最后调用 `scheduleTrackerRender`

### 2. 回合与阶段 (Round & Phase)

- `GsCGamephaseNtf` → `handleGamePhase` → `Game.enter(round, seat)`
- `round === 0`：`Game.enter` 推进动作角色和回合计数，发布携带上一行动座位的事件；运行时规则清理技能状态，handler
  负责重置上一行动玩家的战法、清理回合结果 DOM 并更新阶段标签
- `round > 0`：`Game.enter` 推进阶段计数；handler 根据 `SeatRoundState`
  更新顶部阶段指示

状态机主体与浏览器运行时实例统一在 [`Game.ts`](../../src/tracker/Game.ts)
（`GameState` 类 + `Game` 实例），玩家阶段消息的 DOM/Laya 副作用集中在
[`GsCGamephaseNtf.js`](../../src/handler/GsCGamephaseNtf.js)。

`src/tracker/runtime/bridge.ts` 通过 `Game.setLifecycleListener()` 装配 `src/runtime/gameStateEffects.ts` 的外围规则；`beginPlayback` 额外调用 `src/appState/lifecycle.ts` 重置 `UI.seatUIs` 和 `UI.friendGeneral`。GameState 不读取应用 UI。回放器只为自身实例装配计数/技能规则，不触碰浏览器 UI 或 Game 单例。

### 3. 卡牌移动

```mermaid
graph LR
    A[PubGsCMoveCard] --> B[协议预处理 / 特殊区 / 技能副作用]
    B --> C[tracker.syncTrackerMove]
    C --> D[normalizeMoveEvent + decorateMoveEvent]
    D --> E[Room.moveCards / shufflePile]
    E --> F[resolveConstraints + 增量索引]
    F --> G[scheduleRender / dirtyRenderState]
```

---

## 四、核心入口索引（无行号）

| 生命周期阶段 | 核心符号                                                   | 源码位置                                                                                                                                                                     | 职责                                  |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 应用装载     | `main('INIT')`                                             | [`src/index.js`](../../src/index.js)                                                                                                                                         | 脚本入口与消息订阅                    |
| 库就绪轮询   | `waitForFrameEnvironment`                                  | [`src/ui/lifecycle.js`](../../src/ui/lifecycle.js)                                                                                                                           | 等待经典版宿主依赖就绪                |
| DOM 注入     | `initFrame`                                                | [`src/dom.js`](../../src/dom.js)                                                                                                                                             | 注入 UI 骨架与配置加载                |
| 配置解析     | `loadAndParseConfigs`                                      | [`src/config/ConfigManager.js`](../../src/config/ConfigManager.js)                                                                                                           | 解析 `Config_w.sgs`                   |
| 单局 Room    | `tracker.initTrackerRoom`                                  | [`trackerController.ts`](../../src/tracker/runtime/trackerController.ts)                                                                                                     | 创建 Room 与移动装饰器                |
| 玩家注册     | `tracker.registerTrackerPlayers`                           | 同上                                                                                                                                                                         | 座位、主视角、早期 mount              |
| 录像开局     | `handleRecordStartGame`                                    | [`StartGame.js`](../../src/handler/StartGame.js)                                                                                                                             | 当前座位旗标开局路径                  |
| 历史开局     | `handleStartGame`                                          | 同上                                                                                                                                                                         | 导出保留；`logic` 中暂未调用          |
| 模式预识别   | `logic`                                                    | [`src/logic.js`](../../src/logic.js)                                                                                                                                         | `decodeGameRecordInitInfo`            |
| 先手补齐     | `setTrackerFirstHand`                                      | `trackerController` / `Room`                                                                                                                                                 | 固定视角与座位 UI                     |
| 牌堆就绪     | `readyTrackerGame`                                         | [`src/logic.js`](../../src/logic.js)                                                                                                                                         | 模式确认 + `initTrackerDeck`          |
| 物理牌堆     | `initDeck`                                                 | [`Room.ts`](../../src/tracker/Room.ts)                                                                                                                                       | 牌实例与 counter                      |
| 视图挂载     | `mount` / `scheduleRender`                                 | [`view/index.ts`](../../src/tracker/view/index.ts)                                                                                                                           | 两段式挂载与脏渲染                    |
| 可见性       | `applyTrackerVisibility`                                   | [`trackerVisibility.ts`](../../src/ui/trackerVisibility.ts)                                                                                                                  | 快捷键显隐                            |
| 回合轮次     | `setTurn` / `handleGameTurn` / `enter` / `handleGamePhase` | [`Game.ts`](../../src/tracker/Game.ts) / [`MsgGameTurnNtf.js`](../../src/handler/MsgGameTurnNtf.js) / [`GsCGamephaseNtf.js`](../../src/handler/GsCGamephaseNtf.js) | 局内状态推进与回合/阶段 DOM/Laya 编排 |
| Room 销毁    | `destroyTrackerRoom`                                       | `trackerController`                                                                                                                                                          | unmount + destroy                     |
