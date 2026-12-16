# 对局临时状态：`GameState.stateStore`

> 当新增技能临时状态、选择状态 key、排查跨协议状态串局，或需要理解 Game 与 Room 的状态关系时，
> 优先阅读本文。Room 的完整领域状态所有权见 [`room.md`](room.md)，技能协议细节见
> [`card_tracker_skills.md`](card_tracker_skills.md)。

## 结论

- `Game` 是供 handler、UI 和 tracker 跨模块通信的稳定单例门面，但它内部的数据只属于当前一局。
- `GameState` 使用唯一的私有 `stateStore` 保存所有对局临时状态，不再由 Room 维护独立 Map。
- `spell` 与 `tracker` 只是同一 Map 内的 key 命名空间，用于避免 handler 状态和记牌器推断状态碰撞，
  不代表不同生命周期。
- 新 Room 绑定、当前 Room 销毁、`GameState.beginPlayback()`、`init()`、`reset()` 和 `end()` 都会清空统一仓库，
  所有状态都不会带入下一局或新的 Room。
- `GameState.updateRecordInfo()` 只更新对局 ID 与模式，不清空统一仓库。座位开局经 Controller
  调用 `beginPlayback()`，即使重新播放同一 `gameId` 也清空本轮状态；初始化信息重复到达不影响它。
  对局 ID 和模式名称独立于 Room 绑定状态，随对局信息切换、显式重置或结束清理。
- Room 的 `readSkillState()` 等方法继承自 `src/tracker/room/RoomBase.ts`，只是 `tracker` 命名空间的
  领域薄入口；状态仍由 GameState 唯一保存。tracker 代码不应直接导入全局 `Game`，
  以保留测试隔离和依赖注入能力。

## 状态模型

```text
Game（稳定单例门面）
└── GameState（当前一局）
    ├── Room（当前记牌器领域对象）
    ├── 回合、模式与座位状态
    └── stateStore（唯一临时状态 Map）
        ├── spell:*   handler / UI / 计数器
        └── tracker:* Card / 候选 / 约束 / 技能推断
```

`stateStore` 是私有写面，GameState 负责状态生命周期。`stateStoreView` 是供查询和诊断纯函数
使用的 `ReadonlyMap` 视图；业务代码仍通过状态 API 读写，Room 只负责记牌器领域行为和
`tracker` 状态访问语义。

## API

### GameState 通用入口

```ts
import { hasGameState } from '@/tracker/Game'

const state = game.readState<MyState>('spell', spellID)
const writableState = game.ensureState('spell', spellID, () => ({ count: 0 }))

game.setState('spell', spellID, { count: 1 })
game.deleteState('spell', spellID)
hasGameState(game, 'spell', spellID)
```

通用入口接受 `spell` 或 `tracker` scope。只读路径使用 `readState()`；只有确定开始新批次时才使用
`ensureState()` 或 `setState()`。`hasGameState()` 是独立查询函数，区分缺失记录与值为
`undefined` 的记录，不创建状态。

### handler / UI 兼容入口

```ts
import { getSpellStateSnapshot } from '@/tracker/Game'

const state = game.getSpellState<MyState>(spellID)
const writableState = game.ensureSpellState(spellID, () => ({ count: 0 }))
const spellSnapshot = getSpellStateSnapshot(game)

game.setSpellState(spellID, { count: 1 })
game.deleteSpellState(spellID)
```

兼容方法统一委托到 `spell` scope，用于保持既有 handler 可读性。诊断快照由独立的
`getSpellStateSnapshot(game)` 返回，嵌套可变值均为副本；未被生产入口引用时可从构建产物移除。
禁止恢复 `game.spellSpace[key]` 形式的无类型直接访问。

### tracker / Room 入口

```ts
import { hasSkillState } from '@/tracker/room/RoomBase'

const state = room.readSkillState<MyState>('example')
const writableState = room.ensureSkillState('example', () => ({ cards: [] }))

room.setSkillState('example', { cards: [] })
room.deleteSkillState('example')
hasSkillState(room, 'example')
```

