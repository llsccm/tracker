import { Game } from '@/tracker'
import { tracker } from '@/tracker/runtime/browser'
import { laya } from '@/runtime/gameAdapter'
import { updateSeatOverlay } from '@/ui/seatOverlay'

export function handleGameTurn(msg) {
  const { TurnCnt } = msg
  if (typeof TurnCnt !== 'number') return

  if (TurnCnt === 1) {
    // 战法实例映射
    laya.zhanfaRegister()
  }

  if (TurnCnt > 0) {
    Game.setTurn(TurnCnt)
    laya.zhanfaReset()
  }

  if (TurnCnt === 1) updateSeatOverlay(tracker.getTrackerRoom())

  tracker.scheduleTrackerRender()
}
