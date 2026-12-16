import type { SkillRoomContext } from '../room/contracts'
import type { CardID } from '../types/primitives'
import type { PatchedMoveCardFields } from '../types/protocol'
import type { SkillUseSpellMessage } from '../protocol/protocolEvents'
import { defineStoredCardsPlugin } from './storedCardsPlugin'

export const shengMoPlugin = defineStoredCardsPlugin({
  id: 'shengMo',
  spellIDs: [3434],
  prepare: handleShengMo,
  record: recordShengMo
})

function recordShengMo(room: SkillRoomContext, msg: SkillUseSpellMessage): void {
  if (room.mySeatID === undefined || msg.SeatID === room.mySeatID) return
  room.setSkillState(msg.SpellID, [...(msg.CardIDs ?? [])])
}

function handleShengMo(patched: PatchedMoveCardFields, room: SkillRoomContext): void {
  const spellCards = room.readSkillState<CardID[]>(patched.SpellID)

  if (
    patched.FromZone == 2 &&
    patched.ToZone == 5 &&
    patched.MoveType == 15 &&
    patched.CardCount == spellCards?.length &&
    patched.CardIDs.filter((id) => id > 0).length == 0
  ) {
    patched.CardIDs = [...spellCards]
    room.deleteSkillState(patched.SpellID)
  }
}
