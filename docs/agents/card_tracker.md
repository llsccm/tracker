# 记牌器当前状态、设计背景与验证清单

> 💡 当你需要推进 `src/tracker/`、排查记牌器协议同步异常、理解旧链表模型与新版 Seats 约束设计差异、或补充记牌器测试时，请阅读本文档。Room 单局容器与行为模块边界先查 [`room.md`](room.md)；常用调用方式见 [`tracker_api.md`](tracker_api.md)；Card/Player/Zone 模型细节见 [`card_player_model.md`](card_player_model.md)；约束收敛、技能/协议特例与历史验证按需读取下方链接；应用级初始化、Room/View 挂载时序详见 [`lifecycle.md`](lifecycle.md)。

---

## 按需细节路由

| 关注方向                  | 按需文档                                                                   | 触发场景                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Room 单局容器与行为模块   | [`room.md`](room.md)                                                       | 修改 `Room.ts`、判断状态所有权、选择 Room/Movement/Constraints/PublicZones 落点，或排查单局主流程                      |
| Card / Player / Zone 模型 | [`card_player_model.md`](card_player_model.md)                             | 排查牌实体字段、玩家区投影、公共区顺序，或新增子区/装备容器/标记区                                                     |
| 匿名牌堆与身份账本        | [`card_tracker_anonymous_pile.md`](card_tracker_anonymous_pile.md)         | 匿名物理槽、`PileIdentityLedger`、cohort/generation、`unlocated`/`suspended` 分区、物化、洗牌身份守恒                  |
| 约束收敛与不动点          | [`card_tracker_convergence.md`](card_tracker_convergence.md)               | 修改 `resolveConstraints()`、`ConstraintGroup`、完整位置名额、观测手牌数排他，或排查过度收敛、欠收敛、空转与遍历量回归 |
| 技能与协议特例            | [`card_tracker_skills.md`](card_tracker_skills.md)                         | 暗置标记、观虚 `987/988`、整手牌交换、骋烈 `3208`、诫厉 `3483`、天候 `3903` 等                                         |
| 对局临时状态              | [`skill_state.md`](skill_state.md)                                         | 使用 GameState 统一状态仓库、选择 key 命名空间，或核对当前技能使用清单                                                 |
| 历史验证记录              | [`card_tracker_validation_history.md`](card_tracker_validation_history.md) | 追溯里程碑、旧测试数量、遍历基线或历史决策                                                                             |
| 回放历史证据              | [`replay.md`](replay.md)                                                   | 任务明确涉及 JSONL 回放、`tests/replay/` 或匿名槽回放决策                                                              |

## 当前定位

- `src/tracker/` 是当前主动运行的记牌器与运行时状态核心；`Room` 是单局状态源，`src/tracker/view/` 直接渲染主面板节点，并通过 `CardLocationIndex` 读取公共区与玩家区域投影。
- 旧链表记牌器及其 `legacyMoveCard` 辅助已删除；没有并行的旧记牌器运行路径。
- `src/handler/PubGsCMoveCard.js` 以只读 `raw` 与独立 `patched` 分离原始协议和修正；入口过滤、位置归一化、局流及技能补丁完成后统一提交，仅允许修正 `CardIDs`、`FromPosition`、`ToPosition`。最终事件归一化留在 Controller；真正的卡牌状态移动通过 `src/tracker/runtime/browser.ts`（再导出 `bridge.ts`）提供的 `tracker`（实现位于 `runtime/trackerController.ts`）同步到当前 `Room`。
- `src/tracker/index.ts` 仅导出 `Game`；`globalConfig`、`globalState`、`rogueMap`、`UI` 和 `user` 从 `src/appState/` 导入，底层核心对象从各自子模块直接导入。

---

## 当前核心模块边界

### `Room`

- `Room` 是单局状态权威和稳定门面，持有玩家、公共区、物理实体、身份分区、约束、派生索引、
  技能/移动处理器与视图脏状态。座位、视角、对局上下文及技能状态访问由单层父类
  `src/tracker/room/RoomBase.ts` 提供；玩家注册、GameState 绑定和销毁仍由完整 Room 协调。
