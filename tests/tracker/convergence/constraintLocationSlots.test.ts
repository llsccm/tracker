import type { LocationCandidateInput } from '@/tracker/types/endpoints'
import { describe, expect, it } from 'vitest'
import { ConstraintGroup } from '@/tracker/constraint/ConstraintGroup'
import { computeHandSlotAllocation } from '@/tracker/constraint/handSlotUsage'
import { collectConstraintHandSlots } from '@/tracker/constraint/constraintSlots'
import {
  createLocationCandidateKey,
  parseLocationCandidateKey
} from '@/tracker/candidate/locationCandidate'
import { createTestRoom, getCard } from '../helpers/room'
import { equipmentContainer, playerLocation, publicLocation } from '../helpers/locationCandidates'
import { getCandidateHandSlotCount } from '@/tracker/model/Player'

describe('区间名额', () => {
  it.each([
    playerLocation(0, 'mark', 0),
    playerLocation(3, 'hand'),
    { ...publicLocation('pile', 'top', 3), label: '展示标签' },
    equipmentContainer(161, 700),
    { type: 'popup', spaceID: 3544 },
    { type: 'outside', zone: 'exchange', batchID: 'batch:1' }
  ] satisfies LocationCandidateInput[])(
    '对象名额缓存与字符串位置键解析语义一致（%j）',
    (location) => {
      const group = new ConstraintGroup({ expectedSlotsByLocation: new Map([[location, 1]]) })
      const key = createLocationCandidateKey(location)
      expect(group.getExpectedLocation(key)).toEqual(parseLocationCandidateKey(key))
    }
  )

  it('位置解析缓存保持名额原地更新、删除和整表替换后的读面一致', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2], seatIDs: [0, 3] })
    const cards = [1, 2].map((id) => getCard(room, id)!)
    const hand = playerLocation(0, 'hand')
    const otherHand = playerLocation(3, 'hand')
    cards.forEach((card) => card.setLocationCandidates([hand, otherHand]))
    const group = room.createConstraintGroup({
      cards,
      expectedSlotsByLocation: new Map([[hand, 1]])
    })
    expect(collectConstraintHandSlots([group])[0].remainingMax).toBe(1)
    expect(group.resolve()).toBe(false)

    group.expectedSlotsByLocation.set('player:0:hand:none', { min: 0, max: 0 })
    expect(collectConstraintHandSlots([group])[0].remainingMax).toBe(0)
    group.expectedSlotsByLocation.delete('player:0:hand:none')
    expect(collectConstraintHandSlots([group])).toEqual([])
    group.expectedSlotsByLocation.set('player:3:hand:none', { min: 0, max: 1 })
    expect(collectConstraintHandSlots([group])[0]).toMatchObject({
      location: { type: 'player', seatID: 3, subZone: 'hand' },
      remainingMax: 1
    })

    room.createConstraintGroup({ id: group.id, expectedSlotsByLocation: new Map([[hand, 0]]) })
    expect(group.resolve()).toBe(true)
    expect(cards.every((card) => card.owner === 3 && card.subZone === 'hand')).toBe(true)
  })

  it('建组对实体去重，候选座位快照不移动牌或覆盖已有位置候选', () => {
    const { room } = createTestRoom({ cardIDs: [1], seatIDs: [0, 1] })
    const card = getCard(room, 1)!
    card.setLocationCandidates([playerLocation(0, 'hand'), playerLocation(0, 'mark', 700)])
    const locations = [...card.locationCandidates]
    const dirtySeq = room.dirtyCardSeq

    const group = room.createConstraintGroup({ cards: [card, card], candidateSeats: [1] })

    expect([...group.cards]).toEqual([card])
    expect([...group.candidateSeats]).toEqual([1])
    expect(card.locationCandidates).toEqual(locations)
    expect(card.seats).toEqual(new Set([0]))
    expect(room.dirtyCardSeq).toBe(dirtySeq)
  })

  it('公共端点的单值候选已占用上界，排除同组其余公共分支', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2, 3], seatIDs: [1] })
    const cards = [1, 2, 3].map((id) => getCard(room, id)!)
    const pile = publicLocation('pile', 'top', 1)
    const hand = playerLocation(1, 'hand')
    cards[0].setLocationCandidates([pile])
    cards.slice(1).forEach((card) => card.setLocationCandidates([hand, pile]))
    const group = room.createConstraintGroup({
      cards,
      expectedSlotsByLocation: {
        [createLocationCandidateKey(pile)]: { min: 0, max: 1 },
        [createLocationCandidateKey(hand)]: { min: 0, max: 3 }
      }
    })
    expect(group.resolve()).toBe(true)
    expect(
      cards.slice(1).every((card) => card.subZone === 'hand' && !card.hasLocationCandidates())
    ).toBe(true)
    expect(group.resolve()).toBe(false)
  })

  it('上下界分别消元，离组扣减两端且等价更新幂等', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2, 3], seatIDs: [1, 2] })
    const cards = [1, 2, 3].map((id) => getCard(room, id)!)
    const hand = playerLocation(1, 'hand')
    const other = playerLocation(2, 'hand')
    cards.forEach((card) => card.setLocationCandidates([hand, other]))
    const ranges = {
      'player:1:hand:none': { min: 1, max: 2 },
      'player:2:hand:none': { min: 1, max: 2 }
    }
    const group = room.createConstraintGroup({
      id: 'range',
      cards,
      expectedSlotsByLocation: ranges
    })
    expect(group.resolve()).toBe(false)
    expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(2)
    room.constraintGroupsDirty = false
    room.createConstraintGroup({ id: 'range', expectedSlotsByLocation: ranges })
    expect(room.constraintGroupsDirty).toBe(false)
    cards[0].resolveLocationCandidate(hand)
    room.removeCardsFromConstraintGroups([cards[0]])
    expect(group.expectedSlotsByLocation.get('player:1:hand:none')).toEqual({ min: 0, max: 1 })
    cards[1].resolveLocationCandidate(hand)
    expect(group.resolve()).toBe(true)
    expect(cards[2].owner).toBe(2)
    expect(group.resolve()).toBe(false)
  })

  it('下界锁定必须覆盖所有候选，零下界不能被上界替代', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2], seatIDs: [1, 2, 3] })
    const cards = [1, 2].map((id) => getCard(room, id)!)
    const hand = playerLocation(1, 'hand')
    const mark = playerLocation(1, 'mark', 1234)
    const escape = playerLocation(3, 'hand')
    cards.forEach((card) => card.setLocationCandidates([hand, mark, escape]))
    const group = room.createConstraintGroup({
      cards,
      expectedSlotsByLocation: {
        'player:1:hand:none': { min: 2, max: 3 },
        'player:1:mark:1234': { min: 0, max: 1 }
      }
    })
    expect(group.resolve()).toBe(false)
    cards.forEach((card) => card.removeLocationCandidate(escape))
    expect(group.resolve()).toBe(true)
    expect(cards.every((card) => !card.hasLocationCandidates() && card.subZone === 'hand')).toBe(
      true
    )
    const zero = new ConstraintGroup({
      cards,
      expectedSlotsByLocation: { 'player:2:hand:none': 0 }
    })
    expect(zero.expectedSlotsByLocation.get('player:2:hand:none')).toEqual({ min: 0, max: 0 })
  })

  it('区间暗实体只能提供下界必需覆盖', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2], seatIDs: [1] })
    const hidden = room.zones.get('pile')!.cards[0]
    hidden.setLocationCandidates([playerLocation(1, 'hand'), playerLocation(1, 'mark', 1234)])
    room.createConstraintGroup({
      cards: [hidden],
      expectedSlotsByLocation: {
        'player:1:hand:none': { min: 0, max: 1 },
        'player:1:mark:1234': { min: 0, max: 1 }
      }
    })
    room.getPlayer(1)!.syncObservedHandCount(1)
    const allocation = computeHandSlotAllocation(room).get(1)!
    expect(allocation.ambiguousHiddenCoveredCount).toBe(0)
    expect(allocation.canReconcileAnonymous).toBe(false)
    expect(allocation.anonymousMissingCount).toBeNull()
  })
})

