import { POSITION_TOP } from '@/tracker/candidate/cardPositions'
import { describe, expect, it, vi } from 'vitest'
import { createLocationCandidateKey } from '@/tracker/candidate/locationCandidate'
import { normalizeMoveEvent } from '@/tracker/protocol/MoveEventNormalizer'
import type { Room } from '@/tracker/Room'
import { getPlayerHandCardsBySeat } from '@/tracker/room/movement/sourceQueries'
import { createTestRoom, getCard } from '../helpers/room'
import { protocolMove, createReadyControllerHarness } from '../helpers/trackerController'
import { trackerLogger } from '@/utils/logger'
import { assertPileIdentityLedgerConsistency } from '@/tracker/room/diagnostics'
import { getCandidateHandSlotCount } from '@/tracker/model/Player'

/** 复现“第三视角观测标记区暗牌进入手牌”的原始协议。 */
function moveHiddenMarkToHand(
  room: Room,
  options: {
    fromSeatID: number
    toSeatID: number
    fromZoneParam: number
    spellID: number
    count?: number
  }
) {
  const event = normalizeMoveEvent({
    CardCount: options.count ?? 1,
    CardIDs: [],
    FromID: options.fromSeatID,
    FromPosition: 65282,
    FromZone: 4,
    FromZoneParam: options.fromZoneParam,
    MoveType: 27,
    SpellID: options.spellID,
    ToID: options.toSeatID,
    ToPosition: 65280,
    ToZone: 5,
    ToZoneParam: 0
  })
  room.moveCards(event.cardIDs, {
    ...event.options,
    from: event.from,
    to: event.to,
    triggerSpellID: event.protocol.SpellID
  })
}

function bindMarkCards(room: Room, cardIDs: number[], seatID: number, spellID: number) {
  const cards = cardIDs.map((cardID) => getCard(room, cardID)!)
  room.clearCardsFromPublicZones(cards)
  cards.forEach((card) => card.bindCandidates([seatID], 'mark', spellID, { known: true }))
  return cards
}