- 构造时挂载移动、约束、公共区、身份处理与事件装饰模块，并独立封装玩家快照；高频入口保留在 Room，
  阶段细节委托给模块，不复制身份或推断状态。DEV 环境另挂载 `diagnostics`，
  维护抽样状态与收敛告警；只读断言由独立函数执行，生产环境不创建诊断实例。
- 生命周期主入口是 `registerPlayers()`、`initDeck()`、`moveCards()`、`resolveConstraints()`、
  `shufflePile()` 与 `destroy()`；生产 `initDeck()` 只创建匿名物理槽，真实身份由身份分区和
  `PileIdentityLedger` 管理。
- 普通协议先经 `TrackerController` 归一化，再由 Room 更新物理状态、候选与手牌数事实；
  `resolveConstraints()` 作为稳定投影边界，同步位置索引、模糊明牌索引、玩家视图组、计数器与守恒断言。
- Room 的状态所有权、生命周期、写入管线、行为模块落点、核心不变量与故障路由统一见
  [`room.md`](room.md)；移动 API 示例见 [`tracker_api.md`](tracker_api.md)，约束和匿名身份细节分别见
  [`card_tracker_convergence.md`](card_tracker_convergence.md) 与
  [`card_tracker_anonymous_pile.md`](card_tracker_anonymous_pile.md)。

### `Room` 行为模块

- `projection/DirtyCardLog.ts` 为快照、位置索引、模糊索引、计数器和渲染提供独立游标。倒序消费未处理后缀，世代或序号断档时回退重建；候选写入批次合并同一实体事件并保留 `previousSeats`。公共区纯状态事件只进入计数器消费集。

- `PlayerSnapshot` 位于 `src/tracker/projection/playerSnapshot.ts`，独占玩家快照缓存；新实体通过 `RoomIdentity.registerCardEntity()` 登记 Room 的共享创建顺序；快照提供按座位裁剪的增量读面。
- `RoomMoveEvents` 位于 `src/tracker/room/moveEvents.ts`，维护按局隔离的技能插件注册表，统一归一化前补牌、装饰、成功提交、明牌通知、非移动协议与牌堆重建钩子；契约见 [`room.md`](room.md)。
- `RoomIdentity` 位于 `src/tracker/room/identity.ts`，独占身份分区和账本提交，实现物化、匿名化、移动身份批处理、暂停恢复、已有身份接管和外部实体创建；Room 保留只读视图与稳定入口。

