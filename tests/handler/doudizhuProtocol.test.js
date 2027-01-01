import { describe, expect, it } from 'vitest'
import { normalizeDoudizhuMessage, shouldHandleDoudizhuMessage } from '@/handler/doudizhuProtocol'

describe('斗地主座位同步归一化', () => {
  it('缔盟同步分别读取原座位和展示座位，省略的展示座位为 0', () => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeSyncGameSeat',
        infos: [
          { uid: 10, show_seat: 1 },
          { seat: 1, uid: 11 },
          { seat: 2, uid: 12, show_seat: 2 }
        ],
        spell_id: 38,
        spell_targets: [0, 1]
      })
    ).toEqual({
      type: 'seats',
      seats: [
        { seat: 0, uid: 10, showSeat: 1 },
        { seat: 1, uid: 11, showSeat: 0 },
        { seat: 2, uid: 12, showSeat: 2 }
      ]
    })
  })

  it('仅同步 UID 的消息不提供展示座位', () => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeSyncGameSeat',
        infos: [{ seat: 1, uid: 11 }]
      })
    ).toEqual({ type: 'seats', seats: [{ seat: 1, uid: 11, showSeat: null }] })
  })
})

describe('斗地主移动事件归一化', () => {
  it('保留座位 0、系统操作和完整牌 ID，补齐省略的协议标量', () => {
    const payload = {
      card_ids: [{ card_id: 31502 }, { card_id: 0 }],
      card_num: 3,
      move_type: 4,
      from_zone_info: { zone_type: 201 },
      to_zone_info: { seat_id: 1, zone_type: 201 },
      opt_seat_id: 255,
      spell_id: 100
    }
    const original = JSON.parse(JSON.stringify(payload))
    expect(
      normalizeDoudizhuMessage({ className: 'decodeMsgBroadcastMoveCard', ProtoObj: payload })
    ).toEqual({
      type: 'move',
      cardIds: [31502],
      dynamicCards: [],
      cardCount: 3,
      unknownCount: 2,
      from: { kind: 'player', seat: 0, zoneType: 201 },
      to: { kind: 'player', seat: 1, zoneType: 201 },
      operator: { kind: 'system', seat: 255 },
      moveType: 4,
      spellId: 100,
      putType: 0,
      putScore: 0
    })
    expect(payload).toEqual(original)
  })

  it('反馈取牌保留无双的原牌 ID、有效点数和牌对象上的技能来源', () => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeMsgBroadcastMoveCard',
        card_ids: [{ card_id: 11000, suit: 1, num: 14, dynamic_spell_id: 21 }],
        card_num: 1,
        move_type: 4,
        from_zone_info: { seat_id: 2, zone_type: 204 },
        to_zone_info: { seat_id: 1, zone_type: 201 },
        opt_seat_id: 1,
        spell_id: 15
      })
    ).toMatchObject({
      cardIds: [11000],
      cardCount: 1,
      unknownCount: 0,
      spellId: 15,
      dynamicCards: [{ cardId: 11000, spellId: 21, point: 14 }]
    })
  })

  it.each(['ProtoObj', 'protoObj'])('支持 %s 正文容器和 ClassName 消息名', (key) => {
    const event = normalizeDoudizhuMessage({
      ClassName: 'decodeMsgBroadcastMoveCard',
      [key]: { card_num: 17, move_type: 2, to_zone_info: { seat_id: 2, zone_type: 201 } }
    })
    expect(event).toMatchObject({
      type: 'move',
      cardIds: [],
      cardCount: 17,
      unknownCount: 17,
      from: null,
      to: { kind: 'player', seat: 2, zoneType: 201 }
    })
  })

  it('保留系统底牌来源与出牌比较信息', () => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeMsgBroadcastMoveCard',
        card_ids: [{ card_id: 31300 }],
        card_num: 1,
        move_type: 2,
        from_zone_info: { seat_id: 255, zone_type: 104 },
        to_zone_info: { zone_type: 201 },
        put_typ: 9000,
        put_score: 40013
      })
    ).toMatchObject({
      from: { kind: 'system', seat: 255, zoneType: 104 },
      to: { kind: 'player', seat: 0, zoneType: 201 },
      putType: 9000,
      putScore: 40013
    })
  })

  it('区域公开归一为观察事件，保留整区标记', () => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeMsgBroadcastCardZoneType',
        card_ids: [{ card_id: 31500 }, { card_id: 31502 }],
        card_num: 2,
        from_zone_info: { seat_id: 1, zone_type: 201 },
        is_all: true,
        opt_seat_id: 255
      })
    ).toMatchObject({
      type: 'reveal',
      cardIds: [31500, 31502],
      cardCount: 2,
      zone: { kind: 'player', seat: 1, zoneType: 201 },
      isAll: true,
      operator: { kind: 'system', seat: 255 }
    })
  })

  it('出牌展示使用 cards，前手身份不作为当前移动牌', () => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeMsgBroadcastPlayCardShow',
        cards: [{ card_id: 51700 }],
        predecessor_cards: [{ card_id: 51600 }],
        card_num: 1
      })
    ).toMatchObject({
      type: 'reveal',
      cardIds: [51700],
      predecessorIds: [51600],
      zone: { kind: 'player', seat: 0, zoneType: 204 }
    })
  })

  it('操作通知可揭示座位 0 的手牌，没有 data_cards 时不生成身份事实', () => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeSNoticeOp',
        spell_targets: [0],
        data_cards: [{ card_id: 20900 }]
      })
    ).toMatchObject({ type: 'reveal', cardIds: [20900], zone: { seat: 0, zoneType: 201 } })
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeSNoticeOp',
        spell_targets: [1],
        options: [2]
      })
    ).toBeNull()
  })

  it.each([15, 16, 18])('显示或结束通知类型 %i 只生成观察事件', (moveType) => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeMsgBroadcastMoveCard',
        card_ids: [{ card_id: 20900 }],
        card_num: 1,
        move_type: moveType,
        from_zone_info: { seat_id: 1, zone_type: 201 }
      })
    ).toMatchObject({ type: 'reveal', cardIds: [20900], zone: { seat: 1, zoneType: 201 } })
  })

  it.each([
    [3, 2, true],
    [3, 1, false],
    [11, 2, false]
  ])('技能 %i 的操作 %i 是否表示连续手牌：%s', (spellId, optType, isContinuous) => {
    expect(
      normalizeDoudizhuMessage({
        className: 'decodeSNoticeOp',
        spell_id: spellId,
        opt_type: optType,
        spell_targets: [2],
        data_cards: [41400, 21100, 41101, 10400, 40400, 30300].map((card_id) => ({ card_id }))
      })
    ).toMatchObject({
      type: 'reveal',
      isContinuous,
      isAll: false,
      cardCount: 6,
      zone: { seat: 2, zoneType: 201 }
    })
  })

  it('拒绝公开身份比声明张数更多的消息', () => {
    expect(() =>
      normalizeDoudizhuMessage({
        className: 'decodeMsgBroadcastMoveCard',
        card_num: 0,
        card_ids: [{ card_id: 20900 }],
        move_type: 4
      })
    ).toThrow('公开身份数超过消息声明的牌数')
  })
})

describe('斗地主消息路由范围', () => {
  it('专属协议可直接进入处理器，共用结束与离桌消息只处理活跃斗地主对局', () => {
    expect(shouldHandleDoudizhuMessage('decodeMsgBroadcastMoveCard', false)).toBe(true)
    expect(shouldHandleDoudizhuMessage('decodeMsgBroadcastCardZoneType', true)).toBe(true)
    for (const name of ['MsgGameOver', 'ClientLeavetableRep']) {
      expect(shouldHandleDoudizhuMessage(name, false)).toBe(false)
      expect(shouldHandleDoudizhuMessage(name, true)).toBe(true)
    }
    expect(shouldHandleDoudizhuMessage('PubGsCMoveCard', true)).toBe(false)
  })
})
