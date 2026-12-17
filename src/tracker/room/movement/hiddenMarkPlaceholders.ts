import type { Card } from '@/tracker/model/Card'
import type { RoomContext } from '../contracts'
import type { CardID } from '@/tracker/types/primitives'

import { trackerLogger } from '@/utils/logger'
import type { HiddenMarkRecord, RoomMoveContext } from './types'
import { getPositiveIDs } from '@/tracker/helper/cardIDs'
import { takeUnknownCardsFromPlayer } from './sourceQueries'
import { createHiddenMarkTargetLocationCandidate } from './hiddenMarkStore'
import type { HiddenMarkStore } from './hiddenMarkStore'

/** 来源占位的移动、物化与回收；带手牌背书的溢出槽必须回到来源手牌。 */
export class HiddenMarkPlaceholders {
  private readonly recordsByPlaceholder = new WeakMap<Card, Set<HiddenMarkRecord>>()

  constructor(
    private readonly room: RoomContext,
    private readonly store: HiddenMarkStore
  ) {}

  private trackPlaceholder(record: HiddenMarkRecord, card: Card): void {
    record.placeholderCards.add(card)
    const records = this.recordsByPlaceholder.get(card) ?? new Set<HiddenMarkRecord>()
    records.add(record)
    this.recordsByPlaceholder.set(card, records)
  }

  /**
   * 暗牌放入标记区时，除了给明牌加弱候选，还要把来源手牌中的暗占位实体移过去。
   * 否则后续标记区打出或换座时，只剩候选明牌，没有可维护数量的暗实体。
   */
  moveHiddenMarkPlaceholders(context: RoomMoveContext, record: HiddenMarkRecord): Card[] {
    const count = context.unknownCount
    if (count <= 0) return []

    const placeholderCards = takeUnknownCardsFromPlayer(this.room, record.sourceSeat, count, 'hand')
    if (placeholderCards.length === 0) return []

    this.room.removeCardsFromConstraintGroups(placeholderCards)
    placeholderCards.forEach((card) => {
      card.bindCandidates([record.targetSeat], 'mark', record.spellID, { known: false })
      this.trackPlaceholder(record, card)
    })
    context.movedUnknownCards.push(...placeholderCards)

    if (import.meta.env.DEV && trackerLogger.enabled !== false) {
      trackerLogger.debug('手牌暗置标记区占位移动', {
        sourceSeat: record.sourceSeat,
        targetSeat: record.targetSeat,
        spellID: record.spellID,
        requestedCount: count,
        placeholderCardIDs: placeholderCards.map((card) => card.id)
      })
    }

    return placeholderCards
  }

  /** 来源牌已由调用方筛选；优先使用候选所属账本的占位，避免跨来源重复回收。 */
  findHiddenMarkSourcePlaceholder(card: Card, sourceCards: Card[]): Card | null {
    const state = this.store.readState()
    if (!state) return null

    for (const record of state.records.values()) {
      if (!record.cards.has(card)) continue
      const placeholder = sourceCards.find((sourceCard) => record.placeholderCards.has(sourceCard))
      if (placeholder) return placeholder
    }
    return null
  }

  /**
   * 暗标记占位被替换或回收后，从本局所有标记账本摘除其引用，避免后续重复迁移。
   * 只清理账本成员，不移动实体，也不创建缺失账本。
   */
  removeHiddenMarkPlaceholder(card: Card): void {
    const records = this.recordsByPlaceholder.get(card)
    if (!records) return
    records.forEach((record) => record.placeholderCards.delete(card))
    this.recordsByPlaceholder.delete(card)
  }