describe('标记区暗牌进入手牌', () => {
  it('标记候选接管后随机手牌传播失败仍保留接管标记', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2], seatIDs: [1, 2] })
    const cards = bindMarkCards(room, [1, 2], 1, 700)
    const event = normalizeMoveEvent(
      protocolMove({
        CardIDs: [],
        CardCount: 1,
        FromZone: 4,
        FromID: 1,
        FromZoneParam: 700,
        ToZone: 5,
        ToID: 2,
        MoveType: 27
      })
    )
    const context = room.movement.createMoveContext(event.cardIDs, {
      ...event.options,
      from: event.from,
      to: event.to,
      forceRandomHandTransferCandidates: true
    })

    room.movement.applyMoveCandidatePropagation(context)

    expect(context.skipUnknownMovement).toBe(true)
    expect(
      cards.every((card) =>
        card
          .getPossibleLocations()
          .some(
            (candidate) =>
              candidate.type === 'player' && candidate.seatID === 2 && candidate.subZone === 'hand'
          )
      )
    ).toBe(true)
  })

  it.each([{ discardIDs: [92, 111, 96] }, { discardIDs: [96, 92, 111] }])(
    '控制器按手牌协议弃置标记候选与匿名手牌，不受揭示顺序影响：$discardIDs',
    ({ discardIDs }) => {
      const { controller, room } = createReadyControllerHarness({
        players: [{ SeatID: 0, ClientID: 100 }, { SeatID: 3 }],
        cardIDs: [92, 111, 96, 97, 31275]
      })
      const warnSpy = vi.spyOn(trackerLogger, 'warn').mockImplementation(() => {})
      try {
        controller.syncTrackerMove(
          protocolMove({
            CardIDs: [96, 97],
            CardCount: 2,
            ToZone: 4,
            ToID: 0,
            ToZoneParam: 3657,
            SpellID: 3657,
            MoveType: 19
          })
        )
        controller.syncTrackerMove(protocolMove({ CardIDs: [], CardCount: 2, ToID: 3 }))
        controller.syncTrackerMove(protocolMove({ CardIDs: [31275], ToZone: 6, ToID: 3 }))
        const anonymousHand = getPlayerHandCardsBySeat(room, 3).filter((card) => card.isAnonymous)
        expect(anonymousHand).toHaveLength(2)
        controller.syncTrackerMove(
          protocolMove({
            CardIDs: [],
            CardCount: 1,
            FromID: 0,
            FromZone: 4,
            FromZoneParam: 3657,
            FromPosition: 65282,
            MoveType: 27,
            SpellID: 3658,
            ToID: 3
          })
        )
        const candidate = room.cardIndex.get(96)!
        expect(candidate.subZone).toBe('mark')
        expect(candidate.getPossibleLocations()).toEqual(
          expect.arrayContaining([
            { type: 'player', seatID: 0, subZone: 'mark', spellID: 3657 },
            { type: 'player', seatID: 3, subZone: 'hand', spellID: null }
          ])
        )
        expect(room.getPlayer(3).observedHandCount).toBe(3)

        controller.syncTrackerMove(
          protocolMove({
            CardIDs: [31275],
            FromID: 3,
            FromZone: 6,
            FromPosition: 65282,
            MoveType: 4,
            ToID: 255,
            ToZone: 12
          })
        )
        expect(room.getPlayer(3).observedHandCount).toBe(3)
        const entityCountBefore = room.cards.length
        controller.syncTrackerMove(
          protocolMove({
            CardIDs: discardIDs,
            CardCount: 3,
            FromID: 3,
            FromZone: 5,
            FromPosition: 65282,
            MoveType: 4,
            ToID: 255,
            ToZone: 2
          })
        )

        expect(room.cards).toHaveLength(entityCountBefore)
        expect(room.zones.get('discard')!.cards.map((card) => card.id)).toEqual(discardIDs)
        expect(anonymousHand).toContain(room.cardIndex.get(92))
        expect(anonymousHand).toContain(room.cardIndex.get(111))
        expect(room.getPlayer(3).observedHandCount).toBe(0)
        expect(getPlayerHandCardsBySeat(room, 3)).toEqual([])
        expect(room.cardIndex.get(97)).toMatchObject({
          location: 'player',
          owner: 0,
          subZone: 'mark',
          spellID: 3657
        })
        expect(
          room.locationIndex.markBySeatAndSpell
            .get(0)
            ?.get(3657)
            ?.map((card) => card.id)
        ).toEqual([97])
        expect(assertPileIdentityLedgerConsistency(room, 'test:mark-to-hand-discard')).toEqual([])
        expect(warnSpy).not.toHaveBeenCalled()
      } finally {
        warnSpy.mockRestore()
        controller.destroyTrackerRoom()
      }
    }
  )

  it('可见牌多于协议张数时建立标记/手牌双边候选', () => {
    const { room } = createTestRoom({ cardIDs: [11, 12], seatIDs: [0, 3] })
    const [firstMark, secondMark] = bindMarkCards(room, [11, 12], 0, 3657)

    moveHiddenMarkToHand(room, { fromSeatID: 0, toSeatID: 3, fromZoneParam: 3657, spellID: 3658 })

    const markKey = createLocationCandidateKey({
      type: 'player',
      seatID: 0,
      subZone: 'mark',
      spellID: 3657
    })
    const handKey = createLocationCandidateKey({
      type: 'player',
      seatID: 3,
      subZone: 'hand',
      spellID: null
    })

    // 两张可见牌都保留原标记候选，并新增目标手牌候选；不能被“挑一张”固定。
    ;[firstMark, secondMark].forEach((card) => {
      expect(card.isKnown).toBe(true)
      expect(card.hasLocationCandidate(markKey)).toBe(true)
      expect(card.hasLocationCandidate(handKey)).toBe(true)
    })

    // 3 号位候选手牌区应展示这两张候选，数量约束由组内 hand 名额承担。
    expect(room.locationIndex.candidateHandBySeat.get(3) ?? []).toHaveLength(2)
    expect(getPlayerHandCardsBySeat(room, 3)).toHaveLength(0)

    const group = Array.from(room.constraintGroups.values()).find(
      (item) => item.cards.has(firstMark) && item.expectedSlotsByLocation.size === 2
    )
    expect(group?.expectedSlotsByLocation.get(markKey)).toEqual({ min: 1, max: 1 })
    expect(group?.expectedSlotsByLocation.get(handKey)).toEqual({ min: 1, max: 1 })
  })

  it.each([
    { markIDs: [11, 12], count: 1, withOldGroup: false },
    { markIDs: [11, 12], count: 2, withOldGroup: false },
    { markIDs: [11], count: 1, withOldGroup: false },
    { markIDs: [11, 12], count: 1, withOldGroup: true }
  ])(
    '缺少全空间精确组时保留全部弱候选，不按身份数取牌：$markIDs/$count/$withOldGroup',
    ({ markIDs, count, withOldGroup }) => {
      const { room } = createTestRoom({ cardIDs: [11, 12, 21], seatIDs: [0, 1, 2, 3] })
      const markCards = bindMarkCards(room, markIDs, 0, 3657)
      const mark = { type: 'player' as const, seatID: 0, subZone: 'mark' as const, spellID: 3657 }
      const priorHand = {
        type: 'player' as const,
        seatID: 2,
        subZone: 'hand' as const,
        spellID: null
      }
      const markKey = createLocationCandidateKey(mark)
      const priorHandKey = createLocationCandidateKey(priorHand)
      const targetHandKey = createLocationCandidateKey({
        type: 'player',
        seatID: 3,
        subZone: 'hand',
        spellID: null
      })
      const [weakCard] = markCards
      weakCard.setLocationCandidates([mark, priorHand])

      const [otherMark] = bindMarkCards(room, [21], 1, 3657)
      const otherMarkKey = createLocationCandidateKey({
        type: 'player',
        seatID: 1,
        subZone: 'mark',
        spellID: 3657
      })
      const oldGroup = withOldGroup
        ? room.createConstraintGroup({
            cards: [weakCard, otherMark],
            expectedSlotsByLocation: new Map([
              [markKey, { min: 0, max: 1 }],
              [otherMarkKey, { min: 1, max: 1 }]
            ])
          })
        : null

      moveHiddenMarkToHand(room, {
        fromSeatID: 0,
        toSeatID: 3,
        fromZoneParam: 3657,
        spellID: 3658,
        count
      })

      markCards.forEach((card) => {
        expect(card.hasLocationCandidate(markKey)).toBe(true)
        expect(card.hasLocationCandidate(targetHandKey)).toBe(true)
        expect(card.isKnown).toBe(true)
      })
      expect(weakCard.hasLocationCandidate(priorHandKey)).toBe(true)
      expect(room.locationIndex.candidateHandBySeat.get(3)).toHaveLength(markCards.length)
      expect(room.getPlayer(3)!.knownHandCards).toEqual([])
      expect(room.getPlayer(3)!.observedHandCount).toBe(count)
      const group = Array.from(room.constraintGroups.values()).find((item) =>
        markCards.every((card) => item.cards.has(card))
      )!
      expect(new Set(group.cards)).toEqual(new Set(markCards))
      expect(group.expectedSlotsByLocation.size).toBe(0)
      if (oldGroup) {
        expect(Array.from(oldGroup.cards)).toEqual([otherMark])
        expect(oldGroup.expectedSlotsByLocation.get(otherMarkKey)).toEqual({ min: 1, max: 1 })
        expect(otherMark.owner).toBe(1)
        expect(otherMark.subZone).toBe('mark')
      }
    }
  )

  it('连续暗交同一标记空间时累计各目标手牌候选', () => {
    const { room } = createTestRoom({ cardIDs: [11, 12, 13], seatIDs: [2, 4, 6] })
    const markCards = bindMarkCards(room, [11, 12, 13], 6, 3657)
    const targets = [6, 2, 4]

    targets.forEach((toSeatID) => {
      moveHiddenMarkToHand(room, {
        fromSeatID: 6,
        toSeatID,
        fromZoneParam: 3657,
        spellID: 3658
      })
    })

    const markKey = createLocationCandidateKey({
      type: 'player',
      seatID: 6,
      subZone: 'mark',
      spellID: 3657
    })
    const handKeys = targets.map((seatID) =>
      createLocationCandidateKey({
        type: 'player',
        seatID,
        subZone: 'hand',
        spellID: null
      })
    )

    markCards.forEach((card) => {
      expect(card.hasLocationCandidate(markKey)).toBe(false)
      handKeys.forEach((handKey) => {
        expect(card.hasLocationCandidate(handKey)).toBe(true)
      })
    })

    targets.forEach((seatID) => {
      expect(room.locationIndex.candidateHandBySeat.get(seatID) ?? []).toHaveLength(3)
    })

    const group = Array.from(room.constraintGroups.values()).find((item) =>
      markCards.every((card) => item.cards.has(card))
    )
    expect(group?.expectedSlotsByLocation.get(markKey)).toEqual({ min: 0, max: 0 })
    handKeys.forEach((handKey) => {
      expect(group?.expectedSlotsByLocation.get(handKey)).toEqual({ min: 1, max: 1 })
    })
  })

  it('标记区只有唯一可见牌时仍按唯一解取出', () => {
    const { room } = createTestRoom({ cardIDs: [11, 12], seatIDs: [0, 3] })
    const [onlyMark] = bindMarkCards(room, [11], 0, 3657)

    moveHiddenMarkToHand(room, { fromSeatID: 0, toSeatID: 3, fromZoneParam: 3657, spellID: 3658 })

    expect(onlyMark.location).toBe('player')
    expect(onlyMark.subZone).toBe('hand')
    expect(onlyMark.seats.has(3)).toBe(true)
    expect(onlyMark.isKnown).toBe(true)
  })

  it('暗置交出的牌从手牌离开后不制造标记区幽灵占位', () => {
    const { room } = createTestRoom({ cardIDs: [11, 12], seatIDs: [0, 3] })
    const [firstMark, secondMark] = bindMarkCards(room, [11, 12], 0, 3657)

    moveHiddenMarkToHand(room, { fromSeatID: 0, toSeatID: 3, fromZoneParam: 3657, spellID: 3658 })

    // 真实被交出的那张从 3 号位手牌弃置：协议明牌来源为 hand，本地仍记在 mark。
    room.moveCards([12], {
      from: { type: 'player', seatID: 3, subZone: 'hand' },
      to: { type: 'public', zone: 'discard', position: POSITION_TOP },
      cardCount: 1,
      sourceEvent: { type: 'test:hand-discard' }
    })

    expect(secondMark.location).toBe('discard')
    expect(firstMark.location).toBe('player')
    expect(firstMark.subZone).toBe('mark')
    expect(firstMark.seats.has(0)).toBe(true)

    const markEntities = room.cards.filter(
      (card) => card.location === 'player' && card.subZone === 'mark'
    )
    expect(markEntities).toHaveLength(1)
    expect(markEntities[0]?.id).toBe(11)
    expect(getPlayerHandCardsBySeat(room, 3)).toHaveLength(0)

    // 参与牌离场后只剩唯一候选，数量约束应该收敛成确定标记牌。
    const handKey = createLocationCandidateKey({
      type: 'player',
      seatID: 3,
      subZone: 'hand',
      spellID: null
    })
    expect(firstMark.hasLocationCandidate(handKey)).toBe(false)
  })

  it('标记区交牌后替换旧数量约束并保留目标手牌候选', () => {
    const { room } = createTestRoom({ cardIDs: [11, 12, 21], seatIDs: [0, 3] })
    const [firstMark, secondMark] = bindMarkCards(room, [11, 12], 0, 3657)
    const markKey = createLocationCandidateKey({
      type: 'player',
      seatID: 0,
      subZone: 'mark',
      spellID: 3657
    })
    const handKey = createLocationCandidateKey({
      type: 'player',
      seatID: 3,
      subZone: 'hand',
      spellID: null
    })

    // 模拟暗置标记区账本已建的组：candidateSeats 只含标记座位 0。
    room.createConstraintGroup({
      cards: [firstMark, secondMark],
      candidateSeats: [0],
      expectedSlotsByLocation: new Map([[markKey, 2]]),
      known: true,
      sourceEvent: { type: 'test:hiddenMarkLedger' }
    })

    moveHiddenMarkToHand(room, { fromSeatID: 0, toSeatID: 3, fromZoneParam: 3657, spellID: 3658 })

    // 原来的 mark=2 已经过期，新组应表达 mark=1、hand@3=1。
    ;[firstMark, secondMark].forEach((card) => {
      expect(card.seats.has(3)).toBe(true)
      expect(card.hasLocationCandidate(markKey)).toBe(true)
      expect(card.hasLocationCandidate(handKey)).toBe(true)
    })
    expect(room.locationIndex.candidateHandBySeat.get(3) ?? []).toHaveLength(2)
  })
})