- `RoomMovement` 位于 `src/tracker/room/movement/RoomMovement.ts`，通过组合 `RoomMovementSources`、`RoomMovementCandidates`、`RoomMovementHiddenMarks` 实现移动阶段；共享读取集中在 `room/movement/sourceQueries.ts`，不再使用纵向多层继承。Room 保留阶段顺序与收敛边界，详见 [`room.md`](room.md)。
- 已知牌三路来源解析与统一确认在 `room/movement/knownSources.ts`，逐牌来源校正、落区和旧公共槽回补在 `room/movement/knownPlacement.ts`；RoomMovement 的两个已知牌入口仅保留阶段编排，不缓存批次状态或重复实现来源置换。
- 移动上下文快照由无状态的 `room/movement/context.ts` 构造；未知身份的来源取牌与目标落区阶段由 `room/movement/unknownPlacement.ts` 实现，RoomMovement 保留调用入口与阶段顺序。
- 暗置标记的唯一账本由 `hiddenMarkStore.ts` 维护，物理占位与反向引用由 `hiddenMarkPlaceholders.ts` 维护，三类揭示由 `hiddenMarkResolver.ts` 统一刷新剩余成员和位置名额。`hiddenMarks.ts` 保留移动阶段入口。
- 装备容器座位、迁座、稳定记录键和完整快照规则在 `room/movement/equipmentMarks.ts`；`EquipmentMarks` 写入同一账本的 `muniuMarkSeat` 并协调迁座，不建立独立木牛状态。Room 容器查询直接委托该组件。置换与残留修复共用 `publicSourceSlots.ts`。
- `RoomConstraints` 位于 `src/tracker/room/constraints.ts`，集中实现不动点收敛、手牌分配缓存、受影响座位筛选、匿名手牌实体对账、约束组维护、实体牌解析及稳定态的索引/视图组/计数器同步。Room 保留 `resolveConstraints()` 公开入口和状态所有权，DEV 诊断按需传入。
- `RoomPublicZones` 位于 `src/tracker/room/publicZones.ts`，负责洗牌槽位校准及玩家手牌 ID 查询；公共区一致性检查作为同文件的独立函数导出。公共区牌序直接读取 `Room.getPublicZone()` 返回的 `Zone.cards`。
- `RoomDiagnostics` 位于 `src/tracker/room/diagnostics.ts`，只维护 DEV 抽样状态并报告收敛轮数异常。身份/槽位与身份账本守恒、玩家快照和影子索引检查由同文件的独立断言函数执行；Room 与行为模块在 DEV 分支直接调用这些函数，诊断对象不保留转发包装。
- `protocol/protocolZones.ts` 将区域 `4` 映射为玩家标记、区域 `8` 映射为独立临时弹窗 `popup`。`MoveEventNormalizer` 只做分类与字段映射，不直接修改 `Room` 状态。玩家端点使用 `seatID`，弹窗端点使用 `spaceID`；区域 `8` 的 `FromID` 是空间 ID，不是玩家座位；当 `FromID` 为 `255` 时，`FromID` 作为来源端点的弹窗 `spaceID` 使用 `SpellID`。玩家标记空间在归一化时按端点 `ZoneParam` 解析为 `markSpellID`，与触发移动的 `SpellID` 分开。
- `Room.moveCards()`、`Room.resolveConstraints()`、`Room.shufflePile()`、`Room.getPublicZone()` 是高频核心入口，应优先留在 `Room` 中；新增内部辅助方法时优先放入对应行为模块，再由 `Room` 暴露必要的薄入口。

### `Card` / `Player` / `Zone`

模型字段、候选主模型、投影关系和修改护栏统一见
[`card_player_model.md`](card_player_model.md)。此处只保留记牌器流程最常引用的结论：

- `Card.locationCandidates` 是完整位置候选唯一主模型；`seats` 与 `publicCandidates` 都是兼容投影，`seats.size === 1` 只表示 owner 确定，不等于子区域确定。
- 匿名暗牌使用稳定负 `id/entityID`；`isKnown` 与真实身份是两件事，正 ID 不自动代表已公开。
- `Player.knownHandCards`、`candidateHandCards`、`equipCards`、`judgeCards` 与 `markCards`
  由 `syncPlayerViewGroups()` 同步，不直接由外部写入。
- `Zone` 只承载公共逻辑区的有序 `Card[]`；玩家手牌、装备、判定或标记区所有权由
  `Card.location === 'player'` 与 `Player` 选择器表达。

### `ConstraintGroup`

- 表达一次移动、分配、展示或模糊明牌事件形成的局部候选包。
- `cards` 是原生 `Set<Card>`，使用 `.has()` / `.delete()` / `.size` 与迭代能力维护组内实体牌。
- `candidateSeats` 是分组涉及座位的历史快照，不裁剪卡牌当前候选；不再需要通过扩写旧组座位来保住新候选。
- 建组、更新和移动只接受 `expectedSlotsByLocation`，手牌也显式传入完整玩家位置。
- 卡牌可同时参与多个 `ConstraintGroup.cards` 集合，不再持有单值分组标签；协议 `combinationID` 仅用于命名本次约束组。
- `expectedSlotsByLocation` 是完整位置数量约束的唯一存储，统一表达玩家区、公共区与装备容器位置，不再维护子区槽位镜像。
- 玩家子区名额也直接写入 `expectedSlotsByLocation`，例如一组 4 张明牌中 `A 手牌 = 3`、`A 标记(某 spellID) = 1`；它不能被 `seats.size === 1` 替代。
- 不把“同组”解释为“同 owner”，避免多人分配、洗牌后明牌、交换临时区等场景过度收敛。

