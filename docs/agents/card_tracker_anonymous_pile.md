# 匿名牌堆、身份账本与物化模型

> 当任务涉及匿名牌堆槽、`PileIdentityLedger`、cohort/generation、`unlocatedIdentities`、
> `suspendedKnownCards`、牌堆明牌物化、洗牌身份守恒或“先创建暗占位、后揭示身份”的协议时，
> 按需阅读本文。
>
> 本文描述当前生产运行时契约，不代表把 cohort 分组接入用户界面。历史方案、真实回放证据与
> NO-GO/收缩过程分别见 [`replay.md`](replay.md) 和 `plans/` 下的归档。

## 快速结论

- 牌堆中的暗牌首先是**物理槽**，使用稳定负 `id/entityID`；它不代表某个具体 CardID。
- 真实身份由 `Room.deckIdentities`、`Room.unlocatedIdentities`、`Room.cardIndex` 与
  `PileIdentityLedger` 分层维护。
- `PileIdentityLedger` 持续维护生产牌堆身份；完整追踪的 cohort 记录集合在堆基数，降级追踪
  只保留明确位置与独立的物理暗槽数量，不建立 CardID 与匿名槽的一一映射。
- 已知身份首次出现时，优先在协议覆盖的匿名端点上物化；不能越过端点范围扫描整副牌堆，也不能
  覆盖另一个正 ID 暗实体。
- 完整追踪的真实洗牌关闭旧 generation 时，尚未出现的身份转为 detached `suspendedKnownCards` 展示实体；
  它们不占牌堆、手牌或 mark 物理槽。
- 公共范围揭示使用 `detachedKnownCards` 承载身份，不增加 `Room.cards`，不设置 suspended；
  精确揭示或移动在原匿名槽上物化身份并回收载体。
- 普通移动不因身份候选不足而增删物理牌堆槽；明确洗牌或重连数量快照按协议校准物理数量。

## 按问题定位

| 问题 | 首选符号 / 文件 | 回归入口 |
| --- | --- | --- |
| 初始化为什么只有负 ID 暗槽 | `Room.initDeck()`、`Card` | `tests/tracker/identity/pileIdentityLedgerIntegration.test.ts` |
| 匿名移动从哪里取实体 | `RoomMovement.moveUnknownCardsForContext()`、`RoomMovementSources.takeSourceCards()` | `trackerController.test.ts`、`tests/tracker/view/pileDisplayOrder.test.ts` |
| 正 ID 如何绑定到匿名槽 | `Room.materialize()`、`RoomMovement.resolveKnownMoveCards()` | `tests/tracker/movement/publicEndpointCards.test.ts`、`tests/tracker/movement/knownDiscardConfirm.test.ts` |
| cohort 如何消费、合并和降级 | `PileIdentityLedger.applyMove()` | `tests/tracker/identity/pileIdentityLedger.test.ts` |
| 洗牌如何关闭旧世代 | `Room.shufflePile()`、`PileIdentityLedger.createShuffleTransition()` | `tests/tracker/identity/pileIdentityLedgerIntegration.test.ts` |
| suspended 身份如何恢复 | `RoomIdentity.suspendUnresolvedPileIdentitiesForShuffle()`、`RoomIdentity.resumeSuspendedKnownCard()` | `tests/tracker/identity/pileIdentityLedgerIntegration.test.ts` |
| 账本与 Room 为什么不一致 | `assertPileIdentityLedgerConsistency(room)`、`getPileIdentitySnapshot(ledger)` | `tests/tracker/identity/pileIdentityLedger.test.ts`、`tests/tracker/runtime/traversalBaseline.test.ts` |
| 重连如何保留有限追踪并恢复数量 | `Room.degradeTracking()`、`RoomReconnect.restore()`、`Room.isPileCountKnown` | `degradedTracking.test.ts`、`reconnectSnapshot.test.ts` |

## 三层模型

