# 代码规范

> 当你需要编写、重构或审阅本项目代码，了解模块设计约定、Style Guide、格式化工具配置及测试验证要求时，请阅读本文档。

文档结构：

1. 代码约定：项目级事实与工具配置
2. Style Guide：新增与重构时的写法偏好
3. 测试与验证：提交前门槛摘要（详见 testing.md）

---

## 代码约定

- 项目使用 JavaScript/TypeScript ESM；`package.json` 中设置了 `type: module`。
- Vite 配置了 `@` 路径别名指向 `src/` 目录；`jsconfig.json` 同步配置了 IDE 路径映射。
- 代码会依赖目标页面提供的全局对象，例如 `Laya`、`JSZip`、`CtrUtil` 等；场景尺寸通过 `src/runtime/gameAdapter.js` 的 `laya.scene` 读取，最终页面位置与缩放通过 `Laya.Utils.getTransformRelativeToWindow()` 读取。
- `globalConfig` 由 `src/appState/state.ts` 创建，配置列表和 Proxy 位于 `src/appState/configStore.ts`，当前活跃配置项以 `ACTIVE_CONFIG_ENTRIES` 为准；修改配置项时需要同步考虑 localStorage 与 `xc:config-change` 事件分发。
- `src/tracker/index.ts` 仅导出 `Game`；配置、应用状态、山河图、UI 和用户数据从 `src/appState/` 导入。`Room`、`Card`、`Player`、`Zone`、`ConstraintGroup` 等底层对象请从各自子模块直接导入。
- 远端配置通过 `src/config/ConfigManager.js` 从 `Config_w.sgs` 加载并分发到各配置解析器，解析结果通过单例模式全局共享。
- 代码缩进遵循 2 空格；修改局部代码时保持邻近代码风格，不做无关格式化。
- 用户可见文本和注释主要使用中文；新增用户可见文案默认使用中文。
- Prettier 配置要点：单引号、无分号、无尾随逗号、2 空格、宽度 100。
- EditorConfig 要点：UTF-8、LF 换行、2 空格、文件末尾换行、去除尾随空白；Markdown 允许保留尾随空白。
- ESLint 使用 flat config 格式（`eslint.config.js`），继承 `@eslint/js` 与 `typescript-eslint` 推荐规则；`src/**/*` 使用浏览器与宿主页面全局变量，根目录配置脚本使用 Node 全局变量。
- ESLint 质量规则约束 `prefer-const`、允许空 `catch` 的 `no-empty`、TypeScript 类型导入与数组类型风格；格式排版主要交给 Prettier，但 TypeScript 额外保留少量 `@stylistic` 换行规则，作为刻意的对象/数组可读性约束。

---

## Style Guide

新增与重构代码时优先遵循本节；与邻近历史代码冲突时，局部修改可先贴合邻近风格，但不要把反模式扩散到新逻辑。

### Imports

- 不要使用别名导入。
- 禁止 `import { foo as bar } from '...'`。
- 禁止为消歧而重命名导入，例如 `import { resolve as pathResolve } from 'node:path'`。
- 若本地名冲突，优先调整本地变量名，或通过模块路径表达来源，而不是改写导入符号名。

```js
// Good
import { resolve } from 'node:path'
import { loadRoom } from '@/tracker/room'

// Bad
import { resolve as pathResolve } from 'node:path'
import { loadRoom as loadTrackerRoom } from '@/tracker/room'
```

说明：`import * as ns from '...'` 仅在第三方库或既有模块约定要求命名空间导入时使用；不要为了“换个名字”去包一层命名空间。

### Variables

优先 `const`，避免为了后续赋值而使用 `let`。能用三元或提前返回表达的值，不要先声明再分支赋值。

```js
// Good
const foo = condition ? 1 : 2

// Bad
let foo
if (condition) foo = 1
else foo = 2
```

- 真正需要在循环或多次更新中变化的绑定才用 `let`。
- 本仓库 ESLint 已启用 `prefer-const`；新增代码不要绕过该约束。

### Control Flow

避免 `else`。优先 early return，让主路径保持线性。

```js
// Good
function foo() {
  if (condition) return 1
  return 2
}

// Bad
function foo() {
  if (condition) return 1
  else return 2
}
```

