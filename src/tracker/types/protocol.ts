import type { CardID, SeatID, SpellID, ZoneID } from './primitives'
import type {
  MoveRoute,
  PileSelection,
  PublicCandidateReveal,
  PublicCandidate,
  ExpectedLocationSlots
} from './endpoints'
/** 移动执行选项不携带来源或目标的镜像。 */
export interface ProtocolMoveExecutionOptions<TCard> {
  triggerSpellID?: SpellID | null
  combinationID?: number | string | null
  cardCount?: number
  handMoveCount?: number
  moveType?: number
  expectedSlotsByLocation?: ExpectedLocationSlots
  anonymizeCards?: TCard[]
  requireAnonymizeSuccess?: boolean
  pileIdentityCardIDs?: readonly CardID[]
  pileIdentityEvent?: Pick<ProtocolMoveEvent<TCard>, 'type' | 'cardCount' | 'protocol'>
  sourceCards?: TCard[]
  pileSelection?: PileSelection
  consumeAnonymousTopRange?: boolean
  publicCandidateSource?: ProtocolPublicCandidateSource<TCard>
  forceRandomHandTransferCandidates?: boolean
  publicCandidateReveal?: PublicCandidateReveal
  postMovePublicCandidates?: ProtocolPostMovePublicCandidate<TCard>[]
  pluginMeta?: Readonly<Record<string, unknown>>
  sourceEvent?: MoveSourceEvent
}
export interface ProtocolRoomMoveRequest<TCard>
  extends MoveRoute, ProtocolMoveExecutionOptions<TCard> {}
/** 实体完成公共区移动后再附加的范围候选，避免物理代表槽被解释为精确位置。 */
export interface ProtocolPostMovePublicCandidate<TCard> {
  card: TCard
  candidate: PublicCandidate
}
export type RawMoveEventType =
  | 'noop'
  | 'resolveConstraints'
  | 'showCards'
  | 'shuffleDiscardIntoPile'
  | 'drawKnown'
  | 'drawUnknown'
  | 'discardKnown'
  | 'returnToPile'
  | 'moveToMark'
  | 'moveToEquip'
  | 'moveToJudge'
  | 'moveKnown'
  | 'moveUnknown'
  | 'revealPublicCandidate'
/** PubGsCMoveCard 的 12 个核心字段固定存在；0 表示无技能，255 等端点 ID 按区域解释。 */
export interface RawMoveCardEvent {
  CardIDs: readonly CardID[]
  readonly CardCount: number
  /** 公共区可使用 255，标记区也可能使用技能 ID；不能无条件当作座位。 */
  FromID: number
  FromPosition: number
  FromZone: ZoneID
  FromZoneParam: SpellID
  ToID: number
  ToPosition: number
  ToZone: ZoneID
  ToZoneParam: SpellID
  MoveType: number
  SpellID: SpellID
  SrcSeatID?: SeatID
  Label?: string
  isSend?: boolean
}
export interface ReconnectSeatInfo {
  SeatID: SeatID
  HandCardCount: number
  EquipCardCount: number
  EquipCards: readonly { CardId: CardID; SubType?: number }[]
  JudgeCardCount: number
  JudgeCards: readonly { CardId: CardID; SpellId: SpellID }[]
  CharacterID?: number
  Figure?: number
}
/** 旧录制可以只有重连标记；实际重连消息还携带当前局面的数量和玩家区快照。 */
export interface ReconnectGameSnapshot {
  CardPileCount?: number
  SeatInfos?: readonly ReconnectSeatInfo[]
}
/** 重连主视角的当前手牌；0 表示牌面未知，Count 是完整手牌总数。 */
export interface ReconnectGameHandSnapshot {
  SeatIndex: SeatID
  Count: number
  CardIDs: readonly CardID[]
}
/** 最终完整协议的只读视图；不复制对象，也不放宽必填字段。 */
export type NormalizedMoveCardFields = Readonly<RawMoveCardEvent>
/** 协议修正只允许改牌 ID 与端点位置，其余字段仍以原始协议为准。 */
export type PatchedMoveCardFields = Omit<
  NormalizedMoveCardFields,
  'CardIDs' | 'FromPosition' | 'ToPosition'
> & {
  CardIDs: CardID[]
  FromPosition: number
  ToPosition: number
}
export interface MoveSourceEvent {
  /** 触发本事件的协议技能，与目标标记空间 ID 分开。 */
  spellID?: SpellID
  type?: string
  label?: string
  moveType?: number
  raw?: RawMoveCardEvent | Record<string, unknown>
  [key: string]: unknown
}
/** 原样转移时的候选来源；只筛选公共候选，不指定物理来源或真实身份。 */
export interface ProtocolPublicCandidateSource<TCard> {
  fromSeat: SeatID
  cards: TCard[]
}
export type ProtocolMoveOptions<TCard> = Omit<
  ProtocolMoveExecutionOptions<TCard>,
  'triggerSpellID' | 'pileIdentityEvent'
>
export interface ProtocolMoveEvent<TCard> extends MoveRoute {
  /** 直接引用最终 patched，后续只读；raw 仅用于原始数据追溯。 */
  readonly protocol: NormalizedMoveCardFields
  type: RawMoveEventType
  cardIDs: readonly CardID[]
  cardCount: number
  moveType?: number
  options: ProtocolMoveOptions<TCard>
  raw?: RawMoveCardEvent | Record<string, unknown>
}

export type NormalizedMoveEvent<TCard> = ProtocolMoveEvent<TCard>
