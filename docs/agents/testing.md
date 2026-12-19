# 测试与验证策略

> 当你需要为改动选择验证命令、补充回归测试、理解现有测试布局，或做手工验收时，请阅读本文档。
>
> 记牌器领域风险与特殊边界见 [`card_tracker.md`](card_tracker.md)；开发 API 速查见
> [`tracker_api.md`](tracker_api.md)；命令执行细节见 [`commands.md`](commands.md)。协议回放只在任务明确涉及
> 回放时阅读 [`replay.md`](replay.md)。

---

## 当前测试版图

- 测试运行器：Vitest（`vitest.config.js`）
- 环境：`node`
- 默认包含范围：`tests/**/*.test.{js,ts}`，但排除 `tests/replay/**`
- 覆盖率配置：默认关注 `src/tracker/**/*.{js,ts}`，排除 `src/tracker/view/**`
- 现状：
  - 已有较完整的记牌器单元/回归：`tests/tracker/`
  - 协议回放诊断独立放在：`tests/replay/tracker/`（按需，详见 [`replay.md`](replay.md)）
  - 牌堆身份纯模型契约独立放在：`tests/contracts/pile-identity/`
  - 已有少量运行时与外围工具测试：`tests/runtime/`、`tests/utils/peixiuRouteFeature.test.js`
  - **没有**通用 `pnpm test` 脚本；`pnpm test:tracker` 同时运行 tracker 回归与牌堆身份契约
  - **没有**浏览器 E2E / 用户脚本注入自动化

### 主要目录

| 路径                     | 覆盖重点                                              |
| ------------------------ | ----------------------------------------------------- |
| `tests/tracker/`         | 分类入口见 `tests/tracker/README.md`；测试文件均放入下列主题目录 |
| `tests/tracker/convergence/` | 通用候选传播、位置与手牌槽位约束、收敛终止及增量一致性 |
| `tests/tracker/skills/` | 具体技能、装备技能、技能插件生命周期与补牌规则 |
| `tests/tracker/messages/` | 游戏消息解析、路由、移动输入契约、局流与重连 |
| `tests/tracker/identity/` | 匿名身份、身份守恒、牌堆账本及事务、弃牌获得与回堆身份 |
| `tests/tracker/movement/` | Room 移动路线、来源查询、已知牌确认、公共端点与交换批次 |
| `tests/tracker/projection/` | 位置索引、玩家快照、计数器与增量投影 |
| `tests/tracker/runtime/` | 导入边界、状态重置、日志、开发断言与遍历护栏 |
| `tests/tracker/view/` | 既有视图脏渲染、手牌镜像、牌堆展示顺序与座位标签测试 |
| `tests/tracker/helpers/` | 测试夹具与 noop runtime/view                          |
| `tests/replay/tracker/`  | 按需加载的协议 JSONL 重建、诊断与真实录制回放入口（见 `replay.md`） |
| `tests/contracts/pile-identity/` | 牌堆身份纯模型、真实牌序 oracle 与长期语义契约 |
| `tests/runtime/`         | 宿主运行时适配与既有裴秀手牌镜像验证；不新增 UI 用例   |
| `tests/utils/`           | 非 tracker 工具逻辑，如裴秀路线                       |

### 现有 tracker 回归主题

以下测试路径相对 `tests/tracker/`；按主要测试目标归档，完整规则见
[`tests/tracker/README.md`](../../tests/tracker/README.md)。

