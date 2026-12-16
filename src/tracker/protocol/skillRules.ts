import type { RawMoveCardEvent } from '../types/protocol'
import type { SpellID } from '../types/primitives'

export interface ProtocolRecordingInput {
  number(field: string): number | undefined
  array(field: string): readonly unknown[]
  value(field: string): unknown
  readonly mySeatID?: number
  readonly currentSeatID?: number
}

export interface ProtocolSubscription {
  readonly ids: readonly SpellID[]
  readonly fields: readonly string[]
  readonly shouldRecord?: (input: ProtocolRecordingInput) => boolean
}

export interface SkillProtocolSubscription {
  readonly useSpell?: readonly ProtocolSubscription[]
  readonly roleOptTarget?: readonly ProtocolSubscription[]
  readonly roleSpellOpt?: readonly ProtocolSubscription[]
  readonly roleDataEx?: readonly ProtocolSubscription[]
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
