import { POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import { MOVE_TYPE } from '../protocol/MoveEventNormalizer'
import { GLOBAL_PLUGIN_PRIORITY } from '../protocol/skillPlugin'
import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import type { RawMoveCardEvent } from '../types/protocol'
import type { SeatID } from '../types/primitives'
import { patchEvent } from './moveEventUtils'

export const QUAN_BIAN_SPELL_ID = 7011

interface QuanBianView {
  topCount: number
  seatID?: SeatID
}

function isQuanBianView(move: Readonly<RawMoveCardEvent>): boolean {
  return (
    move.SpellID === QUAN_BIAN_SPELL_ID &&
    move.MoveType === MOVE_TYPE.SHOW &&
    move.FromZone === 1 &&
    move.ToZone === 1 &&
    move.FromID === 255 &&
    move.ToID === 255 &&
    move.FromPosition === POSITION_TOP &&
    move.ToPosition === POSITION_TOP
  )
}

export function getQuanBianSelection(room: SkillRoomContext, seatID: SeatID): { topCount: number } {
  const view = room.readSkillState<QuanBianView>(QUAN_BIAN_SPELL_ID)
  if (view && (view.seatID === undefined || view.seatID === seatID)) {
    return { topCount: view.topCount }
  }
  // 缺少本次观看时，剩余牌数是当前能确定的范围上界。
  return { topCount: room.getZone('pile').cards.length }
}

export const quanBianPlugin: RoomSkillPlugin = {
  id: 'quanBian',
  priority: GLOBAL_PLUGIN_PRIORITY,
  sameZoneShowMode: (move) =>
    move.SpellID === QUAN_BIAN_SPELL_ID && move.MoveType === MOVE_TYPE.GENERAL_MOVE
      ? 'ignore'
      : undefined,
  pileSelectionRule: (room, seatID, spellID) =>
    spellID === QUAN_BIAN_SPELL_ID ? getQuanBianSelection(room, seatID) : undefined,
  decorateMove(event, room) {
    const move = event.protocol
    if (
      move.SpellID === QUAN_BIAN_SPELL_ID &&
      move.MoveType === MOVE_TYPE.GAIN &&
      event.from.type === 'public' &&
      event.from.zone === 'pile' &&
      event.to.type === 'player' &&
      event.to.subZone === 'hand'
    ) {
      return patchEvent(event, {
        options: {
          pileSelection: getQuanBianSelection(room, event.to.seatID),
          consumeAnonymousTopRange: move.FromPosition !== POSITION_RANDOM
        }
      })
    }
    if (!isQuanBianView(move)) return
    // 旁观者的同区展示会归为 noop，张数在这里仍然可见。
    room.setSkillState<QuanBianView>(QUAN_BIAN_SPELL_ID, {
      topCount: move.CardCount,
      seatID: move.SrcSeatID === 255 ? undefined : move.SrcSeatID
    })
  },
  afterMoveCommitted({ protocol: move }, room) {
    if (!isQuanBianView(move)) room.deleteSkillState(QUAN_BIAN_SPELL_ID)
  },
  onDeckInitialized: (room) => room.deleteSkillState(QUAN_BIAN_SPELL_ID)
}