这些入口统一委托到当前 GameState 的 `tracker` scope。存在性查询使用独立的
`hasSkillState(room, key)`，不挂在 Room 原型上。Room 不再提供 `skillState`、`getSkillState()`
或 `clearSkillState()` 兼容入口；读取、创建、判断和删除必须使用语义明确的入口。

## 生命周期

| 事件                           | 统一状态仓库行为                               |
| ------------------------------ | ---------------------------------------------- |
| 创建 `GameState`               | 初始化空仓库                                   |
| `GameState.init()` / `reset()` | 清空当前全部 `spell` / `tracker` 状态          |
| `GameState.beginPlayback()`    | 每次座位开局清空全部状态，包括同一录像重新播放 |
| `GameState.updateRecordInfo()` | 只更新对局信息，不清空状态仓库                 |
| 绑定新的 Room                  | Room 实例发生变化时清空全部状态                |
| 销毁当前绑定 Room              | `bindRoom(null)` 清空全部状态并解绑 Room       |
| 销毁已经被替换的旧 Room        | 不影响当前 Room 的新状态                       |
| `GameState.end()`              | 立即清空全部状态，随后完成对局结束标记         |

断线、重进或协议重放如果需要创建新 Room，旧 `Card`、候选和约束引用已经失效，因此不会保留旧
tracker 状态；所需事实应由后续协议重新建立。

## Key 规则

- 内部存储 key 形式为 `spell:<key>` 或 `tracker:<key>`，调用方通过 scope API 访问，不手写完整前缀。
- 状态属于明确 SpellID 时可使用数字 key，例如迁附 `3750`、诫厉 `3483`、问卦 `780`。
- 多个 SpellID 共享状态或属于通用协议模式时使用可读字符串，例如 `duoQi`、
  `guanXuExchange`、`handExchangeBatches`。
- 字符串数字会规整为数字语义；不要把 `3483` 和 `'3483'` 当成两个 key。
- 同一个原始 key 可以分别存在于 `spell` 与 `tracker` scope，互不覆盖。
- 字符串 key 应描述账本职责，不使用临时函数名。

## `tracker` scope 当前使用清单

以下只统计当前主动运行代码。

