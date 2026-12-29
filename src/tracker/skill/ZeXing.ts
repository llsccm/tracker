import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import type { CardID } from '../types/primitives'
import type { PatchedMoveCardFields } from '../types/protocol'
import { defineStoredCardsPlugin, recordSharedCardIDs } from './storedCardsPlugin'

const ZE_XING_SPELL_ID = 3854

const baseZeXingPlugin = defineStoredCardsPlugin({
  id: 'zeXing',
  spellIDs: [ZE_XING_SPELL_ID],
  prepare: handleZeXing,
  record: recordSharedCardIDs
})

export const zeXingPlugin: RoomSkillPlugin = {
  ...baseZeXingPlugin,
  onProtocolEvent(event, room) {
    baseZeXingPlugin.onProtocolEvent?.(event, room)
    if (event.type !== 'targetNotice' || event.message.SpellID !== ZE_XING_SPELL_ID) return
    const { Type, SeatID, targetSeatID, Params } = event.message
    if (Type !== 29 || SeatID === undefined || SeatID !== room.mySeatID) return
    // Param: 3 代表黑桃
    // Params: [41, 10, 109, 77, 132]
    if (targetSeatID === undefined || !Params?.length) return
    return {
      type: 'reveal',
      target: { type: 'player', seatID: targetSeatID },
      cardIDs: Params
    }
  }
}

function handleZeXing(patched: PatchedMoveCardFields, room: SkillRoomContext): void {
  const spellCards = room.readSkillState<CardID[]>(patched.SpellID)

  if (
    patched.FromZone == 5 &&
    patched.ToZone == 5 &&
    patched.CardCount == spellCards?.length &&
    patched.CardIDs.filter((id) => id > 0).length == 0
  ) {
    patched.CardIDs = [...spellCards]
    room.deleteSkillState(patched.SpellID)
  }
}
