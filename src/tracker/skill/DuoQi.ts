import { getMoveZone, getMoveSubZone, getMoveSeat } from '@/tracker/helper/moveEndpoint'
import type { Card } from '../model/Card'
import type { GameState } from '../Game'
import { getPositiveIDs } from '../helper/cardIDs'
import { GLOBAL_PLUGIN_PRIORITY } from '../protocol/skillPlugin'
import type { SkillStateHost } from '../room/cardHost'
import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import type { CardID, SeatID } from '../types/primitives'
import { getCount, patchEvent, type MoveEventDraft } from './moveEventUtils'
import { defineSkillState } from './skillState'

/** 狂魔 */
export const DUO_QI_GAIN_ALL_SPELL_ID = 3730
/** 夺炁 */
export const DUO_QI_RANDOM_GAIN_SPELL_ID = 3731

/** 3730/3731 共享的当前 Room 推断状态。 */
export const DUO_QI_STATE_KEY = 'duoQi'

export type DuoQiSpellID = typeof DUO_QI_GAIN_ALL_SPELL_ID | typeof DUO_QI_RANDOM_GAIN_SPELL_ID

export interface DuoQiActivation {
  ownerSeatID: SeatID
  targetSeatID: SeatID
  effectIndex: number
  sequence: number
  skipInference: boolean
}

/** 3731 从暗手牌获得时保留 N 选 K 事实，等待后续展示或 3730 全取消息收敛。 */
export interface DuoQiRandomHandGroup {
  ownerSeatID: SeatID
  targetSeatID: SeatID
  candidateEntities: Set<Card>
  candidateCardIDs: Set<CardID>
  gainedCount: number
  sequence: number
}

export interface DuoQiState {
  /** 只有收到 3731 初始化后才创建状态；后续移动以此作为零成本快速门。 */
  active: true
  initialized: boolean
  allCardIDs: Set<CardID>
  initialHandCountsBySeat: Map<SeatID, number>
  initialCardIDsBySeat: Map<SeatID, Set<CardID>>
  /** 已确认的 CardID 初始归属；一旦写入，不随卡牌后续位置或持有者变化。 */
  initialSeatByCardID: Map<CardID, SeatID>
  /** 初始化瞬间的物理实体归属，用于尚未展示 CardID 的匿名初始手牌。 */
  initialSeatByEntity: Map<Card, SeatID>
  unresolvedCardIDs: Set<CardID>
  activations: Map<DuoQiSpellID, DuoQiActivation>
  pendingRandomHandGroups: DuoQiRandomHandGroup[]
  sequence: number
}

interface DuoQiUseSpellMessage {
  SeatID?: SeatID
  SkillOwerSeatID?: SeatID
  SrcSeatID?: SeatID
  SpellID?: number
  EffectIndex?: number
  DestSeatIDs?: SeatID[]
}

interface DuoQiRoleDataTargetMessage {
  DataID?: number
  Datas: number[]
  SeatID: SeatID
}

const duoQiState = defineSkillState<DuoQiState>(DUO_QI_STATE_KEY)

/** 只读获取当前 Room 的夺炁推断状态，不存在时不创建。 */
export function getDuoQiState(room: SkillStateHost): DuoQiState | undefined {
  const state = duoQiState.read(room)
  return state?.active === true ? state : undefined
}

function getHandCards(room: { readonly cards: readonly Card[] }, seatID: SeatID): Card[] {
  return room.cards.filter(
    (card) => card.location === 'player' && card.subZone === 'hand' && card.seats.has(seatID)
  )
}

function getKnownInitialCardsForSeat(state: DuoQiState, seatID: SeatID): Set<CardID> {
  let cardIDs = state.initialCardIDsBySeat.get(seatID)
  if (!cardIDs) {
    cardIDs = new Set()
    state.initialCardIDsBySeat.set(seatID, cardIDs)
  }
  return cardIDs
}

