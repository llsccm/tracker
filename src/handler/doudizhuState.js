import {
  POKER_PILE_IDS,
  POKER_RANK_ORDER,
  countPokerRanks,
  decodePokerCardId,
  getPokerCardFace
} from '@/utils/pokerCard'
import { POKER_MOVE_TYPES, POKER_ZONE_TYPES, normalizeDoudizhuMessage } from './doudizhuProtocol'

// 奸雄、无双、双雄、化身的变点随原牌转移。
const DYNAMIC_HAND_SPELL_IDS = new Set([14, 21, 34, 41])
const FIRST_PILE_CARD_IDS = [
  ...[1, 2, 3, 4].flatMap((suit) =>
    Array.from({ length: 13 }, (_, index) => suit * 10000 + (index + 3) * 100)
  ),
  51600,
  51700
]

export class DoudizhuState {
  constructor() {
    this.reset()
  }

  reset() {
    this.active = false
    this.landlordSeat = null
    this.myid = null
    this.seenIds = new Set()
    // 归属和未见统计仍只使用原 ID。
    this.dynamicHandPoints = new Map()
    // 候选位置为玩家座位；null 表示也可能已离开手牌区。
    this.handCandidates = new Map()
    this.firstPileDealSeats = new Set()
    this.firstPileBottomDealt = false
    this.firstPileDistributed = false
    // 发完 51 张初始手牌和三张底牌后，未见原始牌才可按三家手牌穷举归属。
    this.firstPileOutsideCandidates = new Set(FIRST_PILE_CARD_IDS)
    this.seats = Object.fromEntries([0, 1, 2].map((seat) => [seat, createSeat(seat)]))
  }

  handleMessage(message) {
    const event = normalizeDoudizhuMessage(message)
    if (!event) return null

    if (event.type === 'end') {
      this.reset()
      return event
    }

    if (event.type === 'start') {
      const uids = Object.values(this.seats).map((seat) => seat.uid)
      this.reset()
      uids.forEach((uid, seat) => {
        this.seats[seat].uid = uid
      })
    }

    this.active = true
    if (event.type === 'seats') {
      event.seats.forEach(({ seat, uid, showSeat }) => {
        const player = this.seats[seat]
        player.uid = uid
        if (showSeat != null) player.showSeat = showSeat
      })
      this.updateSeatOrders()
    }
    if (event.type === 'identities') {
      const landlord = event.identities.find(({ identity }) => identity === 1)
      if (landlord) this.setLandlord(landlord.seat)
    }
    if (event.type === 'move') this.move(event)
    if (event.type === 'reveal') this.reveal(event)
    return event
  }

  move(event) {
    const fromHand = this.getHand(event.from)
    const toHand = this.getHand(event.to)
    if (fromHand && fromHand.handCount < event.cardCount) {
      throw new Error(`斗地主座位 ${fromHand.seat} 移出张数超过手牌总数`)
    }

    if (fromHand && fromHand === toHand) {
      this.reveal({ ...event, zone: event.to, isAll: false })
      return
    }

    this.rememberDynamicHandCards(event.dynamicCards)
    this.trackFirstPileDistribution(event, fromHand, toHand)
    this.moveHandRankLimits(event, fromHand, toHand)
    const movesWholeHand = fromHand && event.cardCount === fromHand.handCount
    const knownIds = new Set([...event.cardIds, ...(movesWholeHand ? fromHand.knownIds : [])])
    this.moveHandCandidates(event, fromHand, toHand, knownIds, movesWholeHand)
    if (fromHand) {
      fromHand.handCount -= event.cardCount
      if (event.unknownCount > 0 || fromHand.handCount === 0) {
        // 不再确定的持有身份已转入候选，不能继续按明牌显示。
        fromHand.knownIds.clear()
      }
    }
    if (toHand) toHand.handCount += event.cardCount

    this.removeSpellCards(event)
    knownIds.forEach((id) => {
      this.forgetLocation(id)
      this.seenIds.add(id)
      if (toHand) toHand.knownIds.add(id)
    })
    this.addSpellCards(event.to, [...knownIds], event.spellId)

    if (event.moveType === POKER_MOVE_TYPES.DEAL && toHand) {
      if (event.from?.kind === 'system' && event.from.zoneType === POKER_ZONE_TYPES.BOTTOM_CARDS) {
        this.setLandlord(toHand.seat)
      }
      if (this.myid == null && !fromHand && event.cardCount === 17 && event.unknownCount === 0) {
        this.myid = toHand.seat
      }
    }
    this.resolveHandCandidates()
  }