it('旧组只移除部分牌时先按原位置扣名额，再扩展目标候选', () => {
  const { room } = createTestRoom({ cardIDs: [11, 12, 21], seatIDs: [0, 1, 3] })
  const movedCards = bindMarkCards(room, [11, 12], 0, 3657)
  const [otherMark] = bindMarkCards(room, [21], 1, 3657)
  const sourceKey = createLocationCandidateKey({
    type: 'player',
    seatID: 0,
    subZone: 'mark',
    spellID: 3657
  })
  const otherKey = createLocationCandidateKey({
    type: 'player',
    seatID: 1,
    subZone: 'mark',
    spellID: 3657
  })
  const oldGroup = room.createConstraintGroup({
    cards: [...movedCards, otherMark],
    candidateSeats: [0, 1],
    expectedSlotsByLocation: new Map([
      [sourceKey, 2],
      [otherKey, 1]
    ])
  })

  moveHiddenMarkToHand(room, { fromSeatID: 0, toSeatID: 3, fromZoneParam: 3657, spellID: 3658 })

  expect(Array.from(oldGroup.cards, (card) => card.id)).toEqual([21])
  expect(oldGroup.expectedSlotsByLocation.get(sourceKey)).toEqual({ min: 0, max: 0 })
  expect(oldGroup.expectedSlotsByLocation.get(otherKey)).toEqual({ min: 1, max: 1 })
  expect(otherMark.owner).toBe(1)
  expect(otherMark.subZone).toBe('mark')
  expect(getCandidateHandSlotCount(room.getPlayer(3)!)).toBe(1)
})
