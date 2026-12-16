import type { Card } from '../model/Card'
import type { Player } from '../model/Player'
import type { Zone } from '../model/Zone'
import type { ExchangeZone } from '../model/ExchangeZone'
import type { ExchangeBatch } from '../model/ExchangeBatch'
import type { BaseCard } from '../model/BaseCard'
import type { GameState, GameStateKey } from '../Game'
import type { ConstraintGroup, ConstraintGroupOptions } from '../constraint/ConstraintGroup'
import type { DirtyCardLog, DirtyCardEvent } from '../projection/DirtyCardLog'
import type { AmbiguousKnownItem, CardInstanceStatus, QueryDimension } from '../projection/types'
import type {
  CardID,
  SeatID,
  SeatInfo,
  SpellID,
  TrackingMode,
  PublicZoneName,
  PublicPosition
} from '../types/primitives'
import type {
  LocationCandidate,
  LocationCandidateInput,
  PlayerLocationCandidate,
  PublicLocationCandidate,
  SubZoneCandidate,
  PileSelection
} from '../types/endpoints'
import type {
  RoomMoveRequest,
  NormalizedMoveEvent,
  TrackerLogger,
  PublicRevealPlacementOptions,
  PlayerHandCardIDOptions,
  AnonymizeLocatedIdentityOptions,
  PileMoveSnapshot
} from '../types/contracts'
import type {
  ReconnectGameSnapshot,
  ReconnectGameHandSnapshot,
  PatchedMoveCardFields,
  RawMoveCardEvent
} from '../types/protocol'
import type {
  PileIdentityLedgerView,
  PileIdentityLedgerMove,
  PileIdentityLedgerMoveResult,
  PileIdentityLedgerReveal,
  PileIdentityRevealLocation
} from '../identity/types'
import type { SkillHandler } from '../protocol/skillPlugin'
import type { SkillMoveRules } from '../protocol/skillRules'
import type { SkillProtocolEvent, PendingSkillMove } from '../protocol/protocolEvents'
import type {
  RoomMoveContext,
  TakeSourceCardsOptions,
  HiddenMarkRecord,
  ObservedEquipmentMarkSnapshot
} from './movement/types'
import type { ShufflePileOptions } from './shuffleTypes'
import type { GameRoomContext } from './gameContext'
export type { CardHost, ZoneHost, SkillStateHost } from './cardHost'
export type { ConstraintRoomContext, PlayerHost } from './constraintContext'
type MoveEventHandler = SkillMoveEventHandler<SkillRoomContext>
type RoomSkillPlugin = SkillPluginDefinition<SkillRoomContext>

