import type { RawMoveCardEvent } from '../types/protocol'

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
