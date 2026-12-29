import { trackerLogger } from '@/utils/logger'
import { getMoveSeat, getMoveSubZone, playerMoveTarget } from '@/tracker/helper/moveEndpoint'
import { summarizeMoveContext } from '@/tracker/helper/moveSummary'
import { MOVE_TYPE } from '@/tracker/protocol/MoveEventNormalizer'
import type { RoomContext } from '../contracts'
import type { CardID } from '@/tracker/types/primitives'
import type { RoomMoveRequest } from '@/tracker/types/contracts'
import type { RoomMoveContext } from './types'

/** 单座位入手已经由实体绑定；技能指定的分组或名额仍由约束组维护。 */
export function isUnconstrainedPileToHand(context: RoomMoveContext): boolean {
  return (
    context.from.type === 'public' &&
    context.from.zone === 'pile' &&
    context.to.type === 'player' &&
    context.to.subZone === 'hand' &&
    context.combinationID == null &&
    context.expectedSlotsByLocation === undefined
  )
}

/** Capture protocol inputs and pre-move Room facts without retaining state between moves. */
export function createMoveContext(
  room: RoomContext,
  cardIDs: readonly CardID[],
  opt: RoomMoveRequest
): RoomMoveContext {
  const {
    from,
    to: requestedTo,
    triggerSpellID,
    combinationID,
    cardCount = cardIDs.length,
    handMoveCount: requestedHandMoveCount,
    moveType = opt.sourceEvent?.moveType,
    expectedSlotsByLocation,
    anonymizeCards = [],
    requireAnonymizeSuccess = false,
    sourceCards,
    publicCandidateSource,
    forceRandomHandTransferCandidates = false,
    postMovePublicCandidates,
    sourceEvent
  } = opt

  const to =
    requestedTo.type === 'playerCandidates'
      ? playerMoveTarget(requestedTo.seatIDs, requestedTo)
      : requestedTo

  // 候选身份可由逻辑账本迁移而不移动实体；此时手牌总数变化量与实体移动数不同。
  const handMoveCount = Math.max(0, Number(requestedHandMoveCount ?? cardCount ?? cardIDs.length))
  const sourceHandSeat = getMoveSubZone(from) === 'hand' ? getMoveSeat(from) : null
  const targetHandSeat = getMoveSubZone(to) === 'hand' ? getMoveSeat(to) : null
  const isPileGain =
    from.type === 'public' &&
    from.zone === 'pile' &&
    targetHandSeat !== null &&
    moveType === MOVE_TYPE.GAIN
  const pileSelection =
    opt.pileSelection ??
    (isPileGain
      ? (room.getPileGainSelection(triggerSpellID ?? sourceEvent?.spellID ?? 0, targetHandSeat) ??
        'bottomSearch')
      : undefined)
  const knownIDs = cardIDs.filter((id) => id > 0)
  const sourcePlayer = from.type === 'player' ? room.getPlayer(from.seatID) : null

  const context: RoomMoveContext = {
    from,
    to,
    triggerSpellID,
    pileIdentityCardIDs: opt.pileIdentityCardIDs,
    pileIdentityEvent: opt.pileIdentityEvent,
    cardIDs,
    combinationID,
    cardCount: Number(cardCount),
    moveType,
    expectedSlotsByLocation,
    anonymizeCards: Array.from(new Set(anonymizeCards)).filter(Boolean),
    requireAnonymizeSuccess,
    sourceCards,
    pileSelection,
    consumeAnonymousTopRange: opt.consumeAnonymousTopRange,
    publicCandidateSource,
    forceRandomHandTransferCandidates,
    postMovePublicCandidates,
    sourceEvent,
    handMoveCount,
    sourceHandSeat,
    targetHandSeat,
    sourceHandTotalObserved: sourcePlayer?.hasObservedHandCount === true,
    sourceHandTotalBefore: sourcePlayer?.observedHandCount ?? 0,
    sourceHandUnknownCount: sourcePlayer?.unknownCardCount ?? 0,
    knownIDs,
    unknownCount: Math.max(0, Number(cardCount) || 0, cardIDs.length) - knownIDs.length,
    knownCards: [],
    movedUnknownCards: [],
    publicMovedCards: [],
    skipUnknownMovement: false
  }

  if (trackerLogger.enabled !== false) {
    trackerLogger.debug(
      '移动上下文创建',
      summarizeMoveContext(context, { includeSourceCardIDs: true })
    )
  }

  return context
}
