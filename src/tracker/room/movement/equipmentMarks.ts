import { getMoveSubZone, getMoveMarkSpellID, getMoveSeat } from '@/tracker/helper/moveEndpoint'
import { getEquipmentMarkContainerByMarkSpellID } from '@/tracker/candidate/equipmentMarkContainer'
import {
  normalizeLocationCandidate,
  type LocationCandidateInput
} from '@/tracker/candidate/locationCandidate'
import type { Card } from '@/tracker/model/Card'
import type { CardID, SeatID, SpellID } from '@/tracker/types/primitives'
import type { SubZoneCandidate } from '@/tracker/types/endpoints'
import type { RoomMoveContext } from './types'

export interface EquipmentMarkSeatChange {
  markSpellID: SpellID
  targetSeat: SeatID
  /** 只有同一标记空间跨座位移动时才有值；普通暗置只提供目标座位观测。 */
  transferFromSeat: SeatID | null
}
import type { ObservedEquipmentMarkSnapshot } from './types'
export type { ObservedEquipmentMarkSnapshot } from './types'

/** 装备容器规则只读输入，不访问 HiddenMarkState，也不维护实体、账本或约束。 */
export function resolveEquipmentContainerLocationCandidates(
  candidate: LocationCandidateInput,
  cardIndex: ReadonlyMap<CardID, Card>,
  observedMarkSeat: SeatID | null | undefined
): SubZoneCandidate[] {
  const normalized = normalizeLocationCandidate(candidate)
  if (normalized?.type !== 'container' || normalized.containerType !== 'equipment') return []

  const equipment = cardIndex.get(normalized.cardID)
  // 装备本体离开装备区后标记空间不再存在，不能继续投影到旧观测座位。
  if (equipment?.location !== 'player' || equipment.subZone !== 'equip') return []

  const container =
    normalized.spellID === null ? null : getEquipmentMarkContainerByMarkSpellID(normalized.spellID)
  const markSeat = container?.equipmentCardID === normalized.cardID ? observedMarkSeat : null
  // 已观察到 mark700 后只按标记协议更新座位；尚无观测时才回退到装备位置。
  const seats =
    markSeat !== null && markSeat !== undefined ? [markSeat] : Array.from(equipment.seats)

  return seats.map((seatID) => ({
    type: 'player',
    seatID,
    subZone: 'mark',
    spellID: normalized.spellID
  }))
}

/** 识别目标装备标记空间及真正的跨座迁移；数量与状态写入时机由调用阶段负责。 */
export function getEquipmentMarkSeatChange(
  context: RoomMoveContext,
  markSpellID: SpellID | null | undefined = getMoveMarkSpellID(context.to)
): EquipmentMarkSeatChange | null {
  if (
    markSpellID == null ||
    context.to.type !== 'player' ||
    context.to.subZone !== 'mark' ||
    getMoveMarkSpellID(context.to) !== markSpellID
  ) {
    return null
  }

  const container = getEquipmentMarkContainerByMarkSpellID(markSpellID)
  if (!container) return null

  const targetSeat = context.to.seatID
  const sourceSpellID = getMoveMarkSpellID(context.from)
  const transferFromSeat =
    getMoveSubZone(context.from) === 'mark' &&
    sourceSpellID === getMoveMarkSpellID(context.to) &&
    getMoveSeat(context.from) !== null &&
    getMoveSeat(context.from) !== targetSeat
      ? getMoveSeat(context.from)
      : null

  return { markSpellID: container.markSpellID, targetSeat, transferFromSeat }
}

/** 保持现有木牛账本键；承载座位变化不改变身份，不同来源手牌仍分别记账。 */
export function getEquipmentMarkRecordKey(
  sourceSeat: SeatID,
  spellID: SpellID | null
): string | null {
  if (spellID === null) return null
  const container = getEquipmentMarkContainerByMarkSpellID(spellID)
  return container ? `${sourceSeat}:muniu:${container.equipmentCardID}` : null
}

/**
 * 识别单一目标座位、无暗牌且已知 ID 数量完整的装备标记区快照，不把空 CardIDs 的暗迁座通知解释为清空容器。
 * 返回标记 ID 和观测承载座位；普通标记或不完整快照返回 null，不修改状态。
 */
export function getObservedEquipmentMarkSnapshot(
  context: RoomMoveContext
): ObservedEquipmentMarkSnapshot | null {
  if (
    context.to.type !== 'player' ||
    context.from.type !== 'player' ||
    context.from.subZone !== 'mark' ||
    context.to.subZone !== 'mark' ||
    context.unknownCount !== 0 ||
    context.knownIDs.length !== context.cardCount
  ) {
    return null
  }

  const markSpellID = getMoveMarkSpellID(context.from)
  if (markSpellID == null) return null
  const container = getEquipmentMarkContainerByMarkSpellID(markSpellID)
  if (!container) return null

  const observedSeat = context.to.seatID

  return { markSpellID: container.markSpellID, observedSeat }
}

