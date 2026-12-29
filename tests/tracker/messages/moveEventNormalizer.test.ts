import {
  getMoveCallbackSpellID,
  getMoveMarkSpellID,
  getMovePosition,
  getMoveSeat,
  getMoveSubZone,
  getMoveZone
} from '@/tracker/helper/moveEndpoint'
import type {
  CardID,
  NormalizedMoveCardFields,
  NormalizedMoveEvent,
  PatchedMoveCardFields,
  RawMoveCardEvent
} from '@/tracker/types'
import {
  createErrorSpy,
  createReadyControllerHarness,
  createTrackerControllerHarness,
  protocolMove
} from '../helpers/trackerController'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import {
  isPileSingleCardShow,
  normalizeMoveEvent,
  validateMoveEvent
} from '@/tracker/protocol/MoveEventNormalizer'
import { summarizeMoveContext, summarizeMoveEvent } from '@/tracker/helper/moveSummary'
import { patchEvent } from '@/tracker/skill/moveEventUtils'
import type { Room } from '@/tracker/Room'
import { assertPileIdentityLedgerConsistency } from '@/tracker/room/diagnostics'

function normalizeWithSkillRules(
  patched: NormalizedMoveCardFields,
  raw: Readonly<RawMoveCardEvent> = patched
) {
  const { room } = createReadyControllerHarness({ cardIDs: [1] })
  return normalizeMoveEvent(patched, raw, room.getSkillMoveRules(patched.SpellID).sameZoneShowMode)
}