```mermaid
flowchart LR
  P["pile Zone：匿名物理槽与已公开明牌"] --> R["Room：实体移动、物化、匿名化"]
  D["deckIdentities：身份全集"] --> U["unlocatedIdentities：尚未绑定实体"]
  U -->|"在匿名槽上物化"| L["cardIndex：已定位真实身份"]
  C["PileIdentityLedger：cohort 集合与在堆基数"] --> U
  C -->|"旧 generation 关闭"| S["suspendedKnownCards：脱离物理区的展示实体"]
  S -->|"同 ID 再次出现"| L
  R --> P
  R --> L
```

### 物理实体层

- `Room.cards` 登记物理实体及历史 suspended 展示实体；公共范围载体单独保存，完整身份读面为 `trackedCards`。
- `Zone('pile')` 保存有序物理牌堆，内部顺序为牌底到牌顶。
- 未公开牌堆槽必须是稳定负 `id/entityID` 的匿名实体；`id=0` 只允许作为输入语义，不能写入实体。
- 牌堆中可以存在已经公开的正 ID 明牌，例如已确认的牌顶或牌底；禁止存在正 ID 暗牌堆实体。
- 匿名实体离开牌堆后可以继续作为手牌、mark、交换区、处理区或 12 区的物理占位。

### Room 身份分区层

| 状态 | 含义 | 是否占物理区域 |
| --- | --- | --- |
| `deckIdentities` | 当前单局已知的真实身份全集；游戏外新身份首次出现时会扩展 | 否 |
| `unlocatedIdentities` | 身份存在，但尚未绑定到具体 `Card` 实体 | 否 |
| `cardIndex` | 正 ID 已绑定到实体，可位于公共区、玩家区或 suspended | 取决于实体位置 |
| `suspendedKnownCards` | 旧世代未决身份的 detached 展示实体，位于 `location='suspended'` | 否 |
| `detachedKnownCards` | 已公开但尚无精确物理槽的范围身份，仍登记在 `cardIndex` | 否 |

`suspendedKnownCards` 中的牌仍登记在 `cardIndex`，但不属于任何物理 `Zone` 或玩家槽。它们用于保留
“这个身份曾属于已关闭的旧牌堆世代、当前具体位置未知”的展示事实。

### PileIdentityLedger 层

`PileIdentityLedger` 不移动实体，只维护牌堆身份事实：

- `identityUniverse`：账本知道的身份全集。
- `locatedIdentityIDs`：已经被协议定位到具体区域或实体的身份。
- `knownPileIdentityIDs`：明确仍在牌堆中的公开身份。
- `knownDiscardIdentityIDs`：明确位于弃牌堆的身份，用于下一次洗回建立新批次。
- `cohorts`：尚未精确定位的身份集合与集合级在堆数量。
- `generation`：真实弃牌洗回关闭旧牌堆世代时递增。
- `revision`：成功提交账本事务后递增，用于诊断快照。

一个 cohort 的核心结构是：

```ts
interface PileIdentityCohort {
  generation: number
  candidateIdentityIDs: Set<CardID>
  remainingPileCount: number
}
```

它表达：`candidateIdentityIDs` 这组身份中，仍有 `remainingPileCount` 张位于匿名牌堆槽。它不表达
具体是哪几张，也不表达它们分别对应哪个物理槽。

投影时分为三类：

- `all-in-pile`：`remainingPileCount === candidateIdentityIDs.size`。
- `none-in-pile`：`remainingPileCount === 0`。
- `partial`：数量介于两者之间。

## 核心不变量

### 物理牌堆守恒

```text
accountedPileCount
= knownPileIdentityIDs.size + Σ cohort.remainingPileCount
= pile.cards.length
```

其中 `Σ cohort.remainingPileCount` 是匿名暗槽数，公开牌堆身份由
`knownPileIdentityIDs` 单独计数。

### cohort 基数守恒

