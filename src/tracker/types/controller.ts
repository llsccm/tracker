import type { SkillRoomContext } from '../room/contracts'
import type { GameState } from '../Game'
import type { SeatID } from './primitives'
import type { TrackerLogger } from './contracts'

export interface TrackerView {
  mount(room: SkillRoomContext): void
  scheduleRender(): void
  updateSeatLabel?(room: SkillRoomContext, seatID: SeatID): void
  unmount(): void
}

export interface TrackerControllerOptions {
  view?: Partial<TrackerView>
  /** 默认使用全局 Game 单例；测试可注入独立实例隔离状态。 */
  gameState?: GameState
  getSeatUIs?(): unknown
  logger?: Partial<TrackerLogger>
  registerMoveEventHandlers?(room: SkillRoomContext): void
}
