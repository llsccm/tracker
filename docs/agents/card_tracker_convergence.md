# 记牌器约束收敛（按需）

> 💡 仅在修改 `Room.resolveConstraints()`、`ConstraintGroup`、完整位置候选、观测手牌数排他、匿名手牌实体对账，或排查过度收敛、欠收敛、空转与遍历量回归时阅读本文。记牌器整体边界先读 [`card_tracker.md`](card_tracker.md)；常用状态写入方式先查 [`tracker_api.md`](tracker_api.md)。

---

## 阅读路由

| 当前任务                           | 建议阅读范围                                   | 后续文档                                           |
| ---------------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| 修改 Card/Player/Zone 字段或写入口 | [`card_player_model.md`](card_player_model.md) | 模型不变量与候选主模型                             |
| 快速理解收敛主流程                 | 「目标与边界」和「不动点主循环」               | 无                                                 |
| 新增协议或技能候选                 | 「不动点主循环」和「扩展检查清单」             | [`card_tracker_skills.md`](card_tracker_skills.md) |
| 排查不终止或状态不刷新             | 「终止性与 `changed` 契约」和「常见故障定位」  | [`testing.md`](testing.md)                         |
| 优化遍历或索引同步                 | 「增量执行与稳定尾部」和「性能护栏」           | [`testing.md`](testing.md)                         |
| 只需调用现有能力                   | 不必继续阅读本文                               | [`tracker_api.md`](tracker_api.md)                 |

## 目标与边界

`Room.resolveConstraints()` 的职责，是在当前协议事实、候选位置、局部数量约束和观测手牌数之间求出一个稳定状态。稳定状态意味着再执行一轮不会继续改变候选、owner、匿名手牌实体或相关派生计数。

Room 仅保留该公开入口，实际不动点循环与稳定尾部在 `RoomConstraints.resolveConstraints()` 中实现。
手牌分配统一通过 `constraint/handSlotUsage.ts` 的 `computeHandSlotAllocation()` 读取；
`reconcileAnonymousHandCards()` 只消费分配结果，不再另行扫描卡牌或计算缺口。
手牌分配缓存与受影响座位筛选只在单次收敛内有效。Room 继续持有牌局事实、触碰座位集合、脏事件和轮数统计；
DEV 诊断实例由 Room 按需传入，诊断抽样与最终校验的执行顺序不变。

收敛遵循以下边界：

- **保守**：没有协议事实或完整数量约束时保留候选，不用实体数组顺序、匿名占位身份或 UI 投影补造事实。
- **局部**：`ConstraintGroup` 只约束本组卡牌；同组不等于同 owner，也不允许把局部名额扩成全局消元。
- **分层**：座位、玩家完整位置、公共位置与装备容器是不同层级；owner 确定不代表子区域确定。
- **幂等**：已经稳定的输入再次收敛必须返回不变；展示标签或重复投影不能虚报状态变化。
- **可观测**：候选、位置或 owner 变化必须进入脏事件与触碰座位集合，使增量快照、索引和后续轮次能看到变化。

推理阶段通常只缩小候选集合；匿名手牌实体对账可能补建或释放占位实体，因此会触发额外一轮，但不能引入没有物理数量依据的牌。

## 核心不变量

- `Card.locationCandidates` 是完整位置候选的唯一主模型；`seats` 与 `publicCandidates` 都是兼容投影。
- `card.seats.size === 1` 只足以同步 `owner`。若仍存在 `A 手牌 / A 标记` 等多个完整位置候选，具体子区域尚未收敛。
- 建组、更新和移动统一接受 `expectedSlotsByLocation`；普通手牌使用 `player:<seat>:hand:none`，不再接受座位名额输入糖。
- `expectedSlotsByLocation` 是玩家区、公共区、装备容器与临时弹窗空间数量约束的唯一存储，值为 `{ min, max }`；数字输入规整为相等上下界。只有候选全集被局部分组覆盖时，才执行下界强锁。
- 名额输入仅接受数字或数字区间，不接受字符串；上下界必须为非负安全整数，且满足 `min <= max`。
- 未调用 `syncObservedPlayerHandCount()` 的玩家没有手牌数事实；默认值或负向差量不能被解释为“观测到 0 张”。
- 降级且无基线时，正向差量也只写入 `Player.handCountDelta`，不建立绝对总数或执行手牌排他；
  随机获得只扩大明牌候选并约束目标上界，不把本地实体当作完整 N 选 K 全集。明确重连快照可恢复局部总数约束。