import type { RoomContext } from '../contracts'
import type { HiddenMarkRecord, HiddenMarkState } from './types'
import { HIDDEN_MARK_STATE_KEY } from './types'
import { trackerLogger } from '@/utils/logger'

/** 装备空间观测与迁座；回调只刷新账本投影，不创建第二份状态。 */
export class EquipmentMarks {
  constructor(
    private readonly room: RoomContext,
    private readonly readState: () => HiddenMarkState,
    private readonly refreshProjection: (record: HiddenMarkRecord) => void
  ) {}

  resolveEquipmentContainerLocationCandidates(
    candidate: LocationCandidateInput
  ): SubZoneCandidate[] {
    return resolveEquipmentContainerLocationCandidates(
      candidate,
      this.room.cardIndex,
      this.room.readSkillState<HiddenMarkState>(HIDDEN_MARK_STATE_KEY)?.muniuMarkSeat
    )
  }

  /** 以实际 mark700 协议更新空间座位；跨座位时接管内部牌迁移。 */
  handleMuniuMarkMove(context: RoomMoveContext): boolean {
    if (context.cardCount <= 0) return false
    const seatChange = getEquipmentMarkSeatChange(context)
    if (!seatChange) return false

    const { markSpellID, targetSeat, transferFromSeat } = seatChange
    const state = this.readState()
    if (state.muniuMarkSeat !== targetSeat) {
      state.muniuMarkSeat = targetSeat
      this.room.markConstraintGroupsDirty('muniu:markSeat')
    }

    if (transferFromSeat === null) return false

    this.moveMuniuMarkSpace(markSpellID, transferFromSeat, targetSeat)
    // 同一容器换座不会改变牌面可见性或身份；不能再按普通暗牌移动搬一次。
    context.skipUnknownMovement = true
    return true
  }

  /**
   * 收到 mark700 跨座位协议后，迁移该空间的实体与候选账本。
   */
  moveMuniuMarkSpace(spellID: SpellID, fromSeat: SeatID, targetSeat: SeatID): void {
    const records = Array.from(this.readState().records.values()).filter(
      (record) => record.spellID === spellID && record.targetSeat === fromSeat
    )
    records.forEach((record) => this.retargetMuniuRecord(record, targetSeat))

    const movedMarkCardIDs: CardID[] = []
    this.room.refreshPlayerSnapshot().forEach((card) => {
      if (
        card.subZone !== 'mark' ||
        card.spellID !== spellID ||
        !card.seats.has(fromSeat) ||
        card.hasLocationCandidates()
      ) {
        return
      }

      // 迁移空间不改变牌面可见性；已知牌与匿名占位都保留原实体。
      card.setSeats([targetSeat], 'moveMuniuMarkSpace')
      movedMarkCardIDs.push(card.id)
    })

    if (records.length > 0 || movedMarkCardIDs.length > 0) {
      if (import.meta.env.DEV && trackerLogger.enabled !== false) {
        trackerLogger.info('木牛流马内部牌按标记空间协议迁移', {
          spellID,
          fromSeat,
          targetSeat,
          movedMarkCardIDs,
          retargetedRecordIDs: records.map((record) => record.id)
        })
      }
    }
  }

  /**
   * 更新木牛流马账本的承载座位，保留稳定的账本与约束组 ID。
   */
  retargetMuniuRecord(record: HiddenMarkRecord, targetSeat: SeatID): boolean {
    if (record.spellID === null) return false
    if (!getEquipmentMarkContainerByMarkSpellID(record.spellID)) return false
    if (targetSeat === record.targetSeat) return false

    const previousTargetSeat = record.targetSeat
    // 只有木牛流马会迁座；账本和约束组身份固定，只更新承载座位与投影。
    record.targetSeat = targetSeat
    record.placeholderCards.forEach((card) => {
      if (
        card.location === 'player' &&
        card.subZone === 'mark' &&
        card.spellID === record.spellID
      ) {
        card.bindCandidates([targetSeat], 'mark', record.spellID, { known: false })
      }
    })
    // 完整容器位置 key 不变，但约束的 candidateSeats 仍需要同步。
    this.refreshProjection(record)
    if (import.meta.env.DEV && trackerLogger.enabled !== false) {
      trackerLogger.info('木牛流马暗标记账本更新承载座位', {
        recordID: record.id,
        sourceSeat: record.sourceSeat,
        previousTargetSeat,
        targetSeat,
        candidateCardIDs: Array.from(record.cards, (card) => card.id)
      })
    }

    return true
  }
}