每个 cohort 都必须满足：

```text
0 <= remainingPileCount <= candidateIdentityIDs.size
```

不同 cohort 的身份集合互斥；cohort 身份不能同时出现在 `locatedIdentityIDs` 或
`knownPileIdentityIDs` 中。

### Room 分区守恒

每个仍属于 cohort 的身份，在 Room 中必须且只能由以下一种状态承载：

- 位于 `unlocatedIdentities`。
- 由 `RoomPileOrder` 的 `detachedKnownCards` 范围载体保存已展示身份及可能去向。
- 由 `suspendedKnownCards` 的暂停载体保存。

同一身份仅有一个载体，范围身份暂停时仍复用该实体。

### 暗牌堆匿名

`pile.cards` 中 `isKnown !== true` 的实体必须是稳定负 ID 匿名槽。若 DEV 一致性检查发现正 ID
暗实体，会产生 `hidden-pile-identity` 问题和“牌堆仍存在正 ID 暗实体”告警。

### 不建立逐槽身份映射

匿名槽只承担物理张数、顺序和移动位置。不要给每个匿名槽分配“代表 CardID”，也不要因为匿名槽
被摸走就任意从大候选集合中删除一个身份。协议不能证明边界时，账本应合并或降级 cohort，而不是
虚构精度。

## 关键生命周期

### 初始化

`Room.initDeck(cardIDs)`：

1. 为每个输入身份创建一个稳定负 ID 匿名牌堆槽。
2. 将所有正 ID 写入 `deckIdentities` 与 `unlocatedIdentities`。
3. 初始化 generation 0 的单个 cohort，候选集合与在堆基数都等于牌组身份数。
4. 重建位置索引、候选索引与计数器。

初始化后没有 CardID 与匿名槽的一一绑定。

### 匿名牌离开牌堆

- 常规摸牌 `MoveType=1` 必须按协议端点顺序移动实际实体；若端点包含已公开明牌，RoomIdentity 会把
  对应身份作为 `knownPileIdentityIDsConsumed` 精确提交给账本。
- 普通牌堆「获得」按牌底检索近似。从底向上跳过明牌，只取足额暗槽，暂时保留已知堆顶。检索条件可能实际命中已展示的牌，当前不按牌名、类别或花色推算。暗槽不足时才解除剩余可选明牌的定位，按实际张数扣牌。
- 默认技能插件的牌堆选择声明中，济宇从牌堆全范围暗取，权变从本次展示的牌堆顶 N 张中选一，N 取展示消息的 `CardCount`。非国战宴戏在技能插件中限定原牌顶两张；国战从全堆随机取牌，成功与否都不参与技能推断。`RoomPileOrder` 仅为参与推断的选取范围内已展示牌保留可能去向和剩余牌序。后续端点摸牌、亮顶和出牌可以确认归属。
- 本视角没有未决牌序时，具名获得直接移动对应实体。全暗牌堆按获得张数从端点摘取暗槽，两种情况都跳过牌序求解。牌堆到单一座位的普通手牌由实体直接绑定，技能显式提供组名或数量名额时才为这次物理移动建组。
- 同时只追踪一次技能暗取。普通无 ID 检索、下一次无序暗取、回堆、洗牌或重连会结束旧批次，保留已确认的实体。非国战宴戏第二张取尽原窗口，仍可确认同一批两张的去向。
- 单批次的牌序组合过多时，只生成一个 `ConstraintGroup`，候选共享本次暗取的实际名额。组外具名获得直接入手，原名额保持有效。
- 弃牌堆 `MoveType=18` 及移入玩家区的 `MoveType=8/15` 获得未公开身份的牌时，创建等量负 ID
  暗牌占位，保留无法确定去向的来源实体；规则不绑定 SpellID 或来源位置。显式 `CardIDs` 或技能 `sourceCards` 仍精确移动，
  其余未确定部分也创建暗牌，不从弃牌端点补足。
