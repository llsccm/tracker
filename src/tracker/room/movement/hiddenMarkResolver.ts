import type { Card } from '../../model/Card'
import type { RoomContext } from '../contracts'
import type { CardID, SeatID } from '@/tracker/types/primitives'
import type { LocationCandidate, PlayerLocationCandidate } from '@/tracker/types/endpoints'
import { trackerLogger } from '@/utils/logger'
import type { HiddenMarkRecord, RoomMoveContext } from './types'
import { getMoveSubZone, getMoveMarkSpellID, getMoveSeat } from '@/tracker/helper/moveEndpoint'
import { getEquipmentMarkContainerByMarkSpellID } from '@/tracker/candidate/equipmentMarkContainer'
import { createLocationCandidateKey } from '@/tracker/candidate/locationCandidate'
import { getCardPlayerLocationCandidates } from './sourceQueries'
import {
  getEquipmentMarkSeatChange,
  getObservedEquipmentMarkSnapshot,
  type ObservedEquipmentMarkSnapshot
} from './equipmentMarks'
import { createHiddenMarkTargetLocationCandidate } from './hiddenMarkStore'
import type { HiddenMarkStore } from './hiddenMarkStore'
import type { HiddenMarkPlaceholders } from './hiddenMarkPlaceholders'

/** 三类揭示共享记录遍历与确认后的投影/约束刷新，实体物化仍在移动阶段完成。 */
export class HiddenMarkResolver {
  constructor(
    private readonly room: RoomContext,
    private readonly store: HiddenMarkStore,
    readonly placeholders: HiddenMarkPlaceholders,
    private readonly retargetRecord: (record: HiddenMarkRecord, seat: SeatID) => boolean
  ) {}

  private retargetMuniuRecord(record: HiddenMarkRecord, targetSeat: SeatID): boolean {
    return this.retargetRecord(record, targetSeat)
  }

  private finishRecord(record: HiddenMarkRecord, reason: string): void {
    // 部分确认同样改变剩余额度，不能等待整批结清才刷新约束。
    this.applyHiddenMarkProjection(record)
    this.store.settleHiddenMarkRecord(record, reason)
  }

  /**
   * 在原有候选位置基础上追加“目标标记区”位置。
   * 不能只保留来源手牌/目标标记，否则会破坏既有的跨角色候选。
   */
  getHiddenMarkLocationCandidates(card: Card, record: HiddenMarkRecord): LocationCandidate[] {
    const targetCandidate = createHiddenMarkTargetLocationCandidate(record)
    const targetCandidateKey = createLocationCandidateKey(targetCandidate)
    const locationCandidates: LocationCandidate[] = []
    const locationCandidateKeys = new Set<string>()

    const appendCandidate = (candidate: LocationCandidate): void => {
      const key = createLocationCandidateKey(candidate)
      if (!key || key === targetCandidateKey || locationCandidateKeys.has(key)) return

      locationCandidateKeys.add(key)
      locationCandidates.push(candidate)
    }

    getCardPlayerLocationCandidates(card)
      .filter(
        (candidate) =>
          !(
            candidate.subZone === 'mark' &&
            candidate.spellID === record.spellID &&
            (targetCandidate.type === 'container' || candidate.seatID !== record.targetSeat)
          )
      )
      .forEach((candidate) => appendCandidate(candidate))

    card.locationCandidates
      .filter((candidate) => candidate.type !== 'player')
      .forEach((candidate) => appendCandidate(candidate))

    return [...locationCandidates, targetCandidate]
  }

  /**
   * 只有当这批候选牌的位置全集只剩“来源手牌/目标标记”时，
   * 才能把暗置明牌上下界写为完整位置约束。
   * 如果仍存在 B 手牌等其他候选位置，只记录候选，不做 N 选 K 强收敛。
   */
  canCreateHiddenMarkConstraint(
    record: HiddenMarkRecord,
    candidateLists: LocationCandidate[][]
  ): boolean {
    const targetCandidateKey = createLocationCandidateKey(
      createHiddenMarkTargetLocationCandidate(record)
    )

    return candidateLists.every((candidates) =>
      candidates.every(
        (candidate) =>
          (candidate.type === 'player' &&
            candidate.seatID === record.sourceSeat &&
            candidate.subZone === 'hand' &&
            candidate.spellID === null) ||
          createLocationCandidateKey(candidate) === targetCandidateKey
      )
    )
  }

