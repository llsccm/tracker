import type { Card } from '../model/Card'
import type { CardID, SeatID, SpellID } from '../types/primitives'
import type { MoveRoute, PileSelection } from '../types/endpoints'
import type { MoveSourceEvent, PatchedMoveCardFields, RawMoveCardEvent } from '../types/protocol'
import type { NormalizedMoveEvent } from '../types/contracts'
import type { PendingSkillMove, SkillProtocolEvent } from './protocolEvents'
import type { SkillMoveRules, SkillProtocolSubscription } from './skillRules'

export type SkillMoveEventHandler<TRoom> = (
  event: NormalizedMoveEvent,
  room: TRoom
) => NormalizedMoveEvent | null | undefined | void

export type SkillHandler = (
  card: Card,
  context: MoveRoute & { sourceEvent?: MoveSourceEvent }
) => unknown

export interface SkillPluginDefinition<TRoom> extends SkillMoveRules {
  readonly id: string
  readonly spellIDs?: readonly (SpellID | '*')[]
  /** 仅 DEV 环境装配的录制元数据，生产技能规则不依赖它。 */
  readonly protocolSubscription?: SkillProtocolSubscription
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
  afterMoveCommitted?: (event: NormalizedMoveEvent, room: TRoom) => void
  onCardsRevealed?: (cardIDs: readonly CardID[], room: TRoom) => void
  onProtocolEvent?: (event: SkillProtocolEvent, room: TRoom) => PendingSkillMove | void
  onDeckInitialized?: (room: TRoom) => void
}
