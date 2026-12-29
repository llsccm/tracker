import type { CardID, SeatID, SpellID } from '../types/primitives'
import type { PileSelection } from '../types/endpoints'
import type { PatchedMoveCardFields, RawMoveCardEvent } from '../types/protocol'
import type { NormalizedMoveEvent } from '../types/contracts'
import type { SkillIntentResult, SkillProtocolEvent } from './protocolEvents'
import type { SkillMoveRules } from './skillRules'

/** 跨技能通用拦截插件的默认优先级，早于普通技能插件执行。 */
export const GLOBAL_PLUGIN_PRIORITY = -10

export type SkillMoveEventHandler<TRoom> = (
  event: NormalizedMoveEvent,
  room: TRoom
) => NormalizedMoveEvent | null | undefined | void

export interface SkillPluginDefinition<TRoom> extends SkillMoveRules {
  readonly id: string
  readonly spellIDs?: readonly (SpellID | '*')[]
  /** 显式执行优先级，数值越小越先执行；默认 0，同优先级保持通配优先与注册顺序。 */
  readonly priority?: number
  readonly excludesGenericHandExchange?: boolean
  readonly pileSelectionRule?: (
    room: TRoom,
    seatID: SeatID,
    spellID: SpellID
  ) => PileSelection | undefined
  beforeNormalizeMove?: (
    patched: PatchedMoveCardFields,
    raw: Readonly<RawMoveCardEvent>,
    room: TRoom
  ) => 'defer' | void
  decorateMove?: SkillMoveEventHandler<TRoom>
  afterMoveCommitted?: (event: NormalizedMoveEvent, room: TRoom) => SkillIntentResult
  onCardsRevealed?: (cardIDs: readonly CardID[], room: TRoom) => void
  onProtocolEvent?: (event: SkillProtocolEvent, room: TRoom) => SkillIntentResult
  onDeckInitialized?: (room: TRoom) => void
}