  /**
   * 全明装备标记快照到达后，清理旧暗占位引用并释放不在快照中的同空间占位。
   * 快照内实体保留原位供后续绑定；返回实际释放前的占位 CardID，供诊断使用。
   */
  clearHiddenMarkPlaceholdersForObservedSnapshot(
    record: HiddenMarkRecord,
    observedCards: Set<Card>
  ): CardID[] {
    const clearedPlaceholderIDs: CardID[] = []
    const placeholderCards = Array.from(record.placeholderCards ?? [])
    if (placeholderCards.length === 0) return clearedPlaceholderIDs

    placeholderCards.forEach((card) => {
      record.placeholderCards.delete(card)
      this.removeHiddenMarkPlaceholder(card)

      // 快照中的明牌会在后续移动流程里绑定到 mark；这里只摘掉旧“暗占位”身份，不能移走实体。
      if (observedCards.has(card)) return

      const isSameMarkSpace =
        card.location === 'player' && card.subZone === 'mark' && card.spellID === record.spellID
      if (!isSameMarkSpace) return

      // 装备容器已经给出“全明且只有这些牌”的快照时，旧匿名/暗实体只是在维护未知数量，
      // 现在该数量已被快照归零，应退出玩家区，避免下一次洗牌继续保留幽灵占位。
      // 若占位带正 ID，该 ID 只是此前暗移动留下的内部绑定；先释放身份再删除物理槽，
      // 否则它会落入 outside/REMOVED 并从后续洗牌的身份差集中消失。
      this.room.removeCardsFromConstraintGroups([card])
      const placeholderCardID = card.id
      this.room.identity.releaseUnknownPlaceholderToOutside(
        card,
        'clearHiddenMarkPlaceholdersForObservedSnapshot'
      )
      clearedPlaceholderIDs.push(placeholderCardID)
    })

    return clearedPlaceholderIDs
  }

  /**
   * 将仍在 unlocated 的协议正 ID 物化到本记录的 mark 匿名占位上。
   * 解决“账本/协议已认定身份，占位仍匿名、cardIndex 无实体”的核心脱钩。
   */
  materializeUnlocatedIdentitiesOntoMarkPlaceholders(
    record: HiddenMarkRecord,
    identityIDs: CardID[],
    reason: string
  ): { cardID: CardID; placeholderEntityID: number }[] {
    const materialized: { cardID: CardID; placeholderEntityID: number }[] = []
    const pendingIDs = getPositiveIDs(identityIDs).filter(
      (id) => !this.room.cardIndex.has(id) && this.room.unlocatedIdentities.has(id)
    )
    if (pendingIDs.length === 0) return materialized

    const placeholders = Array.from(record.placeholderCards ?? []).filter((card) =>
      isLiveHiddenMarkPlaceholder(card, record)
    )

    pendingIDs.forEach((cardID) => {
      const placeholder = placeholders.shift()
      if (!placeholder) return

      const previousEntityID = placeholder.entityID
      const resolved = this.room.materialize(cardID, placeholder)
      if (!resolved) return

      record.placeholderCards.delete(placeholder)
      this.removeHiddenMarkPlaceholder(placeholder)
      record.cards.add(resolved)
      // 只物化身份到占位，不在此 confirmedMark：
      // 调用方（木马快照）再确认 mark；hand 出牌路径禁止把“从手牌离开的牌”记成 mark。
      record.confirmedHandCards.delete(resolved)
      materialized.push({ cardID, placeholderEntityID: previousEntityID })
    })

    if (materialized.length > 0) {
      if (import.meta.env.DEV && trackerLogger.enabled !== false) {
        trackerLogger.info('暗置标记占位物化未定位身份', {
          reason,
          spellID: record.spellID,
          sourceSeat: record.sourceSeat,
          targetSeat: record.targetSeat,
          materialized,
          remainingPlaceholderCount: record.placeholderCards.size,
          remainingPendingIDs: pendingIDs.filter((id) => !this.room.cardIndex.has(id))
        })
      }
    }

    return materialized
  }

