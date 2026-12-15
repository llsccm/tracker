import type { CardID, SeatID, SpellID, SubZone, PublicZoneName, PublicPosition } from './primitives'
export type PlayerMoveArea =
  | { readonly subZone: 'hand' | 'equip' | 'judge' }
  | { readonly subZone: 'mark'; readonly markSpellID: SpellID | null }
export type PlayerMoveEndpoint = Readonly<{
  type: 'player'
  seatID: SeatID
}> &
  PlayerMoveArea
export interface PublicMoveEndpoint {
  readonly type: 'public'
  readonly zone: 'pile' | 'discard' | 'process' | 'exchange' | 'exile'
  readonly position: PublicPosition
}
export interface PopupMoveEndpoint {
  readonly type: 'popup'
  readonly spaceID: number
}
export interface OutsideMoveEndpoint {
  readonly type: 'outside'
}
export type MoveEndpoint =
  | PlayerMoveEndpoint
  | PublicMoveEndpoint
  | PopupMoveEndpoint
  | OutsideMoveEndpoint
/** 来源未定位不授予游戏外创建身份的语义。 */
export interface UnresolvedMoveSource {
  readonly type: 'unresolved'
  /** 未知协议区域仍保留原取牌位置，供既有暗牌降级路径使用。 */
  readonly position: PublicPosition
}
/** 多座位是同一批牌的可能归属，不是向每个座位分别发牌。 */
export type PlayerCandidateTarget = Readonly<{
  type: 'playerCandidates'
  seatIDs: readonly [SeatID, SeatID, ...SeatID[]]
}> &
  PlayerMoveArea
export type MoveSource = MoveEndpoint | UnresolvedMoveSource
export type MoveTarget = MoveEndpoint | PlayerCandidateTarget
export interface MoveRoute {
  readonly from: MoveSource
  readonly to: MoveTarget
}
/** 普通检索从底部暗槽扣数；随机及牌顶选取才追踪范围内已展示牌的去向。 */
export type PileSelection = 'bottomSearch' | 'random' | { readonly topCount: number }
export interface SubZoneCandidate {
  seatID: SeatID
  subZone: SubZone
  spellID: SpellID | null
}
export interface PublicCandidate {
  zone: PublicZoneName
  position: PublicPosition | null
  count: number | null
  label: string | null
}
/** 只公开公共区端点范围、不足以绑定具体卡牌槽位的展示事实。 */
export interface PublicCandidateReveal {
  zone: PublicZoneName
  position: PublicPosition
  count: number
}
export interface PlayerLocationCandidate extends SubZoneCandidate {
  type: 'player'
}
export interface PublicLocationCandidate extends PublicCandidate {
  type: 'public'
}
export interface ContainerLocationCandidate {
  type: 'container'
  containerType: 'equipment'
  cardID: CardID
  spellID: SpellID | null
}
export interface OutsideLocationCandidate {
  type: 'outside'
  zone: PublicZoneName
  /** exchange 暂存候选的批次令牌；缺省时仍表示普通游戏外位置。 */
  batchID?: string
}
/** 区域 8 的临时弹窗位置；空间标识不是玩家座位。 */
export interface PopupLocationCandidate {
  type: 'popup'
  spaceID: number
}
export type LocationCandidate =
  | PlayerLocationCandidate
  | PublicLocationCandidate
  | ContainerLocationCandidate
  | OutsideLocationCandidate
  | PopupLocationCandidate
export interface LocationCandidateInput {
  spaceID?: number | null
  type?: LocationCandidate['type']
  seatID?: SeatID
  subZone?: SubZone | null
  spellID?: SpellID | null
  zone?: PublicZoneName | null
  position?: PublicPosition | null
  /** 公共候选的范围张数；null 或省略表示未知范围，不表示零张。 */
  count?: number | null
  label?: string | null
  cardID?: CardID
  containerCardID?: CardID | string
  containerType?: string | null
  /** 交换区逻辑候选的批次令牌；仅 type=outside 且 zone=exchange 时使用。 */
  batchID?: string | null
}
export type ExpectedLocationSlots =
  | Map<string | LocationCandidateInput, number | { readonly min: number; readonly max: number }>
  | Record<string, number | { readonly min: number; readonly max: number }>
