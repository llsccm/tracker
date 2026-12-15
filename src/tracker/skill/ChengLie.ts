import type { MoveSourceEvent, NormalizedMoveCardFields } from '../types/protocol'
import { POSITION_BOTTOM, POSITION_TOP } from '../candidate/cardPositions'
import { MOVE_TYPE } from '../protocol/MoveEventNormalizer'
import type { SkillRoomContext } from '../room/contracts'
import type { Card } from '../model/Card'
import { getPositiveIDs } from '../helper/cardIDs'
import { trackerLogger } from '@/utils/logger'
import {
  getCount,
  hasPositiveID,
  nextGroupID,
  patchEvent,
  type MoveEventDraft
} from './moveEventUtils'
import { CARD_INSTANCE_STATUS } from '../projection/CardCounter'
import { defineSkillState } from './skillState'

const CHENG_LIE_DISCARD_QUEUE = 'chengLieDiscardQueue'

interface ChengLieState {
  revealedIDs: number[]
  finalDiscardIDs: number[]
  casterSeatID: number | null
  hadAmbiguousKnownBeforeReveal: boolean
  sourceEvent?: MoveSourceEvent
}

const chengLieState = defineSkillState<ChengLieState>(3208)
const chengLieDiscardQueue = defineSkillState<number[]>(CHENG_LIE_DISCARD_QUEUE)

/** 骋烈暗标记不绑定身份；按约定在标记弃置时逐张近似回收展示牌。 */
export function decorateChengLieMove(
  event: MoveEventDraft,
  room: SkillRoomContext
): MoveEventDraft {
  const move = event.protocol
  if (event.type === 'noop' || move.SpellID !== 3208) return event

  const fromZone = move.FromZone
  const toZone = move.ToZone
  const fromZoneParam = move.FromZoneParam
  const moveType = move.MoveType

  const pendingIDs = chengLieDiscardQueue.read(room)
  if (hasPositiveID(event.cardIDs)) {
    // 显式身份优先，已经重新出现的牌不再参与之后的近似弃置。
    if (pendingIDs) {
      const ids = new Set(getPositiveIDs(event.cardIDs))
      chengLieDiscardQueue.set(
        room,
        pendingIDs.filter((id) => !ids.has(id))
      )
    }
    return event
  }

  if (fromZone === 4 && fromZoneParam === 3208 && toZone === 2 && moveType === 15 && pendingIDs) {
    const availableIDs = pendingIDs.filter((id) => room.cardIndex.get(id)?.location === 'outside')
    const cardIDs = availableIDs.slice(0, getCount(event))
    const remainingIDs = availableIDs.slice(cardIDs.length)
    if (remainingIDs.length > 0) chengLieDiscardQueue.set(room, remainingIDs)
    else chengLieDiscardQueue.clear(room)
    // 这是用户指定的近似记账，并非协议公开的对应关系；按数量消费标记暗槽，
    // 同时把推定身份提交给弃牌账本，供后续洗牌回收。
    return patchEvent(event, { cardIDs, options: { pileIdentityCardIDs: cardIDs } })
  }

  if (fromZone === 10) {
    // 交换区内部事件没有实际移出，不能提前替换实体或改变身份状态。
    if (toZone === 10) return event

    // 暗中换牌后，交换区的代表顺序不能证明某张展示牌进入了手牌或标记。
    // 展示牌暂存在本轮待弃置队列，物理数量由匿名槽承接。
    const exchange = room.getZone('exchange')
    const knownCards = exchange.cards.filter((card) => card.id > 0)
    const placeholders = room.createExternalCards([], knownCards.length)
    knownCards.forEach((card, index) => {
      const placeholder = placeholders[index]
      placeholder.moveToPublicZone('exchange')
      exchange.replaceCard(card, placeholder)
      if (pendingIDs?.includes(card.id)) {
        room.removeCardsFromConstraintGroups([card])
        card.moveToPublicZone('outside')
      } else {
        room.identity.suspendKnownCard(card, 'chengLie:hiddenExchange')
      }
    })
    return event
  }

  if (moveType !== MOVE_TYPE.EXCHANGE || fromZone !== 1 || toZone !== 10) {
    return event
  }

  const cards = room.getPublicEndpointCards('pile', getCount(event), POSITION_TOP)
  const knownCards = new Set(cards.filter((card) => card.id > 0 && card.isKnown === true))
  const cardIDs = Array.from(knownCards, (card) => card.id)
  chengLieDiscardQueue.set(room, [...new Set([...(pendingIDs ?? []), ...cardIDs])])
  return patchEvent(event, {
    cardIDs,
    from: event.from.type === 'public' ? { ...event.from, position: POSITION_TOP } : event.from,
    options: {
      sourceCards: cards.filter((card) => !knownCards.has(card)),
      pileIdentityCardIDs: cardIDs
    }
  })
}

