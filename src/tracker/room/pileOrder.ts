import { POSITION_BOTTOM, POSITION_TOP } from '../candidate/cardPositions'
import {
  createLocationCandidateKey,
  type LocationCandidateInput
} from '../candidate/locationCandidate'
import { createPublicCandidate } from '../candidate/publicCandidate'
import type { ConstraintGroup } from '../constraint/ConstraintGroup'
import {
  handPosition,
  selectColumns,
  takeSelection,
  type PileOrderGroup
} from '../constraint/pileOrder'
import { MOVE_TYPE } from '../protocol/MoveEventNormalizer'
import type { Card } from '../model/Card'
import type { RoomContext } from './contracts'
import type { CardID, SeatID } from '../types/primitives'
import { recordTraversal } from '../traversalStats'
import type { RoomMoveContext } from './movement/types'

function getLocationCandidates(positions: Set<number>, pileSize: number): LocationCandidateInput[] {
  const candidates: LocationCandidateInput[] = []
  let minDepth = pileSize
  let maxDepth = -1
  for (const position of positions) {
    if (position < 0) {
      candidates.push({ type: 'player', seatID: -1 - position, subZone: 'hand' })
      continue
    }
    minDepth = Math.min(minDepth, position)
    maxDepth = Math.max(maxDepth, position)
  }
  if (maxDepth >= 0) {
    const topCount = maxDepth + 1
    const bottomCount = pileSize - minDepth
    const edge = topCount <= bottomCount ? POSITION_TOP : POSITION_BOTTOM
    candidates.push({
      type: 'public',
      ...createPublicCandidate('pile', edge, Math.min(topCount, bottomCount))
    })
  }
  return candidates
}

/** 一次技能暗取的已展示身份。确定端点和明示身份可继续筛选本批牌序。 */
export class RoomPileOrder {
  private group?: PileOrderGroup
  /** 无法保留联合牌序时，只保留本次暗取的候选与名额，由 ConstraintGroup 管理。 */
  private slots?: ConstraintGroup

  constructor(private readonly room: RoomContext) {}

  tracks(id: CardID): boolean {
    if (this.group) return this.group.ids.includes(id)
    if (!this.slots) return false
    const card = this.room.cardIndex.get(id)
    return Boolean(card && this.slots.cards.has(card))
  }

  private clearSlots(): void {
    if (!this.slots) return
    this.room.constraintGroups.delete(this.slots.id!)
    this.room.markConstraintGroupsDirty('pileSelection')
    this.slots = undefined
  }

  clear(observed: readonly CardID[] = []): void {
    if (!this.group && !this.slots) return
    const ids = this.group?.ids ?? Array.from(this.slots?.cards ?? [], (card) => card.id)
    this.group = undefined
    this.clearSlots()
    this.release(ids, observed)
  }

  private release(ids: readonly CardID[], observed: readonly CardID[] = []): void {
    const released: CardID[] = []
    for (const id of ids) {
      if (observed.includes(id)) continue
      const card = this.room.cardIndex.get(id)
      if (card && this.room.detachedKnownCards.has(card)) {
        this.room.identity.releaseDetachedKnownCard(card)
        released.push(id)
      }
    }
    if (released.length)
      this.room.identity.anonymizeKnownPileIdentities(released, 'pileSelection:clear')
  }

  prepareMove(context: RoomMoveContext): (() => void) | undefined {
    const { from, to, targetHandSeat, sourceHandSeat, knownIDs, unknownCount } = context
    const fromPile = from.type === 'public' && from.zone === 'pile'
    const toPile = to.type === 'public' && to.zone === 'pile'
    if (!this.group && this.slots) {
      // 组外具名获得沿用原批次名额。后续暗取或成员转移超出这份范围投影。
      const changesHand = sourceHandSeat !== null && this.slots.candidateSeats.has(sourceHandSeat)
      if (
        toPile ||
        from.type === 'unresolved' ||
        knownIDs.some((id) => this.tracks(id)) ||
        (unknownCount > 0 && (fromPile || changesHand))
      )
        this.clear()
      else return
    }
    if (toPile || from.type === 'unresolved') {
      this.clear()
      return
    }
    if (fromPile) {
      if (targetHandSeat !== null || (knownIDs.length && !unknownCount))
        return this.takeFromPile(context, targetHandSeat)
      this.clear()
      return
    }
    if (!this.group) return
    if (sourceHandSeat !== null) return this.observeHand(context, sourceHandSeat)
    if (knownIDs.some((id) => this.tracks(id))) this.clear()
  }