- 收敛与槽位：`convergence/convergenceTermination.test.ts`、`convergence/constraintLocationSlots.test.ts`、`convergence/handCountObservation.test.ts`
- 候选传播：`convergence/locationCandidates.test.ts`、`convergence/publicCandidates.test.ts`、`convergence/popupCandidates.test.ts`
- 暗标记与随机转移：`convergence/hiddenMarkCandidates.test.ts`（含 `reconcileMarkSpace`）、`convergence/markToHandAmbiguous.test.ts`、`convergence/randomTransferLifecycle.test.ts`
- 收敛增量一致性：`convergence/resolveConstraintsIncrementalIndex.test.ts`、`convergence/ambiguousKnownIndexIncremental.test.ts`（含公共区模糊明牌投影）
- 技能插件：`skills/skillLifecycle.test.ts`、`skills/skillCardPatches.test.ts`、`skills/roomMoveEvents.test.ts`、`skills/spellEffects.test.ts`
- 具体技能：如 `skills/chengLie.test.ts`、`skills/guanXuExchange.test.ts`、`skills/jieLiExchange.test.ts`、`skills/tianHouExchange.test.ts`、`skills/roleData3709.test.ts`（诡伏）；通用整手交换插件见 `skills/handExchange.test.ts`
- 木牛流马：`skills/muniuCandidates.test.ts`（候选与收敛）、`skills/muniuMarkTransfer.test.ts`（原始协议链路）、`skills/equipmentMarks.test.ts`（容器只读规则）
- 消息入口与路由：`messages/trackerController.test.ts`、`messages/moveEventNormalizer.test.ts`（含只读输入契约与技能 ID 归一化）、`messages/pubGsCMoveCard.test.ts`、`messages/pubGsCUseCard.test.ts`、`messages/popupProtocol.test.ts`
- 局流与初始化：`messages/startGame.test.ts`、`messages/gameFlowState.test.ts`、`messages/gamePhase.test.ts`、`messages/gameTurn.test.ts`、`messages/gameRecordInit.test.ts`、`messages/gameRecordInitRoutes.test.ts`
- 重连与协议数量：`messages/reconnectSnapshot.test.ts`、`messages/degradedTracking.test.ts`、`messages/shuffleProtocolCount.test.ts`
- 跨技能消息分发：`messages/roleOptTargetNtf.test.ts`、`messages/roleSpellOptRep.test.ts`
- 移动与区域：`movement/moveCardRoutes.test.ts`、`movement/knownDiscardConfirm.test.ts`、`movement/knownMoveStages.test.ts`、`movement/roomMovementSourceQueries.test.ts`、`movement/publicEndpointCards.test.ts`、`movement/exchangeBatches.test.ts`（含交换批次身份预检）、`movement/moveEventUtils.test.ts`
- 模型与投影：`projection/cardLocationIndexIncremental.test.ts`（含 `CardLocationIndex` 基础投影）、`projection/playerSnapshot.test.ts`、`projection/cardCounter.test.ts`
- 运行时与诊断：`runtime/roomStateReset.test.ts`（含外围局流计数与生命周期）、`runtime/moveEventLogging.test.ts`、`runtime/shadowIndexAssertions.test.ts`
- 导入边界：`runtime/room.import.test.ts`、`runtime/state-user.import.test.ts`
- 架构守卫：`runtime/architectureBoundary.test.ts` 使用静态 AST 检查 tracker 运行时/全量类型依赖无环、层间依赖方向与 `Game`/tracker 入口边界；不使用 DOM。
- 牌堆身份模型：`tests/contracts/pile-identity/pileGenerationPool.test.ts`（仓库相对路径）、`identity/pileIdentityLedger.test.ts`、`identity/pileIdentityLedgerIntegration.test.ts`
- 身份守恒与移动：`identity/identityConservation.test.ts`（含匿名占位与守恒观测）、`identity/roomIdentityTransactions.test.ts`、`identity/discardGain.test.ts`、`identity/pileReturnPosition.test.ts`
- 视图与展示：`view/viewDirtyRender.test.ts`、`view/pileDisplayOrder.test.ts`、`view/playerHandMirror.test.ts`（含座位标签格式化）
- 性能护栏：`runtime/traversalBaseline.test.ts`

木牛专属的候选与收敛场景集中在 `skills/muniuCandidates.test.ts`。洗牌及洗牌后揭示仍由
`identity/pileIdentityLedgerIntegration.test.ts`、`view/pileDisplayOrder.test.ts` 覆盖；通用标记占位守恒、普通出牌的来源隔离和
Controller 入口分别保留在 `convergence/hiddenMarkCandidates.test.ts`、`movement/knownDiscardConfirm.test.ts`、
`messages/trackerController.test.ts`。重复的手牌准备与暗置操作复用 `tests/tracker/helpers/hiddenMarks.ts`，
协议关键字段和业务断言保留在各自用例中。

---

