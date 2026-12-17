import { trackerLogger } from '@/utils/logger'
import type { RoomContext } from './contracts'
import type { CardID } from '../types/primitives'
import type { PileIdentityLedgerMove, PileIdentityShuffleTransition } from '../identity/types'
import { assertPileIdentityLedgerConsistency } from './diagnostics'
import type { ShufflePileOptions } from './shuffleTypes'
export type { ShufflePileOptions } from './shuffleTypes'

export class RoomShuffle {
  constructor(
    private readonly room: RoomContext,
    private readonly setPileCountKnown: (known: boolean) => void
  ) {}
  shufflePile(options: ShufflePileOptions = {}): void {
    this.room.pileOrder.clear()
    const pile = this.room.getZone('pile')
    const discard = this.room.getZone('discard')

    const normalizedCardCount =
      options.cardCount !== null && options.cardCount !== undefined
        ? Math.floor(options.cardCount)
        : NaN
    const hasProtocolPileCount = Number.isFinite(normalizedCardCount) && normalizedCardCount >= 0
    this.setPileCountKnown(hasProtocolPileCount)
    const remainingPileCards = [...pile.cards]
    const recycledCards = [...discard.cards]
    const projectedPileCount = remainingPileCards.length + recycledCards.length
    const targetPileCount = hasProtocolPileCount ? normalizedCardCount : projectedPileCount
    const knownRemainingPileCards = remainingPileCards.filter(
      (card) => card.id > 0 && card.isKnown === true
    )
    // 协议总数连现有明牌都容纳不了时，旧位置事实已失效，整组降级为候选而不猜测保留哪张。
    const ambiguousRemainingPileCards =
      knownRemainingPileCards.length > targetPileCount ? knownRemainingPileCards : []
    const shuffleIdentityCards = [...recycledCards, ...ambiguousRemainingPileCards]
    const knownDiscardIdentityIDsBefore = shuffleIdentityCards
      .map((card) => card.id)
      .filter((cardID) => cardID > 0)
    const identityMove = {
      eventType: 'shuffleDiscardIntoPile',
      fromZone: 2,
      toZone: 9,
      cardIDs: [],
      cardCount: targetPileCount,
      pileCountBefore: remainingPileCards.length,
      visiblePileIdentityIDsAfter:
        ambiguousRemainingPileCards.length > 0
          ? []
          : this.room.identity.collectVisiblePileTopIdentityIDs(),
      ambiguousDiscardRecycleGroups: options.ambiguousDiscardRecycleGroups
    }
    // 洗牌会同时关闭旧 cohort 与建立洗回批次；必须先让账本原子提交这次过渡，RoomContext 才能
    // 把提交结果投影成 suspended/匿名实体，避免物理状态领先于身份权威。
    const shuffleTransition = this.applyPileIdentityShuffleBeforePhysicalMove(
      identityMove,
      targetPileCount,
      Math.max(0, targetPileCount - remainingPileCards.length),
      knownDiscardIdentityIDsBefore
    )
    const closesPileGeneration = shuffleTransition?.closesGeneration === true
    const recycledIdentityIDs = new Set(
      shuffleTransition?.recycledIdentityIDs ?? knownDiscardIdentityIDsBefore
    )
    const expiringIdentityIDs = shuffleTransition?.expiringIdentityIDs ?? []
    const identityContext = `move:${identityMove.eventType}`
    const newlySuspendedCardIDs: CardID[] = []

    const rebuildPileAfterShuffle = () => {
      // 只随机洗回弃牌堆；原本仍留在牌堆里的部分保持相对顺序，避免已知牌堆顶被误重排。
      for (let i = recycledCards.length - 1; i > 0; i -= 1) {
        const randomIndex = Math.floor(Math.random() * (i + 1))
        const recycledCard = recycledCards[randomIndex]
        recycledCards[randomIndex] = recycledCards[i]
        recycledCards[i] = recycledCard
      }

      const rebuiltPileCards = this.room.publicZones.resizeShuffledPile(
        [...recycledCards, ...remainingPileCards],
        targetPileCount
      )
      pile.replaceAll(rebuiltPileCards)
      return rebuiltPileCards
    }

    if (closesPileGeneration) {
      // 每个过期未决身份都需要一个 suspended 展示实体；这些实体不占牌堆物理槽。
      // 尚未物化的身份会直接按最终 suspended 状态注册，避免污染只服务既有投影的脏事件流。
      const suspensionResult = this.room.identity.suspendUnresolvedPileIdentitiesForShuffle(
        expiringIdentityIDs,
        recycledIdentityIDs
      )
      newlySuspendedCardIDs.push(...suspensionResult.suspendedIdentityIDs)
    }

    if (shuffleIdentityCards.length > 0) {
      // 无论是真实换代还是全量弃牌形态的初洗，洗回后的随机位置都不再承载正 ID；区别仅
      // 在于前者会暂停旧世代未出现身份，后者仍把全部身份保留在 generation 0 未决集合。
      // 全部身份都先保留到未定位分区，多余物理槽退出牌堆时不会带走候选身份。
      shuffleIdentityCards.forEach((card) => {
        if (card.id <= 0) return
        this.room.anonymizeLocatedIdentity(card, 'shufflePile:recycledIdentity')
      })
    }

    recycledCards.forEach((card) => card.reset())
    this.room.removeCardsFromConstraintGroups(remainingPileCards)
    this.room.removeCardsFromConstraintGroups(recycledCards)
    const rebuiltPileCards = rebuildPileAfterShuffle()

    const actualPileCount = pile.cards.length
    const rebuiltPileCount = rebuiltPileCards.length
    const discardCountAfterShuffle = discard.cards.length

    // rebuiltPileCards 是本次写入 pile.replaceAll() 的实体列表；写入后它应与 pile.cards 长度一致，
    // 且 discard 中被洗回的牌应已被 replaceAll() 从弃牌堆移除。
    if (
      actualPileCount !== targetPileCount ||
      actualPileCount !== rebuiltPileCount ||
      discardCountAfterShuffle !== 0
    ) {
      if (trackerLogger.enabled !== false) {
        trackerLogger.warn('洗牌后实际牌堆实体数量不一致', {
          reason: 'shufflePile:actualPileConsistency',
          targetPileCount,
          actualPileCount,
          rebuiltPileCount,
          discardCountAfterShuffle,
          rebuiltPileCardIDs: rebuiltPileCards.map((card) => card.id),
          actualPileCardIDs: pile.cards.map((card) => card.id)
        })
      }
    }

    if (newlySuspendedCardIDs.length > 0) {
      if (import.meta.env.DEV && trackerLogger.enabled !== false) {
        trackerLogger.info('洗牌后暂停追踪旧牌堆世代中尚未出现的身份', {
          suspendedCardIDs: newlySuspendedCardIDs,
          activeSuspendedCardIDs: Array.from(
            this.room.suspendedKnownCards,
            (card) => card.id
          ).filter((cardID) => cardID > 0)
        })
      }
    }

    // 账本已经在物理事务前滚动；这里完成实体投影、收敛与最终态校验，事务中间态不告警。
    this.room.identity.anonymizePileCohortIdentityEntities(identityContext)
    this.room.detachedKnownCards.forEach((card) => {
      card.removePublicCandidates(
        (candidate) => candidate.zone === 'pile' || candidate.zone === 'discard'
      )
    })
    this.room.resolveConstraints()
    if (import.meta.env.DEV) {
      assertPileIdentityLedgerConsistency(this.room, identityContext)
    }
  }
  private applyPileIdentityShuffleBeforePhysicalMove(
    move: Omit<PileIdentityLedgerMove, 'pileCountAfter' | 'discardCountAfter'>,
    pileCountAfter: number,
    discardCountBefore: number,
    knownDiscardIdentityIDsBefore: readonly CardID[]
  ): PileIdentityShuffleTransition | null {
    try {
      const result = this.room.identity.commitShuffle({
        ...move,
        discardCountBefore,
        knownDiscardIdentityIDsBefore,
        pileCountAfter,
        discardCountAfter: 0
      })
      if (result.committed && result.shuffleTransition) return result.shuffleTransition

      if (trackerLogger.enabled !== false) {
        trackerLogger.warn('洗牌前牌堆身份账本事务未提交，已跳过旧世代身份暂停', {
          move,
          pileCountAfter,
          discardCountBefore,
          knownDiscardIdentityIDsBefore
        })
      }
    } catch (error) {
      if (trackerLogger.enabled !== false) {
        trackerLogger.warn('洗牌前牌堆身份账本更新失败，已跳过旧世代身份暂停', {
          error,
          move,
          pileCountAfter,
          discardCountBefore,
          knownDiscardIdentityIDsBefore
        })
      }
    }
    return null
  }
}