// 初始归属是初始化时刻的事实：后续交换、弃置或获得均不能覆盖已有绑定。
function bindInitialCardID(state: DuoQiState, cardID: CardID, seatID: SeatID): boolean {
  if (!state.allCardIDs.has(cardID)) return false

  const existingSeatID = state.initialSeatByCardID.get(cardID)
  if (existingSeatID !== undefined) return false

  state.initialSeatByCardID.set(cardID, seatID)
  getKnownInitialCardsForSeat(state, seatID).add(cardID)
  state.unresolvedCardIDs.delete(cardID)
  return true
}

function convergeInitialSeats(state: DuoQiState): void {
  let changed = true

  while (changed && state.unresolvedCardIDs.size > 0) {
    changed = false
    const seatsWithCapacity = Array.from(state.initialHandCountsBySeat, ([seatID, count]) => {
      const knownCount = state.initialCardIDsBySeat.get(seatID)?.size ?? 0
      return { seatID, remaining: Math.max(0, count - knownCount) }
    }).filter(({ remaining }) => remaining > 0)

    if (seatsWithCapacity.length !== 1) return
    const [{ seatID, remaining }] = seatsWithCapacity
    if (remaining !== state.unresolvedCardIDs.size) return

    Array.from(state.unresolvedCardIDs).forEach((cardID) => {
      changed = bindInitialCardID(state, cardID, seatID) || changed
    })
  }
}

export function initializeDuoQiState(
  game: GameState,
  cardIDs: readonly CardID[]
): DuoQiState | undefined {
  const room = game.room
  const normalizedCardIDs = getPositiveIDs(cardIDs)
  if (!room || normalizedCardIDs.length === 0) return undefined
  const state: DuoQiState = {
    active: true,
    initialized: true,
    allCardIDs: new Set(normalizedCardIDs),
    initialHandCountsBySeat: new Map(),
    initialCardIDsBySeat: new Map(),
    initialSeatByCardID: new Map(),
    initialSeatByEntity: new Map(),
    unresolvedCardIDs: new Set(normalizedCardIDs),
    activations: new Map(),
    pendingRandomHandGroups: [],
    sequence: 0
  }

  // 先记录初始化瞬间的实体分组。可见牌同时绑定 CardID；不可见牌等后续展示再由实体反查。
  room.seatIDs.forEach((seatID) => {
    const handCards = getHandCards(room, seatID)
    state.initialHandCountsBySeat.set(seatID, handCards.length)
    state.initialCardIDsBySeat.set(seatID, new Set())

    handCards.forEach((card) => {
      state.initialSeatByEntity.set(card, seatID)
      if (card.id > 0 && card.isKnown === true && state.allCardIDs.has(card.id)) {
        bindInitialCardID(state, card.id, seatID)
      }
    })
  })

  convergeInitialSeats(state)
  duoQiState.set(room, state)
  return state
}

export function recordDuoQiActivation(
  game: GameState,
  msg: DuoQiUseSpellMessage
): DuoQiActivation | undefined {
  // 3731 的目标来自 PubGsCUseSpell；3730 必须等待 GsCUpdateRoleDataExNtf(DataID=8)。
  if (msg.SpellID !== DUO_QI_RANDOM_GAIN_SPELL_ID) return undefined

  const room = game.room
  if (!room) return undefined

  const state = getDuoQiState(room)
  if (!state) return undefined

  const effectIndex = Number(msg.EffectIndex)
  if (effectIndex !== 2) return undefined

  const ownerSeatID = msg.SkillOwerSeatID ?? msg.SeatID ?? msg.SrcSeatID
  const targetSeatID = msg.DestSeatIDs?.[0]
  if (ownerSeatID === undefined || targetSeatID === undefined || ownerSeatID === targetSeatID) {
    return undefined
  }

  const activation: DuoQiActivation = {
    ownerSeatID,
    targetSeatID,
    effectIndex,
    sequence: ++state.sequence,
    // 主视角的实际获得牌会直接明示，保留初始化标记即可，无需建立技能私有模糊组。
    skipInference: ownerSeatID === room.mySeatID
  }
  state.activations.set(msg.SpellID, activation)
  return activation
}