// 马承【骋烈】：记录亮出集合，并在标记牌最终明置进弃牌堆时做前后集合差分。
export function decorateChengLie(event: MoveEventDraft, room: SkillRoomContext): MoveEventDraft {
  const move = event.protocol
  const cardIDs = event.cardIDs
  const ids = getPositiveIDs(cardIDs)
  const fromZone = move.FromZone
  const toZone = move.ToZone

  if (isChengLieReveal(move, ids)) {
    recordChengLieReveal(event, room, move, ids)
    return event
  }

  if (fromZone === 10 && toZone === 4 && !hasPositiveID(cardIDs)) {
    const state = getChengLieState(room)
    if (state.revealedIDs.length > 0) {
      if (import.meta.env.DEV && trackerLogger.enabled) {
        logChengLie('暗置进入标记区', {
          toSeatID: move.ToID,
          cardCount: getCount(event),
          revealedIDs: state.revealedIDs
        })
      }
    }
  }

  if (fromZone !== 10 || toZone !== 5 || hasPositiveID(cardIDs)) {
    return event
  }

  const state = getChengLieState(room)
  state.casterSeatID = getChengLieCasterSeat(move, state)

  const exchangeCards = room.getZone('exchange').cards
  const groupedCards = exchangeCards.slice(0, Math.max(0, exchangeCards.length - 1))

  if (groupedCards.length > 0) {
    room.createConstraintGroup({
      id: nextGroupID(room, 3208, 'chenglie_remain'),
      cards: groupedCards,
      sourceEvent: event.options.sourceEvent
    })
  }

  if (import.meta.env.DEV && trackerLogger.enabled) {
    logChengLie('暗中从处理区进入手牌', {
      casterSeatID: state.casterSeatID,
      cardCount: getCount(event),
      exchangeCardIDs: exchangeCards.map((card) => card.id).filter((id) => id > 0),
      groupedCardIDs: groupedCards.map((card) => card.id).filter((id) => id > 0)
    })
  }

  return patchEvent(event, {
    from: event.from.type === 'public' ? { ...event.from, position: POSITION_BOTTOM } : event.from,
    options: { combinationID: nextGroupID(room, 3208, 'chenglie_move') }
  })
}

function observeChengLieFinalDiscard(
  event: MoveEventDraft,
  room: SkillRoomContext,
  ids: number[],
  meta: Record<string, unknown> = {}
): void {
  const state = getPendingChengLieState(room)
  if (!state) return

  state.finalDiscardIDs = Array.from(new Set([...state.finalDiscardIDs, ...ids]))
  if (import.meta.env.DEV && trackerLogger.enabled) {
    logChengLie('观察到标记区明置进弃牌堆', {
      currentDiscardIDs: state.finalDiscardIDs,
      expectedCount: state.revealedIDs.length,
      ...meta
    })
  }

  if (state.finalDiscardIDs.length >= state.revealedIDs.length) {
    settleChengLieInference(event, room, state)
  }
}

export function observePendingChengLieFinalDiscard(
  event: MoveEventDraft,
  room: SkillRoomContext
): void {
  const state = getPendingChengLieState(room)
  if (!state) return

  const move = event.protocol
  const ids = getPositiveIDs(event.cardIDs)
  if (!isChengLieFinalDiscard(move, ids, state)) return

  observeChengLieFinalDiscard(event, room, ids, {
    source: getChengLieDiscardHint(move) ? 'zone-hint' : 'pending-state',
    spellID: move.SpellID,
    fromZoneParam: move.FromZoneParam,
    toZoneParam: move.ToZoneParam
  })
}

function settleChengLieInference(
  event: MoveEventDraft,
  room: SkillRoomContext,
  state: ChengLieState
): void {
  const revealedSet = new Set(state.revealedIDs)
  const discardSet = new Set(state.finalDiscardIDs)
  const takenToHandIDs = state.revealedIDs.filter((id) => !discardSet.has(id))
  const givenFromHandIDs = state.finalDiscardIDs.filter((id) => !revealedSet.has(id))
  const canResolveStrongly =
    !state.hadAmbiguousKnownBeforeReveal &&
    takenToHandIDs.length <= 1 &&
    givenFromHandIDs.length <= 1

  if (import.meta.env.DEV && trackerLogger.enabled) {
    logChengLie('结算差分', {
      revealedIDs: state.revealedIDs,
      finalDiscardIDs: state.finalDiscardIDs,
      takenToHandIDs,
      givenFromHandIDs,
      canResolveStrongly
    })
  }

  if (canResolveStrongly && takenToHandIDs.length === 1) {
    const [cardID] = takenToHandIDs
    const card = room.cardIndex.get(cardID)

    if (card && state.casterSeatID !== null) {
      room.removeCardsFromConstraintGroups([card])
      room.clearCardsFromPublicZones([card])
      card.bindTo(state.casterSeatID, 'hand', 3208)

      room.createConstraintGroup({
        id: nextGroupID(room, 3208, 'chenglie_inferred_hand'),
        cards: [card],
        candidateSeats: [state.casterSeatID],
        known: true,
        sourceEvent: event.options?.sourceEvent
      })

      if (import.meta.env.DEV && trackerLogger.enabled) {
        logChengLie('确认亮出牌进入手牌', { cardID, casterSeatID: state.casterSeatID })
      }
    } else {
      if (trackerLogger.enabled !== false) {
        trackerLogger.warn('[骋烈] 无法确认亮出牌进入手牌', {
          cardID,
          casterSeatID: state.casterSeatID,
          hasCard: Boolean(card)
        })
      }
    }
  } else if (canResolveStrongly && takenToHandIDs.length === 0) {
    if (import.meta.env.DEV && trackerLogger.enabled) {
      logChengLie('未发生交换或没有亮出牌留在手牌')
    }
  } else {
    if (import.meta.env.DEV && trackerLogger.enabled !== false) {
      trackerLogger.info('[骋烈] 存在前置不确定明牌或异常差分，跳过强确认', {
        hadAmbiguousKnownBeforeReveal: state.hadAmbiguousKnownBeforeReveal,
        takenToHandIDs,
        givenFromHandIDs
      })
    }
  }

  chengLieState.clear(room)
}