  private observeHand(context: RoomMoveContext, seat: SeatID): (() => void) | undefined {
    const group = this.group!
    const shown = new Set(context.knownIDs)
    const position = handPosition(seat)
    const columns = group.ids.flatMap((id, index) => (shown.has(id) ? [index] : []))
    if (!columns.length && !group.rows.some((row) => row.includes(position))) return
    if (context.unknownCount) {
      this.clear()
      return
    }
    const maxTracked = context.sourceHandTotalBefore - (shown.size - columns.length)
    const rows = group.rows.filter(
      (row) =>
        columns.every((column) => row[column] === position) &&
        (!context.sourceHandTotalObserved ||
          row.filter((value) => value === position).length <= maxTracked)
    )
    if (!rows.length) {
      this.clear()
      return
    }
    this.clearSlots()
    const retained = group.ids.flatMap((id, index) => (shown.has(id) ? [] : [index]))
    this.group = retained.length ? selectColumns({ ids: group.ids, rows }, retained) : undefined
    return () => this.project()
  }

  private takeFromPile(context: RoomMoveContext, seat: SeatID | null): (() => void) | undefined {
    const { from, cardCount, knownIDs, unknownCount, sourceCards, pileSelection } = context
    if (from.type !== 'public' || !cardCount) return
    const selection = pileSelection === 'random' || typeof pileSelection === 'object'
    if (
      !this.group &&
      !(selection && unknownCount && this.room.pileIdentityLedger.knownPileIdentityIDs.size)
    )
      return
    const pile = this.room.getZone('pile').cards
    const size = pile.length
    const width = Math.min(typeof pileSelection === 'object' ? pileSelection.topCount : size, size)
    const explicitEndpoint =
      sourceCards?.length === cardCount &&
      this.room
        .getPublicEndpointCards('pile', cardCount, from.position)
        .every((card) => sourceCards.includes(card))
    const moveType = context.moveType ?? context.sourceEvent?.raw?.MoveType
    const ordered = moveType === MOVE_TYPE.DRAW || explicitEndpoint
    const skillGain = selection && unknownCount > 0 && !ordered
    if (
      !this.room.isPileCountKnown ||
      cardCount > size ||
      context.anonymizeCards.length ||
      (sourceCards?.length && !explicitEndpoint) ||
      (unknownCount && !skillGain && !ordered)
    ) {
      // 普通检索的代表暗槽只用于扣数，没有确切离堆位置。
      this.clear()
      return
    }
    // 取尽整个窗口（例如宴戏的第二张）仍是确定端点。另一笔无序暗取开启新批次。
    if (skillGain && cardCount < width) this.clear()
    const prior = this.group
    const sources = skillGain ? this.captureSelection(context, pile, width) : prior ? [prior] : []
    if (!sources.length) return
    this.clearSlots()
    const destination = seat === null ? Number.NEGATIVE_INFINITY : handPosition(seat)
    const start = from.position === POSITION_BOTTOM ? size - cardCount : 0
    const next = takeSelection(
      sources,
      width,
      cardCount,
      destination,
      knownIDs,
      ordered ? start : undefined
    )
    if (!next) {
      this.group = undefined
      // 组合超过上限时只投影本次暗取，后续具名获得沿用已有约束组。
      return () => {
        if (!prior && skillGain && seat !== null && pile.length === size - cardCount)
          this.projectBatch(sources, context, seat, width)
        else this.release(sources.flatMap((source) => source.ids))
      }
    }
    if (!next.rows.length) {
      this.release(next.ids)
      this.group = undefined
      return
    }
    const retained = next.ids.flatMap((id, index) =>
      seat === null && knownIDs.includes(id) ? [] : [index]
    )
    this.group = retained.length ? selectColumns(next, retained) : undefined
    const departures = next.ids.filter(
      (id, i) =>
        this.room.pileIdentityLedger.knownPileIdentityIDs.has(id) &&
        this.room.detachedKnownCards.has(this.room.cardIndex.get(id)!) &&
        next.rows.some((row) => row[i] < 0)
    )
    if (departures.length)
      this.room.identity.anonymizeKnownPileIdentities(departures, 'pileSelection:draw')
    return () => {
      if (pile.length === size - cardCount) this.project()
      else this.clear()
    }
  }