export function recordDuoQiRoleDataTarget(
  game: GameState,
  msg: DuoQiRoleDataTargetMessage
): DuoQiActivation | undefined {
  const room = game.room
  if (!room) return undefined

  if (msg.Datas?.length < 2) return undefined

  const state = getDuoQiState(room)
  if (!state) return undefined

  const targetSeatID = msg.SeatID
  const ownerSeatID = msg.Datas[1]
  if (targetSeatID === ownerSeatID) {
    return undefined
  }

  const activation: DuoQiActivation = {
    ownerSeatID,
    targetSeatID,
    effectIndex: 1,
    sequence: ++state.sequence,
    // 主视角的实际获得牌会直接明示，保留初始化标记即可，无需建立技能私有模糊组。
    skipInference: ownerSeatID === room.mySeatID
  }
  state.activations.set(DUO_QI_GAIN_ALL_SPELL_ID, activation)
  return activation
}

// 协议 FromID/ToID 会随区域改变含义；这里只接受归一化后的“目标手牌 -> owner 手牌”
// 或“弃牌堆 -> owner 手牌”，避免同 SpellID 的装备、标记等后续移动误触发推断。
function activationMatchesMove(activation: DuoQiActivation, event: MoveEventDraft): boolean {
  if (
    getMoveZone(event.to) !== 'player' ||
    getMoveSubZone(event.to) !== 'hand' ||
    getMoveSeat(event.to) !== activation.ownerSeatID
  ) {
    return false
  }

  if (getMoveZone(event.from) === 'discard') return true
  return (
    event.from.type === 'player' &&
    getMoveSubZone(event.from) === 'hand' &&
    getMoveSeat(event.from) === activation.targetSeatID
  )
}

function getInitialCardIDsForSeat(state: DuoQiState, seatID: SeatID): CardID[] {
  return Array.from(state.initialCardIDsBySeat.get(seatID) ?? [])
}

function getInitialEntitiesForSeat(state: DuoQiState, seatID: SeatID): Card[] {
  return Array.from(state.initialSeatByEntity)
    .filter(([, initialSeatID]) => initialSeatID === seatID)
    .map(([card]) => card)
}

function isCardInOwnerHand(card: Card, ownerSeatID: SeatID): boolean {
  return (
    card.location === 'player' &&
    card.subZone === 'hand' &&
    card.seats.size === 1 &&
    card.seats.has(ownerSeatID)
  )
}

function decorateGainAll(
  event: MoveEventDraft,
  room: SkillRoomContext,
  state: DuoQiState
): MoveEventDraft {
  const activation = state.activations.get(DUO_QI_GAIN_ALL_SPELL_ID)
  if (!activation || activation.skipInference || !activationMatchesMove(activation, event))
    return event
  if (event.cardIDs.some((cardID: CardID) => cardID > 0)) return event

  const sourceZone = getMoveZone(event.from) === 'discard' ? 2 : 5
  resolveRandomHandCandidatesForGainAll(event, room, state, activation, sourceZone)
  const sourceCards = collectGainAllSourceCards(
    room,
    state,
    activation.targetSeatID,
    activation.ownerSeatID,
    sourceZone
  )

  const cardCount = getCount(event)
  if (sourceCards.length !== cardCount) return event

  return patchEvent(event, {
    options: {
      sourceCards,
      pileIdentityCardIDs: sourceCards.filter((card) => card.id > 0).map((card) => card.id)
    }
  })
}