  moveHandCandidates(event, fromHand, toHand, knownIds, movesWholeHand) {
    if (!event.unknownCount) return
    const destination = toHand?.seat ?? null
    for (const [id, seats] of this.handCandidates) {
      if (knownIds.has(id)) continue
      if (!fromHand) {
        if (toHand && seats.has(null)) seats.add(toHand.seat)
        continue
      }
      if (!seats.has(fromHand.seat)) continue
      if (movesWholeHand) seats.delete(fromHand.seat)
      seats.add(destination)
    }
    if (!fromHand || movesWholeHand) return
    for (const id of fromHand.knownIds) {
      if (knownIds.has(id)) continue
      this.handCandidates.set(id, new Set([fromHand.seat, destination]))
    }
  }

  resolveHandCandidates() {
    // 确定牌填满手牌后排除该座位，单一剩余位置可继续触发其他候选收敛。
    let changed = true
    while (changed) {
      changed = false
      for (const [id, seats] of this.handCandidates) {
        for (const seat of seats) {
          if (seat == null) continue
          const hand = this.seats[seat]
          const rank = this.getHandCard(id)?.displayRank
          const limit = hand.rankUpperBounds[rank]
          const knownCount = limit == null ? 0 : this.getHandRankCounts(hand.knownIds)[rank]
          if (hand.knownIds.size >= hand.handCount || (limit != null && knownCount >= limit)) {
            seats.delete(seat)
          }
        }
        if (seats.size > 1) continue
        const seat = seats.values().next().value
        this.handCandidates.delete(id)
        if (seat != null) this.seats[seat].knownIds.add(id)
        changed = true
      }
    }
  }

  getHandCandidateIds(seat) {
    return [...this.handCandidates].filter(([, seats]) => seats.has(seat)).map(([id]) => id)
  }

  reveal(event) {
    const hand = this.getHand(event.zone)
    if (hand) {
      const knownIds = new Set(event.isAll ? event.cardIds : [...hand.knownIds, ...event.cardIds])
      const handCount = event.isAll ? event.cardCount : hand.handCount
      if (knownIds.size > handCount) throw new Error('斗地主已知手牌数超过手牌总数')
      if (event.isAll) {
        if (handCount < hand.handCount) {
          for (const id of FIRST_PILE_CARD_IDS) {
            if (!this.seenIds.has(id)) this.firstPileOutsideCandidates.add(id)
          }
        }
        hand.handCount = handCount
        hand.knownIds.clear()
        hand.rankUpperBounds = {}
      }
    }

    this.rememberDynamicHandCards(event.dynamicCards)
    event.cardIds.forEach((id) => {
      if (event.zone) this.forgetLocation(id)
      this.seenIds.add(id)
      if (hand) hand.knownIds.add(id)
    })
    event.predecessorIds?.forEach((id) => this.seenIds.add(id))
    this.addSpellCards(event.zone, event.cardIds, event.spellId)
    if (hand && event.isContinuous && event.unknownCount === 0) {
      const counts = this.getHandRankCounts(event.cardIds)
      const ranks = POKER_RANK_ORDER.filter((rank) => counts[rank] > 0)
      // 首尾点数可能还有未展示的同点牌，只有严格位于区间内的点数是完整数量。
      for (const rank of POKER_RANK_ORDER.slice(
        POKER_RANK_ORDER.indexOf(ranks[0]) + 1,
        POKER_RANK_ORDER.indexOf(ranks[ranks.length - 1])
      )) {
        hand.rankUpperBounds[rank] = Math.min(hand.rankUpperBounds[rank] ?? Infinity, counts[rank])
      }
    }
    this.resolveHandCandidates()
  }

  moveHandRankLimits(event, fromHand, toHand) {
    const counts = this.getHandRankCounts(event.cardIds)
    if (fromHand) {
      for (const rank of Object.keys(fromHand.rankUpperBounds)) {
        fromHand.rankUpperBounds[rank] = Math.max(0, fromHand.rankUpperBounds[rank] - counts[rank])
      }
    }
    if (toHand) {
      for (const rank of Object.keys(toHand.rankUpperBounds)) {
        toHand.rankUpperBounds[rank] += counts[rank] + event.unknownCount
      }
    }
  }