describe('MoveEventNormalizer 当前行为', () => {
  it('九条实际移动消息均满足完整契约，保留顺序、数量和数值哨兵', () => {
    const messages: RawMoveCardEvent[] = [
      {
        CardCount: 4,
        CardIDs: [51, 146, 138, 4],
        FromID: 255,
        FromPosition: 65280,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 1,
        SpellID: 0,
        ToID: 7,
        ToPosition: 65280,
        ToZone: 5,
        ToZoneParam: 0
      },
      {
        CardCount: 2,
        CardIDs: [87, 41],
        FromID: 255,
        FromPosition: 65280,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 6,
        SpellID: 3544,
        ToID: 255,
        ToPosition: 65280,
        ToZone: 8,
        ToZoneParam: 0
      },
      {
        CardCount: 1,
        CardIDs: [80],
        FromID: 255,
        FromPosition: 65282,
        FromZone: 3,
        FromZoneParam: 0,
        MoveType: 2,
        SpellID: 0,
        ToID: 7,
        ToPosition: 65282,
        ToZone: 6,
        ToZoneParam: 0
      },
      {
        CardCount: 2,
        CardIDs: [],
        FromID: 255,
        FromPosition: 65282,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 18,
        SpellID: 3644,
        ToID: 0,
        ToPosition: 65280,
        ToZone: 5,
        ToZoneParam: 0
      },
      {
        CardCount: 1,
        CardIDs: [26],
        FromID: 1,
        FromPosition: 65282,
        FromZone: 5,
        FromZoneParam: 0,
        MoveType: 4,
        SpellID: 24,
        ToID: 255,
        ToPosition: 65280,
        ToZone: 2,
        ToZoneParam: 0
      },
      {
        CardCount: 1,
        CardIDs: [87],
        FromID: 7,
        FromPosition: 65282,
        FromZone: 5,
        FromZoneParam: 0,
        MoveType: 2,
        SpellID: 0,
        ToID: 255,
        ToPosition: 65280,
        ToZone: 3,
        ToZoneParam: 0
      },
      {
        CardCount: 3,
        CardIDs: [99, 36, 109],
        FromID: 255,
        FromPosition: 65280,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 21,
        SpellID: 3208,
        ToID: 255,
        ToPosition: 65280,
        ToZone: 1,
        ToZoneParam: 0
      },
      {
        CardCount: 3,
        CardIDs: [109, 36, 99],
        FromID: 255,
        FromPosition: 65282,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 11,
        SpellID: 3208,
        ToID: 0,
        ToPosition: 65280,
        ToZone: 10,
        ToZoneParam: 0
      },
      {
        CardCount: 1,
        CardIDs: [109],
        FromID: 0,
        FromPosition: 65282,
        FromZone: 10,
        FromZoneParam: 0,
        MoveType: 11,
        SpellID: 3208,
        ToID: 0,
        ToPosition: 65280,
        ToZone: 5,
        ToZoneParam: 0
      }
    ]
    for (const raw of messages) {
      const event = normalizeWithSkillRules(raw)
      expect(event.protocol).toEqual(raw)
      expect(event.cardIDs).toEqual(raw.CardIDs)
      expect(event.cardIDs).toBe(raw.CardIDs)
      expect(event.cardCount).toBe(raw.CardCount)
      expect(validateMoveEvent(raw)).toEqual([])
    }
    const hiddenGain = normalizeWithSkillRules(messages[3])
    expect(hiddenGain.cardIDs).toEqual([])
    expect(hiddenGain.cardCount).toBe(2)
    expect(getMoveSeat(hiddenGain.to)).toBe(0)
  })

  it('原始消息核心字段必填，牌 ID 只允许数组', () => {
    type CoreFields = Omit<RawMoveCardEvent, 'SrcSeatID' | 'Label' | 'isSend'>
    expectTypeOf<CoreFields>().toEqualTypeOf<Required<CoreFields>>()
    expectTypeOf<RawMoveCardEvent['CardIDs']>().toEqualTypeOf<readonly number[]>()
  })

  it('归一化标准 PubGsCMoveCard 消息', () => {
    const event = normalizeWithSkillRules(
      protocolMove({
        CardIDs: [1, 2],
        CardCount: 2,
        FromZone: 1,
        FromID: 255,
        FromPosition: POSITION_TOP,
        ToZone: 5,
        ToID: 3,
        ToPosition: POSITION_TOP,
        MoveType: 1,
        SpellID: 0
      })
    )

    expect(event.cardIDs).toEqual([1, 2])
    expect(event.cardCount).toBe(2)
    expect(getMoveZone(event.to)).toBe('player')
    expect(getMoveSeat(event.to)).toBe(3)
    expect(getMoveZone(event.from)).toBe('pile')
    expect(getMoveSubZone(event.to)).toBe('hand')
    expect(event.options.cardCount).toBe(2)
    expect(event.options.sourceEvent.raw).toBe(event.raw)
  })

  it('保留普通小整数 ToPosition 交给协议位置层解析', () => {
    const event = normalizeWithSkillRules(
      protocolMove({
        CardIDs: [39],
        CardCount: 1,
        FromID: 3,
        FromZone: 10,
        MoveType: 11,
        SpellID: 987,
        ToID: 7,
        ToPosition: 2,
        ToZone: 10
      })
    )

    expect(getMovePosition(event.to)).toBe(2)
    expect(event.options.sourceEvent.raw?.ToPosition).toBe(2)
  })

  it('公共区到公共区不填充手牌子区', () => {
    const event = normalizeWithSkillRules(
      protocolMove({
        CardCount: 5,
        CardIDs: [],
        FromID: 255,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 11,
        SpellID: 987,
        ToID: 6,
        ToZone: 10,
        ToZoneParam: 0
      })
    )

    expect(event.type).toBe('moveUnknown')
    expect(getMoveZone(event.to)).toBe('exchange')
    expect(getMoveZone(event.from)).toBe('pile')
    expect(getMoveSeat(event.to)).toBeNull()
    expect(getMoveSeat(event.from)).toBeNull()
    expect(getMoveSubZone(event.to)).toBeUndefined()
    expect(getMoveSubZone(event.from)).toBeUndefined()
  })

  it('天候牌堆同区单牌展示基础归一为 noop，留给技能装饰器建立范围候选', () => {
    const event = normalizeWithSkillRules(
      protocolMove({
        CardCount: 1,
        CardIDs: [18],
        FromID: 255,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 21,
        SpellID: 3903,
        ToID: 255,
        ToZone: 1,
        ToZoneParam: 0
      })
    )

    expect(event.type).toBe('noop')
  })

  it('CardIDs 为空时按 CardCount 保留暗牌数量', () => {
    const raw = protocolMove({
      CardIDs: [],
      CardCount: 3,
      FromZone: 1,
      ToZone: 5,
      ToID: 2,
      MoveType: 1
    })
    const event = normalizeWithSkillRules(raw)

    expect(event.cardIDs).toEqual([])
    expect(event.cardCount).toBe(3)
    expect(event.options.cardCount).toBe(3)
    expect(validateMoveEvent(raw)).not.toContainEqual(
      expect.objectContaining({ code: 'CARD_COUNT_MISMATCH' })
    )
  })

  it('归一化结果与诊断入口都保留完整协议契约，补丁只能修改声明字段', () => {
    type CoreFields = Omit<NormalizedMoveCardFields, 'SrcSeatID' | 'Label' | 'isSend'>
    expectTypeOf<CoreFields>().toEqualTypeOf<Required<CoreFields>>()
    expectTypeOf(validateMoveEvent).parameter(0).toEqualTypeOf<RawMoveCardEvent>()
    expectTypeOf<NormalizedMoveEvent['protocol']>().toEqualTypeOf<NormalizedMoveCardFields>()
    expectTypeOf<PatchedMoveCardFields['CardIDs']>().toEqualTypeOf<number[]>()
    expectTypeOf<NormalizedMoveEvent['cardIDs']>().toEqualTypeOf<readonly number[]>()
  })

  it('正确识别牌堆两端均为 255 的单牌同区展示谓词 isPileSingleCardShow', () => {
    expect(
      isPileSingleCardShow({
        MoveType: 21,
        CardCount: 1,
        FromID: 255,
        FromZone: 1,
        ToID: 255,
        ToZone: 1
      })
    ).toBe(true)

    expect(
      isPileSingleCardShow({
        MoveType: 21,
        CardCount: 2,
        FromID: 255,
        FromZone: 1,
        ToID: 255,
        ToZone: 1
      })
    ).toBe(false)
  })

  it('标准事件各层输出数值字段，来源和目标技能空间分别归一化', () => {
    const raw = protocolMove({
      CardIDs: [96],
      CardCount: 1,
      FromZone: 4,
      FromID: 0,
      FromZoneParam: 3370,
      FromPosition: POSITION_TOP,
      ToZone: 5,
      ToID: 2,
      ToZoneParam: 0,
      ToPosition: 2,
      MoveType: 8,
      SpellID: 3389,
      Label: '标记牌回手'
    })
    Object.freeze(raw)
    Object.freeze(raw.CardIDs)

    const event = normalizeWithSkillRules(raw)

    expect(event).toMatchObject({
      cardIDs: [96],
      cardCount: 1,
      moveType: 8,
      from: { type: 'player', seatID: 0, subZone: 'mark', markSpellID: 3370 },
      to: { type: 'player', seatID: 2, subZone: 'hand' },
      options: {
        cardCount: 1,
        moveType: 8,
        sourceEvent: { moveType: 8, label: '标记牌回手' }
      }
    })
    expect(event.raw).toBe(raw)
    expect(event.options.sourceEvent.raw).toBe(raw)
    expect(event.protocol).toBe(raw)
    expect(event.cardIDs).toBe(raw.CardIDs)
    expect(raw.CardIDs).toEqual([96])
    expect(raw.MoveType).toBe(8)
    expect(event.protocol).toMatchObject({
      CardCount: 1,
      FromZone: 4,
      FromZoneParam: 3370,
      ToZone: 5,
      ToZoneParam: 0,
      MoveType: 8,
      SpellID: 3389
    })
  })

  it.each([
    [1, 5, 1, 0, 'drawKnown'],
    [2, 9, 255, 0, 'shuffleDiscardIntoPile'],
    [1, 1, 21, 3903, 'noop'],
    [1, 1, 19, 7011, 'noop'],
    [1, 1, 21, 7011, 'showCards'],
    [5, 4, 8, 3370, 'moveToMark']
  ])('按数值协议字段分类事件：%s → %s / %s / %s', (FromZone, ToZone, MoveType, SpellID, type) => {
    const raw = protocolMove({
      CardIDs: [96],
      CardCount: 1,
      FromID: 255,
      ToID: 255,
      FromPosition: POSITION_TOP,
      ToPosition: POSITION_TOP,
      FromZone,
      ToZone,
      MoveType,
      SpellID
    })
    const event = normalizeWithSkillRules(raw)
    expect(event.type).toBe(type)
    expect(event.moveType).toBe(MoveType)
    expect(event.protocol).toMatchObject({ FromZone, ToZone, MoveType, SpellID })
    expect(event.options.sourceEvent.raw).toBe(raw)
  })

  it('标准事件直接引用协议，保留单张数组、匿名数组和无技能语义', () => {
    expect(
      normalizeWithSkillRules(protocolMove({ CardIDs: [0], CardCount: 1, SpellID: 0 })).protocol
    ).toMatchObject({
      CardIDs: [0],
      CardCount: 1,
      SpellID: 0
    })
    expect(
      normalizeWithSkillRules(protocolMove({ CardIDs: [96], CardCount: 1 })).protocol
    ).toMatchObject({
      CardIDs: [96],
      CardCount: 1,
      SpellID: 0
    })
    expect(
      normalizeWithSkillRules(protocolMove({ CardIDs: [], CardCount: 2 })).protocol
    ).toMatchObject({
      CardIDs: [],
      CardCount: 2
    })
  })

  it('标准事件直接引用只读协议及牌数组，保留零值', () => {
    const raw = Object.freeze(
      protocolMove({
        CardIDs: Object.freeze([1]),
        CardCount: 1,
        FromZone: 0,
        FromID: 255,
        ToZone: 1,
        ToID: 255,
        FromZoneParam: 0,
        ToZoneParam: 0,
        MoveType: 19,
        SpellID: 0
      })
    )
    const fields = normalizeWithSkillRules(raw).protocol
    expect(fields).toEqual(raw)
    expect(fields).toBe(raw)
    expect(fields.CardIDs).toBe(raw.CardIDs)
    expect(validateMoveEvent(fields)).toEqual([])
  })

  it('端点、位置或标记参数不同的同区消息不误判为展示', () => {
    expect(
      normalizeWithSkillRules(
        protocolMove({
          CardIDs: [96],
          FromZone: 5,
          ToZone: 5,
          FromID: 0,
          ToID: 1,
          MoveType: 19
        })
      ).type
    ).toBe('moveKnown')
    expect(
      normalizeWithSkillRules(
        protocolMove({
          CardIDs: [96],
          FromZone: 1,
          ToZone: 1,
          FromID: 255,
          ToID: 255,
          FromPosition: POSITION_TOP,
          ToPosition: POSITION_RANDOM,
          MoveType: 19
        })
      ).type
    ).toBe('moveKnown')
    expect(
      normalizeWithSkillRules(
        protocolMove({
          CardIDs: [96],
          FromZone: 4,
          ToZone: 4,
          FromID: 0,
          ToID: 0,
          FromZoneParam: 3370,
          ToZoneParam: 3389,
          MoveType: 19
        })
      ).type
    ).toBe('moveToMark')
  })
  it('同区展示分类只读取注入能力，不依赖具体技能 ID', () => {
    const raw = protocolMove({
      SpellID: 9901,
      FromZone: 1,
      ToZone: 1,
      FromID: 255,
      ToID: 255,
      MoveType: 21
    })
    expect(normalizeMoveEvent(raw).type).toBe('showCards')
    expect(normalizeMoveEvent(raw, raw, () => 'ignore').type).toBe('noop')
  })
})

