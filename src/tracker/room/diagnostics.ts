import { AmbiguousKnownIndex, toComparableAmbiguousIndex } from '../projection/AmbiguousKnownIndex'
import type { Card } from '../model/Card'
import { CardLocationIndex, toComparableLocationIndex } from '../projection/CardLocationIndex'
import { assertPileIdentityConsistency } from '../identity/pileIdentityDiagnostics'
import type { PileIdentityConsistencyIssue } from '../identity/types'
import { getPublicZoneConsistencyIssues } from './publicZones'
import type { RoomContext } from './contracts'
import type { CardID } from '../types/primitives'
import { trackerLogger } from '@/utils/logger'

// 正常收敛 ≤2 轮，超过阈值即疑似某处虚报 changed 的非终止回归。
const CONVERGENCE_ROUNDS_WARN = 8
const SHADOW_INDEX_ASSERT_INTERVAL = 32

type ShadowIndexAssertionMode = 'disabled' | 'sampled' | 'always'

function readShadowIndexAssertionMode(): ShadowIndexAssertionMode {
  try {
    const debugAssert = new URLSearchParams(globalThis.location?.search ?? '').get('debugAssert')
    if (debugAssert === '1') return 'always'
    if (debugAssert === '0') return 'disabled'
  } catch {
    // 宿主 location 不可读时退回默认抽样，不让诊断配置影响记牌主流程。
  }

  return 'sampled'
}

/**
 * Room 的开发期诊断抽样状态与收敛轮数告警，生产构建不挂载。
 * 其余只读检查由本模块的独立函数执行，不参与牌局事实写入或约束推断。
 */
export class RoomDiagnostics {
  private readonly shadowIndexAssertionMode = readShadowIndexAssertionMode()
  private shadowIndexAssertionCount = 0

  constructor(private readonly room: RoomContext) {}

  reset(): void {
    this.shadowIndexAssertionCount = 0
  }

  shouldAssertShadowIndexConsistency(): boolean {
    if (this.shadowIndexAssertionMode === 'disabled') return false

    this.shadowIndexAssertionCount += 1
    if (this.shadowIndexAssertionMode === 'always') return true

    return (
      this.shadowIndexAssertionCount === 1 ||
      this.shadowIndexAssertionCount % SHADOW_INDEX_ASSERT_INTERVAL === 0
    )
  }

  assertConvergenceRounds(rounds: number): void {
    if (rounds <= CONVERGENCE_ROUNDS_WARN) return

    trackerLogger.warn('resolveConstraints 收敛轮数异常偏高，疑似虚报 changed 的非终止回归', {
      rounds,
      constraintGroupCount: this.room.constraintGroups.size
    })
  }
}

/**
 * 仅在 Room 物理状态与身份账本都完成事务后检查最终分区。
 * 低层物化和揭示允许分阶段写入，不应在尚未提交账本时调用。
 * cohort 身份由未定位池、暂停载体或牌序约束的范围载体承载，牌堆只保存匿名槽和精确明牌。
 */
export function assertPileIdentityLedgerConsistency(
  room: RoomContext,
  context = ''
): PileIdentityConsistencyIssue[] {
  if (!import.meta.env.DEV || room.trackingMode === 'degraded') return []

  const pile = room.getZone('pile')
  const suspendedIdentityIDs = new Set(
    Array.from(room.suspendedKnownCards, (card) => card.id).filter((cardID) => cardID > 0)
  )
  const issues = assertPileIdentityConsistency(
    room.pileIdentityLedger,
    pile.cards.length,
    context,
    {
      deckIdentityIDs: room.deckIdentities,
      unlocatedIdentityIDs: room.unlocatedIdentities,
      suspendedIdentityIDs,
      detachedIdentityIDs: new Set(
        Array.from(room.detachedKnownCards, (card) => card.id).filter((id) =>
          room.pileOrder.tracks(id)
        )
      )
    }
  )
  const hiddenPileIdentityIDs = pile.cards
    .filter((card) => card.id > 0 && card.isKnown !== true)
    .map((card) => card.id)

  hiddenPileIdentityIDs.forEach((cardID) => {
    issues.push({ context, reason: 'hidden-pile-identity', cardID })
  })

  if (hiddenPileIdentityIDs.length > 0) {
    trackerLogger.warn('牌堆仍存在正 ID 暗实体', {
      context,
      cardIDs: hiddenPileIdentityIDs
    })
  }

  return issues
}

export function assertIdentityReleased(room: RoomContext, cardID: CardID, reason: string): void {
  if (!import.meta.env.DEV) return

  const issues: string[] = []
  if (room.cardIndex.has(cardID)) issues.push('still-in-card-index')
  if (!room.unlocatedIdentities.has(cardID)) issues.push('missing-from-unlocated')
  if (!room.deckIdentities.has(cardID)) issues.push('missing-from-deck-identities')

  if (issues.length > 0) {
    trackerLogger.warn('身份解绑后分区守恒被破坏', {
      reason,
      cardID,
      issues
    })
  }
}