## 常用命令

```sh
pnpm test:tracker
pnpm typecheck:tracker
pnpm typecheck
pnpm lint
pnpm build
pnpm build:prod
```

补充：协议回放文档、测试目录和命令采用渐进式披露。只有用户明确要求或任务确实涉及回放时，才阅读
[`replay.md`](replay.md) 与 [`tests/replay/README.md`](../../tests/replay/README.md)，并运行
`pnpm test:replay`、`pnpm typecheck:replay` 或 `pnpm replay:tracker`。

- 跑全部默认 Vitest 匹配文件（含 `tests/utils`，不含 `tests/replay`）：

```sh
pnpm exec vitest run
```

- 按分类运行：

```sh
pnpm exec vitest run tests/tracker/convergence
pnpm exec vitest run tests/tracker/skills
pnpm exec vitest run tests/tracker/messages
pnpm exec vitest run tests/tracker/identity
pnpm exec vitest run tests/tracker/movement
pnpm exec vitest run tests/tracker/projection
pnpm exec vitest run tests/tracker/runtime
pnpm exec vitest run tests/tracker/view
```

- 单文件 / 关键字：

```sh
pnpm exec vitest run tests/tracker/convergence/locationCandidates.test.ts
pnpm exec vitest run -t "shuffle"
```

- 更新遍历基线快照（仅在解释清楚数字变化后）：

```sh
pnpm exec vitest run tests/tracker/runtime/traversalBaseline.test.ts -u
```

- 覆盖率（可选，关注 tracker 核心）：

```sh
pnpm exec vitest run --coverage
```

### 类型检查范围

- `pnpm typecheck:tracker`：生产 TypeScript 的严格检查，启用 `strict` 与 `noImplicitOverride`；外围 JS 只提供类型推导，不检查 JS 自身。
- `pnpm typecheck`：保留根配置非严格检查，覆盖现有测试与全仓入口；测试夹具的严格迁移另行安排。
- 两项类型检查都在 CI 中运行；测试移出严格配置不影响 `pnpm test:tracker` 的执行范围。

### 协议回放（按需）

协议回放只在 Node/Vitest 中运行，且与普通 tracker 回归隔离。目录地图、JSONL 格式、环境变量、诊断流程
和回放专用验证命令统一收录在 [`replay.md`](replay.md)；测试目录就地入口是
[`tests/replay/README.md`](../../tests/replay/README.md)。普通任务到此为止，不继续读取回放 helper。

---

## 何时跑什么

| 改动范围                                                   | 最低验证                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------- |
| 仅文档 / 注释                                              | 无需构建与测试                                                  |
| 普通 `src/` 代码（非 tracker 高风险）                      | `pnpm lint` + `pnpm build`                                      |
| `src/tracker/`、`tests/tracker/` 或 `tests/contracts/pile-identity/` | `pnpm lint` + `pnpm build` + `pnpm test:tracker`        |
| `tests/replay/tracker/` 或协议回放驱动（仅在任务明确涉及时） | 先读 [`replay.md`](replay.md)，再运行 `pnpm test:replay` + `pnpm typecheck:replay` |
| TS 类型契约、`tsconfig*`、ESLint TS 覆盖、tracker 类型迁移 | `pnpm typecheck:tracker`；需要确认全仓入口时再 `pnpm typecheck` |
| `tests/utils/` 或非 tracker 测试                           | `pnpm exec vitest run`（或对应文件）+ 适用 lint/build           |
| 发布配置、打包参数、用户脚本元信息、核心协议高风险路径     | 额外 `pnpm build:prod`                                          |
| 修改 `html/iframe.html` / 远端配置加载                     | 本地 dev 注入验收 + 确认远端部署流程                            |
| Serena 记忆                                                | `serena memories check`                                         |

CI（`.github/workflows/ci.yml`）在 `dev` / `main` 的 PR 与 push 上会跑：`lint`、默认 `typecheck`、
`typecheck:tracker`、`test:tracker`、`build`；`main` 的 push 额外 `build:prod`。默认 TypeScript/Vitest 范围不加载
`tests/replay/`，回放改动需显式补跑 [`replay.md`](replay.md) 中的专用命令。