| Key                    | 技能 / 协议                                                          | 保存内容与用途                                                                                   | 实现与清理                                                                                                     |
| ---------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `hiddenMarkCandidates` | 区域 `4` 的通用暗置标记推断，含 `414` 存储与木牛流马容器 `700` | 明牌候选、匿名占位、来源/目标座位、数量范围、约束组与 `muniuMarkSeat` | `hiddenMarkStore.ts` 保存唯一账本，`hiddenMarkResolver.ts` 确认并重建剩余额度，`hiddenMarkPlaceholders.ts` 维护占位，`equipmentMarks.ts` 更新空间座位；统一生命周期清空 |
| `popupSpaces`          | 区域 `8` 的临时弹窗空间                                              | `spaceID -> Card[]` 明牌、暗槽与未决弹窗候选引用                                                 | `src/tracker/room/movement/popupSpaces.ts`；移动和收敛清理旧引用，空空间释放，统一生命周期兜底清空             |
| `chengLieDiscardQueue` | 马承【骋烈】                                                         | 待近似弃置的牌顶展示 ID；暗标记不绑定身份，每条标记弃置按张数消费队列，显式 ID 优先              | `src/tracker/skill/ChengLie.ts`；队列耗尽后删除                                                                |
| `duoQi`                | 【狂魔】`3730` 与【夺炁】`3731` 共享                                 | 初始手牌归属、`Card` 实体归属、未决 CardID、发动记录及随机获得候选组                             | `src/tracker/skill/DuoQi.ts`；初始化替换旧状态，统一生命周期兜底清空                                           |
| `guanXuExchange`       | 黄承彦【观虚】`987/988`                                              | 牌堆侧/手牌侧命名批次 key、预期张数与牌顶范围候选                                                | `src/tracker/skill/GuanXu.ts`；各 SpellID 桶结算后删除，全部为空时删除总账本                                   |
| `handExchangeBatches`  | 通用整手牌交换模式；完整实战样例为 `SpellID=121`，实现不绑定单一技能 | 按 SpellID 和原持有座位保存批次 key 栈、候选批次令牌与恢复元数据                                 | `src/tracker/skill/HandExchange.ts`；单个 SpellID 结算后删分账，全部为空时删除总账本                           |
| `3483`                 | 族钟繇【诫厉】                                                       | 观看上下文与完整信息标记、目标/弱候选交换批次、协议 ID 到匿名槽映射及目标手牌配对                | `src/tracker/skill/JieLi.ts`；结算完成或协议失配时删除，新观看通知替换旧批次                                     |
| `3709`                 | 【诡伏】                                                             | 单条待补全获得移动的 `raw` / `patched`，不保存实体或历史快照                                     | `src/tracker/skill/GuiFu.ts`；相邻角色数据消费、失配或后续移动打断时删除，插件的牌堆重建钩子与统一生命周期清理 |
| `tianHouExchange`      | 周群【天候】`3903`                                                   | 两侧命名批次 key、原手牌明牌引用与换出区间                                                       | `src/tracker/skill/TianHou.ts`；结算、展示或异常清理时删除                                                     |
| `3776`                 | 【兴作】                                                             | 原牌底/手牌命名批次 key、发动者、目标座位与协议张数                                              | `src/tracker/skill/XingZuo.ts`；结算后删除，新批次替换旧记录，统一生命周期兜底清空                             |
| `7011` | 【权变】 | 本次牌顶展示张数和协议携带的发动座位 | `src/tracker/skill/QuanBian.ts` 在下一次观看时替换，获得、其它移动提交或牌堆初始化时清理 |
| `7017`                 | 非国战【宴戏】                                                       | 成功批次获得者与原牌顶两张的剩余张数；国战不建立批次 | `src/tracker/skill/YanXi.ts` 在两张消费完、其它移动打断或牌堆初始化时清理 |
| `780`                  | 徐氏【问卦】                                                         | 交牌前来源已知 ID 集合及双方座位；用于相邻回堆的候选筛选，不追踪单个实体                         | `src/tracker/skill/WenGua.ts`；仅 `780` 处理器读写，新交牌替换来源、回堆或失配消费，统一生命周期清理           |
| `361`                  | 【下书】                                                             | 展示 CardID、真实目标座位、发动者选择和座位                                                      | `src/tracker/skill/XiaShu.ts`；配对手牌移动完成后删除                                                          |
| `3488`                 | 蔡瑁【佐练】                                                         | 各来源座位展示的 CardID 与 exchange 暂存栈顶 CardID                                              | `src/tracker/skill/ZuoLian.ts`；字段随交换阶段删除，统一生命周期兜底清空                                       |
| `3157` / `3511`        | 夏侯玄【清议】/李婉【联句】                                          | 其它视角先看到的完整 CardID，供后续全暗移动回填                                                  | `src/tracker/skill/QingYiLianJu.ts`；匹配移动消费后删除                                                        |
| `3750`                 | 谋许攸【迁附】                                                       | 控顶阶段的 CardID 顺序，供后续暗牌回堆移动回填                                                   | `src/tracker/skill/QianFu.ts`；回堆回填后删除，统一生命周期兜底清空                                            |
| `7180`                 | 【震寰】                                                             | `isSend=0` 确认的类别或花色循环顺序，每轮各组取最早弃入的一张，供暗牌回顶补全                  | `src/tracker/skill/ZhenHuan.ts`；匹配回顶消息消费及牌堆重建清理，统一生命周期兜底清空                          |
| `3434`                 | 【生墨】                                                             | 其他视角公开的牌 ID，供后续弃牌堆暗取回填                                                        | `src/tracker/skill/ShengMo.ts`；匹配移动消费后删除                                                             |
| `3854`                 | 【择行】                                                             | 其他视角公开的牌 ID，供后续手牌转移回填                                                          | `src/tracker/skill/ZeXing.ts`；匹配移动消费后删除                                                              |

归一化前补牌状态通过 `SkillProtocolEvent` 的使用技能或角色数据输入采集，下书通过目标通知与选择回复采集。
这些迁移技能和诡伏、夺炁在牌堆重建时通过 `onDeckInitialized` 清理；统一生命周期继续兜底。

