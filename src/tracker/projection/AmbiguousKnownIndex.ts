import { getSubZoneName } from '../candidate/subZoneCandidate'
import { recordTraversal } from '../traversalStats'
import {
  getContainerLocationCandidates,
  getPlayerLocationCandidates,
  getPublicLocationCandidates,
  toPublicCandidate
} from '../candidate/locationCandidate'
import type { Card } from '../model/Card'
import type { ConstraintGroup } from '../constraint/ConstraintGroup'
import type { ProjectionRoomView } from '../room/contracts'
import type { DirtyCardCursor } from './DirtyCardLog'
import type { CardID } from '../types/primitives'
import { getPublicCandidateLabel } from '../candidate/publicCandidate'
import type { AmbiguousKnownItem } from './types'
export type { AmbiguousKnownItem } from './types'

/**
 * 判断一张牌是否属于"已知但归属模糊"的牌：明牌且存在完整位置候选。
 * 供 AmbiguousKnownIndex 入库判定与 RoomConstraints 的脏标记判定共用，避免两处谓词漂移。
 */
export function isAmbiguousKnownCard(card: Card): boolean {
  return card.isKnown === true && card.hasLocationCandidates()
}

/**
 * 已知明牌但归属仍模糊的反查索引
 */
export class AmbiguousKnownIndex {
  declare room: ProjectionRoomView
  declare items: Map<CardID, AmbiguousKnownItem>
  private indexedCardIDs = new WeakMap<Card, CardID>()
  // 已消费的 dirtyCardEvents 游标；用于判断本次是否还能增量追上。
  private cursor: DirtyCardCursor | null = null
  // 带装备容器候选的明牌描述依赖装备当前座位，装备移动时需被动重算。
  declare containerDependentCards: Set<Card>

  constructor(room: ProjectionRoomView) {
    this.room = room
    this.items = new Map()

    this.containerDependentCards = new Set()
  }

  /**
   * 全量重建已知模糊牌反查索引。
   * @param options.record 是否记录遍历采样；DEV 影子对比传 false 避免污染基线。
   */
  rebuild(groups: ConstraintGroup[] = [], options: { record?: boolean } = {}): void {
    const { record = true } = options
    if (import.meta.env.DEV && record) {
      recordTraversal('ambiguousKnownIndex:rebuild', this.room.trackedCards.length)
    }
    this.room.notifyPublicProjectionChanged()
    this.items.clear()
    this.indexedCardIDs = new WeakMap()
    this.containerDependentCards.clear()

    this.room.trackedCards.forEach((card) => {
      const item = this.buildItem(card, this.getRelatedGroups(card, groups))
      if (item) {
        this.items.set(card.id, item)
        this.indexedCardIDs.set(card, card.id)
      }
      if (this.hasContainerLocationCandidates(card)) this.containerDependentCards.add(card)
    })

    this.cursor = this.room.dirtyCardLog.cursor
  }

  /**
   * 按 Room dirtyCardEvents 游标增量维护索引；游标断档时回退全量 rebuild。
   * @returns 是否走了增量路径；false 表示检测到断档并已全量重建。
   */
  applyDirtyCardEvents(groups: ConstraintGroup[] = []): boolean {
    const changes = this.room.dirtyCardLog.consume(this.cursor)

    // 事件日志有长度上限；如果下一条应消费事件已被裁掉，只能全量重建兜底。
    if (changes.overflowed) {
      this.rebuild(groups)
      return false
    }

    const affectedCards = changes.cards

    affectedCards.forEach((card) => this.applyCardChange(card, groups))

    // 容器候选的描述座位取决于空间观测；标记协议更新座位时候选牌自身可能不脏。
    if (this.containerDependentCards.size > 0) {
      for (const card of Array.from(this.containerDependentCards)) {
        if (!affectedCards.has(card)) this.applyCardChange(card, groups)
      }
    }

    if (import.meta.env.DEV) {
      recordTraversal('ambiguousKnownIndex:applyDirty', affectedCards.size)
    }
    this.cursor = changes.cursor
    return true
  }

  /**
   * 消费卡牌脏事件后，约束组结构变化只需刷新存量模糊明牌的分组与来源描述。
   */
  refreshGroupDescriptions(groups: ConstraintGroup[] = []): void {
    if (import.meta.env.DEV) {
      recordTraversal('ambiguousKnownIndex:refreshGroups', this.items.size)
    }
    for (const item of this.items.values()) {
      const relatedGroups = this.getRelatedGroups(item.card, groups)
      item.groups = relatedGroups
      const description = this.formatCardDescription(item.card, relatedGroups)
      if (description !== item.description) this.room.notifyPublicProjectionChanged()
      item.description = description
    }
  }

  /** 移动管线可读取稳定索引和尚未消费的后缀，不提前推进其他投影消费者。 */
  getPublicCandidateCards(): Card[] {
    const changes = this.room.dirtyCardLog.consume(this.cursor)
    if (changes.overflowed) this.rebuild([...this.room.constraintGroups.values()])
    const cards = new Set(Array.from(this.items.values(), ({ card }) => card))
    changes.cards.forEach((card) => cards.add(card))
    return [...cards]
      .filter(
        (card) =>
          card.isKnown && card.locationCandidates.some((candidate) => candidate.type === 'public')
      )
      .sort((left, right) => this.room.getCardOrder(left) - this.room.getCardOrder(right))
  }