/** 行为模块的显式协作契约，字段与签名不依赖完整 Room 实现。 */
export interface RoomContext extends GameRoomContext {
  isDeckReady: boolean
  readonly trackingMode: TrackingMode
  readonly isPileCountKnown: boolean
  cards: Card[]
  readonly exchangeZone: ExchangeZone
  readonly detachedKnownCards: ReadonlySet<Card>
  readonly trackedCards: readonly Card[]
  readonly cardIndex: ReadonlyMap<number, Card>
  readonly unlocatedIdentities: ReadonlySet<number>
  readonly deckIdentities: ReadonlySet<number>
  anonymousEntitySeq: number
  zones: ReadonlyMap<PublicZoneName, Zone>
  constraintGroups: Map<string | number, ConstraintGroup>
  constraintGroupSeq: number
  constraintGroupsDirty: boolean
  ambiguousKnownIndex: {
    items: Map<number, AmbiguousKnownItem>
    containerDependentCards: Set<Card>
    rebuild(groups?: ConstraintGroup[], options?: { record?: boolean }): void
    applyDirtyCardEvents(groups?: ConstraintGroup[]): boolean
    refreshGroupDescriptions(groups?: ConstraintGroup[]): void
    getPublicCandidateCards(): Card[]
    getPublicFieldCandidateCards(): Card[]
    applyCardChange(card: Card, groups?: ConstraintGroup[]): void
    get(cardID: CardID): AmbiguousKnownItem | null
    describe(cardID: CardID): string
    formatCardDescription(card: Card, groups: ConstraintGroup[]): string
  }
  locationIndex: {
    knownHandBySeat: Map<SeatID, Card[]>
    candidateHandBySeat: Map<SeatID, Card[]>
    equipBySeat: Map<SeatID, Card[]>
    judgeBySeat: Map<SeatID, Card[]>
    markBySeatAndSpell: Map<SeatID, Map<SpellID, Card[]>>
    publicByZone: Map<PublicZoneName, Card[]>
    containerDependentCards: Set<Card>
    rebuild(room: RoomContext, options?: { record?: boolean }): void
    applyDirtyCardEvents(
      room: RoomContext,
      options?: { dirtyPublicZones?: Iterable<PublicZoneName>; affectedSeats?: Set<SeatID> }
    ): boolean
    applyCardChange(room: RoomContext, card: Card, affectedSeats?: Set<SeatID>): void
    refreshPublicZones(room: RoomContext, zoneIDs: Iterable<PublicZoneName>): void
  }
  readonly suspendedKnownCards: ReadonlySet<Card>
  lastResolveRounds: number
  maxResolveRounds: number
  viewDirty: boolean
  publicViewRevision: number
  readonly dirtyCardLog: DirtyCardLog
  mainHand: {
    readonly snapshot: readonly number[] | null
    subscribe(listener: () => void): () => void
    refresh(): void
    reset(): void
  }
  readonly dirtyCardEvents: readonly DirtyCardEvent[]
  readonly dirtyCardSeq: number
  dirtyPublicZones: Set<PublicZoneName>
  publicZones: {
    getExchangeBatch(batchKey: string): ExchangeBatch
    deleteExchangeBatch(batchKey: string): void
    placePublicRevealCards(
      knownCards: Card[],
      zoneName: PublicZoneName,
      options?: PublicRevealPlacementOptions,
      logger?: Pick<TrackerLogger, 'info' | 'enabled'>
    ): void
    restorePileCount(cardCount: number): void
    resizeShuffledPile(cards: Card[], cardCount: number, reason?: string): Card[]
    clearCardsFromPublicZones(cards?: Card[]): void
    getPlayerHandCardIDs(seatID: SeatID, options?: PlayerHandCardIDOptions): CardID[]
  }
  constraints: {
    recordTouchedSeats(card: Card, event: Record<string, unknown>): void
    getResolvedExpectedLocationCandidate(card: Card): LocationCandidate | null
    replaceCardInConstraintGroups(previousCard: Card, nextCard: Card): boolean
    removeCardsFromConstraintGroups(cards?: Card[]): boolean
    createConstraintGroup(options?: ConstraintGroupOptions): ConstraintGroup
  }
  movement: {
    sources: {
      resolveStoredSourceCandidate(card: Card, context: RoomMoveContext): boolean
      isCardInStoredSource(card: Card, context: RoomMoveContext): boolean
      isCardInPublicSource(card: Card, context: RoomMoveContext): boolean
      findExactUnknownStoredSourcePlaceholder(
        context: RoomMoveContext,
        excludeCard?: Card | null
      ): Card | null
      getSourcePlaceholderReplacementCandidate(
        card: Card,
        context: RoomMoveContext
      ): PlayerLocationCandidate | null
      createPlayerSourcePlaceholderForKnownCard(card: Card, context: RoomMoveContext): Card | null
      alignVisibleSubZoneTransfer(card: Card, context: RoomMoveContext): boolean
      swapKnownCardWithPlayerSourcePlaceholder(
        card: Card,
        context: RoomMoveContext,
        sourcePlaceholder?: Card
      ): Card | null
      hasPublicCandidateAt(card: Card, zoneID: PublicZoneName | 'suspended'): boolean
      insertUnknownPlaceholderIntoPile(zone: Zone, placeholder: Card): void
      swapKnownCardWithPublicSourcePlaceholder(card: Card, context: RoomMoveContext): Card | null
      takeSourceCards(count: number, options: TakeSourceCardsOptions): Card[]
      applyHandTotalDelta(sourceSeat: SeatID | null, targetSeat: SeatID | null, count: number): void
    }

    hiddenMarks: {
      equipment: {
        resolveEquipmentContainerLocationCandidates(
          candidate: LocationCandidateInput
        ): SubZoneCandidate[]
      }
      handleMuniuMarkMove(context: RoomMoveContext): boolean
      handleHiddenMarkMove(context: RoomMoveContext): boolean
      findHiddenMarkSourcePlaceholder(card: Card, sourceCards: Card[]): Card | null
      removeHiddenMarkPlaceholder(card: Card): void
      bindConfirmedMarkCardToMarkSpace(
        record: HiddenMarkRecord,
        card: Card,
        reason: string
      ): boolean
      reconcileMarkSpace(record: HiddenMarkRecord, reason: string): boolean
      replaceHiddenMarkPlaceholder(previousCard: Card, nextCard: Card): void
      resolveHiddenMarkCandidatesFromFullHandReveal(context: RoomMoveContext): boolean
      resolveHiddenMarkCandidateFromMove(card: Card, context: RoomMoveContext): boolean
      getObservedEquipmentMarkSnapshot(
        context: RoomMoveContext
      ): ObservedEquipmentMarkSnapshot | null
      resolveHiddenMarkCandidatesFromObservedMarkSnapshot(context: RoomMoveContext): boolean
    }
    createMoveContext(cardIDs: readonly CardID[], request: RoomMoveRequest): RoomMoveContext
    resolveKnownMoveCards(context: RoomMoveContext): void
    applyMoveCandidatePropagation(context: RoomMoveContext): void
    moveUnknownCardsForContext(context: RoomMoveContext): void
    moveKnownCardsForContext(context: RoomMoveContext): void
    createPublicMoveConstraintGroup(context: RoomMoveContext): void
  }
  readonly pileIdentityLedger: PileIdentityLedgerView
  counter: {
    nameIndex: Record<string, Set<CardID>>
    colorIndex: Set<CardID>[]
    numberIndex: Set<CardID>[]
    typeIndex: Set<CardID>[]
    revision: number
    currentQuery: {
      dimension: QueryDimension
      key: string | number
      status?: CardInstanceStatus
    } | null
    readonly statusIndex: Set<CardID>[]
    readonly cardsByStatus: Set<Card>[]
    readonly cardInstances: (BaseCard & { status: CardInstanceStatus })[]
    readonly querySet: Set<CardID>
    initInstances(): void
    addCard(card: Card): void
    removeCard(card: Card): void
    update(): void
    syncCardStatus(card: Card): void
    query(dimension: QueryDimension, key: string | number, status?: CardInstanceStatus): void
  }
  playerSnapshot: {
    cards: Card[]
    reset(): void
    rebuild(): Card[]
    refresh(): Card[]
    getCardsForSeats(seatIDs: Iterable<SeatID>): Card[]
  }
  identity: {
    readonly cardIndex: ReadonlyMap<number, Card>
    readonly unlocatedIdentities: ReadonlySet<number>
    readonly deckIdentities: ReadonlySet<number>
    readonly suspendedKnownCards: ReadonlySet<Card>
    readonly detachedKnownCards: ReadonlySet<Card>
    readonly ledgerView: PileIdentityLedgerView
    readonly trackedCards: readonly Card[]
    reset(): void
    discoverIdentity(cardID: CardID): void
    initialize(cardIDs: readonly CardID[]): void
    commitMove(move: PileIdentityLedgerMove): PileIdentityLedgerMoveResult
    commitReveal(reveal: PileIdentityLedgerReveal): void
    commitShuffle(move: PileIdentityLedgerMove): PileIdentityLedgerMoveResult
    reconcilePileCount(count: number): void
    registerAmbiguousOutsideGroup(cardIDs: readonly CardID[]): boolean
    anonymizeKnownPileIdentities(cardIDs: readonly number[], reason: string): void
    insertKnown(
      cardIDs: readonly number[],
      count: number,
      position: PublicPosition,
      reason: string
    ): void
    applyPileIdentityMove(
      move: Omit<PileIdentityLedgerMove, 'pileCountAfter' | 'discardCountAfter'>
    ): void
    applyPileIdentityReveal(cardIDs: readonly CardID[], location?: PileIdentityRevealLocation): void
    registerCardEntity(card: Card): void
    registerDetachedKnownCard(card: Card): void
    releaseDetachedKnownCard(card: Card): void
    getCardOrder(card: Card): number
    hasCardEntity(card: Card): boolean
    revealPublicCandidates(cardIDs: readonly CardID[], candidate: PublicLocationCandidate): Card[]
    isOverbroadKnownCard(card: Card): boolean
    suspendOverbroadKnownCards(cards?: Iterable<Card>): void
    suspendKnownCard(card: Card, reason: string): void
    resumeSuspendedKnownCard(card: Card): void
    capturePileMoveSnapshot(context: RoomMoveContext): PileMoveSnapshot
    commitPileIdentityForMove(context: RoomMoveContext, snapshot: PileMoveSnapshot): void
    collectVisiblePileTopIdentityIDs(): CardID[]
    anonymizeMoveSourceCards(
      cards: readonly Card[],
      requireSuccess: boolean
    ): { success: boolean; pileIdentityIDs: CardID[] }
    anonymizeRandomPileReturn(context: RoomMoveContext): CardID[]
    anonymizeLocatedIdentity(
      card: Card,
      reason?: string,
      options?: AnonymizeLocatedIdentityOptions
    ): CardID | null
    releaseUnknownPlaceholderToOutside(card: Card, reason: string): CardID | null
    probeMaterialize(cardID: CardID, target?: Card | null): Card | null
    materialize(cardID: CardID, target?: Card | null): Card | null
    materializeAtPublicEndpoint(
      cardIDs: CardID[],
      zoneID: PublicZoneName,
      position: PublicPosition
    ): Card[]
    resolvePublicKnownCards(
      ids: CardID[],
      target?: { zoneName: PublicZoneName; position: PublicPosition } | null,
      logger?: Pick<TrackerLogger, 'warn' | 'enabled'>
    ): Card[]
    createExternalCards(cardIDs?: CardID[], count?: number): Card[]
    anonymizePileCohortIdentityEntities(context: string): CardID[]
    suspendUnresolvedPileIdentitiesForShuffle(
      identityIDs: readonly CardID[],
      recycledIdentityIDs: ReadonlySet<CardID>
    ): { suspendedIdentityIDs: CardID[]; anonymizedIdentityIDs: CardID[] }
    ensureDetachedKnownIdentity(cardID: CardID): Card | null
  }
  pileOrder: {
    tracks(id: CardID): boolean
    clear(observed?: readonly CardID[]): void
    prepareMove(context: RoomMoveContext): (() => void) | undefined
    observePile(ids: readonly CardID[]): boolean
    observeRange(ids: readonly CardID[], start: number, end: number): void
  }
  readonly skillHandlers: ReadonlyMap<number, SkillHandler>
  readonly moveEventHandlers: ReadonlyMap<number | '*', readonly MoveEventHandler[]>
  degradeTracking(snapshot?: ReconnectGameSnapshot): void
  restoreReconnectHand(snapshot: ReconnectGameHandSnapshot): void
  restorePileCount(cardCount: number): void
  initDeck(cardIDs: CardID[]): void
  applyPileIdentityMove(
    move: Omit<PileIdentityLedgerMove, 'pileCountAfter' | 'discardCountAfter'>
  ): void
  applyPileIdentityReveal(cardIDs: readonly CardID[], location?: PileIdentityRevealLocation): void
  registerPlayers(infos: SeatInfo[], currentUserID?: number): void
  setPlayerShowStatuses(statuses: readonly (readonly [SeatID, number])[]): boolean
  registerSkillHandler(spellID: SpellID, handler: SkillHandler): void
  registerMoveEventHandler(spellID: SpellID | '*', handler: MoveEventHandler): void
  registerSkillPlugin(plugin: RoomSkillPlugin): void
  getSkillMoveRules(spellID: SpellID): SkillMoveRules
  getPileGainSelection(spellID: SpellID, seatID: SeatID): PileSelection | undefined
  beforeNormalizeMove(
    patched: PatchedMoveCardFields,
    raw: Readonly<RawMoveCardEvent>
  ): 'defer' | void
  afterMoveCommitted(event: NormalizedMoveEvent): void
  notifyCardsRevealed(cardIDs: readonly CardID[]): void
  dispatchSkillProtocolEvent(event: SkillProtocolEvent): PendingSkillMove[]
  decorateMoveEvent(event: NormalizedMoveEvent): NormalizedMoveEvent
  mergeCandidateSeats(
    currentSeats: Set<SeatID> | null | undefined,
    nextSeats?: SeatID[]
  ): Set<SeatID>
  findCardsByIDs(cardIDs?: readonly CardID[]): Card[]
  getPublicEndpointCards(zoneID: PublicZoneName, count: number, position: PublicPosition): Card[]
  anonymizeLocatedIdentity(
    card: Card,
    reason?: string,
    options?: AnonymizeLocatedIdentityOptions
  ): CardID | null
  releaseUnknownPlaceholderToOutside(card: Card, reason: string): CardID | null
  probeMaterialize(cardID: CardID, target?: Card | null): Card | null
  materialize(cardID: CardID, target?: Card | null): Card | null
  materializeAtPublicEndpoint(
    cardIDs: CardID[],
    zoneID: PublicZoneName,
    position: PublicPosition
  ): Card[]
  resolvePublicKnownCards(
    ids: CardID[],
    target?: { zoneName: PublicZoneName; position: PublicPosition } | null,
    logger?: Pick<TrackerLogger, 'warn' | 'enabled'>
  ): Card[]
  placePublicRevealCards(
    knownCards: Card[],
    zoneName: PublicZoneName,
    options?: PublicRevealPlacementOptions,
    logger?: Pick<TrackerLogger, 'info' | 'enabled'>
  ): void
  registerCardEntity(card: Card): void
  releaseDetachedKnownCard(card: Card): void
  getCardOrder(card: Card): number
  hasCardEntity(card: Card): boolean
  allocateAnonymousEntityID(): number
  createExternalCards(cardIDs?: CardID[], count?: number): Card[]
  clearCardsFromPublicZones(cards?: Card[]): void
  getZone(zoneID: PublicZoneName): Zone
  getPublicZone(zoneID: PublicZoneName | null | undefined): Zone
  resolveEquipmentContainerLocationCandidates(candidate: LocationCandidateInput): SubZoneCandidate[]
  getPlayerHandCardIDs(seatID: SeatID, options?: PlayerHandCardIDOptions): number[]
  shouldRevealPlayerHandAsFullHand(seatID: SeatID, handCount: number): boolean
  removeCardsFromConstraintGroups(cards?: Card[]): boolean
  notifyCardChanged(card: Card | null, event?: Record<string, unknown>): void
  notifyCardStatusChanged(card: Card): void
  ensureDetachedKnownIdentity(cardID: CardID): Card | null
  revealPublicCandidates(cardIDs: readonly CardID[], candidate: PublicLocationCandidate): Card[]
  markViewDirty(_reason?: string): void
  clearViewDirty(): void
  notifyPublicProjectionChanged(): void
  markPublicZoneDirty(zoneID: PublicZoneName | null | undefined): void
  markConstraintGroupsDirty(_reason?: string): void
  deleteConstraintGroup(groupID: string | number): boolean
  shufflePile(options?: ShufflePileOptions): void
  createConstraintGroup(options?: ConstraintGroupOptions): ConstraintGroup
  resolveConstraints(): void
  rebuildPlayerSnapshot(): Card[]
  refreshPlayerSnapshot(): Card[]
  resumeSuspendedKnownCard(card: Card): void
  syncObservedPlayerHandCount(seatID: SeatID, count: number, options?: { resolve?: boolean }): void
  moveCards(cardIDs: readonly CardID[], request: RoomMoveRequest): boolean
  destroy(): void
  seatIDs: number[]
  size: number
  firstID: number | undefined
  mySeatID: number | undefined
  players: Map<number, Player>
  game: GameState
  getCurrentTimestamp(): { turn: number; round: number; phase: number }
  getPlayer(seatID: SeatID): Player | undefined
  setMySeatID(seatID: SeatID): void
  getMyDisplayID(): number | undefined
  setFirstHand(firstID: SeatID): void
  updateFixedViewIds(): void
  getDisplayID(seatID: SeatID): number | undefined
  formatSeatPrefix(seatID: SeatID): string
  getFixedViewId(seatID: SeatID): number | undefined
  readSkillState<T = unknown>(stateKey: GameStateKey): T | undefined
  ensureSkillState<T>(stateKey: GameStateKey, createState: () => T): T
  setSkillState<T>(stateKey: GameStateKey, state: T): void
  deleteSkillState(stateKey: GameStateKey): void
}