  /**
   * 将当前一局的 tracker 状态账本投影到卡牌与约束组。
   *
   * 弱记录：只给卡牌追加“可能在标记区”的完整位置候选。
   * 数量约束：当候选全集只剩来源手牌/目标标记时，
   * 创建 expectedSlotsByLocation，使 4 选 1、4 选 3 等 N 选 K 自动收敛。
   */
  applyHiddenMarkProjection(record: HiddenMarkRecord): boolean {
    const activeCards = Array.from(record.cards).filter(
      (card) =>
        card.location === 'player' &&
        card.isKnown === true &&
        !record.confirmedHandCards.has(card) &&
        !record.confirmedMarkCards.has(card)
    )

    if (activeCards.length === 0) {
      this.store.removeHiddenMarkConstraint(record)
      return false
    }

    let changed = false
    const candidateLists = activeCards.map((card) =>
      this.getHiddenMarkLocationCandidates(card, record)
    )
    const canCreateConstraint = this.canCreateHiddenMarkConstraint(record, candidateLists)
    activeCards.forEach((card, index) => {
      card.confirmKnown()
      changed =
        card.setLocationCandidates(candidateLists[index], 'hiddenMark:projection') || changed
    })

    return this.syncHiddenMarkConstraint(record, activeCards, canCreateConstraint) || changed
  }

  /** 同步明牌数量区间；仍有其他位置分支时只保留候选投影。 */
  syncHiddenMarkConstraint(
    record: HiddenMarkRecord,
    activeCards: Card[],
    canCreateConstraint: boolean
  ): boolean {
    if (!canCreateConstraint) {
      this.store.removeHiddenMarkConstraint(record)
      return false
    }

    const remainingMarkMin = Math.max(
      0,
      Math.min(activeCards.length, record.knownMarkMin - record.confirmedMarkCards.size)
    )
    const remainingMarkMax = Math.max(
      0,
      Math.min(activeCards.length, record.knownMarkMax - record.confirmedMarkCards.size)
    )
    const handCandidate: PlayerLocationCandidate = {
      type: 'player',
      seatID: record.sourceSeat,
      subZone: 'hand',
      spellID: null
    }
    const markCandidate = createHiddenMarkTargetLocationCandidate(record)

    // expectedSlotsByLocation 同时承载普通标记和装备容器的 N 选 K：
    // 只约束本批明牌，不把暗占位实体纳入明牌名额。
    // 通用 createConstraintGroup 会合并成员；部分确认后必须按剩余成员重建。
    this.store.removeHiddenMarkConstraint(record)
    this.room.createConstraintGroup({
      id: record.groupID,
      cards: activeCards,
      candidateSeats: Array.from(new Set([record.sourceSeat, record.targetSeat])),
      expectedSlotsByLocation: new Map([
        [
          createLocationCandidateKey(handCandidate),
          {
            min: activeCards.length - remainingMarkMax,
            max: activeCards.length - remainingMarkMin
          }
        ],
        [
          createLocationCandidateKey(markCandidate),
          { min: remainingMarkMin, max: remainingMarkMax }
        ]
      ]),
      known: true,
      sourceEvent: record.sourceEvent
    })

    return true
  }