  getPublicFieldCandidateCards(): Card[] {
    const cardsByID = new Map<number, Card>()
    for (const { card } of this.items.values()) {
      if (isAmbiguousKnownCard(card) && card.id > 0) cardsByID.set(card.id, card)
    }
    for (const card of this.room.suspendedKnownCards) {
      if (card.id > 0 && card.isKnown) cardsByID.set(card.id, card)
    }
    return [...cardsByID.values()]
  }

  /** 单牌更新：先删除旧身份条目，再按当前状态判定索引成员。 */
  applyCardChange(card: Card, groups: ConstraintGroup[] = []): void {
    const previousID = this.indexedCardIDs.get(card) ?? card.id
    const indexedItem = this.items.get(previousID)
    const previous = indexedItem?.card === card ? indexedItem : undefined
    if (previous) this.items.delete(previousID)
    this.indexedCardIDs.delete(card)

    const item = this.buildItem(card, this.getRelatedGroups(card, groups))
    if (item) {
      this.items.set(card.id, item)
      this.indexedCardIDs.set(card, card.id)
    }
    if (previous || item) this.room.notifyPublicProjectionChanged()

    if (this.hasContainerLocationCandidates(card)) this.containerDependentCards.add(card)
    else this.containerDependentCards.delete(card)
  }

  get(cardID: CardID): AmbiguousKnownItem | null {
    return this.items.get(cardID) ?? null
  }

  describe(cardID: CardID): string {
    return this.get(cardID)?.description ?? ''
  }

  formatCardDescription(card: Card, groups: ConstraintGroup[]): string {
    const locations: string[] = []

    if (card.hasLocationCandidates()) {
      const playerCandidates = getPlayerLocationCandidates(card.locationCandidates)
      const containerCandidates = getContainerLocationCandidates(card.locationCandidates)
      const publicCandidates = getPublicLocationCandidates(card.locationCandidates)
      card.locationCandidates.forEach((candidate) => {
        if (candidate.type === 'popup') locations.push(`弹窗区${candidate.spaceID}`)
      })

      const projectedPlayerCandidates = [
        ...playerCandidates,
        ...containerCandidates.flatMap((candidate) =>
          this.room.resolveEquipmentContainerLocationCandidates(candidate)
        )
      ]

      // 用户侧描述展示当前承载座位；内部 container key 仍保持随装备实例绑定。
      projectedPlayerCandidates.forEach((candidate) => {
        const prefix = this.room.formatSeatPrefix(candidate.seatID)
        locations.push(`${prefix}${getSubZoneName(candidate.subZone)}`)
      })

      publicCandidates.forEach((candidate) => {
        const publicCandidate = toPublicCandidate(candidate, (zone, position, count) =>
          getPublicCandidateLabel(zone, position, count)
        )

        if (publicCandidate?.label) locations.push(publicCandidate.label)
      })
    } else if (card.location === 'player' && card.subZone !== null) {
      const zoneName = getSubZoneName(card.subZone)
      Array.from(card.seats).forEach((seatID) => {
        const prefix = this.room.formatSeatPrefix(seatID)
        locations.push(`${prefix}${zoneName}`)
      })
    }

    const sourceLabels = groups
      .map((group) => {
        if (typeof group.sourceEvent === 'string') return group.sourceEvent
        return group.sourceEvent?.label ?? group.sourceEvent?.type
      })
      .filter(Boolean)

    if (sourceLabels.length === 0) {
      return locations.join('/')
    }

    return `${locations.join('/')}（${Array.from(new Set(sourceLabels)).join('/')}）`
  }

  private getRelatedGroups(card: Card, groups: ConstraintGroup[]): ConstraintGroup[] {
    return groups.filter((group) => group.cards.has(card))
  }

  private buildItem(card: Card, relatedGroups: ConstraintGroup[]): AmbiguousKnownItem | null {
    if (!isAmbiguousKnownCard(card)) return null

    return {
      card,
      candidateSeats: Array.from(card.seats, Number).sort((a, b) => a - b),
      groups: relatedGroups,
      description: this.formatCardDescription(card, relatedGroups)
    }
  }

  private hasContainerLocationCandidates(card: Card): boolean {
    if (!card.hasLocationCandidates()) return false
    return getContainerLocationCandidates(card.locationCandidates).length > 0
  }
}

/**
 * 生成稳定可比较结构，供测试和 DEV 影子索引断言使用。
 */
export function toComparableAmbiguousIndex(
  index: Pick<AmbiguousKnownIndex, 'items'> & { readonly room?: ProjectionRoomView },
  room: ProjectionRoomView = index.room!
): unknown {
  const order = new Map<Card, number>()
  room.cards.forEach((card, cardIndex) => order.set(card, cardIndex))
  const token = (card: Card) => order.get(card) ?? -card.id

  return Array.from(index.items.entries())
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([cardID, item]) => [
      cardID,
      token(item.card),
      item.candidateSeats.map(Number),
      item.groups.map((group) => String(group.id)).sort(),
      item.description
    ])
}