  private captureSelection(
    context: RoomMoveContext,
    pile: readonly Card[],
    width: number
  ): PileOrderGroup[] {
    const sources = this.group ? [this.group] : []
    const affected = new Set<Card>()
    const released: CardID[] = []
    for (const id of this.room.pileIdentityLedger.knownPileIdentityIDs) {
      const card = this.room.cardIndex.get(id)
      if (
        !card?.publicCandidates.some(
          (candidate) =>
            candidate.zone === 'pile' &&
            (candidate.position !== 'bottom' ||
              pile.length - (candidate.count ?? pile.length) < width)
        )
      )
        continue
      if (!this.tracks(id)) {
        const range = this.captureRange(card, pile)
        if (!range || !range.rows.some(([depth]) => depth < width)) continue
        sources.push(range)
      }
      if (this.room.detachedKnownCards.has(card)) released.push(id)
      else if (!context.knownIDs.includes(id)) affected.add(card)
    }
    const ids: CardID[] = []
    const depths: number[] = []
    if (import.meta.env.DEV) recordTraversal('pileSelection:sourceRange', width)
    for (let depth = 0; depth < width; depth++) {
      const card = pile[pile.length - 1 - depth]
      if (!card.isKnown || card.id <= 0) continue
      if (!sources.some((source) => source.ids.includes(card.id))) {
        ids.push(card.id)
        depths.push(depth)
      }
      if (!context.knownIDs.includes(card.id)) affected.add(card)
    }
    if (ids.length) sources.push({ ids, rows: [depths] })
    this.room.removeCardsFromConstraintGroups([...affected])
    for (const card of affected) {
      const id = this.room.anonymizeLocatedIdentity(card, 'pileSelection')
      if (id !== null) released.push(id)
    }
    if (released.length) this.room.identity.anonymizeKnownPileIdentities(released, 'pileSelection')
    return sources
  }

  private captureRange(card: Card, pile: readonly Card[]): PileOrderGroup | undefined {
    const rows: number[][] = []
    if (import.meta.env.DEV) recordTraversal('pileSelection:publicRange', pile.length)
    for (let depth = 0; depth < pile.length; depth++) {
      const slot = pile[pile.length - 1 - depth]
      if (!slot.isAnonymous && !slot.publicCandidates.length) continue
      if (
        card.publicCandidates.some((candidate) => {
          if (candidate.zone !== 'pile') return false
          const count = candidate.count ?? pile.length
          if (candidate.position === 'top') return depth < count
          if (candidate.position === 'bottom') return pile.length - depth <= count
          return true
        })
      )
        rows.push([depth])
    }
    if (rows.length) return { ids: [card.id], rows }
  }

  private projectBatch(
    sources: PileOrderGroup[],
    move: RoomMoveContext,
    seat: SeatID,
    width: number
  ): void {
    const size = this.room.getZone('pile').cards.length
    const cards: Card[] = []
    for (const group of sources) {
      group.ids.forEach((id, column) => {
        if (move.knownIDs.includes(id)) return
        const card = this.room.identity.ensureDetachedKnownIdentity(id)
        if (!card || !this.room.detachedKnownCards.has(card)) return
        const positions = new Set<number>()
        for (const row of group.rows) {
          const depth = row[column]
          if (depth >= width) {
            positions.add(depth - move.cardCount)
            continue
          }
          positions.add(handPosition(seat))
          if (width > move.cardCount) {
            positions.add(Math.max(0, depth - move.cardCount))
            positions.add(Math.min(depth, width - move.cardCount - 1))
          }
        }
        card.setLocationCandidates(getLocationCandidates(positions, size), 'pileSelection')
        cards.push(card)
      })
    }
    const hand = createLocationCandidateKey({ type: 'player', seatID: seat, subZone: 'hand' })
    if (cards.length)
      this.setSlots(cards, new Map([[hand, { min: 0, max: move.unknownCount }]]), [seat])
  }

  observePile(ids: readonly CardID[]): boolean {
    if (!this.group || !ids.length) return false
    const pile = this.room.getZone('pile').cards
    const observed = new Map<CardID, number>()
    for (const id of ids) {
      const card = this.room.cardIndex.get(id)
      const index = card ? pile.indexOf(card) : -1
      if (index >= 0) observed.set(id, pile.length - 1 - index)
    }
    const occupied = new Set(observed.values())
    return this.refine((id, depth) =>
      observed.has(id) ? depth === observed.get(id) : !occupied.has(depth)
    )
  }

