import { BaseCard } from '../model/BaseCard'
import { recordTraversal } from '../traversalStats'
import type { ProjectionRoomView } from '../room/contracts'
import type { DirtyCardCursor } from './DirtyCardLog'
import type { CardID } from '../types/primitives'
import type { Card } from '../model/Card'

export const CARD_INSTANCE_STATUS = {
  UNKNOWN: 0,
  APPEARED: 1,
  DISCARD: 2,
  REMOVED: 3
} as const

export const CARD_INSTANCE_STATUSES = [
  CARD_INSTANCE_STATUS.UNKNOWN,
  CARD_INSTANCE_STATUS.APPEARED,
  CARD_INSTANCE_STATUS.DISCARD,
  CARD_INSTANCE_STATUS.REMOVED
] as const
import type { CardInstanceStatus } from './types'
export type { CardInstanceStatus } from './types'

type CardIDSet = Set<CardID>
import type { QueryDimension } from './types'
export type { QueryDimension } from './types'

type CardQuery = {
  dimension: QueryDimension
  key: string | number
  status?: CardInstanceStatus
}

/**
 * 重构版卡牌副本实例类
 * 用于代替旧版的 CardInstance，并在 Qcard 面板中保存当前推断所得的位置状态
 */
export class CardInstance extends BaseCard {
  declare status: CardInstanceStatus

  /**
   * @param id - 卡牌 ID
   */
  constructor(id: CardID) {
    super(id)
    this.status = CARD_INSTANCE_STATUS.UNKNOWN
  }
}

/**
 * 重构版记牌器统计逻辑类
 * 负责解析 Room 中的 Card 状态，生成 Qcard 查询面板所需的分类索引和过滤集
 */
export class CardCounter {
  declare room: ProjectionRoomView
  declare nameIndex: Record<string, CardIDSet>
  declare colorIndex: CardIDSet[]
  declare numberIndex: CardIDSet[]
  declare typeIndex: CardIDSet[]
  private statusIndexCache: CardIDSet[]
  private cardsByStatusCache: Set<Card>[]
  private cardInstancesCache: CardInstance[]
  private registeredCards: Set<Card>
  private cursor: DirtyCardCursor | null = null
  revision = 0
  private readonly cardStatuses = new WeakMap<Card, { id: CardID; status: CardInstanceStatus }>()
  // room.cards 只追加实体牌；游标用于发现未显式 addCard 的新增牌并补建倒排索引。
  private roomCardCursor: number
  declare currentQuery: CardQuery | null

  /**
   * @param room - 所属 Room 引用
   */
  constructor(room: ProjectionRoomView) {
    this.room = room

    // 查询条件倒排索引集
    this.nameIndex = {}
    this.colorIndex = Array.from({ length: 7 }, () => new Set())
    this.numberIndex = Array.from({ length: 14 }, () => new Set())
    this.typeIndex = Array.from({ length: 4 }, () => new Set())
    this.statusIndexCache = this.createStatusIndex()
    this.cardsByStatusCache = this.createCardsByStatus()

    // 当前选中查询集与过滤状态
    this.currentQuery = null
    this.cardInstancesCache = [] // 以 ID 为索引的 CardInstance 实例数组
    this.registeredCards = new Set()
    this.roomCardCursor = 0

    this.initInstances()
    this.roomCardCursor = this.room.cards.length
    this.cursor = room.dirtyCardLog.cursor
  }

  // 公开读面统一在读取时刷新，避免视图或事件处理器读到卡牌移动后的旧状态桶。
  get statusIndex(): CardIDSet[] {
    this.update()
    return this.statusIndexCache
  }

  get cardsByStatus(): Set<Card>[] {
    this.update()
    return this.cardsByStatusCache
  }

  get cardInstances(): CardInstance[] {
    this.update()
    return this.cardInstancesCache
  }

  // 保留查询条件，读取时按最新索引筛选，避免弃牌进出后沿用点击时的旧集合。
  get querySet(): CardIDSet {
    const query = this.currentQuery
    if (!query) return new Set()

    this.update()
    const index = this[query.dimension] as Record<string | number, CardIDSet | undefined>
    const matchingIDs = index[query.key]
    if (!matchingIDs) return new Set()
    if (query.status === undefined) return new Set(matchingIDs)

    const statusIDs = this.statusIndexCache[query.status]
    return new Set(Array.from(matchingIDs).filter((id) => statusIDs.has(id)))
  }

