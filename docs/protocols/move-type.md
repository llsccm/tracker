# `PubGsCMoveCard`：MoveType

## 字段语义

`RawMoveCardEvent.MoveType` 是移动协议的数值类型。`src/tracker/protocol/MoveEventNormalizer.ts` 用
`MOVE_TYPE` 命名已知数值，用 `MOVE_TYPE_LABELS` 映射为调试展示标签；`getMoveTypeLabel()` 对未映射的
数值返回 `undefined`。

表中的“协议场景”记录源码注释中列出的具体观测场景；“展示标签”是 `MOVE_TYPE_LABELS` 的归一结果。
多个不同场景会共用一个展示标签，展示标签不保证能还原具体来源或完整业务语义。

| 数值 | 常量 | 协议场景 / 说明 | 展示标签 |
| ---: | --- | --- | --- |
| `0` | `PRE_OPERATION` | 预操作 | 预操作 |
| `1` | `DRAW` | 摸牌 | 摸牌 |
| `2` | `USE` | 使用 | 使用 |
| `3` | `PLAY` | 打出 | 打出 |
| `4` | `DISCARD` | 弃置 | 弃置 |
| `5` | `SELECT_GAIN` | 选择 / 洛神 | 获得 |
| `6` | `JUDGE_GAIN` | 判定 / 弹窗 | 获得 |
| `7` | `POPUP_RETURN` | 弹窗放回 | 弹窗放回 |
| `8` | `MARK_GAIN` | 标记 / 移动 / 交给 | 获得 |
| `9` | `PUT_IN` | 置入 | 置入 |
| `10` | `LIGHTNING_TRANSFER` | 闪电转移 | 闪电转移 |
| `11` | `EXCHANGE` | 交换 | 交换 |
| `12` | `RECAST` | 重铸 | 重铸 |
| `13` | `PINDIAN` | 拼点 | 拼点 |
| `14` | `AFTER_JUDGE` | 判定后 | 判定后 |
| `15` | `MOVE` | 移动到延时锦囊 / 操控牌堆 / 场外 | 移动 |
| `16` | `AFTER_USE` | 使用后 | 使用后 |
| `17` | `AFTER_PLAY` | 打出后 | 打出后 |
| `18` | `GAIN` | 获得 | 获得 |
| `19` | `GENERAL_MOVE` | 拼点后移动 / 弹窗弃置 / 标记传递 | 移动 |
| `20` | `CRAFT` | 锻造 | 锻造 |
| `21` | `SHOW` | 展示 | 展示 |
| `22` | `REPLACE_EQUIP` | 替换装备 | 替换装备 |
| `23` | — | `Mode_ZIRUO`（源码记录名） | 未映射 |
| `24` | — | `Mode_GAMEOVER_NOTIFY`（源码记录名） | 未映射 |
| `27` | `GIVE` | 主动交给；跨技能通用，牌面可见性仍由 `CardIDs` 决定 | 主动交给 |
| `255` | `SYSTEM` | 系统 | 系统 |

源码未在此映射表中定义 `23`、`24` 对应的 `MOVE_TYPE` 常量或展示标签，也未说明 `25`、`26`；不要据此
推断未列数值的协议含义。

## 归一化边界

- `MOVE_TYPE_LABELS` 只提供可读展示文案；`getMoveTypeLabel()` 不负责将协议值转换为 Room 移动事件类型。
- `normalizeMoveEvent()` 保留原始 `MoveType` 到归一事件及其 `options.sourceEvent`，供后续日志和处理使用。
- `inferEventType()` 主要依据来源/目标区域、是否携带已知 `CardID` 及同区域展示规则分类。`MoveType=6`
  （`JUDGE_GAIN`）且牌面已知时，会作为展示事件处理；除此之外不能只凭 MoveType 推断移动端点、牌面
  可见性或最终事件类型。
- 特定技能或协议模式仍需结合区域、座位、`SpellID`、`CardIDs` 等字段识别，参见 [协议索引](README.md)。

## 相关代码

- 协议类型：`src/tracker/types/protocol.ts` 的 `RawMoveCardEvent`
- 数值常量、展示标签与事件归一化：`src/tracker/protocol/MoveEventNormalizer.ts` 的 `MOVE_TYPE`、
  `MOVE_TYPE_LABELS`、`getMoveTypeLabel()`、`inferEventType()` 和 `normalizeMoveEvent()`
- 消息入口：`src/handler/PubGsCMoveCard.js`