  /**
   * 按账本累计暗置额度回收溢出匿名占位。
   *
   * hiddenCount 是累计暗置数量，不是当前 mark 容量；确认集合也保留历史名额。
   * 仅当存活匿名占位 + 仍占 mark 名额的确认牌超过额度时回收占位。
   * 牌离开后允许不足，不在这里补造实体，也不承诺数量始终相等。
   *
   * 当正 ID 确认占住 mark 名额、令占位溢出时，把多余匿名占位挤回 **来源手牌**：
   * 这些占位经 moveHiddenMarkPlaceholders 从 sourceSeat 手牌取得，是真实物理牌；
   * 被挤出的其实是当初留在手牌里的那张，回收判据是“是否有来源手牌物理背书”，
   * 与目标是 player mark 还是 container（如木马 700）无关——绝不丢 outside，
   * 否则来源手牌凭空少一张、随后 known 物化找不到匿名槽会 createExternal。
   *
   * 注：纯容器投影 / 观察快照孤儿占位（无手牌背书）的 outside 回收由
   * clearHiddenMarkPlaceholdersForObservedSnapshot 单独负责，不走本原语。
   *
   * @returns 是否发生实体位置或账本变更
   *
   * 返回是否实际回收占位；无可回收占位时不伪造变更，异常配额另行告警。
   */
  reconcileMarkSpace(record: HiddenMarkRecord, reason: string): boolean {
    const livePlaceholders = Array.from(record.placeholderCards ?? []).filter((card) =>
      isLiveHiddenMarkPlaceholder(card, record)
    )

    // confirmedMarkCards 中仍占物理 mark 名额的正 ID：每张占用一个 hiddenCount 名额。
    const confirmedMarkSlotUsers = Array.from(record.confirmedMarkCards).filter((card) =>
      this.occupiesHiddenMarkSlot(card, record)
    ).length

    const overflow = livePlaceholders.length + confirmedMarkSlotUsers - record.hiddenCount
    if (overflow <= 0) return false

    const recycledPlaceholderEntityIDs: number[] = []
    const evictCount = Math.min(overflow, livePlaceholders.length)
    if (evictCount <= 0) {
      // confirmedMarkSlotUsers 已超过 hiddenCount，但没有存活占位可回收——
      // 说明账本配额被上游突破，需要显式告警而不是假装发生了变更。
      if (trackerLogger.enabled !== false) {
        trackerLogger.warn('mark 空间守恒溢出但无可回收占位', {
          reason,
          spellID: record.spellID,
          sourceSeat: record.sourceSeat,
          targetSeat: record.targetSeat,
          hiddenCount: record.hiddenCount,
          confirmedMarkSlotUsers,
          overflow
        })
      }
      return false
    }
    for (let index = 0; index < evictCount; index += 1) {
      const placeholder = livePlaceholders[index]
      record.placeholderCards.delete(placeholder)
      this.removeHiddenMarkPlaceholder(placeholder)
      this.room.removeCardsFromConstraintGroups([placeholder])
      placeholder.bindCandidates([record.sourceSeat], 'hand', null, { known: false })
      recycledPlaceholderEntityIDs.push(placeholder.entityID)
    }

    if (import.meta.env.DEV && trackerLogger.enabled !== false) {
      trackerLogger.debug('mark 空间守恒回收溢出匿名占位', {
        reason,
        spellID: record.spellID,
        sourceSeat: record.sourceSeat,
        targetSeat: record.targetSeat,
        hiddenCount: record.hiddenCount,
        confirmedMarkSlotUsers,
        overflow,
        recycledPlaceholderEntityIDs,
        remainingPlaceholderCount: record.placeholderCards.size
      })
    }

    return true
  }

  /**
   * 判断已确认正 ID 是否仍占用本记录的 mark 物理名额。
   * player mark 直接看 subZone/spellID；container（木马等）看容器候选或落在 mark 空间。
   */
  occupiesHiddenMarkSlot(card: Card, record: HiddenMarkRecord): boolean {
    if (!(card.id > 0)) return false

    const inMarkSpace =
      card.location === 'player' && card.subZone === 'mark' && card.spellID === record.spellID
    if (inMarkSpace) return true

    const candidate = createHiddenMarkTargetLocationCandidate(record)
    return candidate.type === 'container' && card.hasLocationCandidate(candidate)
  }

  /** 实体 ID 被公共来源替换时，隐藏标记账本要继续指向新的暗占位实体 *   * 身份物化也使用此入口迁移成员引用；不搬牌，也不创建缺失账本。
   */
  replaceHiddenMarkPlaceholder(previousCard: Card, nextCard: Card): void {
    const state = this.store.readState()
    const records = this.recordsByPlaceholder.get(previousCard)
    if (!state || !records) return
    records.forEach((record) => {
      if (record.placeholderCards.delete(previousCard) && state.records.get(record.id) === record) {
        this.trackPlaceholder(record, nextCard)
      }
    })
    this.recordsByPlaceholder.delete(previousCard)
  }
}

export function isLiveHiddenMarkPlaceholder(card: Card, record: HiddenMarkRecord): boolean {
  return (
    card.isAnonymous &&
    card.location === 'player' &&
    card.subZone === 'mark' &&
    card.spellID === record.spellID
  )
}
