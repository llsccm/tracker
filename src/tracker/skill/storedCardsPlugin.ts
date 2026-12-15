import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/index'
import type { PatchedMoveCardFields } from '../types/protocol'
import type { SpellID } from '../types/primitives'
import type { SkillUseSpellMessage } from './protocolEvents'
import { USE_SPELL_FIELDS } from './protocolSubscriptions'

interface StoredCardsPluginOptions {
  id: string
  spellIDs: readonly SpellID[]
  prepare: (patched: PatchedMoveCardFields, room: SkillRoomContext) => void
  record: (room: SkillRoomContext, msg: SkillUseSpellMessage) => void
}

/** 这些技能共享“技能公开牌列表 -> 下一条暗移动补全”的两段契约。 */
export function defineStoredCardsPlugin({
  id,
  spellIDs,
  prepare,
  record
}: StoredCardsPluginOptions): RoomSkillPlugin {
  return {
    id,
    spellIDs,
    protocolSubscription: {
      useSpell: [
        {
          ids: spellIDs,
          fields: USE_SPELL_FIELDS,
          shouldRecord: (input) =>
            input.array('CardIDs').some((id) => Number(id) > 0) || input.array('Params').length > 0
        }
      ]
    },
    beforeNormalizeMove: (patched, raw, room) => prepare(patched, room),
    onProtocolEvent(event, room) {
      // 非移动协议广播给全部插件，仍需按技能 ID 过滤。
      if (event.type === 'useSpell' && spellIDs.includes(event.message.SpellID))
        record(room, event.message)
    },
    onDeckInitialized: (room) => spellIDs.forEach((spellID) => room.deleteSkillState(spellID))
  }
}

export function recordSharedCardIDs(room: SkillRoomContext, msg: SkillUseSpellMessage): void {
  if (room.mySeatID === undefined || msg.SeatID === room.mySeatID) return
  if (msg.dest_Count === 1 && msg.DestSeatIDs?.[0] === room.mySeatID) return
  if (msg.CardIDs && msg.CardIDs.length === msg.card_count) {
    room.setSkillState(msg.SpellID, [...msg.CardIDs])
  }
}
