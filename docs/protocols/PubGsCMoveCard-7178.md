# 济宇（7178）

下例是 0 号座位通过济宇从牌堆获得一张牌时的无 ID 移动。

```yaml
CardCount: 1
CardIDs: []
FromID: 255
FromPosition: 65282
FromZone: 1
FromZoneParam: 0
MoveType: 18
SpellID: 7178
ToID: 0
ToPosition: 65280
ToZone: 5
ToZoneParam: 0
```

- `FromZone=1` 时从整副牌堆随机获得。若本视角已见过堆牌，保留其仍在堆中或进入获得者手牌的可能。后续摸牌、亮牌或出牌可确认去向。
- `FromZone=2` 时从弃牌堆获得。具名移动按 ID 取牌，无 ID 按张数记暗手牌，保留牌堆及其未决牌序。