describe('移动输入的只读直传契约', () => {
  it('Room 只接收只读 ID 数组，标准事件协议保持完整', () => {
    expectTypeOf<Parameters<Room['moveCards']>[0]>().toEqualTypeOf<readonly CardID[]>()
    expectTypeOf<NormalizedMoveEvent['protocol']>().toEqualTypeOf<Readonly<RawMoveCardEvent>>()
    expectTypeOf<NormalizedMoveEvent['cardIDs']>().toEqualTypeOf<readonly CardID[]>()
  })

  it('归一化和装饰保留协议来源，不修改只读输入', () => {
    const raw = Object.freeze(
      protocolMove({
        CardIDs: Object.freeze([0]),
        FromPosition: POSITION_RANDOM
      })
    )
    const patched = Object.freeze({
      ...raw,
      CardIDs: Object.freeze([96]),
      FromPosition: POSITION_TOP
    })

    const event = normalizeMoveEvent(patched, raw)
    const decorated = patchEvent(event, { cardIDs: [113] })

    expect(event.type).toBe('drawKnown')
    expect(event.protocol).toEqual(patched)
    expect(event.cardIDs).toEqual([96])
    expect(event.raw).toEqual(raw)
    expect(event.options.sourceEvent?.raw).toEqual(raw)
    expect(getMovePosition(event.from)).toBe(POSITION_TOP)
    expect(decorated.cardIDs).toEqual([113])
    expect(decorated.protocol).toEqual(patched)
    expect(decorated.raw).toEqual(raw)
    expect(patched.CardIDs).toEqual([96])
    expect(raw.CardIDs).toEqual([0])
  })

  it('明牌与匿名牌移动不修改输入数组，按协议张数更新手牌和牌堆', () => {
    const { controller, room } = createReadyControllerHarness({
      players: [{ SeatID: 0, ClientID: 100 }, { SeatID: 1 }],
      cardIDs: [1, 2, 3]
    })
    controller.setTrackerFirstHand(0)
    const knownIDs = Object.freeze([1])
    const hiddenIDs = Object.freeze([] as CardID[])

    expect(
      room.moveCards(knownIDs, {
        from: { type: 'public', zone: 'pile', position: POSITION_TOP },
        to: { type: 'player', seatID: 1, subZone: 'hand' },
        cardCount: 1
      })
    ).toBe(true)
    expect(
      room.moveCards(hiddenIDs, {
        from: { type: 'public', zone: 'pile', position: POSITION_TOP },
        to: { type: 'player', seatID: 1, subZone: 'hand' },
        cardCount: 1
      })
    ).toBe(true)

    expect(knownIDs).toEqual([1])
    expect(hiddenIDs).toEqual([])
    expect(room.getPlayer(1)?.observedHandCount).toBe(2)
    expect(room.zones.get('pile')?.cards).toHaveLength(1)
    controller.destroyTrackerRoom()
  })
  it.each([0, 7])('目标玩家 %s 在事件与摘要中都归一化到 to 端点', (toSeatID) => {
    const event = normalizeMoveEvent(protocolMove({ ToID: toSeatID }))
    const summary = summarizeMoveEvent(event)

    expect(getMoveSeat(event.to)).toBe(toSeatID)
    expect(getMoveSeat(summary.to)).toBe(toSeatID)
  })

  it('手牌使用到处理区保留来源座位，公共区不设置目标玩家', () => {
    const event = normalizeMoveEvent(
      protocolMove({
        CardIDs: [107],
        CardCount: 1,
        FromID: 7,
        FromZone: 5,
        FromPosition: 65282,
        ToID: 255,
        ToZone: 3,
        ToPosition: 65280,
        MoveType: 2,
        SpellID: 0
      })
    )

    expect(getMoveZone(event.to)).toBe('process')
    expect(getMoveSeat(event.from)).toBe(7)
    expect(getMoveSeat(event.to)).toBeNull()
  })

  it('Room 移动装饰器统一传递结构化 to 端点', () => {
    const { controller, room } = createReadyControllerHarness({
      players: [{ SeatID: 0, ClientID: 100 }, { SeatID: 1 }],
      cardIDs: [1, 2]
    })
    const handler = vi.fn()
    room.registerSkillPlugin({ id: 'test-endpoint', spellIDs: [42], decorateMove: handler })

    controller.syncTrackerMove(protocolMove({ CardIDs: [1], ToID: 1, SpellID: 42 }))

    expect(controller.getTrackedPlayerHandCardIDs(1)).toEqual([1])
    expect(handler).toHaveBeenCalledOnce()
    expect(handler.mock.calls[0][0]).toMatchObject({
      to: { type: 'player', seatID: 1, subZone: 'hand' }
    })
    controller.destroyTrackerRoom()
  })

  it('揭示 API 接收 seatID，传给 Room 时转为结构化 to 端点', () => {
    const { controller, room } = createReadyControllerHarness({
      players: [{ SeatID: 0, ClientID: 100 }, { SeatID: 1 }],
      cardIDs: [1, 2]
    })
    const moveCards = vi.spyOn(room, 'moveCards')

    controller.revealTrackerCards({ type: 'player', seatID: 1, fromZone: 'pile' }, [1])

    expect(moveCards).toHaveBeenCalledOnce()
    expect(moveCards.mock.calls[0][1]).toMatchObject({
      to: { type: 'player', seatID: 1, subZone: 'hand' }
    })
    expect(controller.getTrackedPlayerHandCardIDs(1)).toEqual([1])
    controller.destroyTrackerRoom()
  })
})