---

## UI 验证规则

- **禁止编写 UI 自动化测试**：不得新增 UI 测试文件，也不得在现有测试中新增或扩展 UI 用例。范围包括 DOM/视图渲染、布局、样式、拖拽、点击、快捷键等界面交互，不因使用 mock/stub 或放在其他测试目录而例外。
- UI 改动通过适用的 lint、构建与手工验收验证；修复 UI 缺陷同样不补 UI 自动化测试。

## 什么时候必须补测试

以下非 UI 逻辑优先补自动化测试，而不是只写“本地看过”：

1. **记牌器状态机**
   - `Room.moveCards()` 新路线或边界组合
   - 候选模型：`locationCandidates` / 公共候选 / 座位投影
   - `resolveConstraints()` 收敛、触碰座位、终止条件
   - 洗牌、暗占位、暂停追踪、暗置标记账本
   - 随机手牌转移、跨座位候选
2. **协议归一化**
   - `MoveEventNormalizer`、zone 映射、特殊 `FromID` / `MoveType`
   - handler 预处理改变 tracker 输入语义时
3. **增量索引 / 性能路径**
   - `CardLocationIndex`、`AmbiguousKnownIndex`、player 快照
   - 任何新增全牌池扫描：必须 `recordTraversal(...)` 插桩，并更新 `traversalBaseline` 场景
4. **纯业务逻辑**
   - 计数器、牌序计算、裴秀路线求解
5. **回归过的 bug**
   - 每个已修复的协议/收敛缺陷，尽量留最小复现测试

以下场景通过手工验收验证：

- 真实浏览器注入、Tampermonkey 权限/匹配
- iframe HTML 布局、拖拽、快捷键手感
- 远端 `Config_w.sgs` / HTML 资源加载
- 录像 UI 与宿主页面耦合行为

### 匿名槽回放决策记录（按需）

匿名槽阶段 0/1 的 G0、G1 回放采集与 NO-GO / 收缩结论属于回放历史，不是普通 tracker 测试的前置知识。
需要查看历史证据时阅读 [`replay.md`](replay.md) 中的决策摘要及其本地归档链接；通用性能变更仍必须使用
`recordTraversal(...)` 和 `tests/tracker/runtime/traversalBaseline.test.ts` 维护自动化遍历护栏。

### 牌堆身份纯模型

`tests/contracts/pile-identity/pileGenerationPool.test.ts` +
`tests/contracts/pile-identity/pileGenerationPoolModel.ts`
并排维护三个不接生产状态的独立模型：历史正 ID 暗槽基线、全局世代滚动、批次候选集合 +
`remainingPileCount`，并由仅用于夹具的真实隐藏牌序 oracle 裁决模型陈述。

这些纯模型是生产 `PileIdentityLedger` 的长期可证伪回归基线，不属于 Phase 6 已删除的运行时
observer、双写状态或统计 schema。新增牌堆事件语义时应同步扩展模型与固定 seed 生成器，
不能因为其名称带有“阶段/Phase”就按迁移残留删除。

建模范围：计划 §5.3.2 枚举的 B8–B11（潜伏、伊籍机捷、骋烈/天辩/宴戏、特殊装备牌）
由各自的特殊路径实现，不在本纯模型内，因此没有对应事件类型，批次消费也只有牌顶方向。

必须保持的结论：

- 活动卡池大小与物理牌堆槽数不等是合法状态；不得把两者等量当作身份守恒条件。
- active pool 表示“仍保留牌堆来源可能性”，不是“确定仍在牌堆”。全局世代模型未显示的
  active 身份若后来被 oracle 证明已离开牌堆，应记为 `omittedOutsidePileIDs`，不是模型
  `falseNegativeIDs`。
- `runCohortPoolModel()` 不分配 CardID ↔ 匿名槽，只维护每个批次的候选身份集合与在牌堆
  数量。暗摸减少批次基数；按来源揭示收紧集合/基数；洗回身份在牌底侧建立新批次。
- 批次模型不一定降低扁平候选按钮数量。两周期夹具最终宽度为 10，但保留 `{6,7}/0`、
  `{1..5}/0`、`{8,9,10}/1` 三个精确关系，且没有具体身份牌堆断言错误。
