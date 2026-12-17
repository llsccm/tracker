import type { Card } from '../model/Card'
import type { SkillStateHost } from './cardHost'
import type { SkillProtocolEvent, SkillProtocolIntent } from '../protocol/protocolEvents'
import type { Player } from '../model/Player'
import type { SeatID } from '../types/primitives'
/** 对局状态只读取座位与玩家展示资料，不持有完整记牌器。 */
export interface GameRoomContext extends SkillStateHost {
  readonly cards: readonly Card[]
  dispatchSkillProtocolEvent(event: SkillProtocolEvent): SkillProtocolIntent[]
  destroy(): void
  readonly seatIDs: readonly SeatID[]
  readonly size: number
  readonly mySeatID: SeatID | undefined
  getPlayer(seatID: SeatID): Player | undefined
  getMyDisplayID(): number | undefined
}
