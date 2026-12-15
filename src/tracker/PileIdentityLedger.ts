import { trackerLogger } from '@/utils/logger'
import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from './candidate/cardPositions'
import { getPositiveIDs } from './helper/cardIDs'
import type { CardID, PublicPosition } from './types/primitives'
import type {
  PileIdentityCohort,
  PileIdentityLedgerMove,
  PileIdentityShuffleTransition,
  PileIdentityLedgerMoveResult,
  PileIdentityLedgerReveal,
  PileIdentityLedgerView
} from './identity/types'
import {
  assertInternalState,
  collectConsistencyIssues,
  warnForIssues
} from './identity/pileIdentityDiagnostics'
/** commit() 的回滚快照；所有可变集合必须深拷贝。 */
interface PileIdentityLedgerState {
  revision: number
  generation: number
  identityUniverse: Set<CardID>
  locatedIdentityIDs: Set<CardID>
  knownPileIdentityIDs: Set<CardID>
  knownDiscardIdentityIDs: Set<CardID>
  previousDiscardCount: number
  cohorts: PileIdentityCohort[]
}

/** 账本快照需要稳定升序；真实身份提取和去重统一复用公共 helper。 */
function normalizeIDs(cardIDs: readonly CardID[]): CardID[] {
  return getPositiveIDs(cardIDs).sort((left, right) => left - right)
}

function normalizeCount(count: number): number {
  const normalized = Math.floor(Number(count))
  return Number.isFinite(normalized) ? Math.max(0, normalized) : 0
}

/**
 * 判断一次 2 -> 9 洗牌通知是否只是开局牌堆初始化。
 *
 * 实测协议存在两种等价形态：本地弃牌堆为空，或整副牌先暂存在弃牌堆。后者必须与普通
 * 弃牌洗回区分，否则初始卡池会在开局即被错误关闭世代并投影为 suspended 身份。
 */
export function isInitialPileShuffle(discardCount: number, deckCardCount: number): boolean {
  const normalizedDiscardCount = normalizeCount(discardCount)
  const normalizedDeckCardCount = normalizeCount(deckCardCount)
  return (
    normalizedDiscardCount === 0 ||
    (normalizedDeckCardCount > 0 && normalizedDiscardCount === normalizedDeckCardCount)
  )
}

const HISTORY_DEPENDENT_WARNINGS = new Set([
  'unexplained-pile-consumption',
  'revealed-pile-identity-without-cohort',
  'revealed-pile-identity-from-empty-cohort',
  'outside-reveal-from-all-in-cohort',
  'pile-reveal-from-empty-cohort',
  'anonymous-pile-insertion-capacity-shortage',
  'pile-identity-capacity-shortage'
])

/**
 * 牌堆身份账本维护未决身份、明确位置和物理暗槽数量；完整追踪另保留集合在堆基数。
 *
 * Room/Zone 负责匿名实体的数量、顺序和移动；本类不持有 Card 实体，也不尝试建立
 * CardID 与匿名槽的一一映射。协议无法证明批次边界时，账本宁可合并 cohort，也不沿用
 * 本地代表顺序制造精确信息。
 */
export class PileIdentityLedger {
  private state: PileIdentityLedgerState = {
    revision: 0,
    generation: 0,
    identityUniverse: new Set(),
    locatedIdentityIDs: new Set(),
    knownPileIdentityIDs: new Set(),
    knownDiscardIdentityIDs: new Set(),
    previousDiscardCount: 0,
    cohorts: []
  }
  get revision(): PileIdentityLedgerView['revision'] {
    return this.state.revision
  }
  get generation(): PileIdentityLedgerView['generation'] {
    return this.state.generation
  }
  get identityUniverse(): PileIdentityLedgerView['identityUniverse'] {
    return this.state.identityUniverse
  }
  get locatedIdentityIDs(): PileIdentityLedgerView['locatedIdentityIDs'] {
    return this.state.locatedIdentityIDs
  }
  get knownPileIdentityIDs(): PileIdentityLedgerView['knownPileIdentityIDs'] {
    return this.state.knownPileIdentityIDs
  }
  get knownDiscardIdentityIDs(): PileIdentityLedgerView['knownDiscardIdentityIDs'] {
    return this.state.knownDiscardIdentityIDs
  }
  get previousDiscardCount(): PileIdentityLedgerView['previousDiscardCount'] {
    return this.state.previousDiscardCount
  }
  get cohorts(): PileIdentityLedgerView['cohorts'] {
    return this.state.cohorts
  }

