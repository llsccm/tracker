import type { Card } from '../model/Card'
export interface TrackerLogger {
  /** 缺省表示启用；允许注入 getter，以便运行时切换且在调用前跳过参数构造。 */
  readonly enabled?: boolean
  debug(...args: unknown[]): void
  info(...args: unknown[]): void
  warn(...args: unknown[]): void
  error?(...args: unknown[]): void
}

import type { PublicPosition } from './primitives'

export interface PublicRevealPlacementOptions {
  position?: PublicPosition
  reposition?: boolean
  cardIDsTopFirst?: boolean
}

export interface PlayerHandCardIDOptions {
  includeCandidates?: boolean
  knownOnly?: boolean
}

export interface AnonymizeLocatedIdentityOptions {
  preservePlacement?: boolean
}

export interface PileMoveSnapshot {
  pileCountBefore: number
  knownPileDrawCards: readonly Card[]
}

import type {
  ProtocolMoveExecutionOptions,
  ProtocolRoomMoveRequest,
  ProtocolPostMovePublicCandidate,
  ProtocolPublicCandidateSource,
  ProtocolMoveOptions,
  ProtocolMoveEvent
} from './protocol'
export type MoveExecutionOptions = ProtocolMoveExecutionOptions<Card>
export type RoomMoveRequest = ProtocolRoomMoveRequest<Card>
export type PostMovePublicCandidate = ProtocolPostMovePublicCandidate<Card>
export type PublicCandidateSource = ProtocolPublicCandidateSource<Card>
export type MoveOptions = ProtocolMoveOptions<Card>
export type NormalizedMoveEvent = ProtocolMoveEvent<Card>
