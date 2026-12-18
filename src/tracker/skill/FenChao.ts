import { POSITION_RANDOM } from '../candidate/cardPositions'
import type { Card } from '@/tracker/model/Card'
import { MOVE_TYPE } from '../protocol/MoveEventNormalizer'
import { PROTOCOL_ZONE } from '../protocol/protocolZones'
import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import {
  getCount,
  hasPositiveID,
  nextGroupID,
  patchEvent,
  type MoveEventDraft
} from './moveEventUtils'

const FEN_CHAO_SPELL_ID = 3752
// 杀（含属性杀）、决斗、南蛮入侵、万箭齐发、火攻。
const FEN_CHAO_CARD_SPELL_IDS = new Set([1, 8, 9, 10, 83])

export default function decorateFenChao(
  event: MoveEventDraft,
  room: SkillRoomContext
): MoveEventDraft {
  const move = event.protocol
  if (
    hasPositiveID(event.cardIDs) ||
    move.FromZone !== PROTOCOL_ZONE.DISCARD ||
    move.ToZone !== PROTOCOL_ZONE.HAND ||
    move.MoveType !== MOVE_TYPE.GAIN ||
    move.FromPosition !== POSITION_RANDOM
  ) {
    return event
  }

  const cardCount = getCount(event)
  if (cardCount === 0) return event

  const sourceCards: Card[] = []
  // 按实测结果推断焚巢优先获得最早入堆的目标牌；弃牌数组按底 -> 顶保存。
  for (const card of room.getZone('discard').cards) {
    if (!FEN_CHAO_CARD_SPELL_IDS.has(card.spellId)) continue
    sourceCards.push(card)
    if (sourceCards.length === cardCount) break
  }

  if (sourceCards.length === 0) return event

  return patchEvent(event, {
    options: {
      sourceCards,
      combinationID: nextGroupID(room, FEN_CHAO_SPELL_ID, 'fenchao_discard_candidate')
    }
  })
}

export const fenChaoPlugin: RoomSkillPlugin = {
  id: 'fenChao',
  spellIDs: [FEN_CHAO_SPELL_ID],
  decorateMove: decorateFenChao
}