  trackFirstPileDistribution(event, fromHand, toHand) {
    if (fromHand && !toHand && event.unknownCount > 0) {
      // 暗置技能区或暗弃的原始牌不能再被排除法强行分配给第三人。
      for (const id of FIRST_PILE_CARD_IDS) {
        if (!this.seenIds.has(id)) this.firstPileOutsideCandidates.add(id)
      }
    }
    if (this.firstPileDistributed || event.moveType !== POKER_MOVE_TYPES.DEAL || !toHand) return
    if (!fromHand && event.cardCount === 17) this.firstPileDealSeats.add(toHand.seat)
    if (event.from?.zoneType === POKER_ZONE_TYPES.BOTTOM_CARDS && event.cardCount === 3) {
      this.firstPileBottomDealt = true
    }
    if (this.firstPileDealSeats.size === 3 && this.firstPileBottomDealt) {
      this.firstPileDistributed = true
      this.firstPileOutsideCandidates.clear()
    }
  }

  getInferredHands() {
    const inferred = Object.fromEntries([0, 1, 2].map((seat) => [seat, new Set()]))
    const hands = Object.values(this.seats)
    const counts = Object.fromEntries(
      hands.map((hand) => [hand.seat, this.getHandRankCounts(hand.knownIds)])
    )
    const unresolved = FIRST_PILE_CARD_IDS.filter(
      (id) => !this.seenIds.has(id) && !this.firstPileOutsideCandidates.has(id)
    )
    let changed = true
    while (changed) {
      changed = false
      for (const id of unresolved) {
        if (hands.some((hand) => inferred[hand.seat].has(id))) continue
        const rank = this.getHandCard(id).displayRank
        const possibleHands = hands.filter(
          (hand) =>
            hand.handCount > hand.knownIds.size + inferred[hand.seat].size &&
            counts[hand.seat][rank] < (hand.rankUpperBounds[rank] ?? Infinity)
        )
        if (possibleHands.length !== 1) continue
        const hand = possibleHands[0]
        inferred[hand.seat].add(id)
        counts[hand.seat][rank] += 1
        changed = true
      }
    }
    return inferred
  }

  rememberDynamicHandCards(dynamicCards) {
    for (const { cardId, spellId, point } of dynamicCards) {
      if (!DYNAMIC_HAND_SPELL_IDS.has(spellId)) continue
      if (
        point != null &&
        point !== (this.dynamicHandPoints.get(cardId) ?? decodePokerCardId(cardId)?.point)
      ) {
        // 变点可能改变连续区间的点数分布；没有完整手牌时撤销旧限制。
        for (const hand of Object.values(this.seats)) hand.rankUpperBounds = {}
      }
      this.dynamicHandPoints.set(cardId, point ?? this.dynamicHandPoints.get(cardId))
    }
  }

  getHandCard(cardId) {
    const card = decodePokerCardId(cardId)
    if (!card) return null
    const face = getPokerCardFace(card.suit, this.dynamicHandPoints.get(cardId) ?? card.point)
    return {
      ...card,
      displayRank: face?.rank ?? card.rank,
      displayText: face?.text ?? card.text,
      isExtra: this.dynamicHandPoints.has(cardId) || card.pileId !== POKER_PILE_IDS.FIRST
    }
  }

  getHand(zone) {
    return zone?.kind === 'player' && zone.zoneType === POKER_ZONE_TYPES.HAND
      ? this.seats[zone.seat]
      : null
  }

  forgetLocation(id) {
    this.handCandidates.delete(id)
    Object.values(this.seats).forEach((seat) => {
      seat.knownIds.delete(id)
      Object.entries(seat.spellAreas).forEach(([areaId, cards]) => {
        cards.delete(id)
        if (!cards.size) delete seat.spellAreas[areaId]
      })
    })
  }

  removeSpellCards(event) {
    if (event.from?.kind !== 'player' || event.from.zoneType !== POKER_ZONE_TYPES.SPELL) return
    const areas = this.seats[event.from.seat].spellAreas
    if (event.unknownCount > 0) delete areas[event.spellId]
  }