  /**
   * 标记确认后：正 ID 实体落在 mark/container，并从占位账本摘掉对应匿名。
   * 返回位置候选或占位是否发生变化；匿名实体不能作为已确认标记身份。
   */
  bindConfirmedMarkCardToMarkSpace(
    record: HiddenMarkRecord,
    card: Card,
    reason: string,
    exact = false
  ): boolean {
    if (!(card.id > 0)) return false

    const candidate = createHiddenMarkTargetLocationCandidate(record)
    let changed = false

    card.confirmKnown()

    // 明确来源或完整揭示直接锁定容器；普通快照保留尚未排除的手牌分支。
    if (candidate.type === 'container') {
      const candidates = exact
        ? [candidate]
        : card.hasLocationCandidate(candidate)
          ? card.locationCandidates
          : [...card.locationCandidates, candidate]
      changed = card.setLocationCandidates(candidates, reason) || changed
    } else if (exact || card.subZone !== 'mark' || card.spellID !== record.spellID) {
      changed = card.resolveLocationCandidate(candidate, reason) || changed
    }

    // 确认后 mark 名额由正 ID 承担：溢出的匿名占位统一经守恒原语挤回来源手牌。
    changed = this.placeholders.reconcileMarkSpace(record, reason) || changed

    return changed
  }

  /**
   * 整手完整揭示时，对来源手牌的木马/标记弱候选做局部反向收敛。
   *
   * 触发：一次移动来源是座位 S 手牌，且本次离场的都是明牌、数量等于 S 已观测手牌总数
   * （= 完整揭示了当前手牌全部内容）。此时任一「仍把 hand 作为候选、却不在揭示 ID 里」的
   * 候选明牌（如木马候选 141），逻辑上必在标记区 → 确认进 mark，并把被挤出的匿名占位
   * 挤回来源手牌（物理守恒），使随后的 known 物化能拿到正确数量的手牌匿名槽。
   *
   * 必须在 resolveKnownMoveCards 之前调用：否则匿名槽数量在物化时已错、明牌会被 createExternal。
   */
  resolveHiddenMarkCandidatesFromFullHandReveal(context: RoomMoveContext): boolean {
    const state = this.store.readState()
    if (!state?.records?.size) return false

    const seat = context.sourceHandSeat
    if (seat === null || getMoveSubZone(context.from) !== 'hand') return false

    // 完整揭示：全为明牌 && 数量 == 该座位已观测手牌总数
    const isFullHandReveal =
      context.sourceHandTotalObserved &&
      context.unknownCount === 0 &&
      context.knownIDs.length > 0 &&
      context.knownIDs.length === context.cardCount &&
      context.cardCount === context.sourceHandTotalBefore
    if (!isFullHandReveal) return false

    const revealedIDs = new Set(context.knownIDs)
    let changed = false
    this.store.visitRecords((record) => {
      if (record.sourceSeat !== seat) return
      if (record.confirmedMarkCards.size >= record.knownMarkMax) return

      const strandedCandidates = Array.from(record.cards).filter((card) => {
        if (!(card.id > 0)) return false
        if (revealedIDs.has(card.id)) return false
        if (record.confirmedMarkCards.has(card)) return false
        if (card.location !== 'player' || !card.seats.has(seat)) return false
        // 仍把 hand 作为可能位置的候选，才需要反向收敛到 mark。
        const handCandidates = getCardPlayerLocationCandidates(card)
        return (
          card.subZone === 'hand' ||
          handCandidates.some(
            (candidate) => candidate.seatID === seat && candidate.subZone === 'hand'
          )
        )
      })

      strandedCandidates.forEach((card) => {
        if (record.confirmedMarkCards.size >= record.knownMarkMax) return

        this.store.setHiddenMarkConfirmation(record, card, 'mark')
        this.bindConfirmedMarkCardToMarkSpace(record, card, 'hiddenMark:fullHandReveal', true)
        changed = true

        if (trackerLogger.enabled !== false) {
          trackerLogger.info('整手完整揭示反向收敛木马候选', {
            spellID: record.spellID,
            sourceSeat: record.sourceSeat,
            targetSeat: record.targetSeat,
            cardID: card.id,
            revealedIDs: context.knownIDs,
            confirmedMarkCount: record.confirmedMarkCards.size,
            placeholderCount: record.placeholderCards.size
          })
        }
      })

      // 被正 ID 挤出的匿名占位由守恒原语统一挤回来源手牌，供随后 known 物化取用；
      // 绝不丢 outside（否则来源手牌凭空少一张、明牌被 createExternal）。
      if (strandedCandidates.length > 0) {
        changed =
          this.placeholders.reconcileMarkSpace(record, 'hiddenMark:fullHandReveal') || changed
      }

      this.finishRecord(record, 'fullHandReveal')
      return false
    })

    return changed
  }

