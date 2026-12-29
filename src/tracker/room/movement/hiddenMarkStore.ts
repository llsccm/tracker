import type { Card } from '@/tracker/model/Card'
import type { RoomContext } from '../contracts'
import { trackerLogger } from '@/utils/logger'
import { createEquipmentContainerLocationCandidate } from '@/tracker/candidate/equipmentMarkContainer'
import type { LocationCandidate } from '@/tracker/types/endpoints'
import { HIDDEN_MARK_STATE_KEY, type HiddenMarkRecord, type HiddenMarkState } from './types'

/** 唯一账本保存在本局技能状态；只维护记录、确认集合与约束的生命周期。 */
export class HiddenMarkStore {
  constructor(private readonly room: RoomContext) {}

  readState(): HiddenMarkState | undefined {
    return this.room.readSkillState<HiddenMarkState>(HIDDEN_MARK_STATE_KEY)
  }

  createRecord(
    id: string,
    input: Pick<HiddenMarkRecord, 'sourceSeat' | 'targetSeat' | 'spellID' | 'sourceEvent'>
  ): HiddenMarkRecord {
    const records = this.getHiddenMarkState().records
    const existing = records.get(id)
    if (existing) return existing
    const record: HiddenMarkRecord = {
      ...input,
      id,
      groupID: 'hidden_mark_' + id,
      cards: new Set(),
      placeholderCards: new Set(),
      hiddenCount: 0,
      knownMarkMin: 0,
      knownMarkMax: 0,
      confirmedHandCards: new Set(),
      confirmedMarkCards: new Set()
    }
    records.set(id, record)
    return record
  }

  /** 遍历快照，允许回调结清记录；已移除的记录不会再次处理。 */
  visitRecords(visit: (record: HiddenMarkRecord) => void): void {
    const state = this.readState()
    if (!state) return
    for (const record of Array.from(state.records.values())) {
      if (state.records.get(record.id) !== record) continue
      visit(record)
    }
  }

  /**
   * 按需取得本局 GameState 中的暗置标记账本；首次访问初始化，组件不另存一份状态。
   */
  getHiddenMarkState(): HiddenMarkState {
    return this.room.ensureSkillState(HIDDEN_MARK_STATE_KEY, () => {
      return { records: new Map<string, HiddenMarkRecord>(), muniuMarkSeat: null }
    })
  }

  /** 确认的是账本历史名额；实际位置仍由各入口按证据强度绑定。 */
  setHiddenMarkConfirmation(record: HiddenMarkRecord, card: Card, subZone: 'hand' | 'mark'): void {
    // 已消耗的标记名额不能被后续手牌移动冲销。
    if (subZone === 'hand' && record.confirmedMarkCards.has(card)) return

    const confirmed = subZone === 'hand' ? record.confirmedHandCards : record.confirmedMarkCards
    const opposite = subZone === 'hand' ? record.confirmedMarkCards : record.confirmedHandCards
    opposite.delete(card)
    confirmed.add(card)
  }

  /**
   * 清理精确数量约束，但保留卡牌上的候选位置。
   * 弱推断仍然有展示价值，不能因为无法强收敛就删掉候选位置。
   */
  removeHiddenMarkConstraint(record: HiddenMarkRecord): void {
    if (this.room.constraintGroups.delete(record.groupID)) {
      this.room.markConstraintGroupsDirty('hiddenMark:removeConstraint')
    }
  }

  /**
   * 只有该批候选全部确认属于手牌或标记时才结清账本；未确认完的记录继续保留。
   * 此处只移除记录并输出诊断，候选收敛与占位协调由前置步骤完成。
   */
  settleHiddenMarkRecord(record: HiddenMarkRecord, reason: string): void {
    if (record.confirmedHandCards.size + record.confirmedMarkCards.size < record.cards.size) return

    if (import.meta.env.DEV && trackerLogger.enabled !== false) {
      trackerLogger.info('手牌暗置标记区候选账本结清', {
        spellID: record.spellID,
        sourceSeat: record.sourceSeat,
        targetSeat: record.targetSeat,
        reason,
        confirmedMarkCardIDs: Array.from(record.confirmedMarkCards, (card) => card.id),
        confirmedHandCardIDs: Array.from(record.confirmedHandCards, (card) => card.id),
        remainingPlaceholderCount: record.placeholderCards.size
      })
    }
    this.removeHiddenMarkConstraint(record)
    this.getHiddenMarkState().records.delete(record.id)
  }
}

/** 容器身份稳定，普通标记位置随记录目标座位变化。 */
export function createHiddenMarkTargetLocationCandidate({
  spellID,
  targetSeat
}: HiddenMarkRecord): LocationCandidate {
  const container = spellID === null ? null : createEquipmentContainerLocationCandidate(spellID)
  return container ?? { type: 'player', seatID: targetSeat, subZone: 'mark', spellID }
}