- 匿名实体只覆盖已知物理数量缺口，不代表某个未公开 CardID，也不能用于证明具体牌序或 owner。

## 不动点主循环

```mermaid
flowchart TD
  A["协议或技能写入事实、候选与局部分组"] --> B["刷新玩家区增量快照"]
  B --> C["约束一：候选席位同步 owner"]
  C --> D["约束二：ConstraintGroup 局部收敛"]
  D --> E["约束三：观测手牌数排他"]
  E --> F["匿名手牌实体对账"]
  F --> G{"changed?"}
  G -- "是" --> B
  G -- "否" --> H["暂停过宽候选并同步索引、视图与计数器"]
```

### 约束一：候选席位同步 owner

`Card.syncOwnerFromSeats()` 在座位投影只剩一个值时同步 owner。该阶段不负责解析手牌、标记、装备容器或公共区等完整位置，也不能清除同一 owner 下仍然有效的多个子区域候选。

### 约束二：局部 `ConstraintGroup`

`ConstraintGroup.resolve()` 按以下层次处理本组卡牌：

1. `candidateSeats` 仅记录分组创建/更新时的座位，不裁剪当前候选，也不随新移动扩写旧组。
2. 只读取 `expectedSlotsByLocation`；省略更新项保持原名额，传空 Map 清空，传入集合整体替换。
3. `getConstraintSlotState()` 统一读取该位置的确定牌、候选牌和剩余名额，再按数量执行消元。
4. 对尚未由本轮位置操作同步 owner 的玩家区卡牌，再执行一次 owner 同步。

数量约束只有两类安全推理：

- 确定牌已经占满上界时，从其余候选牌中剔除该位置。
- 候选牌数量不超过剩余下界时，只有这些牌的所有完整位置候选都被本组 `expectedSlotsByLocation` 覆盖，才可把它们锁定到该位置；仍能逃逸到组外位置时保留不确定性。
- 明确来源离组时同时扣减上下界，重复移除不重复扣减。相同区间的更新不触发结构脏标记。

公共位置按完整 key 匹配，不能用同一公共区中的任意确定牌提前占满牌顶/范围名额。装备容器候选收敛后仍保持 container 语义，展示座位优先取 mark 协议已观测的空间座位；尚未观测时才以装备位置兜底。装备本体移动不提前迁移内部牌或候选投影。

同一张牌可属于多个约束组，成员关系仅由各组的 `cards` 集合保存，置换时迁移所有实际成员关系。
实体单值分组标签已删除；协议 `combinationID` 仍可作为本次约束组的 ID。

组内名额具有事件时效：随机手牌转移使来源/目标的旧手牌名额失效，其它位置名额继续保留；
确定位置上的牌离组应在扩展候选之前扣减原位置名额。禁止用扩大 `candidateSeats` 代替数量约束失效处理。

### 约束三：观测手牌数排他

对已经观测手牌总数的玩家，收敛器统计确定手牌明牌与候选手牌槽。当确定明牌已经占满观测总数时，才从其他卡牌中删除该玩家的“手牌”候选。

该排他只删除目标座位的手牌位置，不应删除同座位标记、装备容器或公共区候选。完整位置候选由位置层约束处理，不能退化为直接删除整个 seat。

### 匿名手牌实体对账

三类约束完成后，`reconcileAnonymousHandCards()` 根据观测手牌数、确定明牌和模糊明牌槽位补建或释放匿名手牌实体。实体数量变化会改变玩家区快照，必须把本轮标记为有变化并重新执行全部约束。

