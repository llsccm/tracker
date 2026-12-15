import type { Card } from '../model/Card'
import type { Room } from '../Room'
import type { DirtyCardCursor } from '../projection/DirtyCardLog'
import type { SeatID } from '../types/primitives'

interface DirtyRenderState {
  shouldRenderStatistics: boolean
  shouldRenderPublicZones: boolean
  shouldRenderQueryPanel: boolean
  cursor: RenderCursor
  shouldRenderAllPlayers: boolean
  affectedSeatIDs: Set<SeatID>
  consumedEventCount: number
  overflowed: boolean
  latestSeq: number
}

interface RenderCursor extends DirtyCardCursor {
  publicRevision: number
  queryRevision: number
}

const dirtyCardCursors = new WeakMap<Room, RenderCursor>()
const forceFullPlayerRenderRooms = new WeakSet<Room>()

export function markFullPlayerRender(room: Room): void {
  forceFullPlayerRenderRooms.add(room)
}

export function collectDirtyRenderState(room: Room): DirtyRenderState {
  const cursor = dirtyCardCursors.get(room)
  const changes = room.dirtyCardLog.consume(cursor ?? { ...room.dirtyCardLog.cursor, seq: 0 })
  const events = changes.events.filter((event) => !event.statusOnly)
  const overflowed = changes.overflowed
  const latestSeq = changes.cursor.seq
  const forcedFullRender = forceFullPlayerRenderRooms.has(room)
  room.counter?.update()
  const queryRevision = room.counter?.revision ?? 0

  const affectedSeatIDs = new Set<SeatID>()
  events.forEach((event) => {
    collectAffectedSeatsFromDetail(event.detail, affectedSeatIDs)
    collectAffectedSeatsFromCard(event.card, affectedSeatIDs)
  })

  const hasCardChanges = overflowed || changes.statusCards.size > 0
  const shouldRenderStatistics = room.viewDirty || hasCardChanges
  const shouldRenderPublicZones =
    room.viewDirty || overflowed || room.publicViewRevision !== (cursor?.publicRevision ?? 0)
  const querySet =
    room.counter?.currentQuery && changes.cards.size > 0 ? room.counter.querySet : null
  const queryCardsChanged =
    querySet !== null && [...changes.cards].some((card) => querySet.has(card.id))
  const shouldRenderQueryPanel =
    room.viewDirty ||
    overflowed ||
    queryCardsChanged ||
    (cursor ? queryRevision !== cursor.queryRevision : hasCardChanges)
  const shouldRenderAllPlayers = forcedFullRender || overflowed

  return {
    shouldRenderStatistics,
    shouldRenderPublicZones,
    shouldRenderQueryPanel,
    cursor: { ...changes.cursor, publicRevision: room.publicViewRevision, queryRevision },
    shouldRenderAllPlayers,
    affectedSeatIDs,
    consumedEventCount: events.length,
    overflowed,
    latestSeq
  }
}

export function finishDirtyRender(
  room: Room,
  renderState?: Pick<DirtyRenderState, 'cursor'>,
  options: { deferPlayerRender?: boolean } = {}
): void {
  dirtyCardCursors.set(
    room,
    renderState?.cursor ?? {
      ...room.dirtyCardLog.cursor,
      publicRevision: room.publicViewRevision,
      queryRevision: room.counter?.revision ?? 0
    }
  )
  forceFullPlayerRenderRooms.delete(room)
  if (options.deferPlayerRender) markFullPlayerRender(room)
  room.clearViewDirty()
}

const keys = [
  'previousResolvedSeat',
  'nextResolvedSeat',
  'previousOwner',
  'nextOwner',
  'seatID',
  'fromSeatID'
]

function collectAffectedSeatsFromDetail(
  detail: Record<string, unknown> | null | undefined,
  affectedSeatIDs: Set<SeatID>
): void {
  if (!detail) return

  keys.forEach((key) => addSeat(detail[key], affectedSeatIDs))

  // 候选收缩时被移除的座位只存在于变更前席位集合，卡牌当前状态已看不到它。
  if (Array.isArray(detail.previousSeats)) {
    detail.previousSeats.forEach((seatID) => addSeat(seatID, affectedSeatIDs))
  }
}

function collectAffectedSeatsFromCard(card: Card, affectedSeatIDs: Set<SeatID>): void {
  addSeat(card.owner, affectedSeatIDs)
  addSeat(card.resolvedSeat, affectedSeatIDs)

  card.seats.forEach((seatID) => addSeat(seatID, affectedSeatIDs))

  card.locationCandidates.forEach((candidate) => {
    if (candidate.type === 'player') addSeat(candidate.seatID, affectedSeatIDs)
  })
}

function addSeat(value: unknown, affectedSeatIDs: Set<SeatID>): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 255) return
  affectedSeatIDs.add(value)
}
