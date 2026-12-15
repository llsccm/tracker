import { POSITION_TOP } from '../candidate/cardPositions'
import { MOVE_TYPE } from '../protocol/MoveEventNormalizer'
import type { Room } from '../Room'
import type { RoomSkillPlugin } from '../room/moveEvents'
import type { RawMoveCardEvent, SeatID } from '../types'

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

export function getQuanBianSelection(room: Room, seatID: SeatID): { topCount: number } {
  const view = room.readSkillState<QuanBianView>(QUAN_BIAN_SPELL_ID)
  if (view && (view.seatID === undefined || view.seatID === seatID)) {
    return { topCount: view.topCount }
  }
  // 缺少本次观看时，剩余牌数是当前能确定的范围上界。
  return { topCount: room.getZone('pile').cards.length }
}

export const quanBianPlugin: RoomSkillPlugin = {
  id: 'quanBian',
  decorateMove({ protocol: move }, room) {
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
