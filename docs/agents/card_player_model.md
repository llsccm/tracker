# Card / Player / Zone 模型（渐进式披露）

> 当任务涉及 `src/tracker/model/Card.ts`、`model/BaseCard.ts`、`model/Player.ts` 或 `model/Zone.ts`，需要排查牌实体
> 位置、候选、玩家区投影、公共区顺序，或新增玩家子区、装备容器、标记区语义时，按需阅读本文。
> 普通读取与调用方式先查 [`tracker_api.md`](tracker_api.md)；候选收敛与约束主流程见
> [`card_tracker_convergence.md`](card_tracker_convergence.md)；匿名牌堆、物化与 suspended 见
> [`card_tracker_anonymous_pile.md`](card_tracker_anonymous_pile.md)。

## 阅读路由

| 当前任务                    | 建议阅读                                                           | 说明                                                |
| --------------------------- | ------------------------------------------------------------------ | --------------------------------------------------- |
| 理解模型字段与不变量        | 本文                                                               | `Card` / `Player` / `Zone` 的状态分层和写入口       |
| 快速完成读取/移动/揭示      | [`tracker_api.md`](tracker_api.md)                                 | 稳定的公开 API 与低层原语                           |
| 修改候选、约束或收敛        | [`card_tracker_convergence.md`](card_tracker_convergence.md)       | `locationCandidates`、`ConstraintGroup`、手牌数排他 |
| 处理匿名槽、物化、suspended | [`card_tracker_anonymous_pile.md`](card_tracker_anonymous_pile.md) | 负 ID 匿名实体与身份账本                            |
| 定位 Room 与生命周期        | [`room.md`](room.md) / [`lifecycle.md`](lifecycle.md)              | 单局容器、行为模块与挂载时序                        |

## 核心分层

| 类         | 职责                                                     | 不负责                             |
| ---------- | -------------------------------------------------------- | ---------------------------------- |
| `BaseCard` | 保存 ID 与从 `CardConfig` 读取的静态展示元数据           | 位置、候选、明暗状态               |
| `Card`     | 单局运行时牌实体，保存物理身份、位置、候选、明暗、时间戳 | 玩家区数组的最终投影               |
| `Player`   | 单座位的视图分组与手牌数事实                             | 直接持有全局卡牌候选               |
| `Zone`     | 公共区的有序 `Card[]` 关系                               | 玩家手牌、装备、判定、标记的所有权 |

## BaseCard：静态元数据

- `BaseCard` 构造时通过 `CardConfig.GetInstance().getCard(id)` 自动拉取 `name`、`color`、
  `number`、`type`、`spellId`、`ncn`。
- `spellId` 是卡牌自身技能 ID，匿名牌或配置缺失时为 `0`；与移动协议、标记区使用的
  `Card.spellID` 含义不同。焚巢筛牌与红黑杀统计使用此字段识别牌种。
- `setCardInfo(id)` 是元数据刷新入口；匿名槽物化为真实身份时由
  `Card.materializeIdentity()` 调用，避免外部直接改写内部展示字段。

## Card：运行时牌实体

`Card` 承载物理牌或独立身份载体。`Room.cards` 登记物理实体及历史 suspended 展示实体；
公共范围揭示的载体单独保存在 `Room.detachedKnownCards`，不增加物理容量。
推断与投影统一读取 `Room.trackedCards`；精确来源揭示通过 `materialize()` 将身份绑定到原匿名槽。
`id` 与 `entityID` 在真实身份下为正 ID；匿名槽使用稳定负 `entityID`，不再使用 `id = 0`。

| 字段 / 读面                       | 语义                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| `id` / `entityID`                 | 真实 CardID 或稳定负匿名句柄；匿名实体物化时原地切换为正 ID                           |
| `hasRealIdentity` / `isAnonymous` | 从当前 `id` 实时计算的互补 getter；物化或匿名化后自动反映身份状态，不代表牌面是否公开 |
| `location`                        | 当前位置事实：公共区、`popup`、`player` 或 `suspended`                                |
| `popupSpaceID`                    | 确定弹窗位置的空间 ID，独立于玩家标记 `spellID`                                      |
| `subZone` / `spellID`             | 玩家区内的 `hand` / `equip` / `judge` / `mark` 及标记技能 ID                          |
| `isKnown`                         | 牌面是否已公开；不等于“身份已知”，也不等于位置确定                                    |
| `turn` / `round` / `phase`        | 最近一次同步的轮次/阶段时间戳                                                         |
| `owner`                           | 由 `syncOwnerFromSeats()` 从座位投影派生，不是独立候选状态                            |
| `locationCandidates`              | 完整位置候选唯一主模型                                                                |
| `seats`                           | `locationCandidates` 的座位级只读投影                                                 |
| `publicCandidates`                | 牌堆顶/底等公共不确定位置的只读投影                                                   |
| `suspended`                       | 候选范围过宽时暂停追踪的展示标记                                                      |
| `getPossibleLocations()`          | 只读展开未决候选或确定位置；暂停追踪时为空，不反向写入投影                            |

