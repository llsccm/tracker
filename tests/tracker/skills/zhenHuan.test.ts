import { afterEach, describe, expect, it, vi } from 'vitest'
import { POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import type { Room } from '@/tracker/Room'
import { assertPileIdentityLedgerConsistency } from '@/tracker/room/diagnostics'
import { moveContext } from '../helpers/moveContext'
import {
  createErrorSpy,
  createReadyControllerHarness,
  protocolMove
} from '../helpers/trackerController'

const discardMetadata = [
  { id: 11, type: 1, color: 1 },
  { id: 12, type: 3, color: 3 },
  { id: 13, type: 2, color: 2 },
  { id: 14, type: 1, color: 4 },
  { id: 15, type: 2, color: 1 },
  { id: 16, type: 3, color: 3 }
]
const rooms: Room[] = []

afterEach(() => {
  rooms.splice(0).forEach((room) => room.destroy())
  vi.restoreAllMocks()
})

function createHarness(metadata = discardMetadata) {
  const errorSpy = createErrorSpy()
  const discardIDs = metadata.map((card) => card.id)
  const harness = createReadyControllerHarness({
    seatIDs: [1, 3],
    cardIDs: [...discardIDs, 99, 100],
    discardIDs
  })
  rooms.push(harness.room)
  metadata.forEach((metadata) => {
    const card = harness.room.cardIndex.get(metadata.id)!
    card.color = metadata.color
    card.type = metadata.type
  })
  return { ...harness, errorSpy }
}

function useSpell(rank = 30) {
  return {
    type: 'useSpell' as const,
    message: {
      SpellID: 7180,
      SeatID: 3,
      SkillOwerSeatID: 3,
      EffectIndex: 0,
      Params: [rank, 0],
      CardIDs: [],
      card_count: 0,
      isSend: 0
    }
  }
}

function returnMove(cardIDs: number[] = Array(6).fill(0), cardCount = 6) {
  return moveContext({
    CardIDs: cardIDs,
    CardCount: cardCount,
    FromID: 255,
    FromPosition: POSITION_RANDOM,
    FromZone: 2,
    FromZoneParam: 0,
    MoveType: 7,
    SpellID: 7180,
    ToID: 255,
    ToPosition: POSITION_TOP,
    ToZone: 1,
    ToZoneParam: 0
  })
}

// 独立枚举字典序，验证查表编号与宿主的排列编号对应。
function permutations(values: number[]): number[][] {
  if (values.length === 0) return [[]]
  return values.flatMap((value, index) =>
    permutations(values.filter((_, candidateIndex) => candidateIndex !== index)).map((tail) => [
      value,
      ...tail
    ])
  )
}

const orders = [
  ...permutations([1, 2, 3, 4]).map((groups, index) => ({
    rank: index + 1,
    field: 'color' as const,
    groups
  })),
  ...permutations([1, 2, 3]).map((groups, index) => ({
    rank: index + 25,
    field: 'type' as const,
    groups
  }))
]

describe('震寰暗牌回顶', () => {
  it.each(orders)(
    '编号 $rank 按 $field 循环取牌，同组先弃的牌位于顶部',
    ({ rank, field, groups }) => {
      const { controller, room, errorSpy } = createHarness()
      const originalPile = [...room.getPublicZone('pile').cards]
      const occurrences = new Map<number, number>()
      const expectedTopDown = discardMetadata
        .map((card) => {
          const round = occurrences.get(card[field]) ?? 0
          occurrences.set(card[field], round + 1)
          return { id: card.id, round, priority: groups.indexOf(card[field]) }
        })
        .sort((left, right) => left.round - right.round || left.priority - right.priority)
        .map((card) => card.id)
      const { raw } = returnMove()

      controller.dispatchSkillProtocolEvent(useSpell(rank))
      controller.syncTrackerMove(raw)

      const pile = room.getPublicZone('pile').cards
      expect(pile.slice(0, originalPile.length)).toEqual(originalPile)
      expect(
        pile
          .slice(originalPile.length)
          .reverse()
          .map((card) => card.id)
      ).toEqual(expectedTopDown)
      expect(pile.slice(originalPile.length).every((card) => card.isKnown)).toBe(true)
      expect(room.getPublicZone('discard').cards).toEqual([])
      expect(room.readSkillState(7180)).toBeUndefined()
      expect(raw.CardIDs).toEqual(Array(6).fill(0))
      expect(raw.FromPosition).toBe(POSITION_RANDOM)
      expect(raw.ToPosition).toBe(POSITION_TOP)
      expect(assertPileIdentityLedgerConsistency(room, 'test:zhenhuan-return')).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
    }
  )

  it('Params [30, 0] 的空 CardIDs 回顶后，后续暗摸依次获得装备、锦囊、基本', () => {
    const { controller, room, errorSpy } = createHarness()
    controller.dispatchSkillProtocolEvent(useSpell())
    controller.syncTrackerMove(returnMove([]).raw)

    expect(
      room
        .getPublicZone('pile')
        .cards.slice(-6)
        .reverse()
        .map((card) => card.id)
    ).toEqual([12, 13, 11, 16, 15, 14])
    controller.syncTrackerMove(protocolMove({ CardIDs: [], CardCount: 1 }))
    expect(room.getPlayer(1)!.knownHandCards.map((card) => card.id)).toEqual([12])
    controller.syncTrackerMove(protocolMove({ CardIDs: [], CardCount: 1 }))
    expect(
      room
        .getPlayer(1)!
        .knownHandCards.map((card) => card.id)
        .sort((a, b) => a - b)
    ).toEqual([12, 13])
    controller.syncTrackerMove(protocolMove({ CardIDs: [], CardCount: 1 }))
    expect(
      room
        .getPlayer(1)!
        .knownHandCards.map((card) => card.id)
        .sort((a, b) => a - b)
    ).toEqual([11, 12, 13])
    expect(assertPileIdentityLedgerConsistency(room, 'test:zhenhuan-draw')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('离开弃牌堆后重新弃入的同类牌，按本次入堆时间排在后面', () => {
    const { controller, room, errorSpy } = createHarness()
    controller.dispatchSkillProtocolEvent(useSpell())
    controller.syncTrackerMove(
      protocolMove({ CardIDs: [11], FromZone: 2, ToID: 1, ToZone: 5, MoveType: 18 })
    )
    controller.syncTrackerMove(
      protocolMove({ CardIDs: [11], FromID: 1, FromZone: 5, ToID: 255, ToZone: 2, MoveType: 16 })
    )
    controller.syncTrackerMove(returnMove().raw)

    expect(
      room
        .getPublicZone('pile')
        .cards.slice(-6)
        .reverse()
        .map((card) => card.id)
    ).toEqual([12, 13, 14, 16, 15, 11])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([
    {
      name: '装备先耗尽后继续轮询锦囊和基本',
      types: [1, 3, 2, 1, 2, 2],
      expected: [12, 13, 11, 15, 14, 16]
    },
    {
      name: '装备组为空时从锦囊开始轮询，最后继续取剩余锦囊',
      types: [1, 2, 2, 1, 2, 2],
      expected: [12, 11, 13, 14, 15, 16]
    },
    {
      name: '仅有装备时每轮取最早剩余的一张',
      types: [3, 3, 3, 3, 3, 3],
      expected: [11, 12, 13, 14, 15, 16]
    }
  ])('$name', ({ types, expected }) => {
    const metadata = discardMetadata.map((card, index) => ({ ...card, type: types[index] }))
    const { controller, room, errorSpy } = createHarness(metadata)
    controller.dispatchSkillProtocolEvent(useSpell())
    controller.syncTrackerMove(returnMove().raw)

    expect(
      room
        .getPublicZone('pile')
        .cards.slice(-6)
        .reverse()
        .map((card) => card.id)
    ).toEqual(expected)
    expect(room.getPublicZone('discard').cards).toEqual([])
    expect(assertPileIdentityLedgerConsistency(room, 'test:zhenhuan-exhausted-groups')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('没有技能确认通知时保持原始暗牌消息', () => {
    const { room } = createHarness()
    const { patched, raw } = returnMove([])
    room.beforeNormalizeMove(patched, raw)
    expect(patched.CardIDs).toEqual([])
  })

  it('发动者或同阵营的明牌回堆顺序以协议为准，并消费暂存状态', () => {
    const { controller, room, errorSpy } = createHarness()
    controller.dispatchSkillProtocolEvent({
      ...useSpell(),
      message: { ...useSpell().message, SeatID: 1, SkillOwerSeatID: 1 }
    })
    const authoritativeIDs = [16, 15, 14, 13, 12, 11]
    controller.syncTrackerMove(returnMove(authoritativeIDs).raw)

    expect(
      room
        .getPublicZone('pile')
        .cards.slice(-6)
        .map((card) => card.id)
    ).toEqual(authoritativeIDs)
    expect(room.readSkillState(7180)).toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('含正 ID 的消息保留原始牌列表，不根据弃牌堆替换', () => {
    const { controller, room } = createHarness()
    controller.dispatchSkillProtocolEvent(useSpell())
    const { patched, raw } = returnMove([16, 0, 0, 0, 0, 0])
    room.beforeNormalizeMove(patched, raw)

    expect(patched.CardIDs).toEqual([16, 0, 0, 0, 0, 0])
    expect(room.readSkillState(7180)).toBeUndefined()
  })

  it('弃牌堆含未识别身份时不补造完整牌序，并消费本次状态', () => {
    const { controller, room, errorSpy } = createHarness()
    controller.syncTrackerMove(
      protocolMove({ CardIDs: [], CardCount: 1, ToID: 255, ToZone: 2, MoveType: 16 })
    )
    controller.dispatchSkillProtocolEvent(useSpell())
    const { patched, raw } = returnMove(Array(7).fill(0), 7)
    room.beforeNormalizeMove(patched, raw)

    expect(room.getPublicZone('discard').cards).toHaveLength(7)
    expect(patched.CardIDs).toEqual(Array(7).fill(0))
    expect(room.readSkillState(7180)).toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('此前从弃牌堆暗取后，即使已识别牌数恰好等于洗入张数也不能补全', () => {
    const { controller, room, errorSpy } = createHarness()
    controller.syncTrackerMove(
      protocolMove({ CardIDs: [], CardCount: 1, ToID: 255, ToZone: 2, MoveType: 16 })
    )
    controller.syncTrackerMove(
      protocolMove({
        CardIDs: [],
        CardCount: 1,
        FromZone: 2,
        FromPosition: POSITION_RANDOM,
        ToID: 1,
        ToZone: 5,
        MoveType: 18,
        SpellID: 4023
      })
    )
    expect(room.getPublicZone('discard').cards).toHaveLength(7)
    expect(room.getPlayer(1)!.unknownCardCount).toBe(1)

    controller.dispatchSkillProtocolEvent(useSpell())
    const { patched, raw } = returnMove()
    room.beforeNormalizeMove(patched, raw)

    expect(patched.CardIDs).toEqual(Array(6).fill(0))
    expect(room.readSkillState(7180)).toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('牌堆重新初始化时清理尚未用于回顶的排序', () => {
    const { controller, room } = createHarness()
    controller.dispatchSkillProtocolEvent(useSpell(30))
    expect(room.readSkillState(7180)).toBeDefined()

    controller.initTrackerDeck([11, 12, 13, 14, 15, 16, 99, 100])
    expect(room.readSkillState(7180)).toBeUndefined()
  })
})