## `spell` scope 当前使用清单

| Key            | 技能 / 功能                    | 保存内容与用途                                  | 实现与清理                                                                                                    |
| -------------- | ------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `三板斧`       | 山河图/战法【三板斧】          | 出杀累计次数，运行时按模运算更新战法展示        | `GameRuntime.shaCounter()`（`src/runtime/gameAdapter.js`）；`GameState` 读写计数状态，统一生命周期清空        |
| `手到擒来`     | 战法【手到擒来】               | 当前己方回合内用牌次数                          | `GameRuntime.useCounter()`（`src/runtime/gameAdapter.js`）；`GameState` 读写计数状态，己方回合结束时归零      |
| `神龙摆尾`     | 战法【神龙摆尾】               | 累计摸牌张数                                    | `GameRuntime.drawCounter()`（`src/runtime/gameAdapter.js`）；`GameState` 读写计数状态，统一生命周期清空       |
| `多多益善`     | 战法【多多益善】               | 当前己方回合内摸牌事件次数                      | `GameRuntime.drawCounter()`（`src/runtime/gameAdapter.js`）；`GameState` 读写计数状态，己方回合结束时归零     |
| `3090`         | 【博图】                       | 当前轮次的发动计数                              | `src/handler/PubGsCUseSpell.js`；`src/runtime/gameStateEffects.ts` 消费轮次事件后删除 |
| `2143`         | 国战【乱击】                   | 本阶段已使用牌的花色集合，用于花色提示          | `src/handler/PubGsCUseSpell.js`；进入新的个人回合时删除                                                       |
| `441` / `3492` | 【称象】/【界称象】            | 处理区展示的 CardID，供后续目标通知绘制点数组合 | `src/handler/skills/ChengXiang.ts`、`src/handler/GsCRoleOptTargetNtf.js`；消费后删除                          |
| `4022`         | 裴秀【尽览】及地图/手牌镜像 UI | 地图协议、路线求解、预设路径和手牌花色镜像状态  | `src/handler/GsCUpdateRoleDataExNtf.js`、`src/ui/PeiXiuHandMirror.js`；进入裴秀选技能阶段或统一生命周期时删除 |

非国战宴戏由 `src/tracker/skill/YanXi.ts` 使用 `tracker` scope 维护，国战跳过技能推断，旧 handler 已删除。
`src/logic.js` 中注释掉的 `hpColor` 旧逻辑不计入主动运行清单。

战法计数的状态写入和乱击/博图的清理由 `src/runtime/gameStateEffects.ts` 负责；`GameState` 只提供状态仓库和生命周期事件。浏览器 `bridge.ts` 与独立回放器分别装配规则。应用全局配置、山河图、UI 和用户数据属于 `src/appState/`，不进入单局仓库。

## 新增状态检查清单

1. 状态是否只属于当前一局？若需要跨局持久化，应使用配置或其它持久化模块，而不是 stateStore。
2. 调用来自 handler/UI，还是 tracker 推断？据此选择 `spell` 或 `tracker` scope，避免 key 碰撞。
3. 只读路径是否使用不会创建状态的 `readState()` / `readSkillState()`？
4. 正常结算、异常协议和统一生命周期兜底是否都有清理路径？
5. 多个 SpellID 是否确实应共享一个字符串 key，还是应按数字 key 隔离？
6. 状态是否持有旧 Room 的 `Card`、候选或约束？新 Room 建立后不得继续使用这些引用。
7. 新增或移除状态后，是否同步更新本文当前使用清单？

## 相关入口

- `src/tracker/Game.ts`：统一 `stateStore`、通用 API、兼容 spell API 与生命周期清理。
- `src/tracker/room/RoomBase.ts`：Room 继承的 tracker scope 领域薄入口与当前绑定实例检查。
- `src/tracker/Room.ts`：完整实例的绑定和销毁协调。
- [`room.md`](room.md)：Room 状态所有权和生命周期。
- [`card_tracker_skills.md`](card_tracker_skills.md)：技能与协议特例。
- [`lifecycle.md`](lifecycle.md)：Game、Room 与浏览器运行时的创建/销毁时序。