### 其它核心对象

- `AmbiguousKnownIndex`：替代旧 `Zone.obj.unknown` 的部分展示语义，跟踪跨座位候选、完整位置候选、装备容器候选与公共候选的明牌；用于 `helper/cardDescription.ts` 的位置描述反查，同时提供公共候选读面。通过事件流游标进行单牌增量更新；约束组结构变化（`Room.constraintGroupsDirty === true`）时，先消费卡牌脏事件，再由 `refreshGroupDescriptions()` 只刷新存量模糊明牌的分组和来源描述。事件游标断档时回退全量 `rebuild()`。容器候选展示时按当前装备承载座位展开。
- `CardLocationIndex`：提供确定手牌、候选手牌、装备、判定、标记与公共区分组；`syncPlayerViewGroups()` 和公共区视图读取该索引，避免渲染阶段现场高频分类。已改为增量维护：消费 `dirtyCardEvents` 事件流游标进行投影增量更新，公共区变化通过 `Room.dirtyPublicZones` 变更集局部重算。在游标断档时自动回退全量 `rebuild()`。装备容器候选会先投影成当前承载座位的标记区，再进入玩家视图。
- `CardCounter`：维护身份静态索引与四类状态桶，使用同一 `DirtyCardLog` 游标，匿名化事件携带旧身份，溢出时按当前身份分区恢复。状态未变化时保留桶成员与查询版本，干净 getter 直接复用缓存；外部实体仍可显式注册。
- `MoveEventNormalizer`：将原始 `PubGsCMoveCard` 字段归一为标准事件包，依赖 `protocol/protocolZones.ts` 处理 `FromZone`、`ToZone`、玩家子区与 `CardIDs` 等字段；`MoveType=18` 按来源标记“从牌堆获取牌”或“从弃牌堆获取牌”。
- `Game.ts`：`GameState` 承载纯对局状态并发布生命周期事实，`Game` 是浏览器运行时单例实例。外围计数和技能清理由 `src/runtime/gameStateEffects.ts` 实现；浏览器 bridge 与回放器分别注入，UI 重置由 `src/appState/lifecycle.ts` 负责。
- `src/tracker/runtime/bridge.ts` + `browser.ts`：装配并导出 `tracker` 单例（`TrackerController`）；浏览器代码通常从 `runtime/browser` 导入。单局构建、移动同步（`syncTrackerMove`）、明牌输入（`revealTrackerCards`，含界强识 `fullHand`）与视图调度的实现位于 `runtime/trackerController.ts`；随机手牌转移等候选构建位于 `room/movement/candidates.ts`。
- `src/tracker/view/`：统计、公共区和查询面板分别决定刷新，`renderItems.ts` 先比较数据签名再创建变化节点，用 fragment 批量插入。`MainHandProjection` 在领域稳定尾部发布主视角确定手牌，裴秀经 Controller 订阅，不依赖视图缓存；`trackerVisibility` 控制显隐。

---

## 生命周期接入点

> 应用初始化、界面重建与时序图见 [`lifecycle.md`](lifecycle.md)。此处只列记牌器关键协议。

