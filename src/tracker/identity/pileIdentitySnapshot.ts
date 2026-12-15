import { getPositiveIDs } from '../helper/cardIDs'
import type { CardID } from '../types/primitives'
import type {
  PileIdentityLedgerView,
  PileIdentityLedgerSnapshot,
  PileIdentityCohortSnapshot,
  PileIdentityCohortProjectionGroup,
  PileIdentityCohortKind
} from './types'
/** 账本快照需要稳定升序；真实身份提取和去重统一复用公共 helper。 */
function normalizeIDs(cardIDs: readonly CardID[]): CardID[] {
  return getPositiveIDs(cardIDs).sort((left, right) => left - right)
}
export function getPileIdentitySnapshot(
  ledger: PileIdentityLedgerView
): PileIdentityLedgerSnapshot {
  const cohort = projectCohorts(ledger)
  return {
    revision: ledger.revision,
    identityUniverseIDs: normalizeIDs(Array.from(ledger.identityUniverse)),
    locatedIdentityIDs: normalizeIDs(Array.from(ledger.locatedIdentityIDs)),
    knownPileIdentityIDs: normalizeIDs(Array.from(ledger.knownPileIdentityIDs)),
    knownDiscardIdentityIDs: normalizeIDs(Array.from(ledger.knownDiscardIdentityIDs)),
    hiddenPileSlotCount: ledger.getHiddenPileSlotCount(),
    accountedPileCount: ledger.getAccountedPileCount(),
    cohort
  }
}
function projectCohorts(ledger: PileIdentityLedgerView): PileIdentityCohortSnapshot {
  const groups: PileIdentityCohortProjectionGroup[] = []
  const definitelyInPileIDs = new Set<CardID>(ledger.knownPileIdentityIDs)
  const definitelyOutsidePileIDs = new Set<CardID>()
  let flatCandidateWidth = 0

  ledger.cohorts.forEach((cohort) => {
    const cardIDs = normalizeIDs(Array.from(cohort.candidateIdentityIDs))
    if (cardIDs.length === 0) return

    const kind: PileIdentityCohortKind = !ledger.isFullTracking()
      ? 'partial'
      : cohort.remainingPileCount === 0
        ? 'none-in-pile'
        : cohort.remainingPileCount === cardIDs.length
          ? 'all-in-pile'
          : 'partial'
    groups.push({
      generation: cohort.generation,
      kind,
      cardIDs,
      remainingPileCount: cohort.remainingPileCount
    })

    if (kind === 'all-in-pile') {
      cardIDs.forEach((cardID) => definitelyInPileIDs.add(cardID))
      return
    }
    if (kind === 'none-in-pile') {
      cardIDs.forEach((cardID) => definitelyOutsidePileIDs.add(cardID))
      return
    }

    // 扁平候选宽度只统计 partial 组；确定在堆/堆外的组无需逐卡作为“可能”展示。
    flatCandidateWidth += cardIDs.length
  })

  return {
    generation: ledger.generation,
    groups,
    definitelyInPileIDs: normalizeIDs(Array.from(definitelyInPileIDs)),
    definitelyOutsidePileIDs: normalizeIDs(Array.from(definitelyOutsidePileIDs)),
    flatCandidateWidth
  }
}