  constructor(readonly isFullTracking: () => boolean = () => true) {}

  /** 数量与身份覆盖分开；不完整历史下只聚合物理暗槽，不建立全集守恒陈述。 */
  reconcilePileCount(pileCountAfter: number): void {
    this.commit('reconcile:pileCount', () => this.reconcilePileCountInternal(pileCountAfter))
  }

  initialize(cardIDs: readonly CardID[]): void {
    const identities = normalizeIDs(cardIDs)
    this.state.revision += 1
    this.state.generation = 0
    this.state.identityUniverse = new Set(identities)
    this.state.locatedIdentityIDs.clear()
    this.state.knownPileIdentityIDs.clear()
    this.state.knownDiscardIdentityIDs.clear()
    this.state.previousDiscardCount = 0
    this.state.cohorts =
      identities.length === 0
        ? []
        : [
            {
              generation: 0,
              candidateIdentityIDs: new Set(identities),
              remainingPileCount: identities.length
            }
          ]

    if (import.meta.env.DEV) {
      warnForIssues(this, collectConsistencyIssues(this, identities.length, 'initialize'))
    }
  }

  registerAmbiguousOutsideGroup(cardIDs: readonly CardID[]): boolean {
    const identities = normalizeIDs(cardIDs)
    if (identities.length === 0) return false

    return this.commit('register:ambiguousOutsideGroup', () => {
      identities.forEach((cardID) => this.prepareIdentityForPile(cardID))
      this.state.cohorts.push({
        generation: this.state.generation,
        candidateIdentityIDs: new Set(identities),
        remainingPileCount: 0
      })
    })
  }