export function assertConservation(room: RoomContext, context = ''): void {
  if (!import.meta.env.DEV) return

  const cardsSet = new Set(room.trackedCards)
  const entityOwnerByID = new Map<number, Card>()
  const realCardsByID = new Map<number, Card[]>()
  const identityIssues: Record<string, unknown>[] = []

  room.trackedCards.forEach((card) => {
    const previousEntity = entityOwnerByID.get(card.entityID)
    if (previousEntity) {
      identityIssues.push({
        type: 'duplicated-entity-id',
        entityID: card.entityID,
        cardIDs: [previousEntity.id, card.id]
      })
    } else {
      entityOwnerByID.set(card.entityID, card)
    }

    if (card.hasRealIdentity) {
      const realCards = realCardsByID.get(card.id) ?? []
      realCards.push(card)
      realCardsByID.set(card.id, realCards)

      if (card.entityID !== card.id) {
        identityIssues.push({
          type: 'real-card-entity-mismatch',
          cardID: card.id,
          entityID: card.entityID
        })
      }

      if (room.cardIndex.get(card.id) !== card) {
        identityIssues.push({
          type: 'card-index-mismatch',
          cardID: card.id,
          cardEntityID: card.entityID
        })
      }
      return
    }

    if (card.id !== card.entityID || card.entityID >= 0) {
      identityIssues.push({
        type: 'anonymous-card-identity-mismatch',
        cardID: card.id,
        entityID: card.entityID
      })
    }
  })

  realCardsByID.forEach((cards, cardID) => {
    if (cards.length <= 1) return
    identityIssues.push({
      type: 'duplicated-real-id',
      cardID,
      entityIDs: cards.map((card) => card.entityID)
    })
  })

  room.cardIndex.forEach((card, cardID) => {
    if (card.isAnonymous || card.id !== cardID || !cardsSet.has(card) || card.entityID !== cardID) {
      identityIssues.push({
        type: 'invalid-card-index-entry',
        cardID,
        entityID: card.entityID,
        cardIsTracked: cardsSet.has(card)
      })
    }
  })

  room.deckIdentities.forEach((cardID) => {
    const located = room.cardIndex.has(cardID)
    const unlocated = room.unlocatedIdentities.has(cardID)
    if (located === unlocated) {
      identityIssues.push({
        type: located ? 'identity-both-located-and-unlocated' : 'identity-missing',
        cardID
      })
    }
  })

  room.unlocatedIdentities.forEach((cardID) => {
    if (cardID <= 0 || !room.deckIdentities.has(cardID)) {
      identityIssues.push({
        type: 'invalid-unlocated-identity',
        cardID
      })
    }
  })

  const slotIssues = getPublicZoneConsistencyIssues(room)
  const issues = [
    ...identityIssues.map((issue) => ({ domain: 'identity', ...issue })),
    ...slotIssues.map((issue) => ({ domain: 'slot', ...issue }))
  ]

  if (issues.length > 0) {
    trackerLogger.warn('Room 身份/槽位守恒观测发现不一致', {
      context,
      issues
    })
  }
}

export function assertPlayerSnapshotConsistency(room: RoomContext, playerCards: Card[]): void {
  if (!import.meta.env.DEV) return

  const freshPlayerCards = room.trackedCards.filter((card) => card.location === 'player')
  const consistent =
    freshPlayerCards.length === playerCards.length &&
    freshPlayerCards.every((card, index) => playerCards[index] === card)

  if (!consistent) {
    trackerLogger.warn('resolveConstraints player 快照与全量过滤结果不一致', {
      snapshotCardIDs: playerCards.map((card) => card.id),
      freshCardIDs: freshPlayerCards.map((card) => card.id)
    })
  }
}

export function assertLocationIndexConsistency(room: RoomContext): void {
  if (!import.meta.env.DEV) return

  const shadow = new CardLocationIndex()
  shadow.rebuild(room, { record: false })

  const live = JSON.stringify(toComparableLocationIndex(room.locationIndex, room))
  const expected = JSON.stringify(toComparableLocationIndex(shadow, room))

  if (live !== expected) {
    /* prettier-ignore */
    trackerLogger.warn('locationIndex 增量结果与全量 rebuild 不一致', { reason: 'resolveConstraints:incrementalLocationIndex' })
  }
}

export function assertAmbiguousKnownIndexConsistency(room: RoomContext): void {
  if (!import.meta.env.DEV) return

  const groups = Array.from(room.constraintGroups.values())
  const shadow = new AmbiguousKnownIndex(room)
  shadow.rebuild(groups, { record: false })

  const live = JSON.stringify(toComparableAmbiguousIndex(room.ambiguousKnownIndex, room))
  const expected = JSON.stringify(toComparableAmbiguousIndex(shadow, room))

  if (live !== expected) {
    /* prettier-ignore */
    trackerLogger.warn('ambiguousKnownIndex 增量结果与全量 rebuild 不一致', { reason: 'resolveConstraints:incrementalAmbiguousKnownIndex' })
  }
}