- `decodeGsClientUserSeatFlagNtf -> handleRecordStartGame()`：**当前主动开局路径**。注册新局前先执行 `resetSeatOverlay()` 清理上一局并隐藏、清空旧容器布局，再 `initTrackerRoom()` → `registerTrackerPlayers(seatinfo, user.userID)`。有效容器由 `src/ui/seatOverlay.js` 的 `updateSeatOverlay()` 按当前显示玩家统一选择。
- `GsCModifyUserseatNtf -> handleStartGame()`：函数仍导出，但 `logic.js` 中分发**当前注释未调用**；恢复时同样走 Room 创建与玩家注册。
- `GsCFirstPhaseRole` / `MsgGameShowFigure(Figure===1)` → `tracker.setTrackerFirstHand()`：写入 `firstID` 并更新固定视角，浏览器 bridge 回调接入 `updateSeatOverlay()`；主视角与先手都确定后计算座位位置，首轮前保持隐藏，局中更新即时生效。
- `MsgGamePlayCardNtf -> readyTrackerGame() -> initTrackerDeck()`：初始化物理牌池并完整 `view.mount`。
- `PubGsCMoveCard -> handleMoveCard() -> syncTrackerMove()`：预处理后同步到 `Room.moveCards()` / `shufflePile()`。
- `MsgGameTurnNtf`：`handleGameTurn` 先推进 `Game` 轮次并处理轮级战法 Laya 状态，首轮再调用 `updateSeatOverlay()` 同步尺寸、提交布局并显示有效座位，最后 `scheduleTrackerRender`。主视角排除、无效容器隐藏和轮次显隐统一由覆盖层模块处理。
- `GsCGamephaseNtf`：`handleGamePhase` 以 `SeatRoundState` 编排玩家阶段；
  `Game.enter` 只推进纯状态，回合结果 DOM 清理、阶段文案与战法 Laya 重置留在
  handler。
- `MsgGameOver` / `ClientLeavetableRep -> destroyTrackerRoom()`：先 `view.unmount()`，再销毁 `Room`。

---

## 技能与协议特例（按需）

常规记牌器开发不需要加载技能协议细节。遇到以下任一场景时，再阅读
[`card_tracker_skills.md`](card_tracker_skills.md)：

- 暗置标记区候选（包括普通标记与木牛流马装备容器）。
- 标记区多选一暗交手牌及随后手牌弃置（`SpellID=3658`，来源标记 `3657`）。
- 观虚目标视角交换（`SpellID=987/988`）。
- 整手牌交换、诫厉观看与交换区暂存（`SpellID=3483`）。
- 反间（`SpellID=713`）展示、手牌移交与目标手牌展示，样例见
  [`../protocols/PubGsCMoveCard-713.md`](../protocols/PubGsCMoveCard-713.md)。
- 权变（`SpellID=7011`）观看牌堆顶及随后获得已展示牌，样例见
  [`../protocols/GsCRoleOptTargetNtf-7011.md`](../protocols/GsCRoleOptTargetNtf-7011.md)。
- 济宇（`SpellID=7178`）从牌堆或弃牌堆获得，样例见 [济宇移动协议](../protocols/PubGsCMoveCard-7178.md)。
- 宴戏（`SpellID=7017`）非国战原牌顶两张的单张获得与成功批次、国战跳过推断，样例见
  [`../protocols/PubGsCMoveCard-7017.md`](../protocols/PubGsCMoveCard-7017.md)。
- 天候私有观看与单牌展示（`SpellID=3903`）。
- 骋烈其他视角的牌顶展示、暗中互换、暗标记分配与近似弃置（`SpellID=3208`，完整样例见
  [`../protocols/PubGsCMoveCard-3208.md`](../protocols/PubGsCMoveCard-3208.md)）。

通用协议字段与位置语义仍以 [`docs/protocols/README.md`](../protocols/README.md) 及其专页为准。

---

## 历史设计背景

### 旧版链表模型

旧版底层记牌器使用 `Card` / `CardManager` / `Zone` / `Qcard` 协作：

- `Card` 以物理 ID 表达具体卡牌，使用 `key` 表达确认或未知分组；`prev` / `next` 双向链表保存身份层叠历史。
- `CardManager` 维护 `key -> Set<Card>` 节点池、未知分组标签池，以及 `pack()` / `unpack()`。
- `Zone.obj[zoneID]` 是全局静态区域存储，覆盖牌堆、弃牌堆、手牌、装备、判定、标记、弹窗、回收区等。
- `Qcard` 使用代理和 `CardInstance` 静态副本驱动查询 UI 变色。