  applyMove(move: PileIdentityLedgerMove): PileIdentityLedgerMoveResult {
    let shuffleTransition: PileIdentityShuffleTransition | undefined
    const committed = this.commit(`move:${move.eventType}`, () => {
      const cardIDs = normalizeIDs(move.cardIDs)
      const knownCount = cardIDs.length
      const protocolUnknownCount = Math.max(0, normalizeCount(move.cardCount) - knownCount)
      // 常规摸牌的 CardIDs 可能为空，但 Room 已精确移走可见牌顶；RoomIdentity 用该字段把
      // 已知边界身份从账本中同步消费，剩余数量才按匿名槽处理。
      const knownPileIdentityIDsConsumed =
        move.fromZone === 1
          ? normalizeIDs(move.knownPileIdentityIDsConsumed ?? []).filter(
              (id) => !cardIDs.includes(id)
            )
          : []
      const maxAnonymousPileConsumptionCount = Math.max(
        0,
        protocolUnknownCount - knownPileIdentityIDsConsumed.length
      )
      const anonymousPileConsumptionCount =
        move.fromZone === 1
          ? Math.min(
              maxAnonymousPileConsumptionCount,
              normalizeCount(move.anonymousPileConsumptionCount ?? maxAnonymousPileConsumptionCount)
            )
          : protocolUnknownCount

      if (move.eventType === 'noop') {
        this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter)
        this.state.previousDiscardCount = normalizeCount(move.discardCountAfter)
        return
      }

      if (move.eventType === 'shuffleDiscardIntoPile') {
        shuffleTransition = this.createShuffleTransition(move)
        this.applyShuffleInternal(move.pileCountAfter, shuffleTransition)
        this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter)
        this.reconcilePileCountInternal(move.pileCountAfter)
        this.state.previousDiscardCount = normalizeCount(move.discardCountAfter)
        return
      }

      const staysInPile = move.fromZone === 1 && move.toZone === 1
      if (staysInPile) {
        if (
          move.toPosition === POSITION_RANDOM &&
          (move.eventType === 'moveKnown' || move.eventType === 'moveUnknown')
        ) {
          // 牌堆内实际随机重插也会失去定位；同区展示仍保留原有公开身份语义。
          this.insertKnownInternal(cardIDs, cardIDs.length, POSITION_RANDOM)
          this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter)
          this.reconcilePileCountInternal(move.pileCountAfter)
          this.state.previousDiscardCount = normalizeCount(move.discardCountAfter)
          return
        }
        // 同区展示只把身份从未决 cohort 提升为已知牌堆身份，不消费物理牌堆数量。
        cardIDs.forEach((cardID) => this.revealIdentityInPileInternal(cardID))
        this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter)
        this.reconcilePileCountInternal(move.pileCountAfter)
        this.state.previousDiscardCount = normalizeCount(move.discardCountAfter)
        return
      }

      if (move.fromZone === 1) {
        cardIDs.forEach((cardID) => this.revealIdentityFromPileInternal(cardID))
        knownPileIdentityIDsConsumed.forEach((cardID) =>
          this.revealIdentityFromPileInternal(cardID)
        )

        if (anonymousPileConsumptionCount > 0) {
          const isTopRangeGain = move.consumeAnonymousTopRange === true

          if (isTopRangeGain) {
            this.consumeAnonymousTopRangeInternal(anonymousPileConsumptionCount)
          } else if (move.moveType === 18) {
            // 暗取前 Room 已解除可能被选中身份的定位；此处只扣实际离堆的暗槽基数。
            this.consumeAnonymousInternal(anonymousPileConsumptionCount, POSITION_RANDOM)
          } else {
            this.consumeAnonymousInternal(anonymousPileConsumptionCount, move.fromPosition)
          }
        }
      } else if (move.toZone === 1) {
        if (cardIDs.length > 0) {
          // 位置特例已在协议入口修正；身份账本与实体层使用同一份归一化位置。
          this.insertKnownInternal(cardIDs, cardIDs.length, move.toPosition)
        }

        if (protocolUnknownCount > 0) {
          // 匿名回堆只增加物理数量，无法证明具体身份或插入边界，统一退化为单 cohort。
          this.degradeToSingleCohortInternal(move.pileCountAfter)
        }
      } else {
        cardIDs.forEach((cardID) => this.revealIdentityOutsidePileInternal(cardID))
      }

      if (move.fromZone === 2) {
        cardIDs.forEach((cardID) => this.state.knownDiscardIdentityIDs.delete(cardID))
      }
      if (move.toZone === 2) {
        cardIDs.forEach((cardID) => this.state.knownDiscardIdentityIDs.add(cardID))
      }

      this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter)
      this.reconcilePileCountInternal(move.pileCountAfter)
      this.state.previousDiscardCount = normalizeCount(move.discardCountAfter)
    })

    if (import.meta.env.DEV) {
      warnForIssues(
        this,
        collectConsistencyIssues(this, move.pileCountAfter, `move:${move.eventType}`)
      )
    }
    return committed && shuffleTransition ? { committed, shuffleTransition } : { committed }
  }

  applyReveal(reveal: PileIdentityLedgerReveal): void {
    this.commit(`reveal:${reveal.location}`, () => {
      normalizeIDs(reveal.cardIDs).forEach((cardID) => {
        if (reveal.location === 'pile') {
          // 牌堆内揭示只把身份从匿名 cohort 提升为已知牌堆身份，不改变物理牌堆数量。
          this.revealIdentityInPileInternal(cardID)
          return
        }

        // discard / outside 都已离开牌堆候选集合；差别只在是否仍是可枚举的弃牌身份。
        this.revealIdentityOutsidePileInternal(cardID)
        if (reveal.location === 'discard') {
          this.state.knownDiscardIdentityIDs.add(cardID)
          return
        }

        // 只有实体位置明确落在 pile、discard 之外时，才有证据撤销已知弃牌身份。
        this.state.knownDiscardIdentityIDs.delete(cardID)
      })
      this.reconcilePileCountInternal(reveal.pileCountAfter)
      this.state.previousDiscardCount = normalizeCount(reveal.discardCountAfter)
    })

    if (import.meta.env.DEV) {
      warnForIssues(
        this,
        collectConsistencyIssues(this, reveal.pileCountAfter, `reveal:${reveal.location}`)
      )
    }
  }

  insertKnown(
    cardIDs: readonly CardID[],
    count: number,
    position: PublicPosition,
    reason: string
  ): void {
    this.commit(reason, () => this.insertKnownInternal(cardIDs, count, position))
  }

  /** 放弃指定明牌的定位，转回未定位批次；不改变牌堆物理张数。 */
  anonymizeKnownPileIdentities(cardIDs: readonly CardID[], reason: string): void {
    const identities = normalizeIDs(cardIDs).filter((cardID) =>
      this.state.knownPileIdentityIDs.has(cardID)
    )
    if (identities.length === 0) return

    // 仅重新分类当前已定位牌堆身份；避免对已在 cohort 中的身份重复增加暗槽数。
    this.commit(reason, () =>
      this.insertKnownInternal(identities, identities.length, POSITION_RANDOM)
    )
  }

  getUnresolvedIdentityIDs(): CardID[] {
    // remainingPileCount 为 0 的 cohort 仍然有价值：它表示这些身份确定不在牌堆，但尚未
    // 展示到具体区域。实际洗牌会用本快照关闭旧世代：暗实体先退回匿名物理槽，身份本身
    // 转入 suspended 展示，等待后续协议再次明确出现。
    const identityIDs = new Set<CardID>()
    this.state.cohorts.forEach((cohort) => {
      cohort.candidateIdentityIDs.forEach((cardID) => identityIDs.add(cardID))
    })
    return normalizeIDs(Array.from(identityIDs))
  }

  private createShuffleTransition(move: PileIdentityLedgerMove): PileIdentityShuffleTransition {
    const discardCountBefore = normalizeCount(
      move.discardCountBefore ?? this.state.previousDiscardCount
    )
    const recycledIdentityIDs = normalizeIDs(
      move.knownDiscardIdentityIDsBefore ?? [...this.state.knownDiscardIdentityIDs]
    )
    const closesGeneration = !isInitialPileShuffle(
      discardCountBefore,
      this.state.identityUniverse.size
    )
    const ambiguousDiscardRecycleGroups = (move.ambiguousDiscardRecycleGroups ?? [])
      .map((group) => ({
        candidateIdentityIDs: normalizeIDs(group.candidateIdentityIDs),
        recycledCount: Math.min(
          normalizeCount(group.recycledCount),
          normalizeIDs(group.candidateIdentityIDs).length
        )
      }))
      .filter((group) => group.candidateIdentityIDs.length > 0 && group.recycledCount > 0)
    const ambiguousIdentityIDs = new Set(
      ambiguousDiscardRecycleGroups.flatMap((group) => group.candidateIdentityIDs)
    )

    return {
      closesGeneration,
      discardCountBefore,
      // 先冻结旧 cohort，再由同一事务滚动账本；Room 只能消费提交成功后的这份结果。
      expiringIdentityIDs:
        closesGeneration && this.isFullTracking()
          ? this.getUnresolvedIdentityIDs().filter((cardID) => !ambiguousIdentityIDs.has(cardID))
          : [],
      recycledIdentityIDs,
      ambiguousDiscardRecycleGroups
    }
  }

  private applyShuffleInternal(
    pileCountAfter: number,
    transition: PileIdentityShuffleTransition
  ): void {
    const discardCountBefore = transition.discardCountBefore
    const recycledIdentityIDs = transition.recycledIdentityIDs
    const ambiguousDiscardRecycleGroups = transition.ambiguousDiscardRecycleGroups
    if (!this.isFullTracking()) {
      if (transition.closesGeneration) this.state.generation += 1
      recycledIdentityIDs.forEach((cardID) => this.prepareIdentityForPile(cardID))
      ambiguousDiscardRecycleGroups.forEach((group) => {
        group.candidateIdentityIDs.forEach((cardID) => this.prepareIdentityForPile(cardID))
      })
      this.state.knownDiscardIdentityIDs.clear()
      this.degradeToSingleCohortInternal(pileCountAfter)
      return
    }
    const ambiguousRecycledCount = ambiguousDiscardRecycleGroups.reduce(
      (total, group) => total + normalizeCount(group.recycledCount),
      0
    )
    // 协议只给弃牌总数；减去已知弃牌身份后，剩余部分是无法建立新精确 cohort 的匿名弃牌。
    const anonymousDiscardCount = Math.max(
      0,
      discardCountBefore - recycledIdentityIDs.length - ambiguousRecycledCount
    )

    if (!transition.closesGeneration) {
      if (discardCountBefore > 0 || recycledIdentityIDs.length > 0 || ambiguousRecycledCount > 0) {
        // “整副牌暂存在弃牌堆”只是初始化载体差异，不代表 generation 0 已结束。已知弃牌
        // 身份先退回未决集合，匿名弃牌则由 reconcile 恢复完整牌堆基数；两者最终仍属于
        // 当前 generation，不滚动洗牌世代。
        recycledIdentityIDs.forEach((cardID) => this.prepareIdentityForPile(cardID))
        // 协议可能把全部匿名获得后的剩余量校正为零，仍需保留这些身份的零张候选批次。
        if (recycledIdentityIDs.length > 0) {
          this.state.cohorts.push({
            generation: this.state.generation,
            candidateIdentityIDs: new Set(recycledIdentityIDs),
            remainingPileCount: Math.min(discardCountBefore, recycledIdentityIDs.length)
          })
        }
        ambiguousDiscardRecycleGroups.forEach((group) => {
          const identities = normalizeIDs(group.candidateIdentityIDs)
          identities.forEach((cardID) => this.prepareIdentityForPile(cardID))
          if (identities.length === 0) return
          this.state.cohorts.push({
            generation: this.state.generation,
            candidateIdentityIDs: new Set(identities),
            remainingPileCount: Math.min(normalizeCount(group.recycledCount), identities.length)
          })
        })
        this.state.knownDiscardIdentityIDs.clear()
      }
      this.reconcilePileCountInternal(pileCountAfter)
      return
    }

    this.rotateFromDiscardInternal(recycledIdentityIDs)
    // Room 会随机打乱本次全部回收牌，已知弃牌和模糊回收组没有可证明的牌底相对顺序；
    // 因此合并为同一 generation 的无序总基数，底摸只能消费这个聚合 cohort。
    let recycledCohort =
      this.state.cohorts[0]?.generation === this.state.generation
        ? this.state.cohorts[0]
        : undefined
    ambiguousDiscardRecycleGroups.forEach((group) => {
      const identities = normalizeIDs(group.candidateIdentityIDs)
      identities.forEach((cardID) => this.prepareIdentityForPile(cardID))
      if (identities.length === 0) return

      const recycledCount = Math.min(normalizeCount(group.recycledCount), identities.length)
      if (!recycledCohort) {
        recycledCohort = {
          generation: this.state.generation,
          candidateIdentityIDs: new Set(identities),
          remainingPileCount: recycledCount
        }
        this.state.cohorts.unshift(recycledCohort)
        return
      }

      const targetCohort = recycledCohort
      identities.forEach((cardID) => targetCohort.candidateIdentityIDs.add(cardID))
      const mergedRemainingPileCount = targetCohort.remainingPileCount + recycledCount
      targetCohort.remainingPileCount = Math.min(
        mergedRemainingPileCount,
        targetCohort.candidateIdentityIDs.size
      )
    })
    this.state.knownDiscardIdentityIDs.clear()

    if (anonymousDiscardCount > 0) {
      // 匿名弃牌洗回后无法区分新旧世代边界，只保留“总共有多少暗身份在牌堆”。
      // 这是协议信息不足造成的正常降级；后续仍由物理牌堆张数核对，不作为账本异常告警。
      this.degradeToSingleCohortInternal(pileCountAfter)
      return
    }

    this.reconcilePileCountInternal(pileCountAfter)
  }

  private consumeAnonymousInternal(count: number, position?: PublicPosition): void {
    const normalizedCount = normalizeCount(count)
    if (normalizedCount === 0) return

    if (position === POSITION_RANDOM) {
      // 任意位置消费无法确定命中了哪个连续批次，先合并再只扣总基数。
      this.degradeToSingleCohortInternal(
        Math.max(0, this.getAccountedPileCount() - normalizedCount)
      )
      return
    }

    let remaining = normalizedCount
    // cohort 按牌底到牌顶存储：底摸正序消费，默认牌顶摸倒序消费。
    const indexes =
      position === POSITION_BOTTOM
        ? Array.from({ length: this.state.cohorts.length }, (_, index) => index)
        : Array.from(
            { length: this.state.cohorts.length },
            (_, index) => this.state.cohorts.length - 1 - index
          )

    for (const index of indexes) {
      if (remaining === 0) break
      const cohort = this.state.cohorts[index]
      const consumed = Math.min(cohort.remainingPileCount, remaining)
      cohort.remainingPileCount -= consumed
      remaining -= consumed
    }

    if (remaining > 0) {
      this.degradeToSingleCohortInternal(Math.max(0, this.getAccountedPileCount() - remaining))
      this.warn('unexplained-pile-consumption', {
        requestedCount: normalizedCount,
        unaccountedCount: remaining
      })
    }
  }

  private consumeAnonymousTopRangeInternal(count: number): void {
    const activeCohortCount = this.state.cohorts.filter(
      (cohort) => cohort.remainingPileCount > 0
    ).length
    if (activeCohortCount > 1) {
      // 协议只说明“牌顶范围内获得”，未提供范围宽度；多个活动批次时无法证明范围未跨界。
      this.degradeToSingleCohortInternal(this.getAccountedPileCount())
    }
    this.consumeAnonymousInternal(count, POSITION_TOP)
  }

  private revealIdentityFromPileInternal(cardID: CardID): void {
    if (!(cardID > 0)) return

    this.state.identityUniverse.add(cardID)
    this.state.locatedIdentityIDs.add(cardID)

    if (this.state.knownPileIdentityIDs.delete(cardID)) return
    const cohort = this.findIdentityCohort(cardID)
    if (!cohort) {
      this.warn('revealed-pile-identity-without-cohort', { cardID: cardID })
      return
    }

    // 身份明确从牌堆离开：候选集合与“仍在牌堆数量”必须同时减少。
    if (cohort.remainingPileCount <= 0) {
      this.warn('revealed-pile-identity-from-empty-cohort', { cardID: cardID })
    } else {
      cohort.remainingPileCount -= 1
    }
    cohort.candidateIdentityIDs.delete(cardID)
    this.removeEmptyCohorts()
  }

  private revealIdentityOutsidePileInternal(cardID: CardID): void {
    if (!(cardID > 0)) return

    this.state.identityUniverse.add(cardID)
    this.state.locatedIdentityIDs.add(cardID)

    if (this.state.knownPileIdentityIDs.delete(cardID)) return
    const cohort = this.findIdentityCohort(cardID)
    if (!cohort) return

    // partial cohort 中某个身份在牌堆外现身，只能删除该候选，不能断言在堆名额减少。
    // 只有 all-in-pile 陈述被证伪时，才同步修正 remainingPileCount 并发出诊断。
    if (this.isFullTracking() && cohort.candidateIdentityIDs.size <= cohort.remainingPileCount) {
      cohort.remainingPileCount = Math.max(0, cohort.remainingPileCount - 1)
      this.warn('outside-reveal-from-all-in-cohort', { cardID: cardID })
    }
    cohort.candidateIdentityIDs.delete(cardID)
    this.removeEmptyCohorts()
  }

  private revealIdentityInPileInternal(cardID: CardID): void {
    if (!(cardID > 0) || this.state.knownPileIdentityIDs.has(cardID)) return

    this.state.identityUniverse.add(cardID)
    this.state.locatedIdentityIDs.add(cardID)

    const cohort = this.findIdentityCohort(cardID)
    if (cohort) {
      // 从集合级暗身份提升为精确牌堆身份，总牌堆计数不变：cohort 基数减一，known 加一。
      if (cohort.remainingPileCount > 0) cohort.remainingPileCount -= 1
      else this.warn('pile-reveal-from-empty-cohort', { cardID: cardID })
      cohort.candidateIdentityIDs.delete(cardID)
      this.removeEmptyCohorts()
    }
    this.state.knownPileIdentityIDs.add(cardID)
  }

  private confirmVisiblePileIdentitiesInternal(cardIDs: readonly CardID[] | undefined): void {
    normalizeIDs(cardIDs ?? []).forEach((cardID) => this.revealIdentityInPileInternal(cardID))
  }

  private insertKnownInternal(
    cardIDs: readonly CardID[],
    count: number,
    position?: PublicPosition
  ): void {
    const identities = normalizeIDs(cardIDs)
    if (identities.length === 0) {
      this.insertAnonymousInternal(count, position)
      return
    }

    if (position === POSITION_RANDOM) {
      // 随机混入后只能确认身份属于牌堆，不能继续把本地实体位置当成协议事实。此类路径
      // （例如手气卡、回魂牌）由 Room 同步匿名化实体，因此身份仍进入未定位 cohort；同时
      // 随机落点会破坏所有既有暗槽批次边界。
      identities.forEach((cardID) => this.prepareIdentityForPile(cardID))
      const merged = this.mergeAllCohortsInternal()
      identities.forEach((cardID) => merged.candidateIdentityIDs.add(cardID))
      merged.remainingPileCount += identities.length
    } else {
      identities.forEach((cardID) => this.prepareIdentityForPile(cardID))

      // 已知牌精确置于牌顶/牌底时继续由 Room 中的正 ID 实体承载；ledger 以
      // knownPileIdentityIDs 记录其牌堆归属。端点顺序由物理 Zone 保存，常规摸牌会按实际
      // 实体精确消费，无需创建与 Room 身份分区冲突的 singleton cohort。
      identities.forEach((cardID) => this.revealIdentityInPileInternal(cardID))
    }

    const anonymousCount = Math.max(0, normalizeCount(count) - identities.length)
    if (anonymousCount > 0) this.insertAnonymousInternal(anonymousCount, position)
  }

  private insertAnonymousInternal(count: number, _position?: PublicPosition): void {
    const normalizedCount = normalizeCount(count)
    if (normalizedCount === 0) return

    // 匿名插入无法指认回堆身份；合并边界后，从身份全集补齐所有仍未定位的可能身份。
    const merged = this.mergeAllCohortsInternal()
    this.addUnresolvedUniverseToCohort(merged)
    const targetCount = merged.remainingPileCount + normalizedCount
    merged.remainingPileCount = this.isFullTracking()
      ? Math.min(targetCount, merged.candidateIdentityIDs.size)
      : targetCount
    if (this.isFullTracking() && targetCount > merged.candidateIdentityIDs.size) {
      this.warn('anonymous-pile-insertion-capacity-shortage', {
        targetCount,
        candidateCount: merged.candidateIdentityIDs.size
      })
    }
  }

  private prepareIdentityForPile(cardID: CardID): void {
    this.state.identityUniverse.add(cardID)
    this.state.locatedIdentityIDs.delete(cardID)
    this.state.knownDiscardIdentityIDs.delete(cardID)
    this.state.knownPileIdentityIDs.delete(cardID)
    this.removeIdentityFromCohorts(cardID, false)
  }

  private rotateFromDiscardInternal(cardIDs: readonly CardID[]): void {
    const identities = normalizeIDs(cardIDs)
    identities.forEach((cardID) => this.prepareIdentityForPile(cardID))
    this.state.generation += 1
    if (identities.length > 0) {
      // 洗回弃牌位于剩余牌堆下方，因此新 generation 插入数组牌底端。
      this.state.cohorts.unshift({
        generation: this.state.generation,
        candidateIdentityIDs: new Set(identities),
        remainingPileCount: identities.length
      })
    }
  }

  private reconcilePileCountInternal(pileCountAfter: number): void {
    if (!this.isFullTracking()) {
      this.degradeToSingleCohortInternal(pileCountAfter)
      return
    }
    const targetPileCount = normalizeCount(pileCountAfter)
    const targetHiddenCount = Math.max(0, targetPileCount - this.state.knownPileIdentityIDs.size)
    if (targetHiddenCount === this.getHiddenPileSlotCount()) return
    // 协议物理张数优先；出现差异时丢弃批次边界，但不丢弃身份全集。
    this.degradeToSingleCohortInternal(targetPileCount)
  }

  private degradeToSingleCohortInternal(pileCountAfter: number): void {
    const merged = this.mergeAllCohortsInternal()
    this.addUnresolvedUniverseToCohort(merged)

    const targetHiddenCount = Math.max(
      0,
      normalizeCount(pileCountAfter) - this.state.knownPileIdentityIDs.size
    )
    merged.remainingPileCount = this.isFullTracking()
      ? Math.min(targetHiddenCount, merged.candidateIdentityIDs.size)
      : targetHiddenCount
    if (this.isFullTracking() && targetHiddenCount > merged.candidateIdentityIDs.size) {
      this.warn('pile-identity-capacity-shortage', {
        targetHiddenCount,
        candidateCount: merged.candidateIdentityIDs.size
      })
    }
  }

  private addUnresolvedUniverseToCohort(cohort: PileIdentityCohort): void {
    // “未决”包含 remainingPileCount 为 0 的 cohort 成员；只排除已有具体位置或已知在堆身份。
    this.state.identityUniverse.forEach((cardID) => {
      if (this.state.locatedIdentityIDs.has(cardID) || this.state.knownPileIdentityIDs.has(cardID))
        return
      cohort.candidateIdentityIDs.add(cardID)
    })
  }

  private mergeAllCohortsInternal(): PileIdentityCohort {
    // 合并只丢失批次边界，候选身份并集与在堆名额总和必须保持守恒。
    const merged: PileIdentityCohort = {
      generation: this.state.generation,
      candidateIdentityIDs: new Set(),
      remainingPileCount: 0
    }
    this.state.cohorts.forEach((cohort) => {
      cohort.candidateIdentityIDs.forEach((cardID) => merged.candidateIdentityIDs.add(cardID))
      merged.remainingPileCount += cohort.remainingPileCount
    })
    this.state.cohorts = [merged]
    return merged
  }

  private removeIdentityFromCohorts(cardID: CardID, wasInPile: boolean): void {
    const cohort = this.findIdentityCohort(cardID)
    if (!cohort) return
    // 精确从牌堆取走会减少名额；从牌堆外定位仅在原陈述为 all-in-pile 时修正名额。
    if (wasInPile && cohort.remainingPileCount > 0) cohort.remainingPileCount -= 1
    if (
      this.isFullTracking() &&
      !wasInPile &&
      cohort.candidateIdentityIDs.size <= cohort.remainingPileCount
    ) {
      cohort.remainingPileCount = Math.max(0, cohort.remainingPileCount - 1)
    }
    cohort.candidateIdentityIDs.delete(cardID)
    this.removeEmptyCohorts()
  }

  private findIdentityCohort(cardID: CardID): PileIdentityCohort | undefined {
    return this.state.cohorts.find((cohort) => cohort.candidateIdentityIDs.has(cardID))
  }

  private removeEmptyCohorts(): void {
    this.state.cohorts = this.state.cohorts.filter(
      (cohort) =>
        cohort.candidateIdentityIDs.size > 0 ||
        (!this.isFullTracking() && cohort.remainingPileCount > 0)
    )
  }

  getHiddenPileSlotCount(): number {
    return this.state.cohorts.reduce((sum, cohort) => sum + cohort.remainingPileCount, 0)
  }

  getAccountedPileCount(): number {
    return this.state.knownPileIdentityIDs.size + this.getHiddenPileSlotCount()
  }

  private commit(reason: string, update: () => void): boolean {
    // 所有环境都保留集合与基数的回滚边界，完整守恒断言仅在 DEV 执行。
    const previous = captureState(this)
    try {
      update()
      if (import.meta.env.DEV) assertInternalState(this, reason)
      this.state.revision += 1
      return true
    } catch (error) {
      this.state = previous
      this.warn('transaction-rollback', { reason, error })
      return false
    }
  }

  warn(reason: string, detail: Record<string, unknown>): void {
    if (HISTORY_DEPENDENT_WARNINGS.has(reason) && !this.isFullTracking()) return
    if (trackerLogger.enabled !== false) {
      trackerLogger.warn('牌堆身份账本异常', { reason, ...detail })
    }
  }
}

function captureState(ledger: PileIdentityLedgerView): PileIdentityLedgerState {
  return {
    revision: ledger.revision,
    generation: ledger.generation,
    identityUniverse: new Set(ledger.identityUniverse),
    locatedIdentityIDs: new Set(ledger.locatedIdentityIDs),
    knownPileIdentityIDs: new Set(ledger.knownPileIdentityIDs),
    knownDiscardIdentityIDs: new Set(ledger.knownDiscardIdentityIDs),
    previousDiscardCount: ledger.previousDiscardCount,
    cohorts: ledger.cohorts.map((cohort) => ({
      generation: cohort.generation,
      candidateIdentityIDs: new Set(cohort.candidateIdentityIDs),
      remainingPileCount: cohort.remainingPileCount
    }))
  }
}

export type * from './identity/types'
export { getPileIdentitySnapshot } from './identity/pileIdentitySnapshot'
export { assertPileIdentityConsistency } from './identity/pileIdentityDiagnostics'