- `projectCohorts()` 把批次投影成 `all-in-pile` / `none-in-pile` / `partial` 三类可读
  陈述。其中 `none-in-pile` 是扁平投影无法表达的一类，也是批次模型的主要信息收益；
  前两类都是对用户的确定陈述，必须用 `evaluateCohortProjection()` 逐组过 oracle。
- `k=0` 只是不满足普通自动补牌的超量摸牌前置条件；显式回收或未知原因的 `2 -> 9` 仍是
  独立事件，不能笼统称为协议非法。
- oracle 必须验证初始牌序身份全集、洗回排列、自动补牌触发条件和物理槽上限；基线模型
  不得用空 `pop()` 静默生成匿名槽。

### 牌堆身份迁移回归

Phase 6 已删除 belief epoch、三模型只读 observer、控制台报告入口和对应测试 helper。生产
只保留 `PileIdentityLedger` 单一身份权威；当前匿名牌堆、cohort、物化与 suspended 运行时契约见
[`card_tracker_anonymous_pile.md`](card_tracker_anonymous_pile.md)。真实样本与 observer 指标仅作为
历史决策证据，见本地归档
[`plans/pile-identity-cohort-plan.md`](../../plans/pile-identity-cohort-plan.md)。

当前必须保持的自动化契约：

- `identity/pileIdentityLedger.test.ts` 覆盖 cohort 基数、批次消费、已知/匿名回堆、初洗与一致性。
- `identity/pileIdentityLedgerIntegration.test.ts` 覆盖 Controller 入口事务、常规摸牌、匿名获得、连续洗牌、
  suspended 身份恢复，以及两种开局初洗协议。
- `identity/roomIdentityTransactions.test.ts` 覆盖 Room 直调事务、预检取消与 Controller 单次提交，以及公共范围
  身份的重复揭示、后续物化、匿名手牌容量与索引重建；范围揭示不得增加 `Room.cards`。
- 开局 `2 -> 9` 在有效回收张数为 `0`，或等于整副卡池身份数时，都不得滚动 generation 或
  创建 suspended；有效回收张数由协议最终牌堆张数减去原剩余牌堆张数确定。
- `messages/shuffleProtocolCount.test.ts` 覆盖暗取后的洗牌数量校正：物理槽按协议张数补足或退出，
  回堆候选身份独立保留；同时验证已亮牌身份排除、零张、旧明牌位置失效及连续洗牌。
- 真实的部分弃牌洗回必须暂停旧 cohort 尚未出现身份；suspended 只承担展示，原暗实体继续
  承担玩家/mark 等物理槽位。
- `MoveType=1` 常规摸牌按端点顺序移动。`convergence/pileSelection.test.ts` 覆盖济宇两种来源、单批次内的双向收敛、权变的观看范围、普通底检索结束旧推断及组外具名获得保留原手牌名额。
- 弃牌堆 `MoveType=18` 及移入玩家区的 `MoveType=8/15` 对未知获得创建负 ID 暗牌占位，
  不按弃牌顺序猜测身份；思泣等 `MoveType=15` 回牌堆仍保持原有来源规则。回归须覆盖
  空/零 ID、部分已知 ID、技能来源推断不足与后续揭示，规则不绑定单个技能或来源位置。
- 牌堆暗取规则只适用于明确的牌堆来源。除弃牌堆未知获得外，`discard`、`process`、
  `exchange` 等非牌堆公共区在无 CardIDs 时仍须按端点移除实际实体，包括已知牌。
- Room/ledger 事务完成后，每个 cohort 身份由未定位池、暂停载体或牌序约束使用的范围载体唯一承载。
- 直接调用 Room 的洗牌测试也执行最终身份校验；直接准备实体的夹具必须提交对应明牌/移动账本事实，
  历史正 ID 暗实体对照不能豁免已公开身份的账本更新。

纯模型的历史推演与 oracle 边界仍归档于
本地 [`plans/pile-generation-identity-pool-plan.md`](../../plans/pile-generation-identity-pool-plan.md)。

---

## 编写测试的约定