- 弃牌堆 `MoveType=7` 全暗回牌堆时，先解除整批来源明牌定位并保留匿名身份候选，再移动匿名实体。
  此规则不绑定 SpellID；显式 `CardIDs`、技能成功补全的身份或明确 `sourceCards` 仍精确移动。
- 其余 `discard`、`process`、`exchange`、`exile` 等非牌堆公共来源的无 ID 移动仍按端点取实际
  实体，不能套用“只取匿名槽”的牌堆特例。

### 已知身份物化

物化、匿名化及已有身份接管的实现集中在 `src/tracker/room/identity.ts`；对外仍通过 Room 的
同名原语调用。身份分区、实体池和 `PileIdentityLedger` 的权威来源未改变。新建实体统一经
`RoomIdentity.registerCardEntity()` 登记物理创建顺序，位置写入和身份事务仍由原调用流程负责。

`RoomMovement.resolveKnownMoveCards()` 通过 `room/movement/knownSources.ts` 分派 outside、公共端点和
玩家子区来源，解析后统一恢复 suspended 并确认明牌。公共端点路径依次尝试：

1. 来源端点中已经存在同 ID 实体时精确复用。
2. 在本次协议 `cardCount` 覆盖的端点范围内选择匿名槽，并调用 `Room.materialize()`。
3. 若身份是 suspended，恢复原身份并让匿名端点退出公共区。
4. 端点确实没有合法物理槽时，才按外部来源或 known fallback 补建实体并记录诊断。

后续落区由 `room/movement/knownPlacement.ts` 分阶段完成：先准备有效玩家来源与空间账本，再逐牌
置换来源、结算候选、移除旧约束、执行技能并绑定玩家目标；公共目标在修复旧公共槽后统一插入。
各阶段仍复用 `room/movement/sources.ts` 的占位置换规则，不能让同批已知牌互相充当回补替身。

公共 known 物化不能：

- 扫描协议端点范围外的整副牌堆寻找匿名槽；
- 穿透端点上的正 ID 实体寻找更深处匿名槽；
- 用一个正 ID 暗实体承接另一个 CardID；
- 为已经存在匿名来源槽的牌再次 `createExternalCards([cardID])`。

### 游戏外来源的两阶段揭示

典型协议会先创建物理牌，下一条消息才给出身份：

1. `outside(0) -> exile(12)`、`CardIDs=[]`：`takeSourceCards()` 创建匿名暗占位并移入 12 区。
2. `exile(12) -> player/equip`、`CardIDs=[id]`：known 路径在 12 区来源端点物化同一实体，再移入
   玩家区。

该流程必须保证：

- 第二条消息复用第一条消息创建的 `Card` 对象和物理槽；物化时负 `id/entityID` 会切换为真实正 ID；
- 12 区不残留旧匿名实体；
- `Room.cards` 不因身份揭示额外增加一张牌；
- 若前置匿名槽确实缺失，仍允许按合法游戏外实体补建，并保留日志诊断。

### 已知或匿名牌回到牌堆

- 明确位置的已知牌进入牌堆时，账本登记为 `knownPileIdentityIDs`，物理 `Zone` 保存端点顺序。
- 目标为牌堆且目标位置为 RANDOM 时，RoomMovement.anonymizeRandomPileReturn 统一把实际移入
  的已知实体匿名化，身份回到 cohort；不依赖技能装饰器的开关，也不把来源 RANDOM 当作目标随机。
  无 CardIDs 但取到已知来源实体时，同步释放账本的 located/discard 身份；未移动的实体不受影响。
- 匿名回堆只能增加物理暗槽数量，无法证明具体身份或精确插入边界，因此统一保守合并/降级。
- 洗牌通知以协议 `CardCount` 校正最终物理张数，匿名槽不足时补足，多余时退出追踪区；身份候选独立保留。

### 洗牌与 generation

