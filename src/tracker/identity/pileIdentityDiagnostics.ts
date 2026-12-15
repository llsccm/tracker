import type { CardID } from '../types/primitives'
import type {
  PileIdentityLedgerView,
  PileIdentityConsistencyIssue,
  PileIdentityRoomPartition
} from './types'
function normalizeCount(count: number): number {
  const normalized = Math.floor(Number(count))
  return Number.isFinite(normalized) ? Math.max(0, normalized) : 0
}
/**
 * 检查账本内部基数，并在 Room 提供身份分区时启用最终目标态断言。
 *
 * cohort 身份有两种合法的 Room 表达：未物化身份留在 `unlocatedIdentities`；旧世代失效
 * 后，为了继续向用户展示而创建的身份则进入 `suspendedKnownCards`。suspended 实体只有
 * 展示身份，没有物理位置，牌堆基数与集合归属仍以本 ledger 为权威。
 *
 * 该断言必须放在 Room 物理移动和 ledger 事件都完成之后运行，事务中途的短暂状态不参与
 * 判断。
 */
export function assertPileIdentityConsistency(
  ledger: PileIdentityLedgerView,
  pileCount: number,
  context: string,
  roomPartition?: PileIdentityRoomPartition
): PileIdentityConsistencyIssue[] {
  const issues = collectConsistencyIssues(ledger, pileCount, context, roomPartition)
  warnForIssues(ledger, issues)
  return issues
}
export function collectConsistencyIssues(
  ledger: PileIdentityLedgerView,
  pileCount: number,
  context: string,
  roomPartition?: PileIdentityRoomPartition
): PileIdentityConsistencyIssue[] {
  const issues: PileIdentityConsistencyIssue[] = []
  const seen = new Set<CardID>()

  // cohort 身份必须互斥，且不能同时出现在任何精确位置集合中。
  ledger.cohorts.forEach((cohort) => {
    if (
      cohort.remainingPileCount < 0 ||
      (ledger.isFullTracking() && cohort.remainingPileCount > cohort.candidateIdentityIDs.size)
    ) {
      issues.push({
        context,
        reason: 'cohort-cardinality-out-of-range',
        expected: cohort.candidateIdentityIDs.size,
        actual: cohort.remainingPileCount
      })
    }

    cohort.candidateIdentityIDs.forEach((cardID) => {
      if (seen.has(cardID)) issues.push({ context, reason: 'duplicate-cohort-identity', cardID })
      if (!ledger.identityUniverse.has(cardID)) {
        issues.push({ context, reason: 'cohort-identity-missing-from-universe', cardID })
      }
      if (ledger.locatedIdentityIDs.has(cardID)) {
        issues.push({ context, reason: 'located-identity-in-cohort', cardID })
      }
      if (ledger.knownPileIdentityIDs.has(cardID)) {
        issues.push({ context, reason: 'known-pile-identity-in-cohort', cardID })
      }
      if (roomPartition && !roomPartition.deckIdentityIDs.has(cardID)) {
        issues.push({ context, reason: 'cohort-identity-missing-from-room-universe', cardID })
      }
      if (roomPartition) {
        const isUnlocated = roomPartition.unlocatedIdentityIDs.has(cardID)
        const isSuspended = roomPartition.suspendedIdentityIDs.has(cardID)
        const hasCarrier = isSuspended || roomPartition.detachedIdentityIDs?.has(cardID)
        if (!isUnlocated && !hasCarrier) {
          issues.push({
            context,
            reason: 'cohort-identity-missing-from-room-partition',
            cardID
          })
        }
        if (isUnlocated && hasCarrier) {
          issues.push({
            context,
            reason: 'cohort-identity-duplicated-in-room-partition',
            cardID
          })
        }
      }
      seen.add(cardID)
    })
  })

  if (roomPartition) {
    ledger.locatedIdentityIDs.forEach((cardID) => {
      if (!roomPartition.unlocatedIdentityIDs.has(cardID)) return
      issues.push({ context, reason: 'located-identity-still-unlocated', cardID })
    })
  }

  const expectedPileCount = normalizeCount(pileCount)
  const actualPileCount = ledger.getAccountedPileCount()
  if (expectedPileCount !== actualPileCount) {
    issues.push({
      context,
      reason: 'pile-count-mismatch',
      expected: expectedPileCount,
      actual: actualPileCount
    })
  }

  return issues
}
export function assertInternalState(ledger: PileIdentityLedgerView, context: string): void {
  const issues = collectConsistencyIssues(ledger, ledger.getAccountedPileCount(), context).filter(
    (issue) => issue.reason !== 'pile-count-mismatch'
  )
  if (issues.length > 0) throw new Error(JSON.stringify(issues))
}
export function warnForIssues(
  ledger: PileIdentityLedgerView,
  issues: readonly PileIdentityConsistencyIssue[]
): void {
  issues.forEach((issue) => ledger.warn(issue.reason, { ...issue }))
}