function resolveRandomHandCandidatesForGainAll(
  event: MoveEventDraft,
  room: SkillRoomContext,
  state: DuoQiState,
  activation: DuoQiActivation,
  sourceZone: number
): void {
  const cardCount = getCount(event)
  if (cardCount <= 0) return

  const definiteSourceCards = collectGainAllSourceCards(
    room,
    state,
    activation.targetSeatID,
    activation.ownerSeatID,
    sourceZone
  )
  const groups = state.pendingRandomHandGroups.filter(
    (group) =>
      group.ownerSeatID === activation.ownerSeatID &&
      group.targetSeatID === activation.targetSeatID &&
      group.gainedCount > 0
  )
  if (groups.length !== 1) return

  const [group] = groups
  const candidateCards = Array.from(group.candidateCardIDs)
    .map((cardID) => room.cardIndex.get(cardID))
    .filter((card): card is Card => Boolean(card))
    .filter((card) => isCardInGainAllSource(card, activation.targetSeatID, sourceZone))
  const alreadyTargetCards = candidateCards.filter(
    (card) => state.initialSeatByEntity.get(card) === activation.targetSeatID
  )
  const unresolvedCandidateCards = candidateCards
    .filter((card) => !alreadyTargetCards.includes(card))
    .filter((card) => !definiteSourceCards.includes(card))
  const missingCount = cardCount - definiteSourceCards.length
  if (missingCount < 0 || unresolvedCandidateCards.length !== missingCount) return

  const confirmedCards = [...alreadyTargetCards, ...unresolvedCandidateCards]
  if (confirmedCards.length === 0 || confirmedCards.length > group.gainedCount) return

  // 3730 会把目标的剩余初始牌全部取走。先规划匿名槽替换，只有槽位足够才整体提交，
  // 避免一部分实体被改归属、另一部分仍停留在旧座位。
  const reassignments = planInitialEntitySeatReassignments(
    state,
    group,
    unresolvedCandidateCards,
    activation.targetSeatID
  )
  if (!reassignments) return

  applyInitialEntitySeatReassignments(state, reassignments, activation.targetSeatID)
  confirmedCards.forEach((card) => {
    bindInitialCardID(state, card.id, activation.targetSeatID)
    group.candidateCardIDs.delete(card.id)
  })
  group.gainedCount -= confirmedCards.length
  if (group.gainedCount <= 0) {
    state.pendingRandomHandGroups = state.pendingRandomHandGroups.filter(
      (candidate) => candidate !== group
    )
  }
}

interface InitialEntitySeatReassignment {
  card: Card
  replacement: Card
  previousSeatID: SeatID | undefined
}

function planInitialEntitySeatReassignments(
  state: DuoQiState,
  group: DuoQiRandomHandGroup,
  cards: readonly Card[],
  targetSeatID: SeatID
): InitialEntitySeatReassignment[] | null {
  const replacements = Array.from(group.candidateEntities).filter(
    (candidate) =>
      candidate.id <= 0 &&
      !cards.includes(candidate) &&
      state.initialSeatByEntity.get(candidate) === targetSeatID
  )
  const reassignments: InitialEntitySeatReassignment[] = []

  for (const card of cards) {
    const previousSeatID = state.initialSeatByEntity.get(card)
    if (previousSeatID === targetSeatID) continue

    const replacement = replacements.shift()
    if (!replacement) return null
    reassignments.push({ card, replacement, previousSeatID })
  }

  return reassignments
}

function applyInitialEntitySeatReassignments(
  state: DuoQiState,
  reassignments: readonly InitialEntitySeatReassignment[],
  targetSeatID: SeatID
): void {
  reassignments.forEach(({ card, replacement, previousSeatID }) => {
    if (previousSeatID === undefined) state.initialSeatByEntity.delete(replacement)
    else state.initialSeatByEntity.set(replacement, previousSeatID)
    state.initialSeatByEntity.set(card, targetSeatID)
  })
}

function collectGainAllSourceCards(
  room: SkillRoomContext,
  state: DuoQiState,
  targetSeatID: SeatID,
  ownerSeatID: SeatID,
  sourceZone: number
): Card[] {
  const targetCards = new Set<Card>(getInitialEntitiesForSeat(state, targetSeatID))
  getInitialCardIDsForSeat(state, targetSeatID)
    .map((cardID) => room.cardIndex.get(cardID))
    .filter((card): card is Card => Boolean(card))
    .forEach((card) => targetCards.add(card))

  return Array.from(targetCards)
    .filter((card) => !isCardInOwnerHand(card, ownerSeatID))
    .filter((card) => isCardInGainAllSource(card, targetSeatID, sourceZone))
}