### 候选主模型

- 外部写入候选推荐只使用 `setLocationCandidates()`、`setSeats()` 和
  `resolveLocationCandidate()`；`bindCandidates()` 仅供内部委托使用，不应列为通用外部写入口。
- `locationCandidates`、`seats`、`publicCandidates` 均不允许
  在外部直接修改。
- `seats` 返回缓存的 `ReadonlySet<SeatID>`；候选写入使缓存失效，owner 或 location 变化会重新投影。
  UI 位置文案由 `helper/cardDescription.ts` 的 `getCardLocationDescription(card, context)` 生成。

装备容器位置通过 Room 直接委托 `movement.hiddenMarks.equipment` 解析；`muniuMarkSeat` 仍属于单局暗置账本。暗置确认与物理占位分工在 `hiddenMarkResolver.ts` 和 `hiddenMarkPlaceholders.ts`；部分确认按剩余明牌重建约束，溢出的来源占位返回来源手牌，不能写成 `outside`。
- `storeLocationCandidates()` 同步维护候选 Key 集合，成员查询与集合相等性比较不重新格式化
  旧候选；冻结候选的 Key 通过弱引用缓存，可变输入不缓存。`getPossibleLocations()` 对确定位置
  复用冻结快照，并按 location、owner、subZone、spellID、popupSpaceID 字段变化刷新。
- `seats.size === 1` 只表示 owner 确定；`A 手牌 / A 标记` 仍可能在子区域层未收敛。
- `setSeats()` 是显式座位筛选入口，不是投影同步入口。候选写入由 `setLocationCandidates()`
  提交，单一玩家位置委托 `resolveLocationCandidate()` 落定；后续 owner/seat 投影不反向调用
  `setSeats()` 或 `clearSeats()`。重复提交相同的确定位置不产生变化事件。
- 候选缩小时必须携带 `previousSeats`，否则收敛器无法恢复被剔除的座位。
- 装备容器候选使用 `type: 'container'` 与 `containerType: 'equipment'`，不直接同步到
  `seats` 或 `owner`，展示座位优先使用标记协议已观测的空间座位；尚无标记协议时才以装备位置兜底。
  装备本体移动不迁移内部牌，木牛流马内部牌及候选投影在后续 `mark:700 -> mark:700` 协议到达时才换座。

### 常用状态迁移

- 本次动作技能由移动事件的 `protocol.SpellID` 或领域请求的 `triggerSpellID` 表达，
  `Card` 不保存手牌获得技能历史；标记空间仍由完整位置和 `spellID` 表达。

- `confirmKnown()`：标记明牌并同步时间戳，不负责移动区域。
- `bindCandidates()` / `bindTo()`：绑定玩家区和候选/确定席位；`bindTo()` 默认确认明牌。
- `resolveLocationCandidate()`：候选只剩一个玩家位置时落定 `location`、`subZone` 与
  `spellID`。
- `moveToPublicZone()`：清空玩家区候选、`seats` 与 `spellID`；移入
  `exile` / `outside` 时重置 `isKnown`。
- `reset()`：恢复初始牌堆状态并清空时间戳与候选。
- `suspend(reason)` 将牌移入 suspended 状态，清除候选、玩家字段、弹窗空间与公共区关系，
  并发送 `card-suspended` 脏事件。`resume()` 恢复追踪资格并发送 `card-resumed`，
  后续揭示或移动入口写入具体位置。RoomIdentity 维护 `suspendedKnownCards`，RoomConstraints 负责约束组。

位置写入统一经私有 `assignLocationState()` 设置位置字段、时间戳与统一日志中的计数器状态事件；候选提交、
owner 同步和变更事件仍由各入口控制顺序。候选协调含玩家候选时将 `location` 设为 `player` 并清理
公共区实体引用，公共候选仍保留在 `locationCandidates` 中；无玩家候选的容器分支仍仅在不含公共候选时清理引用。
公共 `Zone.cards` 中的实体须满足 `card.location === zoneID`，公共候选本身不构成保留实体槽的依据。
`reset()` 清零时间戳，其它迁移同步当前时间。玩家子区判断直接筛选 `locationCandidates` 中的
`type: 'player'`，候选匹配和落定使用 `hasLocationCandidate()` / `resolveLocationCandidate()`。