`ConstraintGroup` 在名额规范化时缓存解析后的完整位置；`getExpectedLocation()` 为
`resolve()` 与 `collectConstraintHandSlots()` 复用该读面。缓存按名额 Map 隔离，名额原地
扣减或删除不改变 Key 的位置语义，整表替换后读取新表的缓存。
明牌容量求解用直接 Set 迭代判断分量交集，最多 30 个约束时用位掩码归并成员模式；
DP 按层缓存混合基数整数状态，并原地修改、恢复容量。状态空间超出安全整数或成员模式
超出位掩码范围时使用字符串 Key。每个相交分量最多探索 10000 个未缓存状态，超限时
返回各组的保守容量上界最小值，并在 DEV 日志启用时记录诊断。组上界同时包含组外成员，
保证保留可行分配，候选与协议事实由原收敛入口继续维护。

名额解析的共同读面是 `constraint/constraintSlots.ts`；手牌分配唯一入口是
`constraint/handSlotUsage.ts` 的 `computeHandSlotAllocation()`。它一次归组确定明牌、确定暗牌
及候选明牌，并输出展示额度、暗实体覆盖和匿名补缺：

- 先从组内名额扣除已确定位置的实体，不能把它们再次算作候选额度。
- 候选明牌额度是单座位的可能容量上界：同一身份只计一次，同时受所有相交组的剩余名额限制。
  不相交组独立求值，重复组取最紧名额；相交组按约束归属组合求解，结果不依赖组或卡牌遍历顺序。
- 没有数量约束覆盖的候选不补造额度。不同座位的可能上界不能相加当作全局确定身份数量。
- 未决暗实体只承接候选明牌容量上界无法覆盖的剩余下界；暗实体仍有不相等区间时暂停匿名补缺，避免把可能占用当成确定物理槽。这里同样考虑跨组限制，不直接使用明牌数组长度。
  重叠暗牌包按匹配去重，仅采用能同时满足全部需求的覆盖计数，不据此落定某张牌的身份或位置。
- 同 owner 的 hand/mark 未决暗牌不能计入确定暗手牌。未观测总数、明牌候选缺少名额或暗实体需求无法完整匹配时，
  `canReconcileAnonymous` 为 false、匿名补缺值为 null；不能用任意部分匹配或默认零值制造确定性。
- 展示额度为 `max(0, observedHandCount - exactKnownCount - candidateKnownUpperBound)`；匿名缺口再减去
  `exactHiddenCount` 与 `ambiguousHiddenCoveredCount`。Player 和匿名对账均消费这份结果，不另写公式。
- 公共范围的 detached 身份计入展示名额，但不承担物理槽。实体补缺使用排除 detached 后的确定明牌数
  与候选容量上界；`HandSlotAllocation.detachedKnownCards` 列出已落定的范围身份，匿名对账优先让它们
  接管已有匿名手牌，再重新计算分配。不得在对账器中另写一套候选容量公式。
- 这些推导不回写 `observedHandCount`；协议总数事实、候选覆盖与匿名补缺仍分层。

## 增量执行与稳定尾部

收敛循环使用三类增量机制：