旧 `pack()` 会为多张已知牌生成负数 `key`，把当前身份压入 `next` 链表，让外部引用保持不变但表现为未知分组。旧 `unpack()` 在分组只剩单节点、同区或下一层 key 相同等条件下逐层拆开，并回收分组标签。

旧 `Zone.obj['unknown']` 保存“物理 ID 已知但当前位置被折叠进未知分组”的尾节点；旧 `knownCards` 明牌区通过 `cardManager.findKZ()` 递归反查所有可能 Zone 与 key，再用 `Zone.name()` 格式化为悬浮提示。

旧模型的问题是数据模型与 DOM 渲染深度耦合、双向链表与 `swap` 维护成本高、技能逻辑硬编码在 Zone 内、静态全局状态容易污染下一局、ZoneID 字符串格式不统一。

### 早期 Seats 方案

早期重构方案把旧链表模型替换为“物理牌 + 候选席位 + 局部约束”：

- `Card` 保存物理身份、公开状态、当前位置、玩家子区域和 `seats` 候选集合。
- `Player` 维护普通明牌、模糊明牌与暗牌额度。
- `Room` 成为顶层生命周期容器，持有玩家、公共区、物理牌池、计数器与约束收敛器。
- 公共 `Zone` 只承载牌堆、弃牌、处理、回收等有序公共区。
- 技能与特殊移动语义通过事件装饰器或处理器接入，不再侵入底层 Zone。

当前实现已经落在这个方向上，但并不是早期方案中的“全局遍历剔除”模型：暗牌额度为 0 时的候选剔除限定在相关 `ConstraintGroup` 内，避免无边界全局消元导致过度收敛。

---

## 已知未完成项

- 尚未完整恢复旧版 `cardManager.pack()` 链表推理承载的所有不确定性语义；宴戏、权变、诫厉等技能仍需要用新版 `ConstraintGroup` 做进一步精细化。
- 诫厉观看通知按实际 `Params` 同步牌面并记录上下文，存在完整 ID 与纯计数两种形态。生产目标用 Type 53 只定位自己被换走手牌的回堆槽，其它槽位保持匿名。其它视角按通知完整度分流：完整信息走默认移动，同阵营队友可同步完整交换结果；纯计数在完整交换链结算后为目标手牌明牌追加“原位置 / 牌堆顶前 pileCount 张”弱候选。开发模式允许目标视角做完整身份调试。
- 主动运行路径不再依赖 `cardManager.findKZ()`；旧链表辅助与未接入技能文件已清理。
- 技能生命周期已通过 `RoomSkillPlugin` 批量分发；跨协议的通用中断协调器仍未实现，现有技能各自维护序列有效性。
- 已有 `pnpm test:tracker` 的 Node/Vitest 回归覆盖导入边界、Controller、位置候选、公共候选、位置索引、暗置标记、脏渲染与遍历基线等；仍需补齐更多 `Room.moveCards()` 组合路线与浏览器运行时验证。
- `CardLocationIndex`、`Room.notifyCardChanged()` 与 `view/dirtyRenderState.ts` 已接入：面板与玩家手牌可按脏集合局部重绘；仍可继续收紧边界场景与高频刷新策略。
- `finishDirtyRender()` 在延后玩家刷新时仍消费面板脏状态与卡牌事件游标，保留全玩家刷新请求，
  等顺位就绪后补绘玩家手牌。
- `dirtyRenderState.ts` 分别计算统计、公共区和查询面板的刷新条件。`viewDirty` 刷新三个面板，
  公共投影版本变化同时刷新公共区和查询标题；公共区实体移出也必须推进该版本。
  暂停身份恢复时删除 `suspendedKnownCards` 成员并标记视图脏，避免旧候选节点残留。
- 模糊索引按卡牌实体记录旧身份；删除旧 ID 条目前须确认条目仍属于该实体，
  避免同一事件窗口内身份接管后旧实体事件删除新实体条目。
