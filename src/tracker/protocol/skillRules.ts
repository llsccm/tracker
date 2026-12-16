import type { RawMoveCardEvent } from '../types/protocol'
import type { SpellID } from '../types/primitives'
import type {
  SkillChoiceMessage,
  SkillRoleDataMessage,
  SkillTargetNotice,
  SkillUseSpellMessage
} from './protocolEvents'

export interface ProtocolRecordingContext {
  readonly mySeatID?: number
  readonly currentSeatID?: number
}

export interface ProtocolRecordingMessageMap {
  useSpell: SkillUseSpellMessage
  roleOptTarget: SkillTargetNotice
  roleSpellOpt: SkillChoiceMessage
  roleDataEx: SkillRoleDataMessage
}

export interface ProtocolSubscription<TMessage> {
  readonly ids: readonly SpellID[]
  readonly fields: readonly string[]
  readonly shouldRecord?: (
    message: Readonly<TMessage>,
    context: ProtocolRecordingContext
  ) => boolean
}

export type SkillProtocolSubscription = {
  readonly [Kind in keyof ProtocolRecordingMessageMap]?: readonly ProtocolSubscription<
    ProtocolRecordingMessageMap[Kind]
  >[]
}

export type SameZoneShowMode = 'ignore' | 'plugin'
export type SameZoneShowRule = (event: Readonly<RawMoveCardEvent>) => SameZoneShowMode | undefined
export type SkillPositionInput = Pick<
  RawMoveCardEvent,
  | 'CardIDs'
  | 'CardCount'
  | 'FromID'
  | 'FromZone'
  | 'FromPosition'
  | 'ToID'
  | 'ToZone'
  | 'ToPosition'
  | 'MoveType'
  | 'SpellID'
>
export type SkillPositionRule = (
  event: Readonly<SkillPositionInput>
) => Partial<Pick<RawMoveCardEvent, 'FromPosition' | 'ToPosition'>> | undefined

export interface SkillMoveRules {
  readonly sameZoneShowMode?: SameZoneShowRule
  readonly positionRule?: SkillPositionRule
}
