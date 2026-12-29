import { MOVE_TYPE } from '../protocol/MoveEventNormalizer'
import type { RoomSkillPlugin } from '../room/moveEvents'
import type { SeatID } from '../types/primitives'
import { patchEvent, type MoveEventDraft } from './moveEventUtils'

export const YAN_XI_SPELL_ID = 7017

interface YanXiBatch {
  toSeatID: SeatID
  remainingPileCards: number
}

function isYanXiGain({ protocol: move, cardCount }: MoveEventDraft): boolean {
  return (
    move.SpellID === YAN_XI_SPELL_ID &&
    move.ToZone === 5 &&
    cardCount === 1 &&
    (move.MoveType === MOVE_TYPE.MARK_GAIN || move.MoveType === MOVE_TYPE.GAIN)
  )
}

export const yanXiPlugin: RoomSkillPlugin = {
  id: 'yanXi',
  decorateMove(event, room) {
    // 国战从全堆随机选牌，成功与否都不参与宴戏的身份或牌序推断。
    if (room.game.isGuoZhan) return
    const move = event.protocol
    if (move.FromZone !== 1 || !isYanXiGain(event)) return
    const batch = room.readSkillState<YanXiBatch>(YAN_XI_SPELL_ID)
    const topCount = batch?.toSeatID === move.ToID ? batch.remainingPileCards : 2
    return patchEvent(event, { options: { pileSelection: { topCount } } })
  },
  afterMoveCommitted(event, room) {
    if (room.game.isGuoZhan) return
    const move = event.protocol
    const gain = isYanXiGain(event)
    if (gain && move.FromZone === 5 && move.FromID !== move.ToID) {
      room.setSkillState<YanXiBatch>(YAN_XI_SPELL_ID, {
        toSeatID: move.ToID,
        remainingPileCards: 2
      })
      return
    }
    const batch = room.readSkillState<YanXiBatch>(YAN_XI_SPELL_ID)
    if (!batch) return
    // 成功获得的是同一批的两张，第一张移出后只有原批次的另一张仍可选。
    if (
      gain &&
      move.FromZone === 1 &&
      batch.toSeatID === move.ToID &&
      batch.remainingPileCards === 2
    ) {
      batch.remainingPileCards = 1
      return
    }
    room.deleteSkillState(YAN_XI_SPELL_ID)
  },
  onProtocolEvent(event, room) {
    if (
      event.type === 'roleData' &&
      event.message.DataID === 8 &&
      event.message.Datas?.[0] === YAN_XI_SPELL_ID
    ) {
      room.deleteSkillState(YAN_XI_SPELL_ID)
    }
  },
  onDeckInitialized: (room) => room.deleteSkillState(YAN_XI_SPELL_ID)
}