- **A2：玩家区增量快照**。`Room.refreshPlayerSnapshot()` 委托 `projection/playerSnapshot.ts` 按 `dirtyCardEvents` 游标维护快照；数组、成员集合、座位子集与游标只在该模块内保存，创建顺序由 Room 共享，`getPlayerCardsSnapshot(room)` 提供只读查询。事件断档时回退全量重建，DEV 环境由 `assertPlayerSnapshotConsistency(room, playerCards)` 校验。新实体通过 `RoomIdentity.registerCardEntity()` 预先登记创建顺序，首次入手无需 `Room.cards.indexOf()`。
- **分配扫描裁剪**。循环外计算观测座位，按座位子集读取玩家快照；组槽计算只保留目标手牌名额及共享实体的传递分量。
- **手牌分配缓存**。首轮批量计算有观测手牌数的座位，后续轮次沿共享约束组传播上次分配之后的触碰座位，批量重算依赖闭包；缓存只在单次 `resolveConstraints()` 内有效。
- **受影响座位筛选**。`pendingAllocationTouchedSeats` 累计上次分配之后的卡牌变更，分配完成后清空；约束三排他和匿名对账产生的新触碰留到下一轮。首轮处理全部已观测玩家，后续轮次跳过待重算座位依赖闭包以外的玩家；待重算集合为空时，稳定末轮不再计算分配或组依赖闭包。暗实体匹配保留相关组的完整相交实体分量，沿共享实体扩展闭包，不能只取目标座位的单个槽。

收敛器按 `dirtyCardSeq` 判断玩家快照是否需要刷新，并把已刷新的快照传给分配入口，避免在同一同步阶段重复刷新。
观测排他若改变候选，先进入下一轮重算分配，再执行匿名补位，不能用失效快照先造实体再回收。

两套增量索引的影子全量重建只用于 DEV 诊断：默认在每个 Room 的首次收敛及之后每 32 次收敛时成对抽样；
URL 参数 `debugAssert=1` 会恢复逐次检查，`debugAssert=0` 会关闭收敛尾部的影子索引检查。显式调用
`assertLocationIndexConsistency(room)` / `assertAmbiguousKnownIndexConsistency(room)` 在 DEV 环境仍会立即执行完整比对；两者从 `room/diagnostics.ts` 导入。

`Room.notifyCardChanged()` 委托 `RoomConstraints.recordTouchedSeats()`，把当前 `card.seats`、事件中的 `previousSeats` 与前后 owner / resolved seat 加入私有收敛会话。候选缩小时，被删除的座位只能从 `previousSeats` 恢复，因此新增候选变更路径必须保留这一事件信息。

达到不动点后，`resolveConstraints()` 依次完成：

1. 暂停追踪候选范围过宽的明牌。
2. 按脏卡牌事件与 `dirtyPublicZones` 增量更新 `CardLocationIndex`。
3. 按索引本批次新旧投影涉及的座位同步玩家视图组，包含未变脏的容器依赖牌；纯公共区变化跳过玩家组，事件游标断档回退时同步全部玩家。
4. 按脏事件增量更新 `AmbiguousKnownIndex`；约束组结构变化时，再刷新存量模糊明牌的分组与来源描述。游标断档已全量重建时跳过描述刷新。
5. 同步 `CardCounter` 与 `MainHandProjection`，然后执行守恒断言。

索引游标断档允许回退全量重建；正常路径不应主动绕过增量入口。

## 终止性与 `changed` 契约

每个参与收敛的方法都必须遵守：只有语义状态确实发生变化时才返回 `true`。重复写入相同候选、重复同步相同 owner、重复投影多座位候选或切换单值展示标签，都不能驱动下一轮。

- 正常场景通常在不超过 2 轮内稳定。
- `Room.lastResolveRounds` 记录最近轮数，`Room.maxResolveRounds` 单调记录本局历史最大轮数。
- 开发构建中超过 8 轮会告警，提示可能存在虚报 `changed` 的非终止回归。
- 循环保留 100 轮硬上限作为最后兜底；命中上限不是可接受的正常完成条件。

任何会在轮内改变 `card.location`、候选集合、seat 或 owner 的新路径，都必须同时满足：状态变更可被 `changed` 观察，变更通过卡牌候选 API 发出脏事件，受影响座位进入 `RoomConstraints` 的触碰座位会话。

## 性能护栏

- 不要在玩家循环、约束组循环或收敛轮循环内新增未复用的全牌池扫描。
- 优先使用玩家区快照、位置索引、局部分组、脏事件集合或入口一次性归组结果。
- 确认必须新增全量扫描时，使用 `recordTraversal(...)` 插桩，并在 [`tests/tracker/runtime/traversalBaseline.test.ts`](../../tests/tracker/runtime/traversalBaseline.test.ts) 中记录场景与内联快照。
- 遍历数字因结构性优化下降可以更新快照；无关改动导致数字上升时，应先解释新增成本和无法复用现有索引的原因。