真实弃牌洗回由 `Room.shufflePile()` 处理，顺序与普通移动不同：

1. 按协议 `CardCount` 确定目标物理张数，`PileIdentityLedger` 先原子提交旧 cohort 关闭和新批次建立。
2. Room 委托 `RoomIdentity` 根据已提交的 `PileIdentityShuffleTransition` 处理 `expiringIdentityIDs` 与
   `recycledIdentityIDs`。
3. `RoomIdentity` 将旧 generation 尚未出现的身份转成 detached suspended 展示实体。
4. 洗回弃牌身份全部转入未定位分区，再由 `RoomPublicZones.resizeShuffledPile()` 按目标张数
   补足或裁减匿名槽，与剩余牌堆实体重建物理牌堆；裁减不删除候选身份。
5. `RoomIdentity` 将仍在牌堆中的 cohort 身份投影为匿名槽，Room 收敛并执行 Room/ledger 最终一致性检查。

直接调用 `Room.shufflePile()` 同样执行最终一致性检查。测试夹具若直接写入实体，必须显式向账本
提交已公开身份与移动事实；不能依靠“实体已公开就跳过暂停”来覆盖账本缺失。旧正 ID 暗实体对照
只模拟未公开身份的物理承载方式，已公开身份仍需从 cohort 中移出。

协议未给出 `CardCount` 时沿用本地枚举数量；显式 `0` 表示空牌堆。账本使用 Room 在洗牌前核对的
回堆身份集合，覆盖可能残留已离堆身份的旧弃牌快照。已确认在玩家区或其它公共区的身份不能被重新洗回。

公开牌堆身份及相对顺序在协议数量允许时保留；若协议总数小于原有明牌数量，则整组降级为身份候选，
不能任意挑选某张明牌继续断言在堆。候选身份集合可大于实际槽数，账本基数与物理槽数必须一致。

有效回收张数按目标牌堆张数减去洗牌前剩余牌堆张数计算，最低为零。开局 `2 -> 9` 的两种形态
不关闭 generation 0：

- 有效回收张数为 `0`；或
- 有效回收张数等于整副身份全集。

只有后续部分弃牌真实洗回才视为 generation 滚动，并创建旧世代 suspended 身份。

## 重连降级与数量锚定

`Room.trackingMode === 'degraded'` 表示缺少完整开局历史；模式由 Room 独占，ledger 通过注入的只读
判断读取当前能力，不另存一套开关。跨 Room/ledger 强守恒断言、身份容量告警及全集在堆/离堆推断关闭；
真实身份的唯一性、已观测位置、明牌移动与匿名物理槽仍持续维护。

降级 cohort 的 `remainingPileCount` 只表达聚合物理暗槽数，可以超过当前候选身份数；投影保持
`partial`，不从开始牌表补造“全部在堆”或“全部离堆”。洗牌也不按缺失历史暂停整个旧身份全集。

重连 `CardPileCount` 与洗牌 `CardCount` 都能锚定物理槽；重连数量恢复不随机牌序、不洗回弃牌，
也不推进 generation。两类消息的数量属于各自 Room，不能跨局复用。重连缺少数量时保留同一 Room
已收到的明确洗牌锚点，支持洗牌通知先于重连标记的顺序。无明确计数的洗牌或移动来源缺口会使
降级局的数量重新变为未知；下一次明确计数可恢复数量，模式仍保持 `degraded`。

## Controller、Room 与 Ledger 的职责边界

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| `TrackerController` | 归一化和装饰协议、选择 Room 移动/洗牌/揭示入口 | 构造账本移动事件、后置提交普通移动或直接修改 cohort |
| `Room` / `RoomIdentity` / `RoomMovement` | 采集移动快照、选择来源实体、移动物理槽、提交身份账本、物化/匿名化、恢复 suspended、收敛并维护索引 | 自行猜测 cohort 中具体是哪张牌 |
| `PileIdentityLedger` | 提交身份集合、已知牌堆/弃牌身份、cohort 基数与 generation 事务 | 操作 `Card`、`Zone`、玩家区或 UI |