  /**
   * 当候选明牌以明确来源移动时，反向确认它原先占用手牌或标记区名额。
   * 例如从标记区明置进弃牌，确认该牌占用标记名额；必须匹配实际标记空间，
   * 且木牛迁座后的确认不能把账本迁回旧座位。返回位置候选或占位是否发生变化。
   */
  resolveHiddenMarkCandidateFromMove(card: Card, context: RoomMoveContext): boolean {
    const state = this.store.readState()
    if (!state?.records?.size) return false

    let changed = false
    this.store.visitRecords((record) => {
      if (!record.cards.has(card)) return

      if (getMoveSubZone(context.from) === 'mark') {
        const moveSpellID = getMoveMarkSpellID(context.from)
        const seatChange = getEquipmentMarkSeatChange(context, moveSpellID)
        // mark700 迁座已在候选传播阶段完成；随后揭示身份不能按旧 FromID 把账本迁回去。
        const moveMarkSeat = seatChange
          ? seatChange.targetSeat
          : (getMoveSeat(context.from) ?? record.targetSeat)

        // 同一张明牌可能同时是多个标记账本的候选，必须先匹配实际标记空间。
        if (moveSpellID !== record.spellID) return
        if (moveMarkSeat !== record.targetSeat) {
          if (record.spellID === null) return
          if (!getEquipmentMarkContainerByMarkSpellID(record.spellID)) return
          this.retargetMuniuRecord(record, moveMarkSeat)
        }

        this.store.setHiddenMarkConfirmation(record, card, 'mark')
        changed =
          this.bindConfirmedMarkCardToMarkSpace(record, card, 'hiddenMark:confirmedMark', true) ||
          changed
        if (trackerLogger.enabled !== false) {
          trackerLogger.info('手牌暗置标记区候选确认进标记', {
            spellID: record.spellID,
            sourceSeat: record.sourceSeat,
            targetSeat: record.targetSeat,
            cardID: card.id,
            fromSubZone: getMoveSubZone(context.from),
            fromSpellID: getMoveMarkSpellID(context.from),
            confirmedMarkCount: record.confirmedMarkCards.size,
            confirmedHandCount: record.confirmedHandCards.size,
            placeholderCount: record.placeholderCards.size
          })
        }
      } else if (getMoveSubZone(context.from) === 'hand') {
        const moveHandSeat =
          getMoveSeat(context.from) !== null ? getMoveSeat(context.from) : record.sourceSeat
        if (moveHandSeat !== record.sourceSeat) return

        const candidate: PlayerLocationCandidate = {
          type: 'player',
          seatID: moveHandSeat,
          subZone: 'hand',
          spellID: null
        }

        // 从手牌离开 = 占用 hand 名额，不能同时算 mark
        this.store.setHiddenMarkConfirmation(record, card, 'hand')

        if (card.hasLocationCandidate(candidate)) {
          changed = card.resolveLocationCandidate(candidate, 'hiddenMark:confirmedHand') || changed
        }
        if (trackerLogger.enabled !== false) {
          trackerLogger.info('手牌暗置标记区候选确认回手牌', {
            spellID: record.spellID,
            sourceSeat: record.sourceSeat,
            targetSeat: record.targetSeat,
            cardID: card.id,
            fromSubZone: getMoveSubZone(context.from),
            confirmedMarkCount: record.confirmedMarkCards.size,
            confirmedHandCount: record.confirmedHandCards.size,
            placeholderCount: record.placeholderCards.size
          })
        }
      }

      this.finishRecord(record, 'move')
      return false
    })

    return changed
  }