  /**
   * 依据 Room 物理卡牌池生成查询副本实例并建立索引
   */
  initInstances(): void {
    // 未定位身份没有 Card 实体，但仍属于完整牌表，必须以 UNKNOWN 状态参与查询。
    this.room.unlocatedIdentities.forEach((cardID) => {
      this.registerIdentity(cardID)
    })

    this.room.trackedCards.forEach((card) => {
      this.addCard(card)
    })
  }

  /**
   * 增量注册后续从游戏外产生的明牌实体。
   */
  addCard(card: Card): void {
    if (!card) return

    this.registerCard(card)

    // 无论是否新增实体，身份登记的唯一条件都是正 ID；负 ID 占位不登记身份。
    if (card.id > 0) this.registerIdentity(card.id)

    this.syncCardStatus(card)
    this.advanceRoomCardCursor()
  }

  /** 回收范围载体，身份回到 UNKNOWN，后续物化仍复用同一份索引。 */
  removeCard(card: Card): void {
    this.removeCardStatus(card)
    this.registeredCards.delete(card)
    this.cardStatuses.delete(card)
    this.revision += 1
    if (this.room.unlocatedIdentities.has(card.id)) {
      this.registerIdentity(card.id).status = CARD_INSTANCE_STATUS.UNKNOWN
      this.statusIndexCache[CARD_INSTANCE_STATUS.UNKNOWN].add(card.id)
    }
  }

  /**
   * 触发更新：只同步新增实体与状态发生变化的牌。
   */
  update(): void {
    if (
      this.room.dirtyCardLog.isCurrent(this.cursor) &&
      this.roomCardCursor === this.room.cards.length
    )
      return
    const changes = this.room.dirtyCardLog.consume(this.cursor)
    const newRoomCards = this.collectNewRoomCards()
    const affectedCards = changes.overflowed ? new Set(this.room.trackedCards) : changes.statusCards
    newRoomCards.forEach((card) => affectedCards.add(card))

    // 身份匿名化后，旧 ID 从全部状态桶退出，回到未定位身份桶。
    for (const event of changes.events) {
      const previousCardID = event.detail.previousCardID
      if (typeof previousCardID === 'number' && this.room.unlocatedIdentities.has(previousCardID)) {
        this.restoreUnknownIdentity(previousCardID)
      }
    }
    if (changes.overflowed) {
      this.room.unlocatedIdentities.forEach((cardID) => this.restoreUnknownIdentity(cardID))
    }
    if (!changes.overflowed) {
      affectedCards.forEach((card) => {
        const previous = this.cardStatuses.get(card)
        if (previous?.id === card.id && previous.status === this.getCardStatus(card))
          affectedCards.delete(card)
      })
    }
    if (import.meta.env.DEV && affectedCards.size > 0) {
      recordTraversal('cardCounter:update', affectedCards.size)
    }
    affectedCards.forEach((card) => {
      if (!this.registeredCards.has(card) && !this.room.hasCardEntity(card)) return
      if (
        card.id > 0 &&
        this.room.cardIndex.get(card.id) !== card &&
        this.room.unlocatedIdentities.has(card.id)
      )
        return
      this.addCard(card)
    })
    this.cursor = changes.cursor
  }

  private restoreUnknownIdentity(cardID: CardID): void {
    if (this.cardInstancesCache[cardID]?.status === CARD_INSTANCE_STATUS.UNKNOWN) return
    this.revision += 1
    this.statusIndexCache.forEach((set) => set.delete(cardID))
    this.registerIdentity(cardID).status = CARD_INSTANCE_STATUS.UNKNOWN
    this.statusIndexCache[CARD_INSTANCE_STATUS.UNKNOWN].add(cardID)
  }

  private registerCard(card: Card): boolean {
    if (this.registeredCards.has(card)) return false
    this.registeredCards.add(card)
    return true
  }