- 校验失败、空值、不支持分支应尽早返回或抛出。
- 多层嵌套 `if/else` 出现时，优先拆 guard clause 或下沉 helper。
- `else if` 链仅在互斥状态机且早期返回会降低可读性时保留。

### Defensive Programming

按信任边界决定防御强度。防御应针对真实可发生的输入和可恢复故障，不要为类型契约已经排除、
且上游明确保证不会产生的值堆叠转换、校验与静默兜底。

- 假设游戏源数据可靠：默认信任宿主游戏协议与运行时派发的源数据结构及字段语义，不再对游戏源数据
  进行严格防御或过度兜底。当游戏源数据本身发生错误或损坏时，记牌器与辅助脚本的后续推导运转已无实际意义；
  过度防御只会掩盖真实的协议异常或将程序错误静默伪装成合法状态。
  - **典型反例**：臆想协议数值（如洗牌协议的 `cardCount`）可能传入超大非法值导致内存耗尽，因而
    试图为其设定人为的“安全验证上限”，并在超限时回退到预测值去兜底对账。游戏源数据是权威事实，
    若源数据本身发生严重错乱，脚本强行兜底运转已无意义，过度防御反而会引入虚假上限并凭空增加复杂性。
- 宿主游戏协议中的 `CardID` 可信为数字：`0` 表示未公开身份，正数表示真实身份。不要仅为假设的
  字符串、负数、小数、`NaN` 或无穷值反复添加 `Number(id)`、`typeof`、`Number.isFinite()`、
  `Number.isInteger()` 等转换或校验；`id > 0` 用于区分真实身份与 `0`，属于领域判断。
- 来源与目标座位同样遵守协议与领域入口契约：玩家物理座位为 `0–7`，座位 `0` 必须保留；
  `NaN` 不是“无座位”的哨兵，移动端点以判别联合表达。`FromID` / `ToID` 按区域解释，
  公共端点的 `255`、弹窗的空间 ID 不能直接视为非法玩家座位。当前端点契约见
  [tracker_api.md](tracker_api.md)。
- 审查座位校验缺失时，先追踪协议归一化、技能装饰和领域直调，证明正常调用能产生非法玩家目标，
  或提供真实协议样例。不能仅因 `SeatID` 的 TypeScript 类型是 `number`、历史代码有校验、
  周边已有校验，或人为传入小数、`NaN`、越界及未注册座位，就要求在 `createMoveContext()`
  中新增座位范围过滤或同类防御。缺少实际触发证据时跳过该审查意见并说明原因；
  仅假设协议损坏、调用方写错或座位表失同步，不足以证明问题成立。发现真实路径后，应在产生或
  接收错误端点的边界修正契约与解析，并补充对应回归。
- 只归一化具体协议中真实存在的形态差异。`PubGsCMoveCard` 的核心字段必填，`CardIDs` 固定为数字数组；
  不为它兼容单个 ID、缺失字段或 `null`。其他协议的单值/数组与可选字段按各自契约处理。不要把契约外
  的值静默转换成 `0`，否则会把程序错误伪装成“未知牌”。
- 完整数据类型不要套用 `Partial` 来兼容残缺调用。真实局部补丁使用 `Partial<Pick<...>>` 限定可改字段；
  不同输入走明确的领域入口。测试构造器覆盖项、可选配置等确有缺省语义的场景可以保留 `Partial`。
- 已进入类型化内部 API 的数据默认满足其类型与入口契约，不在每层重复校验。用户输入、localStorage、
  远端配置和导入文件等真正的不可信边界，应在入口集中校验一次，再向内部传递收窄后的类型。
- 保留保护状态一致性的检查，例如实体是否存在、牌数是否一致、身份是否重复、操作时序是否合法；
  这类检查针对领域状态，不等同于对基础类型做重复防御。
- 若线上样例证明上游契约发生变化，应同步更新类型、入口解析和回归样例，而不是在消费热路径散落兼容
  分支。内部不可能状态需要诊断时，优先显式告警或失败，不要用默认值掩盖。
- 测试优先覆盖已知协议变体、领域哨兵值与状态不变量；不要只为覆盖防御分支而构造契约明确排除的
  CardID 类型、数值或非法座位。