const returnMove = protocolMove({
  CardCount: 1,
  CardIDs: [1],
  FromID: 255,
  FromPosition: 65282,
  FromZone: 2,
  FromZoneParam: 0,
  MoveType: 15,
  SpellID: 3543,
  ToID: 255,
  ToPosition: 0,
  ToZone: 1,
  ToZoneParam: 0
})

describe('移动事件技能 ID', () => {
  it.each([{ CardIDs: [] }, { CardIDs: [1] }])(
    'CardIDs=$CardIDs 获得、揭示和转交分别保留本次动作技能',
    ({ CardIDs }) => {
      const { controller, room } = createReadyControllerHarness({
        seatIDs: [1, 3],
        cardIDs: [1, 2]
      })
      const placement = vi.spyOn(room.movement, 'moveKnownCardsForContext')
      controller.syncTrackerMove(
        protocolMove({ CardIDs, CardCount: 1, ToID: 3, MoveType: 18, SpellID: 3644 })
      )
      const slot = room.refreshPlayerSnapshot().find((card) => card.owner === 3)!
      expect(slot.isAnonymous).toBe(CardIDs.length === 0)
      expect(summarizeMoveContext(placement.mock.calls.at(-1)![0])).toMatchObject({
        triggerSpellID: 3644,
        targetHandSeat: 3
      })

      controller.revealTrackerCards(
        { type: 'player', seatID: 3, spellID: 42, handMoveCount: 0 },
        [1]
      )
      expect(room.cardIndex.get(1)).toBe(slot)
      expect(summarizeMoveContext(placement.mock.calls.at(-1)![0])).toMatchObject({
        triggerSpellID: 42,
        sourceHandSeat: 3,
        targetHandSeat: 3,
        handMoveCount: 0
      })
      expect(room.getPlayer(3)!.observedHandCount).toBe(1)

      controller.syncTrackerMove(
        protocolMove({
          CardIDs: [1],
          FromZone: 5,
          FromID: 3,
          ToID: 1,
          MoveType: 27,
          SpellID: 780
        })
      )
      expect(summarizeMoveContext(placement.mock.calls.at(-1)![0])).toMatchObject({
        triggerSpellID: 780,
        sourceHandSeat: 3,
        targetHandSeat: 1
      })
      expect(slot.getPossibleLocations()).toEqual([
        { type: 'player', seatID: 1, subZone: 'hand', spellID: null }
      ])
      expect(room.getPlayer(3)!.observedHandCount).toBe(0)
      expect(room.getPlayer(1)!.observedHandCount).toBe(1)
      expect(assertPileIdentityLedgerConsistency(room, 'moveEventSpellID')).toEqual([])
      controller.destroyTrackerRoom()
    }
  )

  it.each([3543, 0])('公共区移动保留协议 SpellID=%s，摘要与事件一致', (SpellID) => {
    const patched = { ...returnMove, SpellID }
    const event = normalizeMoveEvent(patched)

    expect(event.protocol).toBe(patched)
    expect(event).toMatchObject({
      type: 'returnToPile',
      from: { type: 'public', zone: 'discard', position: 65282 },
      to: { type: 'public', zone: 'pile', position: 0 },
      protocol: { SpellID }
    })
    expect(getMoveMarkSpellID(event.from)).toBeNull()
    expect(summarizeMoveEvent(event).triggerSpellID).toBe(SpellID)
  })

  it.each([
    {
      FromZone: 2,
      ToZone: 4,
      FromZoneParam: 0,
      ToZoneParam: 3370,
      spellID: 3370,
      fromSpellID: undefined
    },
    {
      FromZone: 4,
      ToZone: 1,
      FromZoneParam: 3370,
      ToZoneParam: 0,
      spellID: 3370,
      fromSpellID: 3370
    },
    {
      FromZone: 4,
      ToZone: 5,
      FromZoneParam: 3370,
      ToZoneParam: 0,
      spellID: 3543,
      fromSpellID: 3370
    }
  ])('标记端点 $FromZone->$ToZone 仍按区域参数映射，不被触发技能覆盖', (fields) => {
    const { spellID, fromSpellID, ...zones } = fields
    const event = normalizeMoveEvent({ ...returnMove, ...zones })

    expect(event.protocol.SpellID).toBe(3543)
    expect(getMoveCallbackSpellID(event, event.protocol.SpellID)).toBe(spellID)
    expect(getMoveMarkSpellID(event.from)).toBe(fromSpellID ?? null)
  })

  it('弃牌回牌堆底将技能传到 Room，但不把公共牌变成技能标记', () => {
    const debug = vi.fn()
    const errorSpy = createErrorSpy()
    const { controller } = createTrackerControllerHarness({
      logger: { debug, info: vi.fn(), warn: vi.fn() }
    })
    controller.initTrackerRoom()
    controller.initTrackerDeck([1, 2, 3])
    controller.syncTrackerMove(protocolMove({ CardIDs: [1], ToID: 255, ToZone: 2, MoveType: 4 }))
    const room = controller.getTrackerRoom()!
    const moveCards = vi.spyOn(room, 'moveCards')
    debug.mockClear()

    controller.syncTrackerMove(returnMove)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(moveCards).toHaveBeenCalledWith(
      [1],
      expect.objectContaining({
        triggerSpellID: 3543,
        to: { type: 'public', zone: 'pile', position: 0 }
      })
    )
    expect(debug).toHaveBeenCalledWith(
      '移动事件归一化',
      expect.objectContaining({
        triggerSpellID: 3543
      })
    )
    expect(room.zones.get('pile')?.cards[0].id).toBe(1)
    expect(room.cardIndex.get(1)?.spellID).toBeNull()
    expect(room.cardIndex.get(1)?.subZone).toBeNull()
    expect(room.zones.get('discard')?.cards).toHaveLength(0)
    controller.destroyTrackerRoom()
  })
})
