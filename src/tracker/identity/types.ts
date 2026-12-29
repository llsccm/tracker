import type { CardID, PublicPosition } from '../types/primitives'
export type PileIdentityCohortKind = 'all-in-pile' | 'none-in-pile' | 'partial'
/**
 * 完整追踪时 cohort 表达集合级基数事实，不把 CardID 绑定到某个匿名物理槽。
 * 降级时只聚合物理暗槽数量，候选身份可能没有覆盖全部槽，不能据此执行全集推断。
 */
export interface PileIdentityCohort {
  /** 弃牌洗回时递增；同一 generation 的身份来自同一次牌堆世代。 */
  generation: number
  /** 尚未被协议定位、仍参与该集合陈述的真实身份。 */
  candidateIdentityIDs: Set<CardID>
  /** 完整追踪为集合在堆基数；降级时为聚合的物理暗槽数量。 */
  remainingPileCount: number
}
export interface PileIdentityCohortProjectionGroup {
  generation: number
  kind: PileIdentityCohortKind
  cardIDs: CardID[]
  remainingPileCount: number
}
export interface PileIdentityCohortSnapshot {
  generation: number
  groups: PileIdentityCohortProjectionGroup[]
  definitelyInPileIDs: CardID[]
  definitelyOutsidePileIDs: CardID[]
  flatCandidateWidth: number
}
/** 供 Room、测试与诊断逻辑消费的只读投影。 */
export interface PileIdentityLedgerSnapshot {
  revision: number
  identityUniverseIDs: CardID[]
  locatedIdentityIDs: CardID[]
  knownPileIdentityIDs: CardID[]
  knownDiscardIdentityIDs: CardID[]
  hiddenPileSlotCount: number
  accountedPileCount: number
  cohort: PileIdentityCohortSnapshot
}
export interface PileIdentityLedgerMove {
  eventType: string
  fromZone: number | null
  toZone: number | null
  cardIDs: readonly CardID[]
  cardCount: number
  pileCountBefore?: number
  anonymousPileConsumptionCount?: number
  knownPileIdentityIDsConsumed?: readonly CardID[]
  visiblePileIdentityIDsAfter?: readonly CardID[]
  fromPosition?: PublicPosition
  toPosition?: PublicPosition
  moveType?: number | null
  spellID?: number | null
  consumeAnonymousTopRange?: boolean
  /** 协议校准后的有效回收张数；未提供时兼容读取上一条账本观测。 */
  discardCountBefore?: number
  /** Room 在洗牌前核对的回堆候选身份；提供时优先于账本的旧弃牌快照。 */
  knownDiscardIdentityIDsBefore?: readonly CardID[]
  /** 弃牌堆中只知道集合与洗回数量的局部模糊组。 */
  ambiguousDiscardRecycleGroups?: readonly AmbiguousDiscardRecycleGroup[]
  pileCountAfter: number
  discardCountAfter: number
}
export interface AmbiguousDiscardRecycleGroup {
  candidateIdentityIDs: readonly CardID[]
  recycledCount: number
}
/** 账本完成洗牌事件后交给 Room 的世代过渡事实。 */
export interface PileIdentityShuffleTransition {
  closesGeneration: boolean
  discardCountBefore: number
  expiringIdentityIDs: CardID[]
  recycledIdentityIDs: CardID[]
  ambiguousDiscardRecycleGroups: AmbiguousDiscardRecycleGroup[]
}
export interface PileIdentityLedgerMoveResult {
  committed: boolean
  shuffleTransition?: PileIdentityShuffleTransition
}
/**
 * 明牌同步完成后，身份相对于牌堆账本的确定位置。
 *
 * `discard` 必须与 `outside` 分开：两者都不再属于牌堆 cohort，但只有前者会在下一次
 * 弃牌洗回时参与已知身份统计；`outside` 仅表示已有实体证明确实离开了牌堆和弃牌堆。
 */
export type PileIdentityRevealLocation = 'pile' | 'discard' | 'outside'
export interface PileIdentityLedgerReveal {
  cardIDs: readonly CardID[]
  location: PileIdentityRevealLocation
  pileCountAfter: number
  discardCountAfter: number
}
export interface PileIdentityConsistencyIssue {
  context: string
  reason: string
  expected?: number
  actual?: number
  cardID?: CardID
}
/**
 * Room 身份分区的只读切片，用于验证 cohort 身份仍有唯一的未定位、范围或暂停载体。
 *
 * ledger 只维护身份集合与牌堆基数，不持有 Card；因此跨越“身份账本 / 物理实体”边界的
 * 目标态断言必须由 Room 在一次协议事务完成后显式传入，而不能在 ledger 内部猜测。
 */
export interface PileIdentityRoomPartition {
  deckIdentityIDs: ReadonlySet<CardID>
  unlocatedIdentityIDs: ReadonlySet<CardID>
  suspendedIdentityIDs: ReadonlySet<CardID>
  detachedIdentityIDs?: ReadonlySet<CardID>
}
export interface PileIdentityLedgerView {
  readonly revision: number
  readonly generation: number
  readonly identityUniverse: ReadonlySet<CardID>
  readonly locatedIdentityIDs: ReadonlySet<CardID>
  readonly knownPileIdentityIDs: ReadonlySet<CardID>
  readonly knownDiscardIdentityIDs: ReadonlySet<CardID>
  readonly previousDiscardCount: number
  readonly cohorts: readonly Readonly<
    Omit<PileIdentityCohort, 'candidateIdentityIDs'> & { candidateIdentityIDs: ReadonlySet<CardID> }
  >[]
  isFullTracking(): boolean
  getHiddenPileSlotCount(): number
  getAccountedPileCount(): number
  getUnresolvedIdentityIDs(): CardID[]
  warn(reason: string, detail: Record<string, unknown>): void
}