  observeRange(ids: readonly CardID[], start: number, end: number): void {
    this.refine((id, depth) => !ids.includes(id) || (depth >= start && depth < end), ids)
  }

  private refine(
    accept: (id: CardID, depth: number) => boolean,
    observed?: readonly CardID[]
  ): boolean {
    const group = this.group
    if (!group) return false
    const rows = group.rows.filter((row) => row.every((depth, i) => accept(group.ids[i], depth)))
    if (rows.length === group.rows.length) return false
    if (!rows.length) this.clear(observed)
    else {
      group.rows = rows
      this.project()
    }
    return true
  }

  private project(): void {
    const group = this.group
    if (!group) return
    this.clearSlots()
    const pile = this.room.getZone('pile').cards
    const revealedInPile: CardID[] = []
    const revealedInHand: CardID[] = []
    const uncertain: Card[] = []
    const columns: number[] = []
    const retained: number[] = []
    const ledger = this.room.pileIdentityLedger
    for (const [index, id] of group.ids.entries()) {
      const positions = new Set(group.rows.map((row) => row[index]))
      const first = group.rows[0][index]
      if (positions.size === 1 && this.bind(id, first, pile)) {
        const inPile = first >= 0
        if (!ledger.locatedIdentityIDs.has(id) || ledger.knownPileIdentityIDs.has(id) !== inPile)
          (inPile ? revealedInPile : revealedInHand).push(id)
        if (inPile) retained.push(index)
        continue
      }
      const card = this.room.identity.ensureDetachedKnownIdentity(id)
      if (!card || !this.room.detachedKnownCards.has(card)) continue
      card.setLocationCandidates(getLocationCandidates(positions, pile.length), 'pileSelection')
      if ([...positions].every((p) => p >= 0) && !ledger.knownPileIdentityIDs.has(id))
        revealedInPile.push(id)
      uncertain.push(card)
      columns.push(index)
      retained.push(index)
    }
    this.group = uncertain.length ? selectColumns(group, retained) : undefined
    const seats = new Set(uncertain.flatMap((card) => [...card.seats]))
    const slots = new Map<string, { min: number; max: number }>()
    for (const seat of seats) {
      const position = handPosition(seat)
      const counts = group.rows.map((row) =>
        columns.reduce((sum, i) => sum + Number(row[i] === position), 0)
      )
      slots.set(createLocationCandidateKey({ type: 'player', seatID: seat, subZone: 'hand' }), {
        min: Math.min(...counts),
        max: Math.max(...counts)
      })
    }
    if (slots.size) this.setSlots(uncertain, slots, [...seats])
    for (const [location, cardIDs] of [
      ['pile', revealedInPile],
      ['outside', revealedInHand]
    ] as const) {
      if (cardIDs.length)
        this.room.identity.commitReveal({
          cardIDs,
          location,
          pileCountAfter: pile.length,
          discardCountAfter: this.room.getZone('discard').cards.length
        })
    }
  }

  private setSlots(
    cards: readonly Card[],
    slots: Map<string, { min: number; max: number }>,
    seats: SeatID[]
  ): void {
    this.slots = this.room.createConstraintGroup({
      cards,
      candidateSeats: seats,
      expectedSlotsByLocation: slots,
      known: true,
      sourceEvent: { type: 'pileSelection', label: '牌堆暗取' }
    })
  }

  private bind(id: CardID, position: number, pile: readonly Card[]): boolean {
    const existing = this.room.cardIndex.get(id)
    if (position >= 0) {
      const slot = pile[pile.length - 1 - position]
      if (slot?.id === id) return true
      if (!slot?.isAnonymous || this.room.materialize(id, slot) !== slot) return false
      this.room.markPublicZoneDirty('pile')
      return true
    }
    const seat = -1 - position
    if (
      existing?.location === 'player' &&
      !this.room.detachedKnownCards.has(existing) &&
      existing.owner === seat &&
      existing.subZone === 'hand' &&
      !existing.hasLocationCandidates()
    )
      return true
    const target = this.room
      .refreshPlayerSnapshot()
      .find(
        (card) =>
          card.isAnonymous &&
          card.owner === seat &&
          card.subZone === 'hand' &&
          !card.hasLocationCandidates()
      )
    return Boolean(target && this.room.materialize(id, target) === target)
  }
}
