# PR 规范

> 当你准备提交改动或创建 PR 时，请阅读本文档了解提交标题、PR 标题、描述与合入约定。

## PR 与提交

### 提交前确认

- 相关代码已按[代码规范](code_conventions.md)中的「代码约定」与「Style Guide」调整。
- 已运行适用的构建验证命令。
- 未提交 `dist/`、`node_modules/` 等生成目录以及本地 `.env` 配置文件；`pnpm-lock.yaml` 当前已跟踪，仅在依赖或版本任务中改动并说明原因。
- 变更涉及用户脚本匹配地址、更新地址、权限、入口或构建产物命名时，在 PR 描述中明确说明影响范围。

### Commits 与 PR Titles 注意事项

本仓库默认采用 Conventional Commits 风格。近期合并提交与 PR 标题也基本遵循该格式；请保持一致，便于浏览历史、按类型筛选，以及依赖自动生成 release notes。

#### 基本格式

```text
<type>(optional-scope): <subject>
```

- `type` 必填，小写。
- `scope` 可选；有明确模块边界时建议填写。
- 冒号后必须有一个空格。
- `subject` 用一句话说明意图或结果，不要只罗列改了哪些文件。
- 标题整行尽量控制在约 72 个字符内；中文可按语义自然截断，避免硬塞多个主题。
- 不在标题末尾加句号。
- 不在标题中手写 issue 或 PR 编号（合并后 GitHub 会自动附带）。

#### 推荐 type

| type | 何时使用 | 示例 |
| --- | --- | --- |
| `feat` | 用户可见能力、新交互、新协议接入 | `feat: 新增裴秀地图路线助手` |
| `fix` | 缺陷修复、协议同步错误、渲染或布局错误 | `fix: 修复录像主视角识别与座位布局同步` |
| `refactor` | 不改变对外行为的结构调整 | `refactor: Tracker Lifecycle and Game State Reset Flow` |
| `perf` | 性能优化 | `perf: avoid redundant visibility updates` |
| `test` | 仅测试新增或调整 | `test(tracker): cover hidden hand convergence` |
| `docs` | 仅文档 | `docs: clarify Room lifecycle mount order` |
| `ci` | GitHub Actions 或自动化流水线 | `ci: publish GitHub Releases from tags` |
| `build` | 构建链路、打包配置、依赖升级 | `build(deps): bump actions/checkout from 4 to 7` |
| `chore` | 杂项维护，且不属于以上类型 | `chore: ignore local env samples` |
| `style` | 纯格式或命名，无逻辑变化 | 尽量少用；优先随相关功能提交 |

破坏性变更：在 type 或 scope 后加 `!`，并在正文写清迁移影响，例如 `feat(tracker)!: replace seat projection API`。

#### 推荐 scope

只在能帮助定位模块时使用，不要堆砌多个 scope。

| scope | 含义 |
| --- | --- |
| `tracker` | `src/tracker/` 记牌器运行时、推理、收敛、生命周期 |
| `ui` | 窗口、座位、tooltip、iframe 界面注入 |
| `handler` | 协议消息处理器 |
| `config` | 远端配置或本地设置项 |
| `ci` | workflow、Dependabot、发布脚本 |
| `deps` | 依赖版本 bump（常与 `build(deps)` 连用） |
| `docs` | `docs/`、`AGENTS.md`、贡献说明 |
| `test` | 测试基建或跨模块测试调整 |

示例：

- `fix(tracker): converge hidden hand cards after target slots fill`
- `feat(ui): add tracker visibility shortcut`
- `ci: add GitHub automation workflows`

#### Subject 写法

- 说结果，不说过程：优先“修复 X / 支持 Y / 收敛 Z”，而不是“修改 A 文件、调整 B 函数”。
- 一个提交一个主题：无关重构、格式化、锁文件变更不要夹带。
- 中英文均可，同一 PR 内保持一致；面向游戏语义、协议或用户可见行为时优先中文，纯工程、依赖、CI 变更可用英文。
- 中文动词建议：`修复`、`新增`、`统一`、`收敛`、`接入`、`移除`。
- 英文使用祈使句现在时，如 `fix`、`add`、`avoid`、`preserve`、`retarget`。
- 避免含糊标题：`update`、`misc`、`wip`、`fix bug`、`review feedback`、`Apply suggestions from code review`。
- 避免把验证过程写进标题：`fix lint`、`make tests pass` 应改写成真正修复的问题。

#### Commit body（可选）

复杂改动可在标题下空一行写正文，建议覆盖：

- 为什么改（根因或背景）
- 关键行为变化
- 风险点与未覆盖场景
- 关联 issue（正文可用 `Fixes #12`）

```text
fix(tracker): preserve non-player location candidates

公共区与牌堆候选在座位投影时被错误裁剪，导致回补后身份漂移。
保留非玩家 location candidate，并补充回归测试。
```

#### PR Title 注意事项

PR 标题与最终 squash 或 merge commit 标题同级重要，默认按一条 Conventional Commit 来写。

- 推荐：`feat: 增加裴秀预设路线与手牌花色统计`
- 推荐：`fix(tracker): 修复记牌器特殊移动协议同步`
- 推荐：`refactor: Tracker Lifecycle and Game State Reset Flow`
- 不推荐：`Update src/logic.js`
- 不推荐：`fix tracker stuff`
- 不推荐：`Apply suggestions from code review`

补充约定：

1. 一个 PR 一个主题。若同时包含功能与无关重构，拆 PR 或至少在描述中分区说明；标题只表达主主题。
2. 标题描述用户或系统可感知结果，细节放 PR 描述。
3. 默认合入 `dev`。指向 `main` 的功能 PR 会被 workflow 自动改目标到 `dev`；仅 `dev -> main` 发布向 PR 可指向 `main`。
4. 分支名可辅助主题，但不替代标题。如 `fix/seat/ui` 对应标题仍应是完整句。
5. 依赖升级 PR 沿用 Dependabot 风格：`build(deps): bump <pkg> from X to Y`。
6. 若使用 squash merge，以 PR 标题作为最终提交标题，因此开 PR 时就把标题写对。
7. 不要在标题堆叠多个 type，例如 `feat/fix: ...`；选一个主 type，次要变更写入描述。

#### PR 描述最低要求

```md
## 变更内容

## 验证

## 风险与备注
```

- 修复类：复现路径、根因、验证方式。
- 功能类：用户可见变化、关键实现位置、风险点。
- 涉及匹配地址、更新地址、权限、入口、产物命名、`pnpm-lock.yaml` 时，必须写明影响范围。
- 已运行的验证命令写进「验证」；若跳过某项，说明原因。

#### 快速对照

| 场景 | 建议标题 |
| --- | --- |
| 记牌器协议同步 bug | `fix(tracker): 修复特殊移动后手牌候选漂移` |
| 新快捷键 | `feat: 新增记牌器显隐快捷键` |
| 仅文档 | `docs: 补充 Commits 与 PR 标题约定` |
| 仅 CI | `ci: retarget feature PRs from main to dev` |
| 依赖升级 | `build(deps): bump vitest from 3 to 4` |
| 生命周期重构 | `refactor: 统一对局重置与 Room 销毁时序` |

#### 明确避免

- 无 type 的自由标题：`fix tracker convergence and route start validation`
- 过程性标题：`Apply suggestions from code review`、`fix: review feedback`
- 文件路径当标题：`Update src/logic.js`
- 一次提交混入格式化全仓、无关锁文件、生成产物
- 用 PR 标题承诺未做的验证，或把临时调试日志当作功能提交