普通移动先完成物理移动，再提交账本并按实际数量对账，最后统一收敛和检查；账本投影产生的匿名化
也必须进入本次索引同步。直接调用 `Room.moveCards()` 具有相同事务边界，不再需要调用方补交账本。
洗牌必须先提交账本世代事务，再重建物理牌堆，避免物理状态领先于身份权威。

`Room.revealPublicCandidates()` 同步范围身份、位置候选和账本。`trackedCards` 供身份推断、玩家快照
及索引重建读取，`cards` 继续承载物理实体登记。范围身份的展示名额与物理容量由
`computeHandSlotAllocation()` 分别计算；不能因为候选占据名额而释放它实际依赖的匿名手牌槽。

## 诊断快照

`getPileIdentitySnapshot(ledger)` 的常用字段：

快照位于 `identity/pileIdentitySnapshot.ts`，`assertPileIdentityConsistency(ledger, ...)` 位于 `identity/pileIdentityDiagnostics.ts`；旧账本模块保留兼容导出，
Room 最终分区检查使用 `room/diagnostics.ts` 的 `assertPileIdentityLedgerConsistency(room, context)`。
这些入口不挂在生产类原型上，生产构建未引用时可移除其实现。账本提交前在所有环境复制
可变身份集合、cohort 与基数，更新抛错时恢复快照且不递增 revision，后续事务可以重试。
内部全量守恒断言仅在 DEV 分支执行。

回滚回归必须在身份集合已经写入后触发异常，再核对失败前后快照与 revision，并重试同一事务。
当前用例先消费已知牌堆身份，再在数量对账时抛错，覆盖 `knownPileIdentityIDs` 的恢复；
仅在首次写入前抛错不能验证快照恢复生效。

| 字段 | 用途 |
| --- | --- |
| `revision` | 判断事务是否成功提交、状态是否发生变化 |
| `identityUniverseIDs` | 账本身份全集 |
| `locatedIdentityIDs` | 已有精确位置的身份 |
| `knownPileIdentityIDs` | 明确位于牌堆的公开身份 |
| `knownDiscardIdentityIDs` | 明确位于弃牌堆的身份 |
| `hiddenPileSlotCount` | 所有 cohort 的匿名在堆基数之和 |
| `accountedPileCount` | 明牌身份数加匿名槽数，应等于物理牌堆张数 |
| `cohort.groups` | generation、候选身份集合、在堆基数与 `all/none/partial` 分类 |

常见症状与检查方向：

| 症状 | 优先检查 |
| --- | --- |
| 揭示后来源区残留匿名牌或实体总数增加 | `resolveKnownMoveCards()` 是否物化来源匿名端点；是否误走 `createExternalCards()` |
| 牌堆出现正 ID 暗牌 | 回堆/洗牌后是否调用 `anonymizeLocatedIdentity()`；查看 `hidden-pile-identity` |
| `pile-count-mismatch` | `knownPileIdentityIDs`、cohort 基数与 `pile.cards.length` 是否同步消费 |
| 某身份既不在 Room 也不在 suspended | `cohort-identity-missing-from-room-partition` |
| 某身份同时 unlocated 与 suspended | `cohort-identity-duplicated-in-room-partition` |
| 匿名获得错误消耗牌顶明牌 | 是否误把非标准无 ID 获得按常规端点摸牌处理 |
| 非牌堆确定端点移动后残留明牌 | 是否错误套用了“只消费匿名槽”的牌堆规则；弃牌堆未知获得除外 |
| 洗牌产生过多 suspended | 是否错误关闭了开局 generation 0，或把已公开身份留在 cohort |

## 修改护栏

- 新协议优先将原始消息交给 `tracker.syncTrackerMove()`，不要在 handler 中直接改
  `PileIdentityLedger`。
