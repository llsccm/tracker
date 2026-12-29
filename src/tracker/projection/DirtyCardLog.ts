import type { Card } from '../model/Card'

export interface DirtyCardEvent {
  seq: number
  card: Card
  detail: Record<string, unknown>
  /** 纯公共区状态迁移只影响计数器，不要求玩家/候选投影重算。 */
  statusOnly: boolean
}

export interface DirtyCardCursor {
  seq: number
  generation: number
}

export interface DirtyCardChanges {
  cursor: DirtyCardCursor
  events: readonly DirtyCardEvent[]
  cards: Set<Card>
  statusCards: Set<Card>
  overflowed: boolean
}

/** 各消费者独立持有游标；消费只访问尚未处理的后缀，不清理其他消费者的输入。 */
export class DirtyCardLog {
  private buffer: DirtyCardEvent[] = []
  private sequence = 0
  private generation = 0
  private batchDepth = 0
  private readonly pending = new Map<Card, Omit<DirtyCardEvent, 'seq'>>()

  constructor(private readonly limit = 500) {}

  get events(): readonly DirtyCardEvent[] {
    return this.buffer
  }

  get seq(): number {
    return this.sequence
  }

  get cursor(): DirtyCardCursor {
    return { seq: this.sequence, generation: this.generation }
  }

  isCurrent(cursor: DirtyCardCursor | null): boolean {
    return cursor?.seq === this.sequence && cursor.generation === this.generation
  }

  reset(): void {
    this.buffer = []
    this.sequence = 0
    this.generation += 1
    this.pending.clear()
  }

  append(card: Card, detail: Record<string, unknown>, statusOnly = false): void {
    if (this.batchDepth === 0) {
      this.push({ card, detail, statusOnly })
      return
    }
    const previous = this.pending.get(card)
    this.pending.set(card, {
      card,
      statusOnly: statusOnly && (previous?.statusOnly ?? true),
      detail: previous ? mergeDetails(previous.detail, detail) : detail
    })
  }

  batch<T>(operation: () => T): T {
    this.batchDepth += 1
    try {
      return operation()
    } finally {
      this.batchDepth -= 1
      if (this.batchDepth === 0) {
        this.pending.forEach((event) => this.push(event))
        this.pending.clear()
      }
    }
  }

  consume(cursor: DirtyCardCursor | null): DirtyCardChanges {
    const overflowed =
      cursor === null ||
      cursor.generation !== this.generation ||
      cursor.seq > this.sequence ||
      (cursor.seq < this.sequence && (this.buffer[0]?.seq ?? this.sequence + 1) > cursor.seq + 1)
    const events: DirtyCardEvent[] = []
    const cards = new Set<Card>()
    const statusCards = new Set<Card>()
    if (!overflowed && cursor !== null && cursor.seq < this.sequence) {
      for (let index = this.buffer.length - 1; index >= 0; index -= 1) {
        const event = this.buffer[index]
        if (event.seq <= cursor.seq) break
        events.push(event)
      }
      events.reverse()
      for (const event of events) {
        statusCards.add(event.card)
        if (!event.statusOnly) cards.add(event.card)
      }
    }
    return { cursor: this.cursor, events, cards, statusCards, overflowed }
  }

  private push(event: Omit<DirtyCardEvent, 'seq'>): void {
    this.sequence += 1
    this.buffer.push({ ...event, seq: this.sequence })
    if (this.buffer.length > this.limit) this.buffer.splice(0, this.buffer.length - this.limit)
  }
}

function mergeDetails(
  previous: Record<string, unknown>,
  next: Record<string, unknown>
): Record<string, unknown> {
  const previousSeats = new Set<number>()
  for (const detail of [previous, next]) {
    if (Array.isArray(detail.previousSeats)) {
      detail.previousSeats.forEach((seatID: number) => previousSeats.add(seatID))
    }
    for (const key of ['previousOwner', 'previousResolvedSeat', 'nextOwner', 'nextResolvedSeat']) {
      if (typeof detail[key] === 'number') previousSeats.add(detail[key])
    }
  }
  return { ...previous, ...next, previousSeats: [...previousSeats] }
}
