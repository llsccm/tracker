import type { Card } from '../model/Card'
import type { ConstraintGroup } from '../constraint/ConstraintGroup'
import type { SeatID, TrackingMode } from '../types/primitives'
export interface HandCountObservation {
  readonly seatID: SeatID
  readonly hasObservedHandCount: boolean
  readonly observedHandCount: number
}
/** 手牌分配只读取事实与相关约束，不持有完整单局容器。 */
export interface ConstraintRoomContext {
  readonly players: ReadonlyMap<SeatID, HandCountObservation>
  readonly constraintGroups: ReadonlyMap<string | number, ConstraintGroup>
  readonly detachedKnownCards: ReadonlySet<Card>
  readonly playerSnapshot: { getCardsForSeats(seats: Iterable<SeatID>): Card[] }
  refreshPlayerSnapshot(): Card[]
}
export interface PlayerHost extends ConstraintRoomContext {
  readonly cards: readonly Card[]
  readonly trackingMode: TrackingMode
}
