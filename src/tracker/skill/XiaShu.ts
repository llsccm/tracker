import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import type { CardID, SeatID } from '../types/primitives'
import type { NormalizedMoveEvent } from '../types/contracts'
import type {
  SkillChoiceMessage,
  SkillIntentResult,
  SkillTargetNotice
} from '../protocol/protocolEvents'

interface XiaShuState {
  shownCardIDs: CardID[]
  targetSeatID: SeatID
  choice?: 1 | 2
  actorSeatID?: SeatID
}

const XIA_SHU_SPELL_ID = 361

export function handleXiaShuTargetNotice(room: SkillRoomContext, msg: SkillTargetNotice): boolean {
  const shownCardIDs = msg.Params.filter((id) => id > 0)
  const targetSeatID = msg.targetSeatID
  if (!shownCardIDs.length || targetSeatID == null || targetSeatID === 255) return false
  room.setSkillState<XiaShuState>(XIA_SHU_SPELL_ID, { shownCardIDs, targetSeatID })
  return true
}

export function handleXiaShuChoice(room: SkillRoomContext, msg: SkillChoiceMessage): boolean {
  const choice = msg.Datas[0]
  if (choice !== 1 && choice !== 2) return false
  const state = room.readSkillState<XiaShuState>(XIA_SHU_SPELL_ID)
  if (!state) return false
  state.choice = choice
  if (msg.SeatID != null && msg.SeatID !== 255) state.actorSeatID = msg.SeatID
  return true
}

export function settleXiaShuAfterMove(
  event: NormalizedMoveEvent,
  room: SkillRoomContext
): SkillIntentResult {
  const state = room.readSkillState<XiaShuState>(XIA_SHU_SPELL_ID)
  if (!state || (state.choice !== 1 && state.choice !== 2)) return
  const { from, to } = event
  if (
    event.type === 'showCards' ||
    event.type === 'noop' ||
    from.type !== 'player' ||
    to.type !== 'player' ||
    from.subZone !== 'hand' ||
    to.subZone !== 'hand' ||
    event.cardCount <= 0 ||
    from.seatID !== state.targetSeatID ||
    to.seatID === 255 ||
    (state.actorSeatID != null && state.actorSeatID !== to.seatID)
  )
    return

  room.deleteSkillState(XIA_SHU_SPELL_ID)
  if (state.choice === 2) {
    // 通用转移已建立 N 选 K 约束；由 Controller 沿标准揭示管线零增量确认展示牌留在原目标手中。
    return {
      type: 'reveal',
      target: {
        type: 'player',
        seatID: state.targetSeatID,
        fromSeatID: state.targetSeatID,
        fromZone: null,
        fromSubZone: 'hand',
        subZone: 'hand',
        handMoveCount: 0,
        sourceEvent: {
          type: 'xiaShu:hidden-choice',
          label: '下书选择暗牌，展示牌留在原目标手牌'
        }
      },
      cardIDs: state.shownCardIDs
    }
  }
}

export const xiaShuPlugin: RoomSkillPlugin = {
  id: 'xiaShu',
  spellIDs: [XIA_SHU_SPELL_ID],
  afterMoveCommitted: settleXiaShuAfterMove,
  onProtocolEvent(event, room) {
    const msg = event.message
    if (!('SpellID' in msg) || msg.SpellID !== XIA_SHU_SPELL_ID) return
    if (event.type === 'targetNotice') {
      const notice = event.message
      if (notice.Param === 0 && notice.Type === 29 && notice.Params?.length) {
        handleXiaShuTargetNotice(room, notice)
      }
    }
    if (
      event.type === 'choice' &&
      event.message.Type === 22 &&
      event.message.data_count === 2 &&
      event.message.Datas
    ) {
      handleXiaShuChoice(room, event.message)
    }
  },
  onDeckInitialized: (room) => room.deleteSkillState(XIA_SHU_SPELL_ID)
}
