# 项目概览与重构进度

> 💡 当你需要了解项目整体模块结构、核心模块划分、功能保留/废弃状态以及当前重构进度时，请阅读本文档。
>
> **维护约定**：只写模块路径与职责，不绑定行号。

---

## 项目概览

- 本项目是"三国杀打小抄"浏览器用户脚本，基于 Vite 与 `vite-plugin-monkey` 构建。
- 主要入口：
  - `src/index.js`：经典版入口，负责初始化；在重制版 poker 页面跳过启动。
  - `src/poker/index.js`：重制版 poker 独立入口，装配斗地主消息处理、本地模型提示与 DEV 协议录制工具条；模型提示边界见 [`../doudizhu.md`](../doudizhu.md)。
  - `src/runtime/protocolConsole.js`：两个入口共用的控制台接管与 `window._SGSMODULE` 消息分发。
- 当前保留范围：记牌器（`src/tracker/` 主动运行）、山河图信息展示、斗地主记牌、基础聊天输出兼容、本地设置、裴秀路线/地图辅助。
- 已清理/隔离范围：Laya 自动化、后端网络集成、皮肤/主题/壁纸/卡背自定义、报表、CDK、秒杀、签到、快捷语音、自动任务、自动托管、手牌自动化等非保留能力。
- 核心模块：
  - `src/dom.js`：DOM 入口协调层，负责注入界面、窗口、按钮、尺寸调整与生命周期；较大的 UI 辅助逻辑已拆入 `src/ui/`。
  - `src/ui/`：
    - `domHelpers.js`：tooltip/外链
    - `drag.js`：拖拽
    - `seatOverlay.js`：座位覆盖层的创建、尺寸同步、座位排列、坐标计算、布局提交、显隐、重置与销毁；牌内容由 tracker 视图同步
    - `deckEdgeOverlay.js`：牌堆顶/底边缘镜像的节点创建、缓存清理、渲染与定位，当前未接通渲染调用
    - `windowResize.js`：统一窗口 resize 监听、订阅分发、取消订阅与主动通知宿主
    - `shell.js`：主窗口 shell（含可见性快捷键绑定）
    - `frameContent.js`：注入 HTML 初始化
    - `CitiesUI.js`：山河图城市与商店 Laya UI
    - `lifecycle.js`：生命周期辅助
    - `effect.js`：视觉效果辅助
    - `PeiXiuMapWindow.js`：裴秀地图窗口
    - `trackerVisibility.ts`：记牌器面板显隐与快捷键
    - 记牌器主面板渲染在 `src/tracker/view/`，不在本目录
  - `src/featureFlags.js`：保留能力标记与消息白名单（生命周期、聊天、山河图、牌局状态、记牌器核心消息）。
  - `src/logic.js`：经典版游戏消息路由与记牌器核心编排，消息经保留白名单过滤；重制版 poker 消息由独立入口处理。
  - `src/handler/`：协议处理器（主要由 `index.js` 聚合导出，部分由 `logic.js` 直接导入）：
    - `clientEnhancements.js`：特效/武将皮肤屏蔽、弹窗关闭、心愿池提示与房间口号处理，由 `logic.js` 直接导入。
    - `userProfileSkin.js`：经典版与 poker 共用的动态三国秀屏蔽，遵循 `blockSkinStateSwitch` 并保留当前用户的动态三国秀。
    - `userIdentity.js`：经典版与 poker 共用的首次协议身份同步，不触发经典版界面初始化。
    - `userSession.js`：经典版首次身份同步后的面板初始化与用户信息展示，由 `logic.js` 直接导入。
    - `chat.js`：聊天过滤、房间号链接化、重复消息与广播兼容。
    - `doudizhu.js`：斗地主消息入口与记牌展示；`doudizhuProtocol.js` 归一化协议，`doudizhuState.js` 维护各角色手牌与第一牌堆未见统计，详见 [`../doudizhu.md`](../doudizhu.md)。
    - `StartGame.js`：开局/录像座位注册（`handleStartGame` / `handleRecordStartGame`）；当前 `logic` 主动接通的是录像座位旗标路径。
    - `MsgGameOver.js` / `MsgGameTurnNtf.js` / `GsCGamephaseNtf.js` / `GsCTriggerSpellNew.js`：结束、轮次、阶段、技能触发。
    - `PubGsCMoveCard.js`：移动协议预处理与同步到 `tracker`。
    - `gameFlowState.js`：开局发牌/摸牌局流副作用与权道展示等。
    - `specialZones.js` / `spellEffects.js`：特殊区域与技能辅助副作用。
    - `skills/`：外围技能展示辅助；记牌器协议推断插件集中在 `src/tracker/skill/`。
    - `GsCRoleOptTargetNtf.js`：角色操作目标通知（严教、宜城、裴秀相关等）。
    - `RogueLike.js`：山河图消息与提示。
    - `index.js`：主动导出入口。
  - `src/tracker/`：当前主动记牌器与运行时状态核心；详细边界见 [`card_tracker.md`](card_tracker.md)：
    - `index.ts`：仅导出 `Game`；应用状态从 `src/appState/` 导入。
    - `Game.ts` / `types.ts` / `traversalStats.ts`：纯对局状态（`GameState` + `Game` 实例）、类型兼容入口与遍历插桩。
    - `Room.ts`：单局记牌器领域状态源；状态所有权、生命周期与行为模块边界见 [`room.md`](room.md)，
      GameState 统一临时状态仓库与清单见 [`skill_state.md`](skill_state.md)。
    - `model/Card.ts` / `model/BaseCard.ts` / `model/Player.ts` / `model/Zone.ts`：牌/玩家/公共区模型；字段与不变量见 [`card_player_model.md`](card_player_model.md)。
    - `constraint/`：`ConstraintGroup.ts`、`constraintSlots.ts`、`handSlotCounts.ts`、`handSlotUsage.ts`，集中维护约束模型与手牌槽位计算；Room 求解编排仍在 `room/constraints.ts`。
    - `projection/`：`DirtyCardLog.ts`、`MainHandProjection.ts`、`AmbiguousKnownIndex.ts`、`CardLocationIndex.ts`、`CardCounter.ts`、`playerSnapshot.ts`，维护统一事件游标、主视角手牌、派生索引与计数查询。
    - `protocol/`：移动归一化、协议区映射、通用修正、开局局流归一（`openingFlowRules.ts`）与技能声明契约；`protocolEvents.ts` 保存技能协议事件与结构化执行意图类型，`jieLiNotice.ts` 提供诫厉通知的纯解析。
    - `room/constraints.ts` / `room/publicZones.ts` / `room/movement/RoomMovement.ts` + `room/movement/*`：Room 行为拆分。
    - `candidate/*`：完整位置、子区、公共区、牌序位置、装备容器与标记身份等候选基础规则；暗置移动判定在 `room/movement/hiddenMarkMove.ts`。
    - `runtime/`（`bridge.ts` / `browser.ts` / `trackerController.ts` / `RevealService.ts` / `RoomLifecycleManager.ts`）：可注入控制器、统一揭示服务、单局与重连生命周期管理及浏览器桥接。
    - `skill/`：Room 内技能装饰与协议插件（如骋烈、诫厉、下书、观虚、天候、宴戏、择行）、`protocolReveals.ts`（通用协议揭示插件）及 `registerHandlers.ts` 中的默认插件注册；`storedCardsPlugin.ts` 复用暂存牌生命周期。
    - `helper/`：移动摘要、卡牌 ID 与座位标签辅助。
    - `view/`：`index.ts`、`dirtyRenderState.ts`、`renderItems.ts`、`displayConfig.ts`、`PlayerHandView.ts`、`QueryPanelView.ts`、`StatisticsView.ts`、`cardButton.ts`、`pileOrder.ts`。
  - `tests/tracker/`：Vitest 记牌器回归（导入边界、Controller、候选、索引、暗置标记、匿名实体、随机转移、脏渲染、遍历基线等）。
  - `tests/contracts/pile-identity/`：不接生产状态的牌堆身份纯模型、oracle 与长期语义契约。
  - `src/config/`：远端配置解析：
    - `ConfigBase.js` / `ConfigManager.js`
    - `CardConfig.js` / `SkillsConfig.js` / `CharacterConfig.js` / `RoguelikeConfig.js` / `SpellExtendConfig.js`
    - `vo/`：配置 VO（如山河图难度）
    - `index.js`：统一导出
  - `src/draw.js`：界面绘制、记牌器输出、山河图展示、聊天输出与剪贴板辅助；统一 re-export `src/draw/` 中的保留小抄函数。
  - `src/draw/`：按技能拆分的 `drawMiZhu.js`、`drawYanJiao.js`、`drawChengXiang.js`、`drawYiCheng.js` 及共用的 `drawHelpers.js`。
  - `src/runtime/gameAdapter.js`：安全读取 Laya/游戏对象的最小适配层。
  - `src/runtime/gameStateEffects.ts`：外围战法计数、乱击和博图的生命周期规则；浏览器与回放实例分别装配。
  - `src/appState/`：`state.ts` 保存配置、应用状态、山河图和 UI 状态，`configStore.ts` 定义配置 Proxy，`user.ts` 保存纯用户模型；`lifecycle.ts` 重置开局 UI 状态。
  - `src/types/global.d.ts`：宿主与全局类型声明。
  - `src/utils/`：
    - `BackgroundWorker.js`：后台定时器
    - `chatRoomLink.js`：聊天房间号链接
    - `client.js` / `clipboard.js` / `logger.js`：客户端/剪贴板/日志
    - `errorNotifier.js`：错误捕获
    - `generalTip.js`：武将提示 Laya 文本覆盖（注意：仍 import 已不存在的 `trial.js`，属待清理残留）
    - `htmlResource.js`：远端 HTML 资源加载
    - `notification.js`：Toast 队列
    - `peixiuRouteFeature.js`：裴秀路线求解
    - `tavern.js`：酒馆兼容空实现
    - `date.js` / `timer.js` / `index.js`：日期、定时器与通用工具

---

记牌器类型层按 `src/tracker/types/` 分层，`types.ts` 保留兼容导出。身份写入门面为 `room/identity.ts`，洗牌为 `room/shuffle.ts`，玩家投影同步为 `projection/playerViewSync.ts`；账本快照与诊断位于 `identity/`。模型、投影、求解器和技能分别依赖窄协作契约，完整 Room 类型不进入底层模块。

暗置标记由 `hiddenMarks.ts` 保留阶段入口，`hiddenMarkStore.ts` 维护账本，`hiddenMarkPlaceholders.ts` 维护物理槽，`hiddenMarkResolver.ts` 处理揭示与剩余额度，`equipmentMarks.ts` 维护装备空间观测和迁座。公共槽回补统一在 `publicSourceSlots.ts`。架构边界由 `tests/tracker/runtime/architectureBoundary.test.ts` 静态守护。