- cohort 分组 UI 已裁决不接入；若未来重新评估，应以独立产品需求启动，不要恢复迁移期
  observer 或双写状态。
- `tests/contracts/pile-identity/pileGenerationPoolModel.ts` 中的历史基线、世代、批次与真实牌序 oracle
  继续作为纯测试对照保留；Phase 6 退役的是运行时 observer，不是这些可证伪模型。

---

## 风险与验证清单

通用命令、补测约定与手工验收见 [testing.md](testing.md)。以下聚焦记牌器领域风险。

- `Room.moveCards(cardIDs, request)` 必须明确 `from/to`；玩家端点的 `subZone` 区分手牌、装备、判定和标记，mark 另有必填 `markSpellID`。
- 解析 `PubGsCMoveCard` 时不要仅凭 `FromID` / `ToID` 推断座位；必须结合 `FromZone` / `ToZone`、`FromZoneParam` / `ToZoneParam`、`SpellID` 与归一化后的端点类型、`subZone` / `markSpellID` 判断。已知边界包括 `FromZone=8, MoveType=7` 的 `FromID` 可能是技能空间 ID，以及 `FromZone=1, MoveType=6` 的 `FromID=255` 可能表示牌堆/无座位。
- 玩家来源已知牌统一通过 `swapKnownCardWithPlayerSourcePlaceholder()` 置换；补造来源占位后也复用此入口，位置与时间戳通过 Card 绑定/候选 API 提交。
- 部分基于差量同步的逻辑仍缺少覆盖率，重构时容易引发微小不一致。
- `locationCandidates(type: public)` 负责牌堆顶/底候选传播，和 `ConstraintGroup`、`AmbiguousKnownIndex` 的边界要保持清楚，避免把公共候选误收敛成确定 owner。
- `seats` 是 `locationCandidates` 的缓存只读投影，边界要保持清楚：`seats` 只代表座位级投影，不能直接代表具体子区域。
- 装备容器候选不应写入 `seats` 或 `owner`；新增同类容器时，需要同步补充 `src/tracker/candidate/equipmentMarkContainer.ts` 的注册表、`resolveEquipmentContainerLocationCandidates()`、`CardLocationIndex` 投影和回归测试。
- 完整位置数量约束、`previousSeats` / `changed` 事件契约、触碰座位缓存与收敛循环扫描护栏统一见 [`card_tracker_convergence.md`](card_tracker_convergence.md)；违反其中任一边界都可能造成过度收敛、欠收敛、非终止或遍历量回归。
- `CardLocationIndex` 默认按脏牌事件和脏公共区增量维护，事件游标断档时回退全量重建；新增卡牌区域、玩家子区或变更事件时必须同步更新索引投影、脏事件捕获与视图组同步逻辑。
- [`tests/tracker/runtime/traversalBaseline.test.ts`](../../tests/tracker/runtime/traversalBaseline.test.ts) 的内联快照是遍历量回归护栏：结构性优化使数字下降属预期（`vitest run -u` 刷新），无关改动使数字上升需要先解释原因再更新快照。
- 生产 `Room.initDeck()` 只创建匿名牌堆槽；测试 helper 的 `materializeDeckIdentities: true` 是
  历史正 ID 暗槽对照，不代表生产。真实洗牌关闭 cohort 时仍会为过期未决身份创建 suspended
  展示实体，但未物化身份按终态直接注册，不应进入位置索引或玩家快照的通用脏事件流；遍历
  基线应分别记录匿名生产路径与已物化暗槽的必要匿名化成本。
- 匿名槽 G0/G1 真实回放已经完成并决定 NO-GO / 收缩；临时浏览器回放探针已退役。历史证据按需见 [`replay.md`](replay.md)。
- 初始牌堆初始化后，`pile.cards` 顺序应独立于 `room.cards`。
- 摸暗牌、摸明牌时手牌额度及状态维护应保持准确。
- 洗牌以协议 `cardCount` 校准物理槽位，候选身份数可以大于实际张数。需确认 cohort generation
  滚动、匿名槽补足/退出、剩余牌堆相对顺序、公开身份、玩家/mark 原对象与账本引用；退出槽位前
  必须保留其候选身份，身份全集不足时保留容量诊断。
