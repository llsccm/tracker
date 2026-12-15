# 宴戏（SpellID=7017）：成功批次与单张获得

宴戏的获得移动使用 `MoveType=8`。先获得对方手牌是成功的可靠标志，随后连续获得两张牌堆牌。
非国战每次单张获得的范围是原牌顶两张。成功时收齐这两张，先取得的可能是其中任意一张。
国战从整副牌堆随机取牌，成功与否都不参与宴戏的身份或牌序推断。

## 成功样例：连续获得两张

以下是同一段成功序列，目标均为座位 7。第一条是从座位 4 的手牌获得 `116`；其后两条才是从牌堆连续获得 `68`、`55`：

```yaml
CardCount: 1
CardIDs: [116]
FromID: 4
FromPosition: 65282
FromZone: 5
FromZoneParam: 0
MoveType: 8
SpellID: 7017
ToID: 7
ToPosition: 65280
ToZone: 5
ToZoneParam: 0
```

```yaml
CardCount: 1
CardIDs: [68]
FromID: 255
FromPosition: 65282
FromZone: 1
FromZoneParam: 0
MoveType: 8
SpellID: 7017
ToID: 7
ToPosition: 65280
ToZone: 5
ToZoneParam: 0
```

```yaml
CardCount: 1
CardIDs: [55]
FromID: 255
FromPosition: 65282
FromZone: 1
FromZoneParam: 0
MoveType: 8
SpellID: 7017
ToID: 7
ToPosition: 65280
ToZone: 5
ToZoneParam: 0
```

两条消息确认先获得 `68`、再获得 `55`。非国战下两者均来自同一批牌顶两张，原先各自的槽位需要结合本视角已有的牌序判断；国战下只按明确的 ID 移动，不据此推断来源槽位。
`FromID=255` 是牌堆来源的占位值，不是角色座位；判断来源应结合 `FromZone=1`。

## 单张样例：只能确定前两张范围

```yaml
CardCount: 1
CardIDs: [126]
FromID: 255
FromPosition: 65282
FromZone: 1
FromZoneParam: 0
MoveType: 8
SpellID: 7017
ToID: 7
ToPosition: 65280
ToZone: 5
ToZoneParam: 0
```

非国战下，这条消息只记录了一张牌堆获得，无法从移动本身判断 `126` 是牌堆顶第一张还是第二张。
两种位置都应保留为可能，不应仅凭 `FromPosition=65282` 或 `CardIDs` 中的身份强行选定其中一个。

## 识别要点

- 宴戏相关移动以 `SpellID=7017` 识别；牌堆获得为 `FromZone=1`、`ToZone=5`、`MoveType=8`。
- 非国战先出现同技能、同获得者的 `5 -> 5` 对方手牌转移时，开启两张成功批次。第二条牌堆获得仅能取原批次剩下的一张。
- 非国战单张获得不足以区分牌堆顶第一张或第二张，推断应保持两者皆可能。
- 国战成功与否都从全堆随机取牌，不使用牌顶两张范围，也不建立成功批次推断。
- `FromPosition=65282` 在这些样例中没有提供单条移动的精确牌堆槽位。

## 当前实现取舍

- `src/tracker/skill/YanXi.ts` 在国战直接跳过装饰与提交后的技能推断。非国战通过全局移动装饰器观察成功标志与批次打断，状态存入 Room 的 `tracker` scope、key `7017`；不在无状态位置归一化中猜测分支。
- 非国战成功批次记录获得者与剩余张数。只有一条暗取时，两张已知牌都可能还在堆里；同一获得者收齐两张后，可以确认两张均已入手。
- 失败但协议含真实 `CardID` 时，不主动清除已有明牌定位，直接走通用已知牌移动；判据是协议可见性，不硬编码主视角座位。
- 非国战失败且没有真实 `CardID` 时，以原牌顶两张作为暗取范围，可能被拿走的明牌保留手牌与牌堆候选。后续摸牌、亮顶或出牌可以还原两张牌的去向。更深处的明牌保留相对顺序。
- 国战公开 ID 仍正常移动，暗牌获得只按张数结算，不根据成功标志推断牌顶归属。
- 成功批次消费完即删除；新的成功标志替换旧批次，其他移动（含洗牌、不同获得者或不匹配的移动类型）打断旧批次；Room 生命周期统一清空状态。不用定时器拼接两次单张获得。
- 当前仅接入 `7017`，不自动把旧 `7016` 规则视为相同协议。
- 回归：`tests/tracker/skills/yanXi.test.ts`、`tests/tracker/identity/pileIdentityLedger.test.ts`。

## 相关入口

- [协议索引](README.md)
- [牌堆位置通用说明](move-position.md)
