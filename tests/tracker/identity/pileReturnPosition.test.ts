import { getPileIdentitySnapshot } from '@/tracker/PileIdentityLedger'
import { describe, expect, it } from 'vitest'
import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import { normalizeTrackerMovePosition } from '@/tracker/protocol/protocolRules'
import {
  createErrorSpy,
  protocolMove,
  createReadyControllerHarness
} from '../helpers/trackerController'
import { assertPileIdentityLedgerConsistency } from '@/tracker/room/diagnostics'

function createHarness() {
  const errorSpy = createErrorSpy()
  const { controller, room } = createReadyControllerHarness({ seatIDs: [1], cardIDs: [17, 18, 19] })
  return { controller, room, pile: room.zones.get('pile')!, errorSpy }
}

describe('回堆位置与匿名身份', () => {
  it.each([{ cardIDs: [] }, { cardIDs: [17] }])('手气卡只需入口位置修正（%j）', ({ cardIDs }) => {
    const { controller, room, pile, errorSpy } = createHarness()
    controller.syncTrackerMove(protocolMove({ CardIDs: cardIDs, CardCount: 1 }))
    const raw = protocolMove({
      CardIDs: cardIDs,
      CardCount: 1,
      FromID: 1,
      FromZone: 5,
      ToID: 255,
      ToZone: 1,
      ToPosition: POSITION_TOP,
      MoveType: 19,
      SpellID: 0
    })
    const patched = { ...raw, ...normalizeTrackerMovePosition(raw) }
    expect(patched.ToPosition).toBe(POSITION_RANDOM)
    controller.syncTrackerMove(patched, raw)

    expect(pile.cards).toHaveLength(3)
    expect(pile.cards.every((card) => card.isAnonymous && !card.isKnown)).toBe(true)
    expect(room.getPlayer(1)!.cards).toHaveLength(0)
    expect(room.cardIndex.has(17)).toBe(false)
    expect(assertPileIdentityLedgerConsistency(room, 'test:shouqi-random-return')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('牌堆内真实随机重插也匿名化，但不增加物理张数', () => {
    const { controller, room, pile, errorSpy } = createHarness()
    controller.revealTrackerCards({ type: 'public', zoneName: 'pile' }, [17])
    const card = room.cardIndex.get(17)!
    controller.syncTrackerMove(
      protocolMove({
        CardIDs: [17],
        ToID: 255,
        ToZone: 1,
        ToPosition: POSITION_RANDOM,
        MoveType: 15,
        SpellID: 4567
      })
    )

    expect(pile.cards).toHaveLength(3)
    expect(card.isAnonymous).toBe(true)
    expect(room.cardIndex.has(17)).toBe(false)
    expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([])
    expect(assertPileIdentityLedgerConsistency(room, 'test:random-pile-reinsert')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([2, 5, 11])('普通技能从 %i 区随机回堆，无需额外匿名化选项', (fromZone) => {
    const { controller, room, pile, errorSpy } = createHarness()
    controller.syncTrackerMove(protocolMove({ CardIDs: [17], ToZone: fromZone }))
    const returnedCard = room.cardIndex.get(17)!
    const otherCards = [...pile.cards]

    controller.syncTrackerMove(
      protocolMove({
        CardIDs: [17],
        FromID: fromZone === 5 ? 1 : 255,
        FromZone: fromZone,
        FromPosition: POSITION_RANDOM,
        ToID: 255,
        ToZone: 1,
        ToPosition: POSITION_RANDOM,
        MoveType: 15,
        SpellID: 4567
      })
    )

    expect(pile.cards).toHaveLength(3)
    expect(pile.cards).toContain(returnedCard)
    expect(pile.cards.filter((card) => card !== returnedCard)).toEqual(otherCards)
    expect(pile.cards.every((card) => card.isAnonymous && !card.isKnown)).toBe(true)
    expect(room.cardIndex.has(17)).toBe(false)
    expect(room.unlocatedIdentities.has(17)).toBe(true)
    expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([])
    expect(assertPileIdentityLedgerConsistency(room, 'test:generic-random-return')).toEqual([])

    controller.syncTrackerMove(protocolMove({ CardIDs: [], CardCount: 1 }))
    expect(room.getPlayer(1)!.cards.every((card) => card.isAnonymous)).toBe(true)
    expect(room.cardIndex.has(17)).toBe(false)
    expect(assertPileIdentityLedgerConsistency(room, 'test:random-return-draw')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('无 CardIDs 的随机回堆也匿名化实际取到的已知弃牌实体', () => {
    const { controller, room, pile, errorSpy } = createHarness()
    controller.syncTrackerMove(protocolMove({ CardIDs: [17], ToZone: 2 }))
    const returnedCard = room.cardIndex.get(17)!

    controller.syncTrackerMove(
      protocolMove({
        CardIDs: [],
        CardCount: 1,
        FromZone: 2,
        FromPosition: POSITION_TOP,
        ToID: 255,
        ToZone: 1,
        ToPosition: POSITION_RANDOM,
        MoveType: 15,
        SpellID: 4567
      })
    )

    expect(pile.cards).toContain(returnedCard)
    expect(returnedCard.isAnonymous).toBe(true)
    expect(room.cardIndex.has(17)).toBe(false)
    expect(room.unlocatedIdentities.has(17)).toBe(true)
    expect(assertPileIdentityLedgerConsistency(room, 'test:inferred-random-return')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([
    { cardIDs: [], SpellID: 7180 },
    { cardIDs: [0], SpellID: 7180 },
    { cardIDs: [], SpellID: 4567 }
  ])(
    'MoveType=7 技能 $SpellID 弃牌堆全暗回顶 $cardIDs 不按端点确定具体身份',
    ({ cardIDs, SpellID }) => {
      const { controller, room, pile, errorSpy } = createHarness()
      controller.syncTrackerMove(protocolMove({ CardIDs: [17, 18], CardCount: 2, ToZone: 2 }))
      controller.revealTrackerCards({ type: 'public', zoneName: 'pile' }, [19])
      const originalPileCard = pile.cards[0]

      controller.syncTrackerMove(
        protocolMove({
          CardIDs: cardIDs,
          CardCount: 1,
          FromZone: 2,
          FromPosition: POSITION_RANDOM,
          ToID: 255,
          ToZone: 1,
          ToPosition: POSITION_TOP,
          MoveType: 7,
          SpellID
        })
      )

      expect(pile.cards).toHaveLength(2)
      expect(pile.cards[0]).toBe(originalPileCard)
      expect(pile.cards[0]).toMatchObject({ id: 19, isKnown: true })
      expect(pile.cards.at(-1)!.isAnonymous).toBe(true)
      expect(pile.cards.at(-1)!.isKnown).toBe(false)
      expect(room.getPublicZone('discard').cards).toHaveLength(1)
      expect(room.getPublicZone('discard').cards[0].isAnonymous).toBe(true)
      expect(room.unlocatedIdentities.has(17)).toBe(true)
      expect(room.unlocatedIdentities.has(18)).toBe(true)
      expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([19])
      expect(assertPileIdentityLedgerConsistency(room, 'test:anonymous-discard-return')).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
    }
  )

  it('MoveType=7 明牌回顶保留协议身份与顺序', () => {
    const { controller, room, pile, errorSpy } = createHarness()
    controller.syncTrackerMove(protocolMove({ CardIDs: [17, 18], CardCount: 2, ToZone: 2 }))
    controller.syncTrackerMove(
      protocolMove({
        CardIDs: [18, 17],
        CardCount: 2,
        FromZone: 2,
        FromPosition: POSITION_RANDOM,
        ToID: 255,
        ToZone: 1,
        ToPosition: POSITION_TOP,
        MoveType: 7,
        SpellID: 7180
      })
    )

    expect(pile.cards.slice(-2).map((card) => card.id)).toEqual([18, 17])
    expect(pile.cards.slice(-2).every((card) => card.isKnown)).toBe(true)
    expect(room.getPublicZone('discard').cards).toEqual([])
    expect(assertPileIdentityLedgerConsistency(room, 'test:known-discard-return')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('此前弃牌堆暗取后，震寰数量失配的回顶及后续暗摸始终保持匿名', () => {
    const { controller, room, pile, errorSpy } = createHarness()
    controller.syncTrackerMove(protocolMove({ CardIDs: [17, 18], CardCount: 2, ToZone: 2 }))
    room.cardIndex.get(17)!.type = 1
    room.cardIndex.get(18)!.type = 3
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
    controller.dispatchSkillProtocolEvent({
      type: 'useSpell',
      message: { SpellID: 7180, SeatID: 1, Params: [30, 0], isSend: 0 }
    })
    expect(room.getPublicZone('discard').cards).toHaveLength(2)
    controller.syncTrackerMove(
      protocolMove({
        CardIDs: [],
        CardCount: 1,
        FromZone: 2,
        FromPosition: POSITION_RANDOM,
        ToID: 255,
        ToZone: 1,
        ToPosition: POSITION_TOP,
        MoveType: 7,
        SpellID: 7180
      })
    )

    expect(pile.cards).toHaveLength(2)
    expect(pile.cards.every((card) => card.isAnonymous && !card.isKnown)).toBe(true)
    expect(room.readSkillState(7180)).toBeUndefined()
    controller.syncTrackerMove(protocolMove({ CardIDs: [], CardCount: 1 }))
    expect(room.getPlayer(1)!.knownHandCards).toEqual([])
    expect(room.getPlayer(1)!.unknownCardCount).toBe(2)
    expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([])
    expect(assertPileIdentityLedgerConsistency(room, 'test:uncertain-zhenhuan-return')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([POSITION_BOTTOM, POSITION_TOP, 1])(
    '来源随机但目标精确为 %i 时保留实体身份',
    (position) => {
      const { controller, room, pile, errorSpy } = createHarness()
      controller.syncTrackerMove(protocolMove({ CardIDs: [17], ToZone: 2 }))
      const returnedCard = room.cardIndex.get(17)!

      controller.syncTrackerMove(
        protocolMove({
          CardCount: 1,
          CardIDs: [17],
          FromID: 255,
          FromPosition: POSITION_RANDOM,
          FromZone: 2,
          FromZoneParam: 0,
          MoveType: 15,
          SpellID: 3543,
          ToID: 255,
          ToPosition: position,
          ToZone: 1,
          ToZoneParam: 0
        })
      )

      expect(pile.cards[position === POSITION_TOP ? 2 : position]).toBe(returnedCard)
      expect(returnedCard).toMatchObject({ id: 17, location: 'pile', isKnown: true })
      expect(room.cardIndex.get(17)).toBe(returnedCard)
      expect(room.unlocatedIdentities.has(17)).toBe(false)
      expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([17])
      expect(assertPileIdentityLedgerConsistency(room, 'test:exact-return')).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
    }
  )

  it('743 无 CardIDs 的暗手牌回到牌顶，不误判为随机入堆', () => {
    const { controller, room, pile, errorSpy } = createHarness()
    controller.syncTrackerMove(protocolMove({ CardIDs: [], CardCount: 1 }))
    const returnedCard = room.getPlayer(1)!.cards[0]

    controller.syncTrackerMove(
      protocolMove({
        CardCount: 1,
        CardIDs: [],
        FromID: 1,
        FromPosition: POSITION_RANDOM,
        FromZone: 5,
        FromZoneParam: 0,
        MoveType: 15,
        SpellID: 743,
        ToID: 255,
        ToPosition: POSITION_TOP,
        ToZone: 1,
        ToZoneParam: 0
      })
    )

    expect(pile.cards).toHaveLength(3)
    expect(room.getPlayer(1)!.cards).toHaveLength(0)
    expect(pile.cards.at(-1)).toBe(returnedCard)
    expect(returnedCard.isAnonymous).toBe(true)
    expect(assertPileIdentityLedgerConsistency(room, 'test:743-top-return')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })
})
