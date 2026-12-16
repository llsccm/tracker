import { getMoveTargetSeats, getMoveMarkSpellID } from '@/tracker/helper/moveEndpoint'
import { trackerLogger } from '@/utils/logger'
import type { Card } from '../../model/Card'
import type { RoomContext } from '../contracts'
import type { SeatID } from '@/tracker/types/primitives'
import { isHiddenMarkMove } from './hiddenMarkMove'
import {
  EquipmentMarks,
  getEquipmentMarkRecordKey,
  type ObservedEquipmentMarkSnapshot
} from './equipmentMarks'
import { HiddenMarkStore } from './hiddenMarkStore'
import { HiddenMarkPlaceholders } from './hiddenMarkPlaceholders'
import { HiddenMarkResolver } from './hiddenMarkResolver'
import type { HiddenMarkRecord, RoomMoveContext } from './types'

/** 保留移动阶段的稳定入口，账本、占位、揭示与装备迁座各有单一实现。 */
export class RoomMovementHiddenMarks {
  private readonly store: HiddenMarkStore
  readonly placeholders: HiddenMarkPlaceholders
  readonly equipment: EquipmentMarks
  private readonly resolver: HiddenMarkResolver

  constructor(private readonly room: RoomContext) {
    this.store = new HiddenMarkStore(room)
    this.placeholders = new HiddenMarkPlaceholders(room, this.store)
    this.equipment = new EquipmentMarks(
      room,
      () => this.store.getHiddenMarkState(),
      (record) => {
        this.store.removeHiddenMarkConstraint(record)
        this.resolver.applyHiddenMarkProjection(record)
      }
    )
    this.resolver = new HiddenMarkResolver(room, this.store, this.placeholders, (record, seat) =>
      this.equipment.retargetMuniuRecord(record, seat)
    )
  }

  /**
   * 取得来源手牌中仍可能参与暗置的明牌。
   * 候选子区域牌只要仍包含“来源手牌”位置，也要纳入候选。
   * Card 会将带玩家候选的实体归一到 player，即使仍保留公共 Zone 引用，也能进入快照。
   */
  getKnownHandCandidatesForHiddenMark(sourceSeat: SeatID): Card[] {
    return this.room.refreshPlayerSnapshot().filter(
      (card) =>
        card.isKnown === true &&
        card.suspended !== true &&
        card.seats.has(sourceSeat) &&
        ((card.subZone === 'hand' &&
          !card.locationCandidates.some((candidate) => candidate.type === 'player')) ||
          card.hasLocationCandidate({
            type: 'player',
            seatID: sourceSeat,
            subZone: 'hand',
            spellID: null
          }))
    )
  }

  /**
   * 处理手牌暗置到标记区的协议全暗移动。
   *
   * 流程：
   * 1. 找出来源手牌中所有可能参与暗置的明牌。
   * 2. 通过 Room API 写入 GameState 的 tracker 状态，保留本次技能/座位维度的候选关系。
   * 3. 接管默认暗牌移动，避免错误地只搬走未知占位牌。
   * 4. 尝试把账本投影成可见候选位置与可收敛约束。
   */
  handleHiddenMarkMove(context: RoomMoveContext): boolean {
    if (!isHiddenMarkMove(context)) return false

    const sourceSeat = context.sourceHandSeat
    const targetSeat = getMoveTargetSeats(context.to)[0]
    const candidateCards = this.getKnownHandCandidatesForHiddenMark(sourceSeat)
    // 没有可展示的明牌身份时，沿用普通暗牌移动。
    if (candidateCards.length === 0) return false

    const spellID = getMoveMarkSpellID(context.to) ?? null
    // 只有木牛流马的标记空间随装备迁座；不同来源手牌仍分别记账。
    const recordKey =
      getEquipmentMarkRecordKey(sourceSeat, spellID) ??
      [sourceSeat, targetSeat, spellID ?? 'none'].join(':')

    const record = this.store.createRecord(recordKey, {
      sourceSeat,
      targetSeat,
      spellID,
      sourceEvent: context.sourceEvent ?? { type: 'hiddenMarkCandidates' }
    })
    this.equipment.retargetMuniuRecord(record, targetSeat)

    candidateCards.forEach((card) => {
      record.cards.add(card)
      record.confirmedHandCards.delete(card)
    })

    // 混有暗牌时只得到范围；全明手牌时 min/max 相等，可升级为精确 N 选 K。
    const knownMarkMin = Math.max(0, context.unknownCount - context.sourceHandUnknownCount)
    const knownMarkMax = Math.min(context.unknownCount, candidateCards.length)
    record.hiddenCount += context.unknownCount
    record.knownMarkMin += knownMarkMin
    record.knownMarkMax += knownMarkMax
    record.sourceEvent = context.sourceEvent ?? record.sourceEvent

    context.skipUnknownMovement = true
    this.resolver.applyHiddenMarkProjection(record)
    this.placeholders.moveHiddenMarkPlaceholders(context, record)

    if (trackerLogger.enabled !== false) {
      trackerLogger.info('手牌暗置标记区候选记录', {
        sourceSeat,
        targetSeat,
        spellID,
        hiddenCount: context.unknownCount,
        candidateCardIDs: candidateCards.map((card) => card.id),
        knownMarkMin,
        knownMarkMax,
        exact: record.knownMarkMin === record.knownMarkMax
      })
    }

    return true
  }
  handleMuniuMarkMove(context: RoomMoveContext): boolean {
    return this.equipment.handleMuniuMarkMove(context)
  }
  findHiddenMarkSourcePlaceholder(card: Card, sourceCards: Card[]): Card | null {
    return this.placeholders.findHiddenMarkSourcePlaceholder(card, sourceCards)
  }
  removeHiddenMarkPlaceholder(card: Card): void {
    return this.placeholders.removeHiddenMarkPlaceholder(card)
  }
  replaceHiddenMarkPlaceholder(previousCard: Card, nextCard: Card): void {
    return this.placeholders.replaceHiddenMarkPlaceholder(previousCard, nextCard)
  }
  reconcileMarkSpace(record: HiddenMarkRecord, reason: string): boolean {
    return this.placeholders.reconcileMarkSpace(record, reason)
  }
  bindConfirmedMarkCardToMarkSpace(record: HiddenMarkRecord, card: Card, reason: string): boolean {
    return this.resolver.bindConfirmedMarkCardToMarkSpace(record, card, reason)
  }
  resolveHiddenMarkCandidatesFromFullHandReveal(context: RoomMoveContext): boolean {
    return this.resolver.resolveHiddenMarkCandidatesFromFullHandReveal(context)
  }
  resolveHiddenMarkCandidateFromMove(card: Card, context: RoomMoveContext): boolean {
    return this.resolver.resolveHiddenMarkCandidateFromMove(card, context)
  }
  getObservedEquipmentMarkSnapshot(context: RoomMoveContext): ObservedEquipmentMarkSnapshot | null {
    return this.resolver.getObservedEquipmentMarkSnapshot(context)
  }
  resolveHiddenMarkCandidatesFromObservedMarkSnapshot(context: RoomMoveContext): boolean {
    return this.resolver.resolveHiddenMarkCandidatesFromObservedMarkSnapshot(context)
  }
}
