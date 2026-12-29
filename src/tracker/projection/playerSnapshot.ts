import type { Card } from '../model/Card'
import type { ProjectionRoomView } from '../room/contracts'
import type { DirtyCardCursor } from './DirtyCardLog'
import type { SeatID } from '../types/primitives'
import { recordTraversal } from '../traversalStats'

/** 玩家区派生快照的唯一缓存；顺序始终与 Room.cards 一致。 */
export class PlayerSnapshot {
  cards: Card[] = []
  private readonly members = new Set<Card>()
  private readonly cardsBySeat = new Map<SeatID, Set<Card>>()
  private readonly projectedSeats = new Map<Card, ReadonlySet<SeatID>>()
  private cursor: DirtyCardCursor | null = null

  constructor(private readonly room: ProjectionRoomView) {}

  reset(): void {
    this.cards = []
    this.members.clear()
    this.cardsBySeat.clear()
    this.projectedSeats.clear()
    this.cursor = null
  }

  rebuild(): Card[] {
    const room = this.room
    if (import.meta.env.DEV) {
      recordTraversal('resolveConstraints:playerSnapshot', room.trackedCards.length)
    }
    this.reset()
    room.trackedCards.forEach((card) => {
      if (card.location === 'player') {
        this.cards.push(card)
        this.members.add(card)
        this.updateSeatProjection(card)
      }
    })
    this.cursor = room.dirtyCardLog.cursor
    return this.cards
  }

  refresh(): Card[] {
    const room = this.room
    const changes = room.dirtyCardLog.consume(this.cursor)
    if (changes.overflowed) return this.rebuild()
    const affectedCards = changes.cards

    affectedCards.forEach((card) => {
      this.updateSeatProjection(card)
      const isPlayer = card.location === 'player'
      const inSnapshot = this.members.has(card)
      if (isPlayer && !inSnapshot) {
        this.members.add(card)
        this.insertOrdered(card)
      } else if (!isPlayer && inSnapshot) {
        this.members.delete(card)
        const index = this.cards.indexOf(card)
        if (index >= 0) this.cards.splice(index, 1)
      }
    })

    if (import.meta.env.DEV) {
      recordTraversal('resolveConstraints:playerSnapshotIncremental', affectedCards.size)
    }
    this.cursor = changes.cursor
    return this.cards
  }

  private insertOrdered(card: Card): void {
    const key = this.room.getCardOrder(card)
    let index = this.cards.length
    while (index > 0 && this.room.getCardOrder(this.cards[index - 1]) > key) index -= 1
    this.cards.splice(index, 0, card)
  }

  getCardsForSeats(seatIDs: Iterable<SeatID>): Card[] {
    const cards = new Set<Card>()
    for (const seatID of seatIDs) this.cardsBySeat.get(seatID)?.forEach((card) => cards.add(card))
    return [...cards].sort(
      (left, right) => this.room.getCardOrder(left) - this.room.getCardOrder(right)
    )
  }

  private updateSeatProjection(card: Card): void {
    this.projectedSeats.get(card)?.forEach((seatID) => this.cardsBySeat.get(seatID)?.delete(card))
    this.projectedSeats.delete(card)
    if (card.location !== 'player') return
    const seats = card.seats
    this.projectedSeats.set(card, seats)
    seats.forEach((seatID) => {
      let cards = this.cardsBySeat.get(seatID)
      if (!cards) {
        cards = new Set()
        this.cardsBySeat.set(seatID, cards)
      }
      cards.add(card)
    })
  }
}

/** 玩家区快照的兼容只读入口；缓存仅由 PlayerSnapshot 维护。 */
export function getPlayerCardsSnapshot(room: ProjectionRoomView): readonly Card[] {
  return room.playerSnapshot.cards
}
