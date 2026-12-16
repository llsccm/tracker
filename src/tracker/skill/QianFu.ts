import type { SkillRoomContext } from '../room/contracts'
import type { CardID } from '../types/primitives'
import type { PatchedMoveCardFields } from '../types/protocol'
import type { SkillUseSpellMessage } from '../protocol/protocolEvents'
import { defineStoredCardsPlugin } from './storedCardsPlugin'

export const qianFuPlugin = defineStoredCardsPlugin({
  id: 'qianFu',
  spellIDs: [3750],
  prepare: handleQianFu,
  record: recordQianFu
})

function recordQianFu(room: SkillRoomContext, msg: SkillUseSpellMessage): void {
  if (msg.EffectIndex === 2 && !msg.DestSeatIDs?.length) {
    room.setSkillState(msg.SpellID, [...(msg.CardIDs ?? [])])
  }
}

function handleQianFu(patched: PatchedMoveCardFields, room: SkillRoomContext): void {
  const spellCards = room.readSkillState<CardID[]>(patched.SpellID)

  if (
    patched.FromZone == 2 &&
    patched.ToZone == 1 &&
    patched.MoveType == 15 &&
    patched.CardCount == spellCards?.length &&
    patched.CardIDs.filter((id) => id > 0).length == 0
  ) {
    patched.CardIDs = [...spellCards]
    room.deleteSkillState(patched.SpellID)
  }
}