  addSpellCards(zone, cardIds, spellId) {
    if (zone?.kind !== 'player' || zone.zoneType !== POKER_ZONE_TYPES.SPELL || !cardIds.length)
      return
    const areas = this.seats[zone.seat].spellAreas
    areas[spellId] ??= new Set()
    cardIds.forEach((id) => areas[spellId].add(id))
  }

  setLandlord(seat) {
    this.landlordSeat = seat
    Object.values(this.seats).forEach((player) => {
      player.role = player.seat === seat ? 'landlord' : 'farmer'
    })
    this.updateSeatOrders()
  }

  updateSeatOrders() {
    if (this.landlordSeat == null) return
    const landlordShowSeat = this.seats[this.landlordSeat].showSeat
    Object.values(this.seats).forEach((player) => {
      player.order = ((player.showSeat - landlordShowSeat + 3) % 3) + 1
    })
  }

  getRemainingRankCounts() {
    const seenCounts = countPokerRanks(this.seenIds, POKER_PILE_IDS.FIRST)
    return Object.fromEntries(
      POKER_RANK_ORDER.map((rank) => [
        rank,
        Math.max(0, (rank === 'SJ' || rank === 'BJ' ? 1 : 4) - seenCounts[rank])
      ])
    )
  }

  getHandRankCounts(cardIds) {
    const counts = Object.fromEntries(POKER_RANK_ORDER.map((rank) => [rank, 0]))
    for (const id of cardIds) {
      const card = this.getHandCard(id)
      if (card) counts[card.displayRank] += 1
    }
    return counts
  }

  getPossibleBombRanks(inferred = this.getInferredHands()) {
    const remainingCounts = this.getRemainingRankCounts()
    for (const ids of Object.values(inferred)) {
      const counts = this.getHandRankCounts(ids)
      for (const rank of POKER_RANK_ORDER) remainingCounts[rank] -= counts[rank]
    }
    const possibleRanks = new Set()
    for (const seat of Object.values(this.seats)) {
      if (seat.seat === this.myid || seat.handCount < 4) continue
      const knownCounts = this.getHandRankCounts([...seat.knownIds, ...inferred[seat.seat]])
      const candidateCounts = this.getHandRankCounts(this.getHandCandidateIds(seat.seat))
      const unknownCount = seat.handCount - seat.knownIds.size - inferred[seat.seat].size
      for (const rank of POKER_RANK_ORDER) {
        if (rank === 'SJ' || rank === 'BJ') continue
        // 已见但仍可能在对手手中的牌，也能与未见牌组成炸弹。
        const maxCount = Math.min(
          seat.rankUpperBounds[rank] ?? Infinity,
          knownCounts[rank] + Math.min(unknownCount, remainingCounts[rank] + candidateCounts[rank])
        )
        if (maxCount >= 4) possibleRanks.add(rank)
      }
    }
    return POKER_RANK_ORDER.filter((rank) => possibleRanks.has(rank))
  }

  getSnapshot() {
    const inferred = this.getInferredHands()
    return {
      landlordSeat: this.landlordSeat,
      myid: this.myid,
      remainingRankCounts: this.getRemainingRankCounts(),
      possibleBombRanks: this.getPossibleBombRanks(inferred),
      seats: Object.fromEntries(
        Object.values(this.seats).map((seat) => [
          seat.seat,
          {
            seat: seat.seat,
            uid: seat.uid,
            showSeat: seat.showSeat,
            order: seat.order,
            role: seat.role,
            handCount: seat.handCount,
            unknownCount: seat.handCount - seat.knownIds.size - inferred[seat.seat].size,
            knownIds: [...seat.knownIds],
            inferredIds: [...inferred[seat.seat]],
            candidateIds: this.getHandCandidateIds(seat.seat),
            rankUpperBounds: { ...seat.rankUpperBounds },
            spellAreas: Object.fromEntries(
              Object.entries(seat.spellAreas).map(([id, cards]) => [id, [...cards]])
            )
          }
        ])
      )
    }
  }
}

function createSeat(seat) {
  return {
    seat,
    uid: null,
    showSeat: seat,
    order: null,
    role: 'unknown',
    handCount: 0,
    knownIds: new Set(),
    rankUpperBounds: {},
    spellAreas: {}
  }
}
