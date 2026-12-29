import { POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import { MOVE_TYPE } from '../protocol/MoveEventNormalizer'
import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import { getPositiveIDs } from '../helper/cardIDs'
import { getCount, hasPositiveID, patchEvent, type MoveEventDraft } from './moveEventUtils'
import { defineSkillState } from './skillState'

const CHENG_LIE_DISCARD_QUEUE = 'chengLieDiscardQueue'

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

export const chengLiePlugin: RoomSkillPlugin = {
  id: 'chengLie',
  spellIDs: [3208],
  excludesGenericHandExchange: true,
  positionRule: (event) =>
    event.FromZone === 1 && event.FromPosition === POSITION_RANDOM
      ? { FromPosition: POSITION_TOP }
      : undefined,
  decorateMove: decorateChengLieMove
}