- 新测试放在与主题接近的现有文件；tracker 新主题按上方分类目录放置，不在根目录新增测试文件。
  `view/` 仅归档既有测试，仍遵守 UI 自动化测试禁令。
- 优先复用 `tests/tracker/helpers/`，避免每个用例重复搭 Room / Controller
- **不新增或扩展 Room 就绪状态相关回归测试**：实际协议处理链路保证 Room 已就绪，不会遇到 Room 未就绪。不要专门构造 Room 缺失、尚未就绪或 `getReadyTrackerRoom()` 返回空值的场景；测试应聚焦已就绪 Room 下的真实协议与领域行为。
- **不写历史否定断言与死字段测试**：不为已删除的历史属性、旧字段名或已迁走的旧文件路径保留/新增否定断言（如 `not.toHaveProperty('legacyField')`、`existsSync(oldPath) === false`），也不为生产未读写的死字段或不存在的桩方法编写断言；结构约束交给 TypeScript 类型检查。
- **不强造不可达状态与过度防御分支**：不通过直接篡改内部私有状态或 mock 内部原语失败去构造真实协议链路无法到达的分支；已被入口规则拦截（如 `shouldIgnoreTrackerMove` 过滤的 `MoveType === 0`）或上游恒不传入的输入，不在下游重复补防御测试。
- **测试数据须符合真实协议与类型契约**：构造协议消息时保持 `FromZone`/`FromID`、`ToZone`/`ToID`、`MoveType`、`CardCount`/`CardIDs` 与真实口径一致（例如洗牌 `2 -> 9` 使用 `MoveType: 255`，公共区默认使用 `255` 而不误继承座位号，空移动配空 `CardIDs`）；不使用 `as any` 构造残缺假 `Room` 替身，优先复用真实 `Room` 与 `tests/tracker/helpers/`。
- 测试名写清场景与期望，例如“洗牌 cardCount 大于本地枚举时保持匿名占位账本”
- 断言关注**可观察状态**：owner、locationCandidates、手牌额度、公共区顺序、脏集合、遍历计数；少断言实现细节私有字段，新测试统一通过正式插件/公开入口驱动而非旧兼容入口
- 不要依赖真实 DOM / Laya；非 UI 业务测试需要隔离视图依赖时使用 helper 中的 noop 或最小 stub，不编写 UI 行为断言
- 保持与源码一致的风格：2 空格、LF、单引号、无分号（Prettier）
- Style Guide 同样适用于测试：优先 `const`、early return、避免别名导入
- 不为了过测试削弱生产断言；必要时拆“可注入依赖”而不是删护栏

### 遍历基线特别规则

- `tests/tracker/runtime/traversalBaseline.test.ts` 是性能回归护栏，不是普通业务断言
- 结构性优化导致数字下降：可更新快照，并在 PR 说明收益场景
- 无关改动导致数字上升：先解释原因；不能无说明地 `-u`
- 新增必要全量扫描：先问能否改增量；若必须全量，插桩 + 基线场景同步落地
- `recordTraversal(...)` 的调用点必须放在 `import.meta.env.DEV` 分支内，连同统计参数一起从
  发布产物裁剪；Vitest 保留 DEV 插桩，不能通过关闭测试统计来降低基线数字。
- `createTestRoom()` 默认对齐生产 `Room.initDeck()` 的匿名牌堆；暗牌单元夹具可用
  `takeAnonymousCard()` 取出未分配身份的物理槽，不把 CardID 当作暗牌索引。
  `materializeDeckIdentities: true` 仅用于显式构造历史正 ID 暗槽异常或性能对照。
  `getCard()` 会物化并公开身份，不能用它准备普通暗牌。旧 cohort 的未物化身份应直接按最终 suspended 状态注册，
  不进入只用于清理既有投影的通用脏事件流；已物化暗实体仍须匿名化并保留线性对照快照。
  更新洗牌基线时同时断言 suspended 数量，避免通过少建展示实体获得虚假的遍历下降。

领域风险细则仍以 [`card_tracker.md`](card_tracker.md) 的「风险与验证清单」为准。

---

## 建议的测试分层

