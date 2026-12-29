import { describe, expect, it } from 'vitest'
import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import { assertPileIdentityLedgerConsistency } from '@/tracker/room/diagnostics'
import { getCandidateHandSlotCount } from '@/tracker/model/Player'
import {
  createReadyControllerHarness,
  protocolMove,
  quanBianViewMove
} from '../helpers/trackerController'

function setupSelection() {
  const { room, controller } = createReadyControllerHarness({ cardIDs: [1, 2, 3, 4, 5, 6, 7, 8] })
  const move = (fields: Parameters<typeof protocolMove>[0]) =>
    controller.syncTrackerMove(protocolMove(fields))
  const showTop = (ids: number[]) => controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, ids)
  const gain = (seat: number, count: number) =>
    move({
      SpellID: 7178,
      MoveType: 18,
      FromPosition: POSITION_RANDOM,
      ToID: seat,
      CardIDs: [],
      CardCount: count
    })
  const draw = (seat: number, count = 1) =>
    move({ MoveType: 1, ToID: seat, CardIDs: [], CardCount: count })
  const play = (seat: number, id: number) =>
    move({
      MoveType: 2,
      FromID: seat,
      FromZone: 5,
      ToID: 255,
      ToZone: 3,
      CardIDs: [id]
    })
  showTop([1, 2, 3, 4])
  return { room, showTop, gain, draw, play, move, pile: room.getZone('pile').cards }
}

