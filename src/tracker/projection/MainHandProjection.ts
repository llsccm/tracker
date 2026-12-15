import type { ProjectionRoomView } from '../room/contracts'
import type { CardID } from '../types/primitives'

/** 主视角确定手牌的领域快照；订阅不依赖 DOM、顺位或视图是否挂载。 */
export class MainHandProjection {
  private cardIDs: readonly CardID[] | null = null
  private readonly listeners = new Set<() => void>()

  constructor(private readonly room: ProjectionRoomView) {}

  get snapshot(): readonly CardID[] | null {
    return this.cardIDs
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  refresh(): void {
    const room = this.room
    const next =
      room.isDeckReady && room.mySeatID !== undefined
        ? (room.locationIndex.knownHandBySeat.get(room.mySeatID) ?? [])
            .map((card) => card.id)
            .filter((id) => id > 0)
        : null
    if (next === null && this.cardIDs === null) return
    if (
      next !== null &&
      this.cardIDs !== null &&
      next.length === this.cardIDs.length &&
      next.every((id, index) => id === this.cardIDs![index])
    )
      return
    this.cardIDs = next === null ? null : Object.freeze(next)
    this.listeners.forEach((listener) => listener())
  }

  reset(): void {
    if (this.cardIDs === null) return
    this.cardIDs = null
    this.listeners.forEach((listener) => listener())
  }
}
