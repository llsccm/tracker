import { POSITION_RANDOM } from '../candidate/cardPositions'
import { trackerLogger } from '@/utils/logger'
import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import {
  getCount,
  getSourceZoneCards,
  hasPositiveID,
  nextGroupID,
  type MoveEventDraft,
  patchEvent
} from './moveEventUtils'

const SI_QI_SPELL_ID = 3543

export default function decorateSiQi(
  event: MoveEventDraft,
  room: SkillRoomContext
): MoveEventDraft {
  const move = event.protocol
  if (
    move.FromZone !== 2 ||
    move.ToZone !== 1 ||
    move.MoveType !== 15 ||
    move.FromPosition !== POSITION_RANDOM ||
    hasPositiveID(event.cardIDs)
  ) {
    return event
  }

  const cardCount = getCount(event)
  const sourceCards = getSourceZoneCards(event, room)

  // 弃牌区按展示顺序（顶 -> 底）挑红色牌作为思泣来源实体候选。
  const selectedCards: any[] = []
  for (
    let index = sourceCards.length - 1;
    index >= 0 && selectedCards.length < cardCount;
    index--
  ) {
    const card = sourceCards[index]
    if (card.color === 1 || card.color === 2) selectedCards.push(card)
  }

  if (selectedCards.length === 0) return event

  const decorated = patchEvent(event, {
    options: {
      sourceCards: selectedCards,
      combinationID: nextGroupID(room, SI_QI_SPELL_ID, 'siqi_candidate')
    }
  })

  if (import.meta.env.DEV && trackerLogger.enabled !== false) {
    trackerLogger.debug('思泣来源牌推断', {
      cardCount,
      selectedCardIDs: selectedCards.map((card) => card.id),
      fallbackCount: Math.max(0, cardCount - selectedCards.length)
    })
  }

  return decorated
}

export const siQiPlugin: RoomSkillPlugin = {
  id: 'siQi',
  spellIDs: [SI_QI_SPELL_ID],
  decorateMove: decorateSiQi
}