```text
L0 静态检查     lint / typecheck
L1 单元回归     tests/tracker + tests/contracts + tests/utils
L2 构建产物     pnpm build / build:prod
L3 手工注入验收 浏览器 / 微端真实页面
```

当前仓库自动化主要覆盖 L0–L2 中的 tracker 与构建；L3 仍靠开发者手工。

---

## 手工验收清单

改到对应能力时，至少覆盖相关项。不必每次全做，但 PR 应写明做了哪些。

### 脚本注入与壳

- [ ] 匹配站点可注入；排除站点不注入
- [ ] 刷新后无重复面板 / 无残留 DOM
- [ ] 主窗口可显示、隐藏、拖拽；显隐快捷键有效
- [ ] 窗口缩放后座位覆盖与面板位置仍可用

### 记牌器核心

- [ ] 开局/录像开局后座位与主视角正确
- [ ] 摸牌、弃牌、置入装备/判定区后计数与展示正确
- [ ] 暗牌移动后候选合理，不出现错误 owner 实锤
- [ ] 洗牌后牌堆张数、顶底候选、暗标记账本不漂
- [ ] 开局弃牌堆为空或等于整副卡池时，初洗不显示 suspended 身份
- [ ] 后续部分弃牌真实洗回时，旧世代尚未出现身份进入现有公共候选展示；再次出现可恢复
- [ ] 玩家来源明牌残留公共区时占位回补正确
- [ ] 手牌暗置标记区的多选一/多选多场景保守可收敛
- [ ] 对局结束或离桌后状态清理，不开下一局串数据
- [ ] 高频出牌时面板无明显闪烁或节点丢失
- [ ] 显式 `markViewDirty()` 后统计、公共区和已打开的查询面板均刷新
- [ ] 弃牌回牌堆后公共区立即移除旧节点；暂停身份恢复后旧候选立即消失
- [ ] 查询保持打开时，木牛流马迁座后的候选牌悬停标题显示当前承载座位

### 外围能力

- [ ] 斗地主：先手/身份相关展示与记牌不互相覆盖错误
- [ ] 山河图：提示与城市/商店信息可显示
- [ ] 裴秀：地图窗口、路线与花色统计与协议输入一致
- [ ] 聊天过滤：重复/跑马灯等过滤开关行为符合设置
- [ ] 本地设置项修改后可持久化，并触发预期刷新

### 发布相关

- [ ] `pnpm build:prod` 产出 `daxiaochao.user.js` / `daxiaochao.meta.js`
- [ ] 用户脚本 version、match、updateURL/downloadURL 符合预期（生产模式）

---

## PR 中如何写验证

沿用：

```md
## 验证

- 命令：`pnpm test:tracker`、`pnpm lint`、`pnpm build`
- 手工：开局摸牌、洗牌后顶底候选、主视角切换
- 未跑：`build:prod`（未改打包配置）
```

要求：

- 写实际跑过的命令，不写“应通过”
- 跳过项说明原因
- 修复类附复现路径与回归测试文件名
- 若更新了 `traversalBaseline` 快照，写清前后差异与原因

---

## 已知缺口（文档同步点）

以下是当前策略上的诚实缺口，后续补齐时应同步改本文件：

- 无通用 `pnpm test`；`test:tracker` 不包含 `tests/utils`
- 浏览器注入 / 用户脚本 E2E 未建立
- `Room.moveCards()` 组合路线与技能精细推断仍有覆盖空洞
- UI 视图层默认不在 coverage include 的核心关注内
- 外围功能（聊天、山河图、设置）自动化很少，主要靠手工

---

## 相关文档

- [`code_conventions.md`](code_conventions.md)：何时 lint/build/typecheck
- [`pr_conventions.md`](pr_conventions.md)：PR 描述中的验证写法
- [`card_tracker.md`](card_tracker.md)：记牌器风险清单与领域回归重点
- [`tracker_api.md`](tracker_api.md)：手牌读取、明牌/牌堆揭示、移动与实体补建速查
- [`replay.md`](replay.md)：协议回放专用文档（按需）
- [`lifecycle.md`](lifecycle.md)：开局、移动、结束等运行时路径
- [`environment.md`](environment.md)：脚本与环境入口
- [`commands.md`](commands.md)：终端执行约定