- `createExternalCards()` 用于游戏外新实体或无法确定来源的弃牌获得占位；已存在明确匿名来源槽时应物化。
- 新增公共 known 路径时必须测试端点范围、正 ID 暗端点、匿名槽不足和重复消息幂等。
- 新增无 CardIDs 路径时先区分牌堆、弃牌堆未知获得与其余公共来源，再选择匿名槽、补建占位或实际端点实体。
- 修改洗牌逻辑时同时验证物理槽数、cohort 基数、公开牌顶/牌底、suspended 分区及连续洗牌。
- 不把 `PileIdentityLedgerSnapshot.cohort` 直接接入用户 UI；当前产品裁决仍是不展示 cohort 分组。

## 测试与验证

主要回归文件：

- `tests/tracker/identity/pileIdentityLedger.test.ts`：纯账本事件、cohort 基数、降级、守恒与快照。
- `tests/tracker/identity/pileIdentityLedgerIntegration.test.ts`：Controller/Room/ledger 事务、洗牌与 suspended。
- `tests/tracker/identity/roomIdentityTransactions.test.ts`：Room 直调事务、取消预检、单次提交、范围身份重复揭示、匿名槽物化与容量守恒。
- `tests/tracker/messages/shuffleProtocolCount.test.ts`：匿名弃牌获得后的协议张数校正、候选保留、已知身份排除、零张及连续洗牌。
- `tests/tracker/messages/trackerController.test.ts`：协议端到端移动、游戏外实体、两阶段匿名揭示。
- `tests/tracker/movement/knownDiscardConfirm.test.ts`：known 缺口、正 ID 暗实体确认与诊断。
- `tests/tracker/movement/knownMoveStages.test.ts`：三路来源整批确认、协议身份顺序及逐牌技能/落区时序。
- `tests/tracker/movement/publicEndpointCards.test.ts`、`tests/tracker/view/pileDisplayOrder.test.ts`：端点选择、物化与物理顺序。
- `tests/tracker/runtime/traversalBaseline.test.ts`：匿名生产路径与历史已物化对照的遍历护栏。
- `tests/contracts/pile-identity/`：长期纯模型与真实牌序 oracle。

涉及本模型的代码修改至少运行：

```text
pnpm test:tracker
pnpm typecheck:tracker
pnpm lint
pnpm build
```

核心协议、洗牌或发布风险变更再运行 `pnpm build:prod`。仅修改本文档无需构建。

## 进一步阅读

- [`card_tracker.md`](card_tracker.md)：记牌器整体模块边界与风险清单。
- [`card_player_model.md`](card_player_model.md)：Card/Player/Zone 实体字段与候选主模型。
- [`tracker_api.md`](tracker_api.md)：移动、揭示、物化与匿名补位 API 速查。
- [`testing.md`](testing.md)：测试分层、牌堆身份契约和验证命令。
- [`replay.md`](replay.md)：匿名槽真实回放与历史裁决证据。
- [`plans/anonymous-entity-and-slot.md`](../../plans/anonymous-entity-and-slot.md)：稳定负 ID 与匿名槽阶段的历史收缩结论。
- [`plans/pile-identity-cohort-plan.md`](../../plans/pile-identity-cohort-plan.md)：生产 cohort 账本迁移、验证与最终裁决归档。
- [`plans/pile-generation-identity-pool-plan.md`](../../plans/pile-generation-identity-pool-plan.md)：世代身份卡池纯模型和 NO-GO 证据。

身份分区由 `RoomIdentity` 私有集合维护，Room 与 RoomIdentity 的对外集合均为只读视图。绑定、解绑和生命周期切换统一在门面内完成；所有账本写入经同一门面，行为模块只读取 `PileIdentityLedgerView`。洗牌编排位于 `room/shuffle.ts`，公开身份同步不会嵌套触发第二次收敛。
