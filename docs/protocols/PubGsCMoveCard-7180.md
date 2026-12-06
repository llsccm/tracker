# 震寰（SpellID=7180）：弃牌堆排序后回顶

## 技能确认

`PubGsCUseSpell` 的 `isSend=0` 通知确认本次排序，`Params[0]` 为排列编号：

- `1～24`：花色 `♥、♦、♠、♣` 的字典序排列，对应 `BaseCard.color=1、2、3、4`。
- `25～30`：类别 `基本、锦囊、装备` 的字典序排列，对应 `BaseCard.type=1、2、3`。
- `Params=[30, 0]` 表示从牌顶到牌底按装备、锦囊、基本循环取牌，形成
  `装备、锦囊、基本、装备、锦囊、基本……`；耗尽的组跳过，第二个参数不参与此处排序。

`isSend=1` 的发送消息不建立排序状态。

## 后续移动

```json
{
  "CardCount": 10,
  "CardIDs": [],
  "FromID": 255,
  "FromPosition": 65282,
  "FromZone": 2,
  "FromZoneParam": 0,
  "MoveType": 7,
  "SpellID": 7180,
  "ToID": 255,
  "ToPosition": 65280,
  "ToZone": 1,
  "ToZoneParam": 0
}
```

其他视角收到空列表或全零 `CardIDs`。发动者及同阵营收到明牌列表，直接沿用协议牌序。
补全以实际 `CardIDs` 是否含正 ID 为准，不推断阵营。

## 排序与适配

- 按类别或花色分组，每轮按确认的组顺序各取一张最早进入弃牌堆的牌，直至全部取完。
  耗尽或为空的组跳过，其余组继续循环；同组先入堆的牌始终更靠近牌堆顶部。
- 弃牌堆内部按入堆先后保存；离开后重新入堆的牌按本次进入顺序处理。
- 先生成顶到底的牌序，再反转写入 `patched.CardIDs`，适配 `POSITION_TOP` 按输入顺序追加的规则。
- 只补全 `MoveType=7`、`2 -> 1`、`ToPosition=65280` 的全暗消息。
  协议 `CardCount` 必须严格等于当前弃牌堆总张数，全部牌均可按类别或花色识别时才补全。
  此前从弃牌堆暗取牌可能使来源构成无法确定；即使可识别的牌数恰好等于洗入张数，
  只要弃牌堆总张数不一致，就保留原始暗牌消息。
- 未补全的 `MoveType=7` 弃牌堆回牌堆消息由通用移动层解除来源身份定位，保留身份候选并移动匿名牌。
  不把弃牌端点顺序当作牌顶明牌顺序，后续暗摸仍保持匿名；显式明牌及成功补全的牌序正常精确移动。
- 匹配移动即消费暂存状态，包括明牌和无法补全的消息；牌堆重建及对局生命周期清理未消费状态。
- 原始宿主消息与 `raw` 保持不变，身份和实际移动由通用 Controller/Room 管线提交。

## 代码与验证

- 分发入口：`src/handler/PubGsCUseSpell.js` 的 `handleUseSpell`。
- 技能插件：`src/tracker/skill/ZhenHuan.ts` 的 `zhenHuanPlugin`。
- 默认注册：`src/tracker/skill/registerHandlers.ts`。
- 回归：`tests/tracker/skills/zhenHuan.test.ts`。
- 协议索引：[README.md](README.md)。
