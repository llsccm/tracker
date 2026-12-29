import type { PublicZoneName } from '../types/primitives'
/** 模型写入所需的最小宿主能力，不依赖 Room 或模型实现。 */
export interface CardHost<TCard> {
  allocateAnonymousEntityID(): number
  getCurrentTimestamp(): { turn: number; round: number; phase: number }
  notifyCardChanged(card: TCard | null, event?: Record<string, unknown>): void
  notifyCardStatusChanged(card: TCard): void
  clearCardsFromPublicZones(cards?: TCard[]): void
  readonly dirtyCardLog: { batch<T>(operation: () => T): T }
}
export interface ZoneHost<TZone> {
  readonly zones: ReadonlyMap<PublicZoneName, TZone>
  markPublicZoneDirty(zoneID: PublicZoneName | null | undefined): void
}

export interface SkillStateHost {
  readSkillState<T = unknown>(key: string | number): T | undefined
  ensureSkillState<T>(key: string | number, create: () => T): T
  setSkillState<T>(key: string | number, state: T): void
  deleteSkillState(key: string | number): void
}