  /**
   * 为真实身份建立静态牌面索引；身份尚未定位时状态保持 UNKNOWN。
   */
  private registerIdentity(cardID: CardID): CardInstance {
    const existing = this.cardInstancesCache[cardID]
    if (existing) return existing

    this.revision += 1
    const instance = new CardInstance(cardID)
    this.cardInstancesCache[cardID] = instance

    if (!(instance.name in this.nameIndex)) {
      this.nameIndex[instance.name] = new Set()
    }
    this.nameIndex[instance.name].add(cardID)
    this.colorIndex[instance.color].add(cardID)
    this.numberIndex[instance.number].add(cardID)
    this.typeIndex[instance.type].add(cardID)

    if (instance.color === 3 && instance.number >= 2 && instance.number <= 9) {
      this.numberIndex[0].add(cardID)
    }

    if (instance.spellId === 1) {
      this.colorIndex[Math.ceil(instance.color / 2) + 4].add(cardID)
    }

    this.statusIndexCache[CARD_INSTANCE_STATUS.UNKNOWN].add(cardID)
    return instance
  }

  private collectNewRoomCards(): Card[] {
    if (this.roomCardCursor > this.room.cards.length) {
      // 房间重置或测试直接替换数组时回到保守路径；已注册牌会被过滤掉。
      this.roomCardCursor = 0
    }

    const appendedCards = this.room.cards.slice(this.roomCardCursor)
    if (appendedCards.length > 0) {
      if (import.meta.env.DEV) {
        recordTraversal('cardCounter:collectNewRoomCards', appendedCards.length)
      }
    }
    const newCards = appendedCards.filter((card) => !this.registeredCards.has(card))
    this.roomCardCursor = this.room.cards.length
    return newCards
  }

  /**
   * createExternalCards 等入口会先把实体追加到 room.cards，再显式调用 addCard() 注册。
   * 连续推进已经注册的尾部可避免下一次 update() 再扫描同一批实体；若出现乱序注册，
   * 游标停在第一个未注册实体，仍由 collectNewRoomCards() 的保守路径补齐。
   */
  private advanceRoomCardCursor(): void {
    if (this.roomCardCursor > this.room.cards.length) this.roomCardCursor = 0

    while (
      this.roomCardCursor < this.room.cards.length &&
      this.registeredCards.has(this.room.cards[this.roomCardCursor])
    ) {
      this.roomCardCursor += 1
    }
  }

  private createStatusIndex(): CardIDSet[] {
    return Array.from(CARD_INSTANCE_STATUSES, () => new Set<CardID>())
  }

  private createCardsByStatus(): Set<Card>[] {
    return Array.from(CARD_INSTANCE_STATUSES, () => new Set<Card>())
  }

  private getCardStatus(card: Card): CardInstanceStatus {
    if (
      card.location === 'pile' ||
      (card.location === 'player' && card.subZone === 'hand' && card.isKnown !== true)
    ) {
      return CARD_INSTANCE_STATUS.UNKNOWN
    }

    if (
      card.location === 'player' ||
      card.location === 'process' ||
      card.location === 'exchange' ||
      card.location === 'popup' ||
      card.location === 'suspended'
    ) {
      return CARD_INSTANCE_STATUS.APPEARED
    }

    if (card.location === 'discard') {
      return CARD_INSTANCE_STATUS.DISCARD
    }

    return CARD_INSTANCE_STATUS.REMOVED
  }

  syncCardStatus(card: Card): void {
    const previous = this.cardStatuses.get(card)
    const status = this.getCardStatus(card)
    if (previous?.id === card.id && previous.status === status) return
    this.revision += 1
    this.removeCardStatus(card)
    this.addCardStatus(card)
    this.cardStatuses.set(card, { id: card.id, status })
  }

  private addCardStatus(card: Card): void {
    const status = this.getCardStatus(card)
    const instance = card.id > 0 ? (this.cardInstancesCache[card.id] ?? null) : null

    this.cardsByStatusCache[status].add(card)

    if (!instance) return

    instance.status = status
    if (card.id > 0) {
      this.statusIndexCache[status].add(card.id)
    }
  }

  private removeCardStatus(card: Card): void {
    this.cardsByStatusCache.forEach((set) => set.delete(card))
    if (card.id > 0) {
      this.statusIndexCache.forEach((set) => set.delete(card.id))
    }
  }

  /**
   * 设置查询维度及可选的状态筛选
   * @param dimension 查询索引维度
   * @param status 可选的卡牌状态筛选
   */
  query(dimension: QueryDimension, key: string | number, status?: CardInstanceStatus): void {
    this.currentQuery = { dimension, key, status }
  }
}
