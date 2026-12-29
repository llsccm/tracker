export type CardID = number
export type TrackingMode = 'full' | 'degraded'
/** 玩家物理座位为 0–7；协议公共端点 FromID/ToID 另按区域解释。 */
export type SeatID = number
/** 协议技能 ID 为数字，0 表示与技能无关；内部状态的 null 由各字段单独声明。 */
export type SpellID = number
export type ZoneID = number
/** 玩家子区域 */
export type SubZone = 'hand' | 'equip' | 'judge' | 'mark'
export type PublicZoneName = 'outside' | 'pile' | 'discard' | 'process' | 'exchange' | 'exile'
export type PublicPosition = number | 'top' | 'bottom' | 'random' | 'any'
export interface SeatInfo {
  SeatID?: number
  seat_id?: number
  user_temp_id?: number
  ClientID?: number
  [key: string]: unknown
}
export type CardLocation = PublicZoneName | 'player' | 'popup' | 'suspended'

export function isPublicZoneName(value: string): value is PublicZoneName {
  return (
    value === 'outside' ||
    value === 'pile' ||
    value === 'discard' ||
    value === 'process' ||
    value === 'exchange' ||
    value === 'exile'
  )
}
export function isSubZone(value: string): value is SubZone {
  return value === 'hand' || value === 'equip' || value === 'judge' || value === 'mark'
}