## Player：座位视图

`Player` 由 `Room` 按座位持有，记录固定视图位序、手牌数事实和供渲染读取的视图分组。

`seatID` 是玩家及牌区记录的稳定标识，`fixedViewId` 仅表示当前展示位置。显隐导致顺位重排时，
手牌记录仍属于原 `seatID`，视图按新顺位重新绑定容器并重绘；例如座位 6 激活成为五号位后，
座位 7 的原有手牌随其显示到六号位，不转交给座位 6。

| 字段                                         | 语义                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `seatID` / `fixedViewId`                     | 物理座位号和牌局显示顺位；显隐变化时按显示座位从 1 连续重排，隐藏座位无显示顺位 |
| `isShown`                                    | 座位当前是否显示；临时隐藏保留玩家和牌区数据，新局默认显示                      |
| `hasObservedHandCount` / `observedHandCount` | 协议或移动事件给出的手牌总数事实                                                |
| `handCountDelta`                             | 降级且无可靠总数时的有符号差量；明确总数到达后清零，不能用作绝对手牌额度 |
| `unknownCardCount`                           | 观测总数扣除确定明牌及候选明牌容量上界后的未知额度，可能已由暗实体覆盖          |
| `knownHandCards`                             | 确定普通手牌明牌，由 `syncPlayerViewGroups()` 同步                               |
| `candidateHandCards`                         | 仍属于手牌候选的已知牌，由视图同步写入                                          |
| `equipCards` / `judgeCards`                  | 装备区与判定区视图数组                                                          |
| `markCards`                                  | `spellID -> Card[]`，按技能隔离多个标记区                                       |
| `generals` / `figure`                        | 角色武将与阵营类型                                                              |

- `knownHandCards`、`candidateHandCards`、`equipCards`、`judgeCards`、`markCards` 是投影
  缓存，不直接由外部 `push`；普通代码应读取 `room.locationIndex` 或调用
  `room.resolveConstraints()` 后再读。
- `cards` 是动态归组读面：`room.cards.filter((card) => card.location === 'player' &&
card.seats.has(seatID))`，包含匿名暗牌，适合一次性归组而不是高频渲染。
- `getCandidateHandSlotCount(player)` 返回受组内
  剩余名额约束的单座位候选容量上界，不是 `Card[]` 长度。同一身份在该座位最多计一次，
  不同座位的可能上界不能相加当作全局确定数量。名额解析与重叠处理统一在
  `constraint/constraintSlots.ts` / `constraint/handSlotUsage.ts`。
  它与 `getMarkCardsBySpell(player, spellID)` 都是 `model/Player.ts` 的独立只读函数；
  不在 Player 原型上保留仅供诊断或测试使用的方法。
- `computeHandSlotAllocation(room)` 同时给出确定明暗占用、候选明牌容量上界、暗实体覆盖和匿名补缺；
  其中 `exactKnownCount` 是确定普通明牌占用的手牌槽位数。
  Player 与收敛器共用该结果。未观测手牌总数、未决名额不足或覆盖无法完整匹配时不执行匿名补位。
- `Player.syncObservedHandCount()` 默认立即刷新未知额度，可通过 `deferRefresh` 延后。
  `Room.syncObservedPlayerHandCount()` 只写入观测事实，由收敛器统一消费分配结果。
  使用 `resolve: false` 批量写入后，调用方需完成一次 `resolveConstraints()` 再读取稳定额度。
- 重连先使旧手牌总数基线失效，再由 `SeatInfos.HandCardCount`（包括 `0`）恢复。缺少快照时，
  摸牌和出牌只更新 `handCountDelta`；不能从累计摸牌数或本地已知实体数推断整手揭示。
  装备和判定快照使用 `CardId` 恢复身份与区域，判定同时保留 `SpellId`；不直接写入玩家投影数组。
- `MsgReconnectGameHand.Count` 同样提供当前手牌总数；`CardIDs` 中正 ID 确认普通手牌，零 ID
  保留匿名额度。该快照恢复总数后清零 `handCountDelta`，后续移动继续更新绝对总数。

## Zone：公共区有序关系

- `Zone` 只保存公共逻辑区的有序关系，`Card.location` 才是当前位置事实。
- 公共区包括 `pile`、`discard`、`process`、`exchange`、`exile`、`outside` 等；`pile.cards`
  内部顺序为牌底到牌顶。