describe('完整位置名额生命周期', () => {
  it('完整位置名额支持对象输入与多子区更新', () => {
    const { room } = createTestRoom({ cardIDs: [1], seatIDs: [1, 2] })
    const card = getCard(room, 1)!
    card.bindCandidates([1, 2], 'hand', null, { known: true })
    const group = room.createConstraintGroup({
      id: 'location-input',
      cards: [card],
      expectedSlotsByLocation: { 'player:1:hand:none': 1, 'player:2:hand:none': 0 }
    })
    expect(group.expectedSlotsByLocation).toEqual(
      new Map([
        ['player:1:hand:none', { min: 1, max: 1 }],
        ['player:2:hand:none', { min: 0, max: 0 }]
      ])
    )
    expect(group).not.toHaveProperty('expectedSlotsBySeat')
    room.constraintGroupsDirty = false
    room.createConstraintGroup({
      id: group.id,
      expectedSlotsByLocation: undefined
    })
    expect(group.expectedSlotsByLocation.get('player:1:hand:none')).toEqual({ min: 1, max: 1 })
    expect(room.constraintGroupsDirty).toBe(false)

    const markKey = createLocationCandidateKey(playerLocation(1, 'mark', 700))
    room.createConstraintGroup({
      id: group.id,
      expectedSlotsByLocation: new Map([
        ['player:1:hand:none', 2],
        [markKey, 1]
      ])
    })
    expect(group.expectedSlotsByLocation).toEqual(
      new Map([
        ['player:1:hand:none', { min: 2, max: 2 }],
        [markKey, { min: 1, max: 1 }]
      ])
    )
    room.createConstraintGroup({
      id: group.id,
      expectedSlotsByLocation: new Map([
        [markKey, 1],
        ['player:2:hand:none', 1]
      ])
    })
    expect(group.expectedSlotsByLocation).toEqual(
      new Map([
        [markKey, { min: 1, max: 1 }],
        ['player:2:hand:none', { min: 1, max: 1 }]
      ])
    )
    room.createConstraintGroup({ id: group.id, expectedSlotsByLocation: new Map([[markKey, 1]]) })
    expect(group.expectedSlotsByLocation).toEqual(new Map([[markKey, { min: 1, max: 1 }]]))
  })

  it('候选计数先扣除组内确定牌，匿名对账只补剩余缺口', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2, 3], seatIDs: [1] })
    const cards = [1, 2, 3].map((id) => getCard(room, id)!)
    const hand = playerLocation(1, 'hand')
    const mark = playerLocation(1, 'mark', 700)
    room.clearCardsFromPublicZones(cards)
    cards.forEach((card) => card.bindCandidates([1], 'hand', null, { known: true }))
    cards.slice(1).forEach((card) => card.setLocationCandidates([hand, mark]))
    room.createConstraintGroup({
      cards,
      expectedSlotsByLocation: new Map([[createLocationCandidateKey(hand), 2]])
    })
    const player = room.getPlayer(1)!
    expect(getCandidateHandSlotCount(player)).toBe(1)
    player.syncObservedHandCount(3)
    room.resolveConstraints()
    expect(player.unknownCardCount).toBe(1)
    expect(room.cards.filter((card) => card.location === 'player' && !card.isKnown)).toHaveLength(1)
    expect(player.observedHandCount).toBe(3)
  })

  it('完整手牌名额限制同 owner 的手牌和标记候选', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2] })
    const cards = [1, 2].map((id) => getCard(room, id)!)
    const hand = playerLocation(1, 'hand')
    const mark = playerLocation(1, 'mark', 700)
    cards.forEach((card) => {
      card.confirmKnown()
      card.setLocationCandidates([hand, mark])
    })
    room.createConstraintGroup({
      cards,
      expectedSlotsByLocation: new Map([[createLocationCandidateKey(hand), 1]])
    })
    expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(1)
  })

  it.each([false, true])('重叠组同时限制明牌槽位，不重复累计身份（逆序建组：%s）', (reverse) => {
    const { room } = createTestRoom({ cardIDs: [1, 2, 3], seatIDs: [1, 2] })
    const cards = [1, 2, 3].map((id) => getCard(room, id)!)
    cards.forEach((card) => card.bindCandidates([1, 2], 'hand', null, { known: true }))
    const groups = [
      [cards[0], cards[1]],
      [cards[1], cards[2]],
      [cards[0], cards[2]]
    ]
    if (reverse) groups.reverse()
    groups.forEach((groupCards) =>
      room.createConstraintGroup({
        cards: groupCards,
        expectedSlotsByLocation: new Map([[playerLocation(1, 'hand'), 1]])
      })
    )
    // 三对身份分别最多一张在 1 号手牌，三个身份中同时在手牌的最多只能有一张。
    expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(1)
  })

  it('相交与不相交组的候选容量上界符合小规模穷举', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2, 3, 4, 5, 6], seatIDs: [1, 2] })
    const cards = [1, 2, 3, 4, 5, 6].map((id) => getCard(room, id)!)
    cards.forEach((card) => card.bindCandidates([1, 2], 'hand', null, { known: true }))
    const countBits = (mask: number) => mask.toString(2).replaceAll('0', '').length
    for (let scenario = 1; scenario <= 32; scenario += 1) {
      room.constraintGroups.clear()
      const facts = Array.from({ length: 4 }, (_, index) => {
        const mask = ((scenario * (index + 3) * 17) % 63) + 1
        return { mask, count: countBits(mask & scenario) }
      })
      facts.forEach(({ mask, count }) =>
        room.createConstraintGroup({
          cards: cards.filter((_, index) => (mask & (1 << index)) !== 0),
          expectedSlotsByLocation: new Map([[playerLocation(1, 'hand'), count]])
        })
      )
      const covered = facts.reduce((mask, fact) => mask | fact.mask, 0)
      let expected = 0
      for (let selection = 0; selection < 64; selection += 1) {
        if ((selection & ~covered) !== 0) continue
        if (facts.every((fact) => countBits(selection & fact.mask) <= fact.count)) {
          expected = Math.max(expected, countBits(selection))
        }
      }
      expect(getCandidateHandSlotCount(room.getPlayer(1)!), `scenario ${scenario}`).toBe(expected)
    }
  })

  it.each([
    { groupCount: 2, minimumSize: 2, reverse: false },
    { groupCount: 4, minimumSize: 2, reverse: true },
    { groupCount: 30, minimumSize: 5, reverse: false },
    { groupCount: 33, minimumSize: 2, reverse: true }
  ])(
    '多组容量编码与大型分量回退符合穷举（$groupCount 组，逆序：$reverse）',
    ({ groupCount, minimumSize, reverse }) => {
      const { room } = createTestRoom({ cardIDs: [1, 2, 3, 4, 5, 6, 7, 8], seatIDs: [1, 2] })
      const cards = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => getCard(room, id)!)
      cards.forEach((card) => card.bindCandidates([1, 2], 'hand', null, { known: true }))
      const countBits = (mask: number) => mask.toString(2).replaceAll('0', '').length
      const facts = Array.from({ length: 255 }, (_, index) => ((index * 73 + 31) % 255) + 1)
        .filter((mask) => countBits(mask) >= minimumSize)
        .slice(0, groupCount)
        .map((mask) => ({ mask, count: minimumSize === 5 ? 4 : 1 }))
      const orderedFacts = reverse ? [...facts].reverse() : facts
      orderedFacts.forEach(({ mask, count }) =>
        room.createConstraintGroup({
          cards: cards.filter((_, index) => (mask & (1 << index)) !== 0),
          expectedSlotsByLocation: new Map([[playerLocation(1, 'hand'), count]])
        })
      )
      const covered = facts.reduce((mask, fact) => mask | fact.mask, 0)
      let expected = 0
      for (let selection = 0; selection < 256; selection += 1) {
        if ((selection & ~covered) !== 0) continue
        if (facts.every((fact) => countBits(selection & fact.mask) <= fact.count)) {
          expected = Math.max(expected, countBits(selection))
        }
      }
      expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(expected)
    }
  )

  it('创建和更新仅维护完整位置名额，省略保持原值、空 Map 明确清空', () => {
    const { room } = createTestRoom({ cardIDs: [1] })
    const card = getCard(room, 1)!
    const hand = playerLocation(1, 'hand')
    const mark = playerLocation(1, 'mark', 700)
    card.confirmKnown()
    card.setLocationCandidates([hand, mark])
    const handKey = createLocationCandidateKey(hand)
    const markKey = createLocationCandidateKey(mark)
    const slots = new Map([
      [handKey, { min: 1, max: 1 }],
      [markKey, { min: 0, max: 0 }]
    ])
    const group = room.createConstraintGroup({
      id: 'location-slots',
      cards: [card],
      expectedSlotsByLocation: slots
    })

    expect(group.expectedSlotsByLocation).toEqual(slots)
    expect(group.expectedSlotsByLocation).not.toBe(slots)
    expect(group).not.toHaveProperty('expectedSlotsBySubZone')
    room.constraintGroupsDirty = false
    expect(room.createConstraintGroup({ id: group.id })).toBe(group)
    expect(group.expectedSlotsByLocation).toEqual(slots)
    room.createConstraintGroup({
      id: group.id,
      expectedSlotsByLocation: new Map([
        [markKey, 0],
        [handKey, 1]
      ])
    })
    expect(room.constraintGroupsDirty).toBe(false)

    room.createConstraintGroup({
      id: group.id,
      expectedSlotsByLocation: { [handKey]: 0, [markKey]: 1 }
    })
    expect(group.expectedSlotsByLocation).toEqual(
      new Map([
        [handKey, { min: 0, max: 0 }],
        [markKey, { min: 1, max: 1 }]
      ])
    )
    expect(room.constraintGroupsDirty).toBe(true)
    room.constraintGroupsDirty = false
    room.createConstraintGroup({ id: group.id, expectedSlotsByLocation: new Map() })
    expect(group.expectedSlotsByLocation.size).toBe(0)
    expect(room.constraintGroupsDirty).toBe(true)
    room.constraintGroupsDirty = false
    room.createConstraintGroup({ id: group.id, expectedSlotsByLocation: new Map() })
    expect(room.constraintGroupsDirty).toBe(false)
  })

  it.each([
    { name: '手牌', location: playerLocation(1, 'hand'), remainingSeatSlots: 1 },
    { name: '标记', location: playerLocation(1, 'mark', 700), remainingSeatSlots: 2 },
    { name: '装备容器', location: equipmentContainer(161, 700), remainingSeatSlots: 2 },
    { name: '公共端点', location: publicLocation('pile', 'top', 2), remainingSeatSlots: 2 }
  ])(
    '已锁定$name实体离组只扣减对应位置名额，重复移除不再扣减',
    ({ location, remainingSeatSlots }) => {
      const { room } = createTestRoom({ cardIDs: [1, 2] })
      const cards = [getCard(room, 1)!, getCard(room, 2)!]
      cards.forEach((card) => card.setLocationCandidates([location]))
      const key = createLocationCandidateKey(location)
      const group = room.createConstraintGroup({
        id: 'remove-location-slot',
        cards,
        expectedSlotsByLocation: new Map([
          ['player:1:hand:none', 2],
          [key, 2]
        ])
      })

      expect(room.removeCardsFromConstraintGroups([cards[0]])).toBe(true)
      expect(group.expectedSlotsByLocation.get(key)).toEqual({ min: 1, max: 1 })
      expect(group.expectedSlotsByLocation.get('player:1:hand:none')).toEqual({
        min: remainingSeatSlots,
        max: remainingSeatSlots
      })
      expect(room.removeCardsFromConstraintGroups([cards[0]])).toBe(false)
      expect(group.expectedSlotsByLocation.get(key)).toEqual({ min: 1, max: 1 })
      expect(room.removeCardsFromConstraintGroups([cards[1]])).toBe(true)
      expect(group.expectedSlotsByLocation.get(key)).toEqual({ min: 0, max: 0 })
      expect(room.constraintGroups.has(group.id!)).toBe(false)
    }
  )

  it('同 owner 的未决手牌/标记实体离组不猜测扣减位置名额', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2] })
    const card = getCard(room, 1)!
    const hand = playerLocation(1, 'hand')
    const mark = playerLocation(1, 'mark', 700)
    card.setLocationCandidates([hand, mark])
    const slots = new Map([
      [createLocationCandidateKey(hand), { min: 1, max: 1 }],
      [createLocationCandidateKey(mark), { min: 1, max: 1 }]
    ])
    const group = room.createConstraintGroup({
      cards: [card, getCard(room, 2)!],
      expectedSlotsByLocation: slots
    })

    expect(card.owner).toBe(1)
    expect(room.removeCardsFromConstraintGroups([card])).toBe(true)
    expect(group.expectedSlotsByLocation).toEqual(slots)
  })

  it.each([false, true])('候选手牌槽只计一次完整位置名额（反向插入位置：%s）', (reverse) => {
    const { room } = createTestRoom({ cardIDs: [1, 2] })
    const cards = [getCard(room, 1)!, getCard(room, 2)!]
    const hand = playerLocation(1, 'hand')
    const mark = playerLocation(1, 'mark', 700)
    cards.forEach((card) => {
      card.confirmKnown()
      card.setLocationCandidates([hand, mark])
    })
    const slots: [string, number][] = [
      [createLocationCandidateKey(hand), 1],
      [createLocationCandidateKey(mark), 1]
    ]
    room.createConstraintGroup({
      cards,
      expectedSlotsByLocation: new Map(reverse ? slots.reverse() : slots)
    })

    expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(1)
  })

  it('随机转移清除来源和目标手牌名额，保留第三方、标记、容器与公共位置', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2], seatIDs: [1, 2, 3] })
    const cards = [getCard(room, 1)!, getCard(room, 2)!]
    const hand = playerLocation(1, 'hand')
    const targetHand = playerLocation(2, 'hand')
    const thirdHand = playerLocation(3, 'hand')
    const mark = playerLocation(1, 'mark', 700)
    const container = equipmentContainer(161, 700)
    const pile = publicLocation('pile', 'top', 2)
    cards.forEach((card) => {
      card.bindCandidates([1], 'hand', null, { known: true })
      card.setLocationCandidates([hand, thirdHand, mark, container, pile])
    })
    const keptSlots = new Map([
      [createLocationCandidateKey(thirdHand), { min: 1, max: 1 }],
      [createLocationCandidateKey(mark), { min: 0, max: 0 }],
      [createLocationCandidateKey(container), { min: 0, max: 0 }],
      [createLocationCandidateKey(pile), { min: 0, max: 0 }]
    ])
    const handSlots = new Map([
      [createLocationCandidateKey(hand), { min: 1, max: 1 }],
      [createLocationCandidateKey(targetHand), { min: 0, max: 0 }]
    ])
    const group = room.createConstraintGroup({
      id: 'mixed-old-slots',
      cards,
      candidateSeats: [1, 3],
      expectedSlotsByLocation: new Map([...keptSlots, ...handSlots])
    })
    const emptyGroup = room.createConstraintGroup({
      id: 'hand-only-old-slots',
      cards,
      expectedSlotsByLocation: handSlots
    })

    expect(
      room.movement.candidates.markRandomHandTransferCandidates({
        fromSeat: 1,
        targetSeat: 2,
        count: 1,
        sourceTotalBefore: 2
      })
    ).toEqual(cards)
    expect(group.expectedSlotsByLocation).toEqual(keptSlots)
    expect(group.expectedSlotsByLocation.get('player:3:hand:none')).toEqual({ min: 1, max: 1 })
    expect(room.constraintGroups.has(group.id!)).toBe(true)
    expect(room.constraintGroups.has(emptyGroup.id!)).toBe(false)
    room.resolveConstraints()
    expect(group.candidateSeats).toEqual(new Set([1, 3]))
    cards.forEach((card) => expect(card.hasLocationCandidate(targetHand)).toBe(true))
  })
})