## 扩展检查清单

新增候选或约束前，依次确认：

1. 这条推理依据的是哪一项协议事实，是否存在缺席负证据。
2. 约束属于 seat、玩家完整位置、公共位置还是装备容器层。
3. `ConstraintGroup.cards` 是否只包含本次局部事件相关实体。
4. 强锁所需的候选全集是否已被 `expectedSlotsByLocation` 完整覆盖。
5. 是否错误地把 owner 确定当成子区域确定，或把同组当成同 owner。
6. 候选变更是否经 `Card` 的候选 API 发出包含变更前后座位的信息。
7. `changed` 是否仅在真实变化时为 `true`，匿名实体增减是否会重新进入下一轮。
8. 新状态是否能被 `CardLocationIndex`、`AmbiguousKnownIndex`、视图组和 `CardCounter` 正确投影。
9. 是否新增全牌池扫描；若是，是否已有遍历插桩和基线说明。
10. 是否补充了最小收敛回归、终止性回归和相关协议场景测试。

## 常见故障定位

| 现象                          | 优先检查                                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| 收敛轮数持续升高或命中上限    | setter 是否重复返回 `true`；重复建组或多座位重投影是否误当成状态变化               |
| owner 正确但手牌/标记位置错误 | 是否把 `seats.size === 1` 当成完整位置；是否缺少 `expectedSlotsByLocation`         |
| 某座位第二轮没有重新计算      | 候选变更事件是否携带 `previousSeats`；owner 前后座位是否进入收敛会话的触碰座位集合 |
| 已满手牌误删标记或容器候选    | 约束三是否只删除目标座位的 hand 候选；是否错误退化为 seat 级删除                   |
| 强锁后出现过度收敛            | 参与强锁的牌是否还有组外完整位置候选；数量约束是否创建得过早                       |
| 收敛结果正确但索引或 UI 陈旧  | 是否遗漏脏卡牌事件、`dirtyPublicZones` 或约束组结构 dirty 标记                     |
| 遍历基线意外上升              | 是否在嵌套循环中新增 `this.cards.filter(...)`，或绕过已有快照与索引                |

## 验证路由

收敛核心变更至少关注以下回归：

- [`tests/tracker/convergence/convergenceTermination.test.ts`](../../tests/tracker/convergence/convergenceTermination.test.ts)：幂等与终止轮数、手牌分配缓存与受影响座位筛选、异常后的触碰座位清理。
- [`tests/tracker/convergence/locationCandidates.test.ts`](../../tests/tracker/convergence/locationCandidates.test.ts)：owner 与完整位置候选边界。
- [`tests/tracker/convergence/handCountObservation.test.ts`](../../tests/tracker/convergence/handCountObservation.test.ts)：观测手牌数、匿名实体与排他逻辑。
- [`tests/tracker/convergence/resolveConstraintsIncrementalIndex.test.ts`](../../tests/tracker/convergence/resolveConstraintsIncrementalIndex.test.ts)：收敛尾部增量索引一致性。
- [`tests/tracker/convergence/ambiguousKnownIndexIncremental.test.ts`](../../tests/tracker/convergence/ambiguousKnownIndexIncremental.test.ts)：模糊明牌索引增量一致性。
- [`tests/tracker/runtime/traversalBaseline.test.ts`](../../tests/tracker/runtime/traversalBaseline.test.ts)：遍历量护栏。

涉及暗置标记、公共候选、随机手牌转移或具体技能时，再补读对应测试与 [`card_tracker_skills.md`](card_tracker_skills.md)。完整命令和补测规则以 [`testing.md`](testing.md) 为准，不在本文重复维护测试数量或历史里程碑。