function isCardInGainAllSource(card: Card, targetSeatID: SeatID, sourceZone: number): boolean {
  if (sourceZone === 2) return card.location === 'discard'
  return card.location === 'player' && card.subZone === 'hand' && card.seats.has(targetSeatID)
}

function collectRecentDiscardSourceCards(
  event: MoveEventDraft,
  room: SkillRoomContext,
  state: DuoQiState,
  activation: DuoQiActivation
): Card[] {
  const targetInitialCardIDs = getInitialCardIDsForSeat(state, activation.targetSeatID)
  const targetInitialCardIDsInDiscard = new Set(
    targetInitialCardIDs.filter((cardID) => room.cardIndex.get(cardID)?.location === 'discard')
  )
  const sourceCandidates = room
    .getZone('discard')
    .cards.filter((card) => targetInitialCardIDsInDiscard.has(card.id))
  const gainedCount = getCount(event)
  if (gainedCount <= 0 || sourceCandidates.length < gainedCount) return []

  // 弃牌区按 bottom-first 保存；3731 默认取得目标角色较后进入弃牌区的夺炁牌。
  return sourceCandidates.slice(-gainedCount).reverse()
}

function decorateRandomDiscardGain(
  event: MoveEventDraft,
  room: SkillRoomContext,
  state: DuoQiState
): MoveEventDraft {
  const activation = state.activations.get(DUO_QI_RANDOM_GAIN_SPELL_ID)
  if (!activation || activation.skipInference || !activationMatchesMove(activation, event))
    return event
  if (getMoveZone(event.from) !== 'discard' || event.cardIDs.some((cardID: CardID) => cardID > 0)) {
    return event
  }

  // 与 3731 的暗手牌随机获取不同，弃牌区有可复现的先后顺序；即使其它视角收到空
  // CardIDs，也能按“目标夺炁牌后入优先”还原实际身份。
  const gainedCount = getCount(event)
  const sourceCards = collectRecentDiscardSourceCards(event, room, state, activation)
  if (gainedCount <= 0 || sourceCards.length !== gainedCount) return event

  return patchEvent(event, {
    options: {
      sourceCards,
      pileIdentityCardIDs: sourceCards.filter((card) => card.id > 0).map((card) => card.id)
    }
  })
}

export function decorateDuoQiMove(event: MoveEventDraft, room: SkillRoomContext): MoveEventDraft {
  const state = getDuoQiState(room)
  if (!state) return event

  const spellID = event.protocol.SpellID
  if (spellID === DUO_QI_GAIN_ALL_SPELL_ID) return decorateGainAll(event, room, state)
  if (spellID === DUO_QI_RANDOM_GAIN_SPELL_ID) {
    return decorateRandomHandGain(decorateRandomDiscardGain(event, room, state), state)
  }
  return event
}

function decorateRandomHandGain(event: MoveEventDraft, state: DuoQiState): MoveEventDraft {
  const activation = state.activations.get(DUO_QI_RANDOM_GAIN_SPELL_ID)
  if (!activation || activation.skipInference || !activationMatchesMove(activation, event)) {
    return event
  }
  if (
    event.from.type !== 'player' ||
    getMoveSubZone(event.from) !== 'hand' ||
    event.cardIDs.some((cardID: CardID) => cardID > 0) ||
    event.options.sourceCards?.length
  ) {
    return event
  }

  const count = getCount(event)
  const candidateEntities = new Set(
    getInitialEntitiesForSeat(state, activation.targetSeatID).filter(
      (card) =>
        card.location === 'player' &&
        card.subZone === 'hand' &&
        card.seats.has(activation.targetSeatID)
    )
  )
  if (count <= 0 || candidateEntities.size < count) return event

  // 无法知道被取走的具体身份，只保存候选实体集合与数量，不任选 CardID 作为结果。
  const group: DuoQiRandomHandGroup = {
    ownerSeatID: activation.ownerSeatID,
    targetSeatID: activation.targetSeatID,
    candidateEntities,
    candidateCardIDs: new Set(),
    gainedCount: count,
    sequence: activation.sequence
  }
  state.pendingRandomHandGroups.push(group)
  return patchEvent(event, {
    options: {
      forceRandomHandTransferCandidates: true,
      pluginMeta: { ...event.options.pluginMeta, duoQi: { sequence: group.sequence } }
    }
  })
}