- `add()` 负责从其它公共区移除旧关系、同步 `Card.location` 并按协议位置插入；
  `replaceAll()` 只用于初始化、洗牌等整区重建。
- 公共区不表达玩家手牌、装备、判定或标记区所有权；这些由 `Card.location === 'player'`
  与 `Player` 选择器表达。
- `ExchangeZone` 拥有命名 `ExchangeBatch`；`room.publicZones.getExchangeBatch(key)` 返回批次视图。
  `cards` 只返回仍在物理交换区的成员，`candidateCards` 返回带本批令牌的逻辑候选；后者不占物理槽。
  批次通过 `stage()`、`captureNextMove()`、`transferTo()` 管理引用，移动结束清除离区成员，`clear()` 随整区重建或销毁释放引用。
- 区域 `8` 使用 `location='popup'` 与 `popupSpaceID`，完整位置 key 为 `popup:<spaceID>`，由 `popupSpaces` 持有明牌、暗槽及候选引用；
  玩家标记区仍使用 `player:<seat>:mark:<spellID>`。二者不共享来源槽，也不将技能 ID 当座位。

## 同步链

```mermaid
flowchart LR
  A[Room.moveCards / reveal] --> B[Card 状态与候选写入]
  B --> C[Room.resolveConstraints]
  C --> D[Card.locationCandidates 收敛]
  D --> E[CardLocationIndex / AmbiguousKnownIndex]
  E --> F[Player 视图数组同步]
  F --> G[view / dirtyRenderState]
```

普通移动先更新 `Card` 与 `Zone`，再由 `Room.resolveConstraints()` 稳定候选、对账匿名实体、
同步索引和玩家视图组。低层 `bindCandidates()` 等写入口后若不立即读取稳定投影，也需要显式
调用 `room.resolveConstraints()`。

## 核心不变量

- `locationCandidates` 是完整位置唯一主模型；`seats`、`publicCandidates` 都是只读投影。
- owner 确定不表示子区域确定；`seats.size === 1` 不能替代完整位置约束。
- 匿名暗牌使用稳定负 `id/entityID`；`isKnown` 与真实身份是两件事，正 ID 不自动代表已公开。
- 同一张 `Card` 只能有一个当前位置；同一时间只应出现在一个公共 `Zone` 关系中或玩家区投影中。
- `Player` 的视图数组是收敛尾部投影，不是写入事实；手牌总数事实只来自
  `syncObservedHandCount()` / `applyObservedHandCountDelta()`。
- 候选或位置变化必须进入脏事件（含 `previousSeats`），否则增量索引和收敛轮次会漏更新或
  虚报变化。

## 修改护栏

- 新增玩家子区、装备容器或标记区时，同步补齐候选注册表、位置候选投影、索引投影、视图组
  同步和回归测试。
- 不要直接向 `room.cards`、`player.knownHandCards`、`player.candidateHandCards` 或
  `locationIndex` 桶数组 `push`。
- 不要用 `Zone.add()` 代替协议移动；普通移动必须走 `Room.moveCards()` 或
  `TrackerController.syncTrackerMove()`，否则会漏掉身份账本、手牌总数和收敛。
- 匿名槽物化优先使用 `Room.materialize()`，不要为已存在匿名来源槽的身份再次
  `createExternalCards([cardID])`。
- 候选写入口必须保持幂等 `changed` 语义；重复写入相同候选不能驱动下一轮收敛。

## 验证与进一步阅读

- [`tracker_api.md`](tracker_api.md)：读取手牌、揭示、移动、匿名补位 API。
- [`room.md`](room.md)：Room 状态所有权、生命周期、写入管线与行为模块边界。
- [`card_tracker_convergence.md`](card_tracker_convergence.md)：收敛终止、数量约束与索引。
- [`card_tracker_anonymous_pile.md`](card_tracker_anonymous_pile.md)：匿名槽、物化、suspended。
- [`lifecycle.md`](lifecycle.md)：Room/View 挂载与对局运行周期。

模型相关修改按 [`testing.md`](testing.md) 选择 `pnpm test:tracker`、类型检查、lint 与 build；
仅修改本文档无需构建。

模型宿主通过 `room/cardHost.ts` 与 `room/constraintContext.ts` 定义；Card 不依赖完整 Room 类型，展示描述由视图显式传入 Room。Zone 的有序关系私有，cards 返回只读数组，修改仅通过区域方法完成。