- 公共 known 物化必须限定在协议 `cardCount` 端点范围；除来源区中的同 ID 实体外只能消费
  匿名槽，不能穿透正 ID 暗端点寻找更深处匿名槽，也不能把 displaced 身份转成 suspended。
- 弃牌堆 `MoveType=18` 及移入玩家区的 `MoveType=8/15` 对未知部分创建负 ID 暗牌占位，
  不按弃牌顺序猜测身份；显式 `CardIDs` 或技能 `sourceCards` 仍精确移动，未确定部分继续补位。
  其余非牌堆公共区移动消费实际端点实体（包括思泣的弃牌回堆）。普通牌堆获得从底部暗槽扣数。济宇、权变与非国战宴戏在各自选取范围内保留已展示身份的牌序候选；国战宴戏不参与技能推断。
- 玩家来源明牌残留公共区时，需要确认旧公共区槽位被占位修复，且同批已知牌不会被用作其它明牌的回补占位。
- `AmbiguousKnownIndex.describe()` 多候选位置展示应准确。
- 手牌暗置到标记区的 4 选 1 / 4 选 2 / 4 选 3、逐张明置、混有暗牌和叠加跨角色候选的场景应保持保守且可收敛。
- 公共区洗回或回收时状态清理应完整。
- 高频视图更新不应闪烁或丢节点。

---

## 操作注意

- 修改 `src/tracker/` 时保持 LF 换行。
- 修改文档无需运行构建测试。
- 修改记忆库后运行 `serena memories check`。
- 修改记牌器核心代码后运行 `pnpm test:tracker`、`pnpm typecheck:tracker`、`pnpm lint` 与 `pnpm build`；涉及发布、打包配置或高风险核心协议路径时再运行 `pnpm build:prod`。

### 候选与位置语义改动的准入检查

新增或扩展位置候选、`seats` 投影、子区归属之前，先列出**全部写入者**再动手：

- 建立/追加：`Card.setLocationCandidates`、`addSeat`、`bindCandidates`、`Room.createConstraintGroup`。
- 投影/收缩：`Card.setSeats`、`storeLocationCandidates`、`ConstraintGroup.resolve`。
- 回收：`Room.removeCardsFromConstraintGroups`、`reconcileAnonymousHandCards`、`suspendKnownCard`。

`ConstraintGroup.candidateSeats` 不再参与裁剪，但旧数量约束仍可能与新移动冲突。
改动前必须确认哪些既有组已持有这批牌、哪些 `expectedSlotsByLocation` / 兼容手牌名额
已经过期。确定位置上的牌离组时，先按原位置扣减旧名额，再写入新候选；只失效部分位置
时保留其它位置约束。补充“旧组 + 新候选”和“旧组仍有其它牌”的回归，避免依赖干净场面。

位置写入通过 `Card.setLocationCandidates()` / `resolveLocationCandidate()` 提交，
投影同步不调用 `setSeats()` 反向改写候选。手牌计数与约束消元共享
`constraint/constraintSlots.ts` 的确定牌、候选牌及剩余名额摘要；候选容量与暗实体覆盖由
`constraint/handSlotUsage.ts` 的 `computeHandSlotAllocation()` 计算，Player 展示额度与匿名实体
补位共用同一份分配结果，不在 Player 或 Room 中另写名额解释。

---

## 验证历史（按需）

历史里程碑、当时的测试数量与遍历基线已移至
[`card_tracker_validation_history.md`](card_tracker_validation_history.md)。只有在追溯旧重构范围、
性能基线或某次实际校验结果时才读取；当前任务的验证命令始终以 [`testing.md`](testing.md) 为准。