export function decorateDuoQiKnownMove(
  event: MoveEventDraft,
  room: SkillRoomContext
): MoveEventDraft {
  const state = getDuoQiState(room)
  if (!state || state.pendingRandomHandGroups.length === 0) return event

  const fromSeatID = getMoveSeat(event.from)
  if (
    getMoveSubZone(event.from) !== 'hand' ||
    !Number.isFinite(fromSeatID) ||
    !event.cardIDs.some((cardID: CardID) => cardID > 0)
  ) {
    return event
  }

  const group = state.pendingRandomHandGroups
    .slice()
    .reverse()
    .find((candidate) => candidate.ownerSeatID === fromSeatID && candidate.gainedCount > 0)
  if (!group) return event

  const knownIDs = event.cardIDs.filter((cardID: CardID) => cardID > 0)
  const candidateIDs = knownIDs.filter(
    (cardID: CardID) => state.allCardIDs.has(cardID) && !state.initialSeatByCardID.has(cardID)
  )
  if (candidateIDs.length === 0) return event

  return patchEvent(event, {
    options: {
      pluginMeta: { ...event.options.pluginMeta, duoQi: { candidateIDs, sequence: group.sequence } }
    }
  })
}

export function decorateDuoQiEntitySafety(
  event: MoveEventDraft,
  room: SkillRoomContext
): MoveEventDraft {
  const state = getDuoQiState(room)
  if (!state) return event

  const move = event.protocol
  const spellID = move.SpellID
  const fromSeatID = move.FromID
  const isUnknownHandSelection =
    move.FromZone === 5 && !event.cardIDs.some((cardID: CardID) => cardID > 0)

  if (!isUnknownHandSelection || spellID === DUO_QI_GAIN_ALL_SPELL_ID) return event

  // 3731 由技能私有局部候选组保留初始归属；此处不能清掉整组实体标签。
  if (spellID === DUO_QI_RANDOM_GAIN_SPELL_ID) return event

  const selectionCount = getCount(event)
  const sourcePlayer = room.getPlayer(fromSeatID)
  const physicalHandCards = getHandCards(room, fromSeatID)
  const sourceHandCount = sourcePlayer?.hasObservedHandCount
    ? sourcePlayer.observedHandCount
    : physicalHandCards.length
  // 整手确定迁移仍移动同一批实体；只有部分未知选择才会破坏实体与真实身份的一一对应。
  if (sourceHandCount <= 0 || selectionCount >= sourceHandCount) return event

  physicalHandCards.forEach((card) => {
    if (card.id > 0 && state.initialSeatByCardID.has(card.id)) return
    state.initialSeatByEntity.delete(card)
  })
  return event
}

function findInitialSeatByCard(
  state: DuoQiState,
  room: SkillRoomContext,
  cardID: CardID
): SeatID | undefined {
  const existingSeatID = state.initialSeatByCardID.get(cardID)
  if (existingSeatID !== undefined) return existingSeatID

  const card = room.cardIndex.get(cardID)
  if (!card) return undefined

  if (state.pendingRandomHandGroups.some((group) => group.candidateCardIDs.has(cardID))) {
    return undefined
  }

  const entitySeatID = state.initialSeatByEntity.get(card)
  if (entitySeatID !== undefined) return entitySeatID
  return undefined
}

export function observeDuoQiKnownCardIDs(room: SkillRoomContext, cardIDs: readonly CardID[]): void {
  const state = getDuoQiState(room)
  if (!state) return

  getPositiveIDs(cardIDs).forEach((cardID) => {
    if (!state.allCardIDs.has(cardID)) return
    const initialSeatID = findInitialSeatByCard(state, room, cardID)
    if (initialSeatID !== undefined) bindInitialCardID(state, cardID, initialSeatID)
  })
  convergeInitialSeats(state)
}