```ts
// Good：只处理协议已知的容器形态，并保留 0 的领域语义。
const ids = Array.isArray(cardIDs) ? [...cardIDs] : [cardIDs]
const knownIDs = ids.filter((id) => id > 0)

// Bad：把契约外输入静默伪装成未知牌。
const ids = (Array.isArray(cardIDs) ? cardIDs : [cardIDs])
  .map((id) => Number(id) || 0)
  .filter((id) => Number.isInteger(id))
```

### Complex Logic

当函数包含多段校验或支撑细节时，主函数应读起来像 happy path；把校验、解析、装配细节下沉到紧随其后的小 helper。

```js
// Good
export function loadThing(input) {
  const config = requireConfig(input)
  const metadata = readMetadata(input)
  return createThing({ config, metadata })
}

function requireConfig(input) {
  // ...
}

function readMetadata(input) {
  // ...
}
```

- helper 放在它所支撑的主导出附近，通常位于主函数下方。
- 只在 helper 能命名真实概念时提取，例如 `requireConfig`、`readMetadata`；不要把简单表达式拆成大量一次性函数。
- 同步的解析、校验、options 组装保持同步；不要仅为统一签名而把纯计算包装成异步或 effectful API。

### 诊断日志

- 移动链路的 tracker `info` / `debug` 日志在发布版保留，调用前检查日志对象 `enabled`，
  确保调试开关关闭时不构造协议与移动上下文的日志摘要或快照。
- 其余 tracker `info` / `debug` 调用放在 `import.meta.env.DEV` 与日志对象 `enabled` 的联合分支内，
  让发布构建裁剪对应日志文案、摘要函数及参数求值。
- `warn` / `error` 保留用于异常定位，在调用前检查 `enabled`；纯日志快照、数组映射和校验也必须
  延迟到开关开启后执行，不能只在 logger 内判断。
- 注入的 `TrackerLogger.enabled` 可省略（默认启用），也可使用 getter；装配时保持 getter 动态读取。

### Comments

- 为非显而易见的约束、协议特例、收敛边界和意外行为写注释。
- 不为显而易见的赋值、循环或分支写叙述性注释。
- 用户可见文案与面向维护者的说明默认使用中文。

```js
// Good：说明协议特例或不变式
// 公共区候选不能被座位投影裁剪，否则回补后会丢非玩家 location。

// Bad：复述代码
// 把 config 赋给 result
const result = config
```

---

## 测试与验证说明

详细策略、现有测试布局、补测约定与手工验收清单见 [`testing.md`](testing.md)。本节只保留提交前门槛摘要。

- `package.json` 已配置 `format`（Prettier）、`lint`（ESLint）、`typecheck`、`typecheck:tracker` 与 `test:tracker`（Vitest 记牌器回归）脚本；当前尚未配置通用 `test` 脚本。默认 `typecheck` 与 Vitest 配置排除 `tests/replay/`，回放按需使用 `typecheck:replay`、`test:replay` 与 `replay:tracker`。
- 修改文档无需运行构建测试。
- 完成普通代码修改后运行：`pnpm lint` 与 `pnpm build`。
- 修改 TypeScript 类型契约、`tsconfig*`、ESLint TypeScript 覆盖范围或 tracker 类型迁移相关代码后运行：`pnpm typecheck:tracker`；需要确认全仓类型入口时运行 `pnpm typecheck`。
- 修改 `src/tracker/`、`tests/tracker/` 或 `tests/contracts/pile-identity/` 后额外运行：`pnpm test:tracker`。
- 修改发布配置、打包参数、用户脚本元信息或记牌器核心高风险路径后，额外运行：`pnpm build:prod`。
- 修改 `html/iframe.html` 后需确认远端部署与界面加载流程正常。
- 重构阶段（保守重构 + 细粒度重构）已完成至 F-lite；新版记牌器重构主动接入已完成，完全从影子模式切换为主动运行模式，旧版写路径已从普通运行链路移除；`src/tracker/` 是当前唯一主动记牌器状态源；`src/` 下 `autoBot`、`autoTask`、`secKill`、`CDK`、`skinPaper`、`effectBlock`、`generalAppearance`、`layaWindow` 无残留。
- 如果新增脚本或工具命令，请同步更新 `package.json` 与相关文档。
- 修复构建错误后再提交；不要用忽略生成文件的方式掩盖构建问题。

---