function isChengLieFinalDiscard(
  move: NormalizedMoveCardFields,
  ids: number[],
  state: ChengLieState
): boolean {
  if (move.FromZone !== 4 || move.ToZone !== 2 || ids.length === 0) {
    return false
  }

  return getChengLieDiscardHint(move) || state.finalDiscardIDs.length < state.revealedIDs.length
}

function getChengLieDiscardHint(move: NormalizedMoveCardFields): boolean {
  return [move.SpellID, move.FromZoneParam, move.ToZoneParam].some((value) => value === 3208)
}

function getPendingChengLieState(room: SkillRoomContext): ChengLieState | null {
  const state = chengLieState.read(room)
  return state && state.revealedIDs.length > 0 ? state : null
}

function recordChengLieReveal(
  event: MoveEventDraft,
  room: SkillRoomContext,
  move: NormalizedMoveCardFields,
  ids: number[]
): void {
  const state = getChengLieState(room)
  const ambiguousCards = getAmbiguousKnownHandCards(room)

  if (state.revealedIDs.length > 0 && state.finalDiscardIDs.length < state.revealedIDs.length) {
    if (import.meta.env.DEV && trackerLogger.enabled) {
      logChengLie('新的亮牌覆盖未完成状态', {
        previousRevealedIDs: state.revealedIDs,
        previousFinalDiscardIDs: state.finalDiscardIDs
      })
    }
  }

  state.revealedIDs = ids
  state.finalDiscardIDs = []
  state.casterSeatID = getChengLieCasterSeat(move, state)
  state.hadAmbiguousKnownBeforeReveal = ambiguousCards.length > 0
  state.sourceEvent = event.options?.sourceEvent

  if (import.meta.env.DEV && trackerLogger.enabled) {
    logChengLie('记录亮牌', {
      revealedIDs: state.revealedIDs,
      casterSeatID: state.casterSeatID,
      hadAmbiguousKnownBeforeReveal: state.hadAmbiguousKnownBeforeReveal,
      ambiguousKnownIDs: ambiguousCards.map((card) => card.id).filter((id) => id > 0)
    })
  }
}

function getAmbiguousKnownHandCards(room: SkillRoomContext): Card[] {
  const appearedCards = room.counter?.cardsByStatus?.[CARD_INSTANCE_STATUS.APPEARED]
  const sourceCards = appearedCards ? Array.from(appearedCards) : room.cards
  return sourceCards.filter(
    (card) =>
      card.location === 'player' &&
      card.subZone === 'hand' &&
      card.isKnown === true &&
      card.seats.size > 1
  )
}

function getChengLieState(room: SkillRoomContext): ChengLieState {
  const state = chengLieState.ensure(room, () => ({
    revealedIDs: [],
    finalDiscardIDs: [],
    casterSeatID: null,
    hadAmbiguousKnownBeforeReveal: false
  }))

  return state
}

function getChengLieCasterSeat(
  move: NormalizedMoveCardFields,
  state: ChengLieState
): number | null {
  return (
    getSeatID(move.SrcSeatID) ??
    getSeatID(move.ToID) ??
    getSeatID(move.FromID) ??
    state.casterSeatID
  )
}

function getSeatID(seatID: number | undefined): number | null {
  return seatID === undefined || seatID === 255 ? null : seatID
}

function logChengLie(stage: string, payload: Record<string, unknown> = {}): void {
  if (import.meta.env.DEV && trackerLogger.enabled !== false) {
    trackerLogger.info(`[骋烈] ${stage}`, payload)
  }
}

function isChengLieReveal(move: NormalizedMoveCardFields, ids: number[]): boolean {
  return move.FromZone === 1 && move.ToZone === 10 && ids.length >= 2 && ids.length <= 3
}