  /**
   * 识别单一目标座位、无暗牌且已知 ID 数量完整的装备标记区快照。
   * 返回标记 ID 和观测承载座位；普通标记或不完整快照返回 null，不修改状态。
   */
  getObservedEquipmentMarkSnapshot(context: RoomMoveContext): ObservedEquipmentMarkSnapshot | null {
    return getObservedEquipmentMarkSnapshot(context)
  }

  /**
   * 装备容器标记区出现完整快照时，按可见结果收敛暗标记账本。
   */
  resolveHiddenMarkCandidatesFromObservedMarkSnapshot(context: RoomMoveContext): boolean {
    const state = this.store.readState()
    if (!state?.records?.size) return false

    const snapshot = getObservedEquipmentMarkSnapshot(context)
    // knownIDs/cardCount 全明约束已在 getObservedEquipmentMarkSnapshot 内校验；
    // 这里只保留 snapshot 与 cardCount 边界。即使部分身份尚未物化，也按协议 ID 收敛弱候选。
    if (!snapshot || context.cardCount <= 0) {
      return false
    }

    const { markSpellID, observedSeat } = snapshot

    let changed = false
    const observedCards = new Set(context.knownCards)
    const observedCardIDs = new Set(context.knownIDs)
    const resolvedHandCardIDs: CardID[] = []
    const clearedPlaceholderIDs: CardID[] = []
    this.store.visitRecords((record) => {
      if (record.spellID !== markSpellID) return

      const targetCandidate = createHiddenMarkTargetLocationCandidate(record)
      if (targetCandidate.type !== 'container') return

      if (record.targetSeat !== observedSeat) {
        changed = this.retargetMuniuRecord(record, observedSeat) || changed
      }

      const materialized = this.placeholders.materializeUnlocatedIdentitiesOntoMarkPlaceholders(
        record,
        context.knownIDs,
        'hiddenMark:observedContainerSnapshot'
      )
      if (materialized.length > 0) {
        materialized.forEach(({ cardID }) => {
          const card = this.room.cardIndex.get(cardID)
          if (card) {
            observedCards.add(card)
            record.cards.add(card)
          }
        })
        changed = true
      }

      const clearedRecordPlaceholderIDs =
        this.placeholders.clearHiddenMarkPlaceholdersForObservedSnapshot(record, observedCards)
      if (clearedRecordPlaceholderIDs.length > 0) {
        clearedPlaceholderIDs.push(...clearedRecordPlaceholderIDs)
        changed = true
      }

      context.knownIDs.forEach((cardID) => {
        const card = this.room.cardIndex.get(cardID)
        if (!card) return
        if (!record.cards.has(card) && !materialized.some((item) => item.cardID === cardID)) {
          return
        }
        record.cards.add(card)
        if (record.confirmedMarkCards.has(card)) return
        this.store.setHiddenMarkConfirmation(record, card, 'mark')
        changed =
          this.bindConfirmedMarkCardToMarkSpace(
            record,
            card,
            'hiddenMark:observedContainerSnapshot:mark'
          ) || changed
      })

      record.cards.forEach((card) => {
        if (
          observedCards.has(card) ||
          observedCardIDs.has(card.id) ||
          record.confirmedMarkCards.has(card)
        ) {
          return
        }
        this.store.setHiddenMarkConfirmation(record, card, 'hand')

        if (card.hasLocationCandidate(targetCandidate)) {
          changed =
            card.removeLocationCandidate(targetCandidate, 'hiddenMark:observedContainerSnapshot') ||
            changed
          resolvedHandCardIDs.push(card.id)
        }
      })

      this.finishRecord(record, 'observedContainerSnapshot')
      return false
    })

    if (trackerLogger.enabled !== false) {
      trackerLogger.info('手牌暗置标记区候选按可见装备容器快照收敛', {
        spellID: markSpellID,
        targetSeat: observedSeat,
        visibleCardIDs: context.knownIDs,
        resolvedHandCardIDs,
        clearedPlaceholderIDs,
        knownCardCount: context.knownCards.length,
        knownIDs: context.knownIDs
      })
    }

    return changed
  }
}