export type ProjectionRoomView = Readonly<
  Pick<
    RoomContext,
    | 'trackedCards'
    | 'dirtyCardLog'
    | 'getCardOrder'
    | 'playerSnapshot'
    | 'isDeckReady'
    | 'mySeatID'
    | 'locationIndex'
    | 'zones'
    | 'players'
    | 'cards'
    | 'getZone'
    | 'resolveEquipmentContainerLocationCandidates'
    | 'unlocatedIdentities'
    | 'hasCardEntity'
    | 'cardIndex'
    | 'publicViewRevision'
    | 'constraintGroups'
    | 'suspendedKnownCards'
    | 'formatSeatPrefix'
    | 'notifyPublicProjectionChanged'
  >
>
export type SkillRoomContext = Pick<
  RoomContext,
  | 'ensureSkillState'
  | 'readSkillState'
  | 'getZone'
  | 'setSkillState'
  | 'deleteSkillState'
  | 'getPublicZone'
  | 'game'
  | 'getPublicEndpointCards'
  | 'publicZones'
  | 'getPlayer'
  | 'moveCards'
  | 'applyPileIdentityReveal'
  | 'notifyCardsRevealed'
  | 'getPlayerHandCardIDs'
  | 'findCardsByIDs'
  | 'mySeatID'
  | 'refreshPlayerSnapshot'
  | 'constraintGroupSeq'
  | 'createConstraintGroup'
  | 'createExternalCards'
  | 'cardIndex'
  | 'registerSkillPlugin'
  | 'zones'
  | 'counter'
  | 'cards'
  | 'locationIndex'
  | 'probeMaterialize'
  | 'materialize'
  | 'clearCardsFromPublicZones'
  | 'notifyCardChanged'
  | 'seatIDs'
  | 'removeCardsFromConstraintGroups'
  | 'identity'
  | 'getSkillMoveRules'
  | 'getPileGainSelection'
>

import type { SkillMoveEventHandler, SkillPluginDefinition } from '../protocol/skillPlugin'