describe('已展示牌堆中的暗取与顺序摸牌', () => {
  it('单座位确定入手仍保留技能显式指定的组名和数量名额', () => {
    const { room } = createReadyControllerHarness({ cardIDs: [1, 2, 3] })
    const route = {
      from: { type: 'public', zone: 'pile', position: POSITION_TOP },
      to: { type: 'player', seatID: 1, subZone: 'hand' },
      cardCount: 1
    } as const
    room.moveCards([1], { ...route, combinationID: 'known-gain' })
    const hand = 'player:1:hand:none'
    room.moveCards([], { ...route, expectedSlotsByLocation: { [hand]: 1 } })
    const groups = [...room.constraintGroups.values()]
    expect(groups).toHaveLength(2)
    expect(room.constraintGroups.get('known-gain')?.cards.has(room.cardIndex.get(1)!)).toBe(true)
    expect(groups.some((group) => group.expectedSlotsByLocation.get(hand)?.max === 1)).toBe(true)
  })

  it('牌堆全明时也按张数暗取，洗牌后旧顺序停止参与推断', () => {
    const { room, gain, showTop, pile } = setupSelection()
    showTop([1, 2, 3, 4, 5, 6, 7, 8])
    gain(1, 3)
    expect(pile).toHaveLength(5)
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(3)
    room.shufflePile({ cardCount: 5 })
    expect(room.detachedKnownCards.size).toBe(0)
    expect(room.pileOrder.tracks(1)).toBe(false)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
    room.initDeck([1, 2, 3])
    expect(room.getZone('pile').cards.every((card) => card.isAnonymous)).toBe(true)
    expect(room.pileIdentityLedger.getAccountedPileCount()).toBe(3)
  })

  it('联合牌序过多时，用一个约束组保留所有候选和本次暗取的上限', () => {
    const ids = Array.from({ length: 24 }, (_, i) => i + 1)
    const { room, controller } = createReadyControllerHarness({
      cardIDs: [...ids, 25, 26],
      discardIDs: [26]
    })
    controller.syncTrackerMove(
      protocolMove({ SpellID: 7178, MoveType: 18, FromZone: 2, CardIDs: [], CardCount: 1 })
    )
    controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, ids)
    controller.syncTrackerMove(
      protocolMove({
        SpellID: 7178,
        FromPosition: POSITION_RANDOM,
        CardCount: 3,
        CardIDs: [],
        MoveType: 18
      })
    )
    expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(3)
    expect(
      room
        .getPlayer(1)!
        .candidateHandCards.map((card) => card.id)
        .sort((a, b) => a - b)
    ).toEqual(ids)
    const groups = [...room.constraintGroups.values()].filter(
      (group) =>
        typeof group.sourceEvent === 'object' && group.sourceEvent?.type === 'pileSelection'
    )
    expect(groups).toHaveLength(1)
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(room.getZone('pile').cards).toHaveLength(22)
    controller.syncTrackerMove(
      protocolMove({ MoveType: 18, FromPosition: POSITION_RANDOM, CardIDs: [25] })
    )
    expect(room.getPlayerHandCardIDs(1)).toEqual([25])
    expect(getCandidateHandSlotCount(room.getPlayer(1)!)).toBe(3)
    expect(room.getZone('pile').cards).toHaveLength(21)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
    room.shufflePile({ cardCount: 21 })
    expect(room.detachedKnownCards.size).toBe(0)
    expect(room.getPlayer(1)!.candidateHandCards).toHaveLength(0)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it.each([1, 2])('座位 %i 出牌可以同时还原另一人的手牌与剩余牌顶', (firstToPlay) => {
    const { room, pile, gain, draw, play } = setupSelection()
    gain(1, 2)
    draw(2)
    expect(pile).toHaveLength(5)
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(room.getPlayerHandCardIDs(2)).toEqual([])
    expect(
      room
        .getPlayer(2)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual([1, 2, 3])
    expect(room.pileIdentityLedger.knownPileIdentityIDs.size).toBe(0)
    if (firstToPlay === 1) {
      play(1, 1)
      expect(room.getPlayerHandCardIDs(2)).toEqual([])
      play(1, 3)
      expect(room.getPlayerHandCardIDs(2)).toEqual([2])
    } else {
      play(2, 3)
      expect(room.getPlayerHandCardIDs(1).sort()).toEqual([1, 2])
    }
    expect(pile.at(-1)).toMatchObject({ id: 4, isKnown: true })
    expect(room.pileIdentityLedger.knownPileIdentityIDs).toEqual(new Set([4]))
    expect(room.cards).toHaveLength(8)
    expect(room.detachedKnownCards.size).toBe(0)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('重新展示堆顶可以反推出暗取的身份', () => {
    const { room, gain, showTop, pile } = setupSelection()
    gain(1, 2)
    showTop([2, 4])
    expect(room.getPlayerHandCardIDs(1).sort()).toEqual([1, 3])
    expect(pile.slice(-2).map((card) => card.id)).toEqual([4, 2])
    expect(pile).toHaveLength(6)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('再次确认某牌还在前两张，下一次暗摸才重新开放其去向', () => {
    const { room, gain, draw, play, pile } = setupSelection()
    gain(1, 1)
    room.revealPublicCandidates([2], {
      type: 'public',
      zone: 'pile',
      position: 'top',
      count: 2,
      label: null
    })
    expect(room.pileIdentityLedger.knownPileIdentityIDs.has(2)).toBe(true)
    draw(2)
    expect(room.pileIdentityLedger.knownPileIdentityIDs.has(2)).toBe(false)
    expect(room.cardIndex.get(2)!.seats).toEqual(new Set([2]))
    play(1, 1)
    expect(room.getPlayerHandCardIDs(2)).toEqual([2])
    expect(pile.at(-1)?.id).toBe(3)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('中途从牌堆明置一张仍可用后续出牌反推暗取去向', () => {
    const { room, gain, move, draw, play, pile } = setupSelection()
    gain(1, 1)
    move({ CardIDs: [1], FromPosition: POSITION_RANDOM, ToZone: 2, ToID: 255, MoveType: 4 })
    draw(2)
    play(2, 3)
    expect(room.getPlayerHandCardIDs(1)).toEqual([2])
    expect(pile.at(-1)?.id).toBe(4)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('新的无序暗取结束旧批次，只追踪新范围中仍有定位依据的牌', () => {
    const { room, move, gain, play, pile } = setupSelection()
    move(quanBianViewMove(2))
    move({
      SpellID: 7011,
      MoveType: 18,
      FromPosition: POSITION_RANDOM,
      ToID: 1,
      CardCount: 1,
      CardIDs: []
    })
    expect(
      room
        .getPlayer(1)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual([1, 2])
    gain(2, 1)
    expect(room.getPlayer(1)!.candidateHandCards).toHaveLength(0)
    expect(
      room
        .getPlayer(2)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual([3, 4])
    play(2, 3)
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(pile.at(-2)?.id).toBe(4)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it.each([
    {
      gain: '普通检索取走牌顶暗槽',
      cardIDs: [1, 2],
      topConsumed: true,
      spellID: 0,
      fromPosition: POSITION_RANDOM
    },
    {
      gain: '普通检索取走牌底暗槽',
      cardIDs: [1, 2, 3],
      topConsumed: false,
      spellID: 0,
      fromPosition: POSITION_RANDOM
    },
    {
      gain: '济宇取尽牌堆',
      cardIDs: [1, 2],
      topConsumed: true,
      spellID: 7178,
      fromPosition: POSITION_TOP
    },
    {
      gain: '济宇仅取得部分牌堆',
      cardIDs: [1, 2, 3],
      topConsumed: false,
      spellID: 7178,
      fromPosition: POSITION_TOP
    }
  ])('$gain 后更新公共候选', ({ cardIDs, topConsumed, spellID, fromPosition }) => {
    const { room, controller } = createReadyControllerHarness({
      cardIDs,
      seatIDs: [1, 3]
    })
    controller.syncTrackerMove(protocolMove({ CardCount: 2, CardIDs: [], ToID: 1 }))
    controller.revealTrackerCardsInZone({ zone: 5, id: 1 }, [1])
    controller.syncTrackerMove(
      protocolMove({
        FromZone: 5,
        FromID: 1,
        ToZone: 1,
        ToID: 255,
        MoveType: 15,
        CardCount: 1,
        CardIDs: []
      })
    )
    const card = room.cardIndex.get(1)!
    expect(card.publicCandidates).toEqual([
      expect.objectContaining({ zone: 'pile', position: 'top', count: 1 })
    ])
    expect(room.getZone('pile').cards).toHaveLength(cardIDs.length - 1)
    if (spellID === 7178 && topConsumed) {
      card.addPublicCandidate({ zone: 'pile', position: 'bottom', count: 1, label: null })
      room.resolveConstraints()
    }

    controller.syncTrackerMove(
      protocolMove({
        MoveType: 18,
        SpellID: spellID,
        FromPosition: fromPosition,
        ToID: 3,
        CardCount: 1,
        CardIDs: []
      })
    )

    expect(room.getZone('pile').cards).toHaveLength(cardIDs.length - 2)
    expect(card.publicCandidates).toEqual(
      topConsumed ? [] : [expect.objectContaining({ zone: 'pile', position: 'top', count: 1 })]
    )
    expect(card.seats).toEqual(new Set(topConsumed ? [1, 3] : [1]))
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(room.getPlayerHandCardIDs(3)).toEqual([])
    expect(room.getPlayer(3)!.candidateHandCards).toEqual(topConsumed ? [card] : [])
    expect(room.getPlayer(1)!.observedHandCount).toBe(1)
    expect(room.getPlayer(3)!.observedHandCount).toBe(1)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('普通底检索跳过三张底部明牌，只扣其上的第一个暗槽，保留原堆顶', () => {
    const { room, controller } = createReadyControllerHarness({ cardIDs: [1, 2, 3, 4, 5, 6] })
    controller.revealTrackerCards(
      { type: 'public', zoneName: 'pile', position: POSITION_BOTTOM, reposition: true },
      [1, 2, 3]
    )
    controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, [6])
    const pile = room.getZone('pile').cards
    const before = [...pile]
    controller.syncTrackerMove(
      protocolMove({ MoveType: 18, FromPosition: POSITION_RANDOM, CardCount: 1, CardIDs: [] })
    )
    expect(pile).toEqual(before.filter((_, index) => index !== 3))
    expect(before[3].owner).toBe(1)
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(room.getPlayer(1)!.candidateHandCards).toHaveLength(0)
    expect(room.pileIdentityLedger.knownPileIdentityIDs).toEqual(new Set([1, 2, 3, 6]))
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('普通底检索结束未决牌序，后续摸牌和出牌只记录新证据', () => {
    const { room, gain, draw, play, move, pile, showTop } = setupSelection()
    gain(1, 2)
    move({ MoveType: 18, CardIDs: [], CardCount: 1, FromPosition: POSITION_RANDOM, ToID: 2 })
    expect(room.getPlayer(2)!.candidateHandCards).toHaveLength(0)
    draw(2)
    play(2, 3)
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(pile).toHaveLength(4)
    expect(pile.at(-1)?.isAnonymous).toBe(true)
    showTop([4])
    expect(pile.at(-1)?.id).toBe(4)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('普通检索可用暗槽不足时仍扣足张数，未知目标继续记暗牌', () => {
    const { room, showTop, move, pile } = setupSelection()
    showTop([1, 2, 3, 4, 5, 6, 7])
    move({ MoveType: 18, CardIDs: [], CardCount: 2, FromPosition: POSITION_RANDOM })
    expect(pile).toHaveLength(6)
    expect(room.getPlayer(1)!.observedHandCount).toBe(2)
    expect(room.getPlayerHandCardIDs(1)).toEqual([])
    expect(room.getPlayer(1)!.candidateHandCards).toHaveLength(0)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it.each([
    [1, 3],
    [3, 1]
  ])('普通暗取后两人实际打出 %i 和 %i 才能确认归属', (firstID, secondID) => {
    const { room, controller } = createReadyControllerHarness({ cardIDs: [1, 2, 3] })
    const showTop = (ids: number[]) =>
      controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, ids)
    const gain = { MoveType: 18, FromPosition: POSITION_RANDOM, CardCount: 1, CardIDs: [] }
    showTop([1, 2, 3])
    controller.syncTrackerMove(protocolMove({ ...gain, SpellID: 7178, ToID: 1 }))
    controller.syncTrackerMove(protocolMove({ ...gain, ToID: 2 }))
    showTop([2])

    expect(room.getZone('pile').cards.map((card) => card.id)).toEqual([2])
    for (const seat of [1, 2]) {
      expect(room.getPlayer(seat)!.observedHandCount).toBe(1)
      expect(room.getPlayerHandCardIDs(seat)).toEqual([])
    }
    const play = { MoveType: 2, FromZone: 5, ToZone: 3, ToID: 255 }
    controller.syncTrackerMove(protocolMove({ ...play, FromID: 1, CardIDs: [firstID] }))
    controller.syncTrackerMove(protocolMove({ ...play, FromID: 2, CardIDs: [secondID] }))
    expect(room.getPlayer(1)!.observedHandCount).toBe(0)
    expect(room.getPlayer(2)!.observedHandCount).toBe(0)
    expect(
      room
        .getZone('process')
        .cards.map((card) => card.id)
        .sort()
    ).toEqual([1, 3])
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('组外具名获得不占用也不增加先前暗取的手牌名额', () => {
    const { room, controller } = createReadyControllerHarness({
      cardIDs: [1, 2, 3, 4, 5, 6],
      discardIDs: [6]
    })
    const gain = { MoveType: 18, FromPosition: POSITION_RANDOM, CardCount: 1, CardIDs: [], ToID: 1 }
    controller.syncTrackerMove(protocolMove({ ...gain, SpellID: 7178, FromZone: 2 }))
    const range = { type: 'public', zone: 'pile', count: 2, label: null } as const
    room.revealPublicCandidates([1], { ...range, position: 'top' })
    room.revealPublicCandidates([2], { ...range, position: 'bottom' })
    controller.syncTrackerMove(protocolMove({ ...gain, SpellID: 7178 }))
    const player = room.getPlayer(1)!
    expect(getCandidateHandSlotCount(player)).toBe(1)

    controller.syncTrackerMove(protocolMove({ ...gain, CardIDs: [5] }))
    expect(room.getPlayerHandCardIDs(1)).toEqual([5])
    expect(player.observedHandCount).toBe(3)
    expect(getCandidateHandSlotCount(player)).toBe(1)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('普通获得即使带牌顶位置也不会把原有牌顶范围候选误记入手', () => {
    const { controller, room } = createReadyControllerHarness({ cardIDs: [1, 2, 3, 4] })
    room.revealPublicCandidates([1], {
      type: 'public',
      zone: 'pile',
      position: 'top',
      count: 2,
      label: null
    })
    controller.syncTrackerMove(
      protocolMove({ MoveType: 18, FromPosition: POSITION_TOP, CardCount: 1, CardIDs: [] })
    )
    expect(room.cardIndex.get(1)!.seats.size).toBe(0)
    expect(room.pileIdentityLedger.knownPileIdentityIDs.has(1)).toBe(true)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('济宇从弃牌堆暗取或明取都不消耗牌堆，也不打断此前的牌堆暗取', () => {
    const { controller, room } = createReadyControllerHarness({
      seatIDs: [0, 1],
      cardIDs: [1, 2, 3, 4, 5, 6],
      discardIDs: [5, 6]
    })
    controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, [1, 2, 3])
    const gain = protocolMove({
      SpellID: 7178,
      MoveType: 18,
      FromPosition: POSITION_RANDOM,
      CardCount: 1,
      CardIDs: [],
      ToID: 0
    })
    controller.syncTrackerMove(gain)
    const pile = [...room.getZone('pile').cards]
    const discard = [...room.getZone('discard').cards]
    controller.syncTrackerMove({ ...gain, FromZone: 2 })
    expect(room.getZone('discard').cards).toEqual(discard)
    expect(room.getPlayerHandCardIDs(0)).toEqual([])
    controller.syncTrackerMove({ ...gain, FromZone: 2, CardIDs: [5] })
    expect(room.getZone('discard').cards.map((card) => card.id)).toEqual([6])
    expect(room.getZone('pile').cards).toEqual(pile)
    expect(room.getPlayerHandCardIDs(0)).toEqual([5])
    expect(room.getPlayer(0)!.observedHandCount).toBe(3)
    controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, [2, 3])
    expect(room.getPlayerHandCardIDs(0).sort()).toEqual([1, 5])
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it.each([2, 4, 5])('旁观者收到权变观看 %i 张的空 ID 展示，只在本次范围内推断', (count) => {
    const { room, pile, move, showTop } = setupSelection()
    const ids = Array.from({ length: count + 1 }, (_, i) => i + 1)
    showTop(ids)
    const before = [...pile]
    move(quanBianViewMove(count))
    expect(pile).toEqual(before)
    move({
      MoveType: 18,
      SpellID: 7011,
      FromPosition: POSITION_RANDOM,
      CardCount: 1,
      CardIDs: [],
      ToID: 1
    })
    expect(
      room
        .getPlayer(1)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual(ids.slice(0, count))
    expect(pile.at(-count)?.id).toBe(count + 1)
    showTop(ids.filter((id) => id !== count))
    expect(room.getPlayerHandCardIDs(1)).toEqual([count])
    expect(pile.at(-1)?.id).toBe(1)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('新观看覆盖上次未结算的张数，获得后该范围即失效', () => {
    const { room, move, showTop } = setupSelection()
    showTop([1, 2, 3, 4, 5, 6])
    move(quanBianViewMove(5))
    move(quanBianViewMove(1))
    const gain = {
      SpellID: 7011,
      MoveType: 18,
      FromPosition: POSITION_RANDOM,
      CardCount: 1,
      CardIDs: []
    }
    move({ ...gain, ToID: 1 })
    expect(room.getPlayerHandCardIDs(1)).toEqual([1])
    move({ ...gain, ToID: 2 })
    expect(room.getPlayerHandCardIDs(2)).toEqual([])
    expect(
      room
        .getPlayer(2)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual([2, 3, 4, 5, 6])
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it.each(['其它移动', '牌堆重建', '发动者不符'])('权变遇到%s后不采用旧观看范围', (reason) => {
    const { room, move, showTop } = setupSelection()
    move({ ...quanBianViewMove(1), SrcSeatID: 1 })
    if (reason === '其它移动') {
      move({ CardIDs: [8], MoveType: 18, FromPosition: POSITION_RANDOM, ToID: 1 })
    }
    if (reason === '牌堆重建') room.initDeck([1, 2, 3, 4, 5, 6, 7, 8])
    showTop([1, 2, 3, 4, 5])
    const seat = reason === '发动者不符' ? 2 : 1
    move({
      SpellID: 7011,
      MoveType: 18,
      FromPosition: POSITION_RANDOM,
      CardCount: 1,
      CardIDs: [],
      ToID: seat
    })
    expect(
      room
        .getPlayer(seat)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual([1, 2, 3, 4, 5])
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('旁观者此前已见过堆顶时保留权变暗取候选，后续明确获得可反推归属', () => {
    const { room, controller } = createReadyControllerHarness({
      cardIDs: [1, 2],
      currentUserID: 200
    })
    controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, [1, 2])
    const gain = { SpellID: 7011, MoveType: 18, FromPosition: POSITION_RANDOM, CardCount: 1 }
    controller.syncTrackerMove(protocolMove({ ...gain, ToID: 1, CardIDs: [] }))
    expect(
      room
        .getPlayer(1)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual([1, 2])
    controller.syncTrackerMove(protocolMove({ ...gain, ToID: 2, CardIDs: [1] }))
    expect(room.getPlayerHandCardIDs(1)).toEqual([2])
    expect(room.getPlayerHandCardIDs(2)).toEqual([1])
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('领域移动已确认部分身份时，暗取与后续摸牌各消耗两张', () => {
    const { room, pile, play } = setupSelection()
    room.moveCards([2], {
      from: { type: 'public', zone: 'pile', position: POSITION_RANDOM },
      to: { type: 'player', seatID: 1, subZone: 'hand' },
      moveType: 18,
      triggerSpellID: 7178,
      cardCount: 2
    })
    room.moveCards([1], {
      from: { type: 'public', zone: 'pile', position: POSITION_TOP },
      to: { type: 'player', seatID: 2, subZone: 'hand' },
      moveType: 1,
      cardCount: 2
    })
    expect(pile).toHaveLength(4)
    expect(room.getPlayerHandCardIDs(1)).toContain(2)
    expect(room.getPlayerHandCardIDs(2)).toContain(1)
    play(1, 3)
    expect(room.getPlayerHandCardIDs(2).sort()).toEqual([1, 4])
    expect(room.cards).toHaveLength(8)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('额外手牌的亮出不能作为本次暗取身份的反证', () => {
    const { room, gain, draw, play, move } = setupSelection()
    move({ CardIDs: [8], FromPosition: POSITION_RANDOM, MoveType: 18, ToID: 1 })
    gain(1, 2)
    draw(2)
    play(1, 8)
    expect(room.getPlayerHandCardIDs(2)).toEqual([])
    expect(
      room
        .getPlayer(2)!
        .candidateHandCards.map((card) => card.id)
        .sort()
    ).toEqual([1, 2, 3])
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it('范围揭示不会变成确定牌序，底摸也保留原上端候选', () => {
    const { room, gain, move } = setupSelection()
    room.revealPublicCandidates([6], {
      type: 'public',
      zone: 'pile',
      position: 'bottom',
      count: 2,
      label: null
    })
    gain(1, 1)
    move({ FromPosition: POSITION_BOTTOM, ToID: 2, CardCount: 1, CardIDs: [] })
    expect(room.getPlayerHandCardIDs(2)).toEqual([])
    expect(room.cardIndex.get(6)!.seats).toEqual(new Set([1, 2]))
    expect(room.pileIdentityLedger.knownPileIdentityIDs.has(6)).toBe(false)
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })
})