export function commitDuoQiMove(room: SkillRoomContext, event: MoveEventDraft): void {
  const state = getDuoQiState(room)
  commitRandomHandCandidates(state, event)
  finishRandomHandGroupsAfterGainAll(state, event)
}

function finishRandomHandGroupsAfterGainAll(
  state: DuoQiState | undefined,
  event: MoveEventDraft
): void {
  if (!state || state.pendingRandomHandGroups.length === 0) return

  const spellID = event.protocol.SpellID
  if (
    spellID !== DUO_QI_GAIN_ALL_SPELL_ID ||
    getMoveSubZone(event.from) !== 'hand' ||
    !Number.isFinite(getMoveSeat(event.from))
  ) {
    return
  }

  const activation = state.activations.get(DUO_QI_GAIN_ALL_SPELL_ID)
  if (!activation || !activationMatchesMove(activation, event)) return

  // 3730 的玩家手牌分片表示目标手中剩余初始牌已全部收齐；此前同目标的 3731
  // 随机获得事实已被覆盖，继续保留只会把后续发动者明牌误记到过期目标。
  state.pendingRandomHandGroups = state.pendingRandomHandGroups.filter(
    (group) =>
      group.ownerSeatID !== activation.ownerSeatID || group.targetSeatID !== activation.targetSeatID
  )
}

function commitRandomHandCandidates(state: DuoQiState | undefined, event: MoveEventDraft): void {
  if (!state || state.pendingRandomHandGroups.length === 0) return

  const metadata = event.options.pluginMeta?.duoQi as
    | { sequence: number; candidateIDs?: readonly CardID[] }
    | undefined
  const sequence = metadata?.sequence
  const group = state.pendingRandomHandGroups.find((candidate) => candidate.sequence === sequence)
  if (!group) return

  const candidateIDs = metadata?.candidateIDs
  if (!Array.isArray(candidateIDs)) return

  getPositiveIDs(candidateIDs).forEach((cardID) => {
    if (state.allCardIDs.has(cardID) && !state.initialSeatByCardID.has(cardID)) {
      group.candidateCardIDs.add(cardID)
    }
  })
}

const DUO_QI_IGNORED_COMMIT_EVENT_TYPES = new Set([
  'showCards',
  'revealPublicCandidate',
  'shuffleDiscardIntoPile',
  'noop',
  'resolveConstraints'
])

export const duoQiEntitySafetyPlugin: RoomSkillPlugin = {
  id: 'duoQiEntitySafety',
  priority: GLOBAL_PLUGIN_PRIORITY,
  decorateMove: decorateDuoQiEntitySafety
}

export const duoQiPlugin: RoomSkillPlugin = {
  id: 'duoQi',
  priority: GLOBAL_PLUGIN_PRIORITY,
  decorateMove: decorateDuoQiKnownMove,
  afterMoveCommitted(event, room) {
    if (!DUO_QI_IGNORED_COMMIT_EVENT_TYPES.has(event.type)) {
      commitDuoQiMove(room, event)
    }
  },
  onCardsRevealed: (ids, room) => observeDuoQiKnownCardIDs(room, ids),
  onProtocolEvent(event, room) {
    if (event.type === 'useSpell') recordDuoQiActivation(room.game, event.message)

    // 狂魔状态
    if (
      event.type === 'roleData' &&
      event.message.DataID === 8 &&
      event.message.Datas?.[0] === DUO_QI_GAIN_ALL_SPELL_ID
    ) {
      recordDuoQiRoleDataTarget(room.game, event.message)
    }

    if (event.type === 'choice' && event.message.Type === 72 && event.message.Datas?.length) {
      const game = room.game
      if (game.isGameStart && !game.round && !game.phase) {
        initializeDuoQiState(game, event.message.Datas)
      }
    }
  },
  onDeckInitialized: (room) => room.deleteSkillState(DUO_QI_STATE_KEY)
}

export const duoQiMovePlugin: RoomSkillPlugin = {
  id: 'duoQiMove',
  spellIDs: [DUO_QI_GAIN_ALL_SPELL_ID, DUO_QI_RANDOM_GAIN_SPELL_ID],
  decorateMove: decorateDuoQiMove
}
