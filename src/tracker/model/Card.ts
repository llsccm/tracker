import { BaseCard } from './BaseCard'
import {
  createLocationCandidateKey,
  fromPublicCandidate,
  fromSubZoneCandidate,
  getPlayerLocationCandidates,
  getPublicLocationCandidates,
  normalizeLocationCandidate,
  projectSeatsFromLocationCandidates,
  toPublicCandidate
} from '@/tracker/candidate/locationCandidate'
import type { LocationCandidateInput } from '@/tracker/candidate/locationCandidate'
import type { CardHost } from '../room/cardHost'
import type { CardID, PublicZoneName, SeatID, SpellID, SubZone } from '@/tracker/types/primitives'
import type {
  LocationCandidate,
  PlayerLocationCandidate,
  PublicCandidate
} from '@/tracker/types/endpoints'
import { getPublicCandidateLabel } from '@/tracker/candidate/publicCandidate'
import { toSeatSet, type SeatInput } from '@/tracker/helper/seatIDs'

import type { CardLocation } from '../types/primitives'

interface LocationState {
  location: CardLocation
  popupSpaceID?: number | null
  subZone?: SubZone | null
  spellID?: SpellID | null
  suspended?: boolean
  clearPublicZones?: boolean
  timestamp?: 'current' | 'reset'
}

interface SeatChangeSnapshot {
  previousOwner?: SeatID | null
  previousResolvedSeat?: SeatID | null
  previousSeatSize?: number
  previousSeats?: ReadonlySet<SeatID>
  nextResolvedSeat?: SeatID | null
  nextSeats?: ReadonlySet<SeatID>
  seatsChanged?: boolean
}

/** moveToPublicZone / reset 把牌带离玩家区前的状态快照，用于判断是否需要补发 player 快照脏牌。 */
interface PublicMigrationSnapshot {
  location: CardLocation
  subZone: SubZone | null
  spellID: SpellID | null
  candidateCount: number
  suspended: boolean
}

interface PossibleLocationSnapshot {
  location: CardLocation
  owner: SeatID | null
  subZone: SubZone | null
  spellID: SpellID | null
  popupSpaceID: number | null
  candidates: readonly LocationCandidate[]
}

interface BindOptions {
  known?: boolean
}

/**
 * 卡牌实体类
 * 放弃双向链表，采用状态标记与座位候选集绑定机制
 */
export class Card extends BaseCard {
  declare entityID: number
  declare room: CardHost<Card>
  declare location: CardLocation
  declare subZone: SubZone | null
  declare isKnown: boolean
  declare spellID: SpellID | null
  popupSpaceID: number | null = null
  declare turn: number
  declare round: number
  declare phase: number
  declare owner: SeatID | null
  /** 唯一候选存储；写入时冻结，读面可安全共享，不另存兼容投影。 */
  private _locationCandidates: readonly Readonly<LocationCandidate>[] = Object.freeze([])
  private _locationCandidateKeys: ReadonlySet<string> = new Set()
  private seatsCache: ReadonlySet<SeatID> | null = null
  private seatsCacheOwner: SeatID | null = null
  private seatsCacheLocation: CardLocation | null = null
  private possibleLocationSnapshot: PossibleLocationSnapshot | null = null
  declare suspended: boolean

  /**
   * @param id - 卡牌 ID
   * @param room - 所属 Room 引用
   */
  constructor(id: CardID, room: CardHost<Card>) {
    super(id) // 内部由 BaseCard 自动通过 CardConfig 单例拉取 cardInfo
    this.room = room
    this.entityID = id > 0 ? id : room.allocateAnonymousEntityID()
    if (this.isAnonymous) this.id = this.entityID

    // 1. 位置绑定与标记
    this.location = 'pile' // 'pile' | 'discard' | 'exile' | 'player' | 'suspended'
    this.subZone = null // 当 location === 'player' 时：'hand' | 'equip' | 'judge' | 'mark'
    this.isKnown = false // 至少有一名玩家知道这张牌的物理 ID（明牌标记）
    this.spellID = null // 用于标记区域时，存储卡牌是由哪个具体技能（如“佐练”、“七星”）产生的

    // 最近一次卡牌流转时间戳信息，用于在弃牌堆中过滤本回合弃牌等武将特判
    this.turn = 0
    this.round = 0
    this.phase = 0

    // 2. 候选席位投影与拥有权
    this.owner = null // 当前拥有该牌的座位号，由 syncOwnerFromSeats 根据候选位置推导缓存
    // 完整位置候选：例如 A 手牌 / B 手牌 / A 标记。
    // owner 已确定不代表子区域已确定；落定后由 location/owner/subZone/spellID 保存位置。
    this.suspended = false // 候选席位过度发散时暂停追踪

    // 3. 嵌套组合指纹 (同生共死关系)
  }

  get hasRealIdentity(): boolean {
    return this.id > 0
  }

  get isAnonymous(): boolean {
    return !this.hasRealIdentity
  }

  /**
   * 把匿名槽原地升级为真实身份；位置、候选与区域引用保持不变。
   * Room 负责在调用后同步身份集合、cardIndex 与计数器。
   */
  materializeIdentity(cardID: CardID): void {
    if (this.hasRealIdentity || cardID <= 0) return

    this.setCardInfo(cardID)
    this.entityID = cardID
  }

  get resolvedSeat(): SeatID | null {
    if (this.location !== 'player') return null
    const seats = this.seats
    return seats.size === 1 ? (seats.values().next().value ?? null) : null
  }

  get locationCandidates(): readonly Readonly<LocationCandidate>[] {
    return this._locationCandidates
  }

  /** 仅接收内部已规范化候选；状态迁移与脏事件仍由各领域写入口负责。 */
  private storeLocationCandidates(candidates: readonly LocationCandidate[]): void {
    this.seatsCache = null
    this._locationCandidates = Object.freeze(
      candidates.map((candidate) => Object.freeze(candidate))
    )
    this._locationCandidateKeys = new Set(
      this._locationCandidates.map((candidate) => createLocationCandidateKey(candidate))
    )
  }

  get seats(): ReadonlySet<SeatID> {
    if (
      this.seatsCache &&
      this.seatsCacheOwner === this.owner &&
      this.seatsCacheLocation === this.location
    )
      return this.seatsCache
    const candidateSeats = projectSeatsFromLocationCandidates(this.locationCandidates)
    this.seatsCache =
      candidateSeats.size > 0
        ? candidateSeats
        : new Set(this.location === 'player' && this.owner !== null ? [this.owner] : [])
    this.seatsCacheOwner = this.owner
    this.seatsCacheLocation = this.location
    return this.seatsCache
  }

  get publicCandidates(): PublicCandidate[] {
    // 迁移期兼容读面：公共区候选只描述不确定的牌堆顶/底等位置。
    return getPublicLocationCandidates(this.locationCandidates)
      .map((candidate) =>
        toPublicCandidate(
          candidate,
          (zone, position, count) => getPublicCandidateLabel(zone, position, count) ?? null
        )
      )
      .filter((candidate): candidate is PublicCandidate => Boolean(candidate))
  }

  /**
   * 同步当前游戏回合/轮时间戳信息
   */
  syncTimestamp(): void {
    const timestamp = this.room.getCurrentTimestamp()
    this.turn = timestamp.turn ?? 0
    this.round = timestamp.round ?? 0
    this.phase = timestamp.phase ?? 0
  }

  /**
   * 确认这张物理牌已经明牌
   */
  confirmKnown(): void {
    if (!this.isKnown) {
      this.isKnown = true
      // 明牌确认会改变投影（暗牌不投影、明牌进入对应展示桶），需通知增量索引重投影。
      this.room.notifyCardChanged(this, { type: 'card-known-confirmed' })
    }
    this.syncTimestamp()
  }

  /**
   * 根据当前 seats 投影同步 owner / resolvedSeat，并在变化时发出脏事件。
   *
   * 注意：
   * - seats.size === 1 只表示 owner 已确定，不等于手牌/标记等子区域已确定。
   * - previousSeats 必须在候选收缩前捕获；被剔除的座位只会出现在事件快照里。
   * - 调用方可传入 SeatChangeSnapshot，避免 setSeats 过程中读到半更新状态。
   */
  syncOwnerFromSeats(reason = 'syncOwnerFromSeats', change: SeatChangeSnapshot = {}): boolean {
    const previousOwner = change.previousOwner ?? this.owner
    const previousResolvedSeat =
      change.previousResolvedSeat !== undefined ? change.previousResolvedSeat : previousOwner
    const currentSeats = change.nextSeats ?? this.seats
    // 无显式快照时席位集合未发生变化，变更前集合即当前集合。
    const previousSeats = change.previousSeats ?? currentSeats
    const previousSeatSize = change.previousSeatSize ?? previousSeats.size
    const seatsChanged = change.seatsChanged === true
    const nextResolvedSeat =
      change.nextResolvedSeat !== undefined
        ? change.nextResolvedSeat
        : this.location === 'player' && currentSeats.size === 1
          ? (currentSeats.values().next().value ?? null)
          : null
    const nextOwner = nextResolvedSeat
    const ownerChanged = previousOwner !== nextOwner
    const resolvedSeatChanged = previousResolvedSeat !== nextResolvedSeat

    this.owner = nextOwner

    if (seatsChanged || ownerChanged || resolvedSeatChanged) {
      this.room.notifyCardChanged(this, {
        type: 'card-seats-changed',
        reason,
        previousResolvedSeat,
        nextResolvedSeat,
        previousSeatSize,
        nextSeatSize: currentSeats.size,
        previousSeats: Array.from(previousSeats),
        previousOwner,
        nextOwner
      })

      return true
    }

    return false
  }

  /**
   * 按座位筛选完整位置候选；无玩家候选时从已落定子区建立候选。
   *
   * 语义边界：
   * - 主要用途是“过滤/收敛”，不是“新增完整位置候选”。
   * - 已有玩家位置候选时：只按 seats 过滤对应玩家位置候选。
   * - 尚无完整位置候选且 seats > 1 时：按当前 subZone 兼容生成玩家位置候选。
   * - 若要扩展候选座位，应优先用 addSeat / setLocationCandidates，避免依赖本方法静默新增。
   * - seats 只是位置候选的座位级投影；owner 确定不代表具体子区域已落定。
   */
  setSeats(nextSeats: SeatInput, reason = 'setSeats'): boolean {
    const normalizedSeats = toSeatSet(nextSeats)
    // 候选收缩前捕获席位，剔除的座位必须进入脏事件。
    const previousSeats = this.seats
    const seatsChanged =
      previousSeats.size !== normalizedSeats.size ||
      Array.from(normalizedSeats).some((seat) => !previousSeats.has(seat))
    const playerCandidates = getPlayerLocationCandidates(this.locationCandidates)

    if (playerCandidates.length > 0) {
      // 座位收敛只筛除对应玩家分支，保留同座位的不同子区及所有非玩家候选。
      const filteredCandidates = this.locationCandidates.filter(
        (candidate) => candidate.type !== 'player' || normalizedSeats.has(candidate.seatID)
      )
      return this.setLocationCandidates(filteredCandidates, reason)
    }

    if (this.location === 'player' && normalizedSeats.size > 1) {
      const subZone = this.subZone ?? 'hand'
      const spellID = subZone === 'mark' ? this.spellID : null
      const nextLocationCandidates = Array.from(normalizedSeats)
        .map((seatID) => fromSubZoneCandidate({ seatID, subZone, spellID }))
        .filter((candidate): candidate is PlayerLocationCandidate => Boolean(candidate))
      // 此分支尚无玩家候选；已有候选的重复投影由上面的筛选分支保持幂等。
      return this.setLocationCandidates(
        [...this.locationCandidates, ...nextLocationCandidates],
        reason
      )
    }

    return this.syncOwnerFromSeats(reason, {
      previousSeats,
      nextResolvedSeat:
        this.location === 'player' && normalizedSeats.size === 1
          ? (normalizedSeats.values().next().value ?? null)
          : null,
      nextSeats: normalizedSeats,
      seatsChanged
    })
  }

  /**
   * 扩展候选座位。
   *
   * - 尚无完整位置候选时：走 setSeats 的兼容扩座位路径。
   * - 已有完整位置候选时：真正追加目标座位的玩家位置候选，而不是只过滤旧候选。
   *   默认优先复制已有 hand 候选模板；没有 hand 时复制现有玩家子区模板。
   */
  addSeat(seat: SeatInput, reason = 'addSeat'): boolean {
    const normalizedSeats = toSeatSet(seat)
    if (normalizedSeats.size === 0) return false

    if (this.hasLocationCandidates()) {
      const templates = this.getSeatExpansionTemplates(
        getPlayerLocationCandidates(this.locationCandidates)
      )
      const nextCandidates = this.locationCandidates.slice()
      let changed = false

      normalizedSeats.forEach((seatID) => {
        templates.forEach((template) => {
          const candidate: PlayerLocationCandidate = {
            type: 'player',
            seatID,
            subZone: template.subZone,
            spellID: template.spellID
          }
          const key = createLocationCandidateKey(candidate)
          if (!key || this.hasLocationCandidate(key)) return

          nextCandidates.push(candidate)
          changed = true
        })
      })

      if (!changed) return false
      return this.setLocationCandidates(nextCandidates, reason)
    }

    const nextSeats = new Set(this.seats)
    normalizedSeats.forEach((seatID) => nextSeats.add(seatID))
    return this.setSeats(nextSeats, reason)
  }

  /**
   * 推导 addSeat 需要追加的位置模板。
   * 有 hand 候选时只扩 hand，避免把标记区等局部候选误复制到新座位。
   */
  private getSeatExpansionTemplates(
    playerCandidates: PlayerLocationCandidate[]
  ): { subZone: SubZone; spellID: SpellID | null }[] {
    if (playerCandidates.length === 0) {
      const subZone = this.subZone ?? 'hand'
      return [
        {
          subZone,
          spellID: subZone === 'mark' ? this.spellID : null
        }
      ]
    }

    const handCandidates = playerCandidates.filter((candidate) => candidate.subZone === 'hand')
    const sourceCandidates = handCandidates.length > 0 ? handCandidates : playerCandidates
    const templates = new Map<string, { subZone: SubZone; spellID: SpellID | null }>()

    sourceCandidates.forEach((candidate) => {
      const spellID = candidate.subZone === 'mark' ? candidate.spellID : null
      const key = `${candidate.subZone}:${spellID ?? ''}`
      if (!templates.has(key)) {
        templates.set(key, { subZone: candidate.subZone, spellID })
      }
    })

    return Array.from(templates.values())
  }

  clearSeats(reason = 'clearSeats'): boolean {
    return this.setSeats([], reason)
  }

  hasLocationCandidates(): boolean {
    return this.locationCandidates.length > 0
  }

  hasLocationCandidate(candidate: LocationCandidateInput | string): boolean {
    const key = typeof candidate === 'string' ? candidate : createLocationCandidateKey(candidate)
    if (!key) return false

    return this._locationCandidateKeys.has(key)
  }

  areLocationCandidatesCoveredBy(keys: ReadonlyMap<string, unknown>): boolean {
    for (const key of this._locationCandidateKeys) {
      if (!keys.has(key)) return false
    }
    return true
  }

  /** 只写位置事实；候选提交、owner 同步与变更通知由调用方按事务顺序完成。 */
  private assignLocationState({
    location,
    popupSpaceID = null,
    subZone = null,
    spellID = null,
    suspended = false,
    clearPublicZones = false,
    timestamp = 'current'
  }: LocationState): void {
    const statusChanged =
      this.location !== location || this.subZone !== subZone || this.suspended !== suspended
    if (clearPublicZones) this.room.clearCardsFromPublicZones([this])
    this.location = location
    this.popupSpaceID = popupSpaceID
    this.subZone = subZone
    this.spellID = spellID
    this.suspended = suspended
    if (timestamp === 'reset') {
      this.turn = 0
      this.round = 0
      this.phase = 0
    } else {
      this.syncTimestamp()
    }
    if (statusChanged) this.room.notifyCardStatusChanged(this)
  }

  /**
   * 根据候选协调位置事实、owner 和公共区关系；兼容投影由 getter 即时生成。
   */
  private reconcileLocationStateFromCandidates(
    reason: string,
    previousSeats: ReadonlySet<SeatID>
  ): boolean {
    const playerCandidates = getPlayerLocationCandidates(this.locationCandidates)
    const hasPublicCandidate = this.locationCandidates.some(
      (candidate) => candidate.type === 'public'
    )
    const hasContainerCandidate = this.locationCandidates.some(
      (candidate) => candidate.type === 'container'
    )
    const popupCandidate = this.locationCandidates.find((candidate) => candidate.type === 'popup')
    const hasExchangeBatchCandidate = this.locationCandidates.some(
      (candidate) =>
        candidate.type === 'outside' && candidate.zone === 'exchange' && Boolean(candidate.batchID)
    )
    const previousLocation = this.location
    let changed = false

    // 玩家候选不占公共区实体槽；仅容器候选仍沿用公共候选决定是否保留引用。
    if (playerCandidates.length > 0 || hasContainerCandidate) {
      this.assignLocationState({
        location: 'player',
        subZone: this.subZone,
        spellID: this.spellID,
        suspended: this.suspended,
        clearPublicZones: playerCandidates.length > 0 || !hasPublicCandidate
      })
      changed = previousLocation !== this.location
    } else if (popupCandidate) {
      this.assignLocationState({
        location: 'popup',
        popupSpaceID: popupCandidate.spaceID,
        suspended: this.suspended,
        clearPublicZones: !hasPublicCandidate
      })
      changed = previousLocation !== this.location
    } else if (hasExchangeBatchCandidate) {
      // 批次令牌只记逻辑 exchange 位置，不加入公共 Zone；与 HandExchange 的读面契约一致。
      this.assignLocationState({
        location: 'exchange',
        suspended: this.suspended,
        clearPublicZones: !hasPublicCandidate
      })
      changed = previousLocation !== this.location
    }

    // 这里只投影已经提交的候选，不调用 setSeats/clearSeats 反向改写候选。
    const nextSeats = projectSeatsFromLocationCandidates(this.locationCandidates)
    changed =
      this.syncOwnerFromSeats(reason, {
        previousSeats,
        nextSeats,
        nextResolvedSeat:
          this.location === 'player' && nextSeats.size === 1
            ? (nextSeats.values().next().value ?? null)
            : null,
        seatsChanged:
          previousSeats.size !== nextSeats.size ||
          Array.from(previousSeats).some((seat) => !nextSeats.has(seat))
      }) || changed

    return changed
  }

  /**
   * 从当前旧状态构造完整位置候选，供迁移期增量更新使用。
   */
  /** 只读展开当前可能位置：未决候选优先，否则返回确定位置；不写回候选或投影。 */
  getPossibleLocations(): readonly LocationCandidate[] {
    if (this.suspended || this.location === 'suspended') return []
    if (this.locationCandidates.length > 0) return this.locationCandidates
    const snapshot = this.possibleLocationSnapshot
    if (
      snapshot?.location === this.location &&
      snapshot.owner === this.owner &&
      snapshot.subZone === this.subZone &&
      snapshot.spellID === this.spellID &&
      snapshot.popupSpaceID === this.popupSpaceID
    ) {
      return snapshot.candidates
    }
    const candidate =
      this.location === 'player' || this.location === 'popup'
        ? this.getResolvedLocationCandidates()[0]
        : normalizeLocationCandidate({ type: 'public', zone: this.location })
    const candidates = Object.freeze(candidate ? [Object.freeze(candidate)] : [])
    this.possibleLocationSnapshot = {
      location: this.location,
      owner: this.owner,
      subZone: this.subZone,
      spellID: this.spellID,
      popupSpaceID: this.popupSpaceID,
      candidates
    }
    return candidates
  }

  private getResolvedLocationCandidates(): LocationCandidate[] {
    if (this.location === 'popup' && this.popupSpaceID !== null) {
      return [{ type: 'popup', spaceID: this.popupSpaceID }]
    }
    if (this.location !== 'player' || this.owner === null) return []
    const candidate = fromSubZoneCandidate({
      seatID: this.owner,
      subZone: this.subZone ?? 'hand',
      spellID: this.subZone === 'mark' ? this.spellID : null
    })
    return candidate ? [candidate] : []
  }

  /**
   * 设置完整位置候选集合。
   */
  setLocationCandidates(
    candidates: readonly LocationCandidateInput[] = [],
    reason = 'setLocationCandidates'
  ): boolean {
    return this.room.dirtyCardLog.batch(() => this.updateLocationCandidates(candidates, reason))
  }

  private updateLocationCandidates(
    candidates: readonly LocationCandidateInput[],
    reason: string
  ): boolean {
    const uniqueCandidates = new Map<string, LocationCandidate>()
    candidates.forEach((candidate) => {
      const normalized = normalizeLocationCandidate(candidate)
      if (!normalized) return
      Object.freeze(normalized)
      uniqueCandidates.set(createLocationCandidateKey(normalized), normalized)
    })

    // 单一玩家位置在写入事务内落定；投影同步不负责再次改写候选。
    if (uniqueCandidates.size === 1) {
      const result = uniqueCandidates.values().next()
      if (result.done === false) {
        const candidate = result.value
        if (candidate.type === 'player' || candidate.type === 'popup') {
          return this.resolveLocationCandidate(candidate, reason)
        }
      }
    }

    if (
      uniqueCandidates.size === this._locationCandidateKeys.size &&
      Array.from(uniqueCandidates.keys()).every((key) => this._locationCandidateKeys.has(key))
    ) {
      return false
    }

    // 替换候选集前捕获席位集合：收缩后剩余多个候选时不会走 resolveLocationCandidate，
    // 后续 setSeats 入口看到的已是收缩后的投影，被移除的座位只在这里可见。
    const previousSeats = this.seats
    this.storeLocationCandidates(Array.from(uniqueCandidates.values()))
    this.reconcileLocationStateFromCandidates(reason, previousSeats)

    this.room.notifyCardChanged(this, {
      type: 'card-location-candidates-changed',
      reason,
      candidates: this.locationCandidates,
      previousSeats: Array.from(previousSeats)
    })

    return true
  }

  removeLocationCandidate(
    candidate: LocationCandidateInput | string,
    reason = 'removeLocationCandidate'
  ): boolean {
    const key = typeof candidate === 'string' ? candidate : createLocationCandidateKey(candidate)
    if (!key || !this.hasLocationCandidate(key)) return false

    const nextCandidates = this.locationCandidates.filter(
      (item) => createLocationCandidateKey(item) !== key
    )

    const [remainingCandidate] = nextCandidates
    if (nextCandidates.length === 1 && remainingCandidate.type === 'player') {
      return this.resolveLocationCandidate(remainingCandidate, `${reason}:singleRemaining`)
    }

    return this.setLocationCandidates(nextCandidates, reason)
  }

  /**
   * 将完整位置候选直接落定为当前卡牌位置。
   */
  resolveLocationCandidate(
    candidate: LocationCandidateInput,
    reason = 'resolveLocationCandidate'
  ): boolean {
    const normalized = normalizeLocationCandidate(candidate)
    if (!normalized) return false

    if (normalized.type === 'public') {
      this.moveToPublicZone(normalized.zone)
      return true
    }

    if (normalized.type !== 'player' && normalized.type !== 'popup') return false

    const previousSubZone = this.subZone
    const previousSpellID = this.spellID
    const previousLocation = this.location
    const hadCandidates = this.hasLocationCandidates()
    const previousPopupSpaceID = this.popupSpaceID
    // 清空候选前捕获席位集合：落定到他座时被收缩掉的座位不会出现在后续 setSeats 事件里。
    const previousSeats = this.seats

    // 明确绑定到玩家区前先清公共区引用，避免同一实体同时出现在牌堆/弃牌堆顺序中。
    this.assignLocationState({
      location: normalized.type === 'popup' ? 'popup' : 'player',
      popupSpaceID: normalized.type === 'popup' ? normalized.spaceID : null,
      subZone: normalized.type === 'popup' ? null : normalized.subZone,
      spellID: normalized.type === 'popup' ? null : normalized.spellID,
      clearPublicZones: true
    })
    this.storeLocationCandidates([])
    const nextSeats = new Set(normalized.type === 'player' ? [normalized.seatID] : [])
    const seatsChanged = this.syncOwnerFromSeats(`${reason}:seat`, {
      previousSeats,
      nextSeats,
      nextResolvedSeat: normalized.type === 'player' ? normalized.seatID : null,
      seatsChanged:
        previousSeats.size !== nextSeats.size ||
        Array.from(previousSeats).some((seat) => !nextSeats.has(seat))
    })
    const changed =
      hadCandidates ||
      previousLocation !== this.location ||
      previousSubZone !== this.subZone ||
      previousSpellID !== this.spellID ||
      previousPopupSpaceID !== this.popupSpaceID ||
      seatsChanged

    if (changed) {
      this.room.notifyCardChanged(this, {
        type: 'card-location-resolved',
        reason,
        candidate: normalized,
        previousSeats: Array.from(previousSeats)
      })
    }

    return changed
  }

  /**
   * 绑定到指定玩家或候选玩家集合，但不默认改变明牌状态
   * @param seats 座位号或座位号数组
   * @param subZone 子区域
   * @param spellID 技能 ID
   * @param options 是否同时确认物理明牌
   */
  bindCandidates(
    seats: SeatInput,
    subZone: SubZone | null = 'hand',
    spellID: SpellID | null = null,
    options: BindOptions = {}
  ): void {
    this.room.dirtyCardLog.batch(() => this.applyBindCandidates(seats, subZone, spellID, options))
  }

  private applyBindCandidates(
    seats: SeatInput,
    subZone: SubZone | null,
    spellID: SpellID | null,
    options: BindOptions
  ): void {
    const { known = false } = options
    const previousSeats = this.seats
    this.assignLocationState({ location: 'player', subZone, spellID })
    this.storeLocationCandidates([])

    if (known) {
      this.confirmKnown()
    }

    this.setSeats(seats, 'bindCandidates')
    // location/subZone/spellID 可能在 owner 不变时改变（如 equip→mark 同座位），
    // setSeats 此时不发席位事件；显式通知增量索引按新子区/技能重投影。
    this.room.notifyCardChanged(this, {
      type: 'card-bound',
      subZone,
      spellID,
      previousSeats: Array.from(previousSeats)
    })
  }

  /**
   * 绑定到指定玩家或候选玩家集合，默认确认这张牌为明牌
   * @param seats 座位号或座位号数组
   * @param subZone 子区域
   * @param spellID 技能 ID
   */
  bindTo(
    seats: SeatInput,
    subZone: SubZone = 'hand',
    spellID: SpellID | null = null,
    options: BindOptions = {}
  ): void {
    this.bindCandidates(seats, subZone, spellID, { known: true, ...options })
  }

  /**
   * 移动到公共区域
   * @param destination 'outside' | 'pile' | 'discard' | 'exile' | 'process' | 'exchange'
   */
  moveToPublicZone(destination: PublicZoneName): void {
    const previous = this.capturePublicMigrationSnapshot()

    const seatsChanged = this.clearSeats(`moveToPublicZone:${destination}`)
    this.assignLocationState({ location: destination })
    this.storeLocationCandidates([])

    // 移入弃牌堆或被销毁时，可以保留 isKnown=true，以方便记牌器反查
    if (destination === 'exile' || destination === 'outside') {
      this.isKnown = false
    }

    this.notifyLeftPlayerZoneIfSilent(!seatsChanged, previous, {
      type: 'card-moved-to-public-zone',
      destination
    })
  }

  addPublicCandidate(candidate: PublicCandidate): boolean {
    const normalized = {
      zone: candidate.zone,
      label: candidate.label,
      position: candidate.position,
      count: candidate.count
    }
    const baseCandidates =
      this.locationCandidates.length > 0
        ? this.locationCandidates
        : this.getResolvedLocationCandidates()

    return this.setLocationCandidates(
      [...baseCandidates, fromPublicCandidate(normalized)].filter(
        (candidate) => candidate !== null
      ),
      'addPublicCandidate'
    )
  }

  removePublicCandidates(predicate: (candidate: PublicCandidate) => boolean): boolean {
    if (!this.locationCandidates.some((candidate) => candidate.type === 'public')) return false

    const nextCandidates = this.locationCandidates.filter((candidate) => {
      if (candidate.type !== 'public') return true
      const publicCandidate = toPublicCandidate(
        candidate,
        (zone, position, count) => getPublicCandidateLabel(zone, position, count) ?? null
      )
      return publicCandidate === null || !predicate(publicCandidate)
    })
    return this.setLocationCandidates(nextCandidates, 'removePublicCandidates')
  }

  /**
   * 暂停位置追踪，清除物理区域与候选，并通知增量消费者。
   */
  suspend(reason: string): boolean {
    if (this.suspended) return false

    const previousSeats = this.seats
    const previousOwner = this.owner
    this.storeLocationCandidates([])
    this.assignLocationState({
      location: 'suspended',
      suspended: true,
      clearPublicZones: true
    })
    this.syncOwnerFromSeats(`suspend:${reason}`, { previousSeats })
    this.room.notifyCardChanged(this, {
      type: 'card-suspended',
      reason,
      previousOwner,
      previousSeats: Array.from(previousSeats)
    })
    return true
  }

  /** 恢复追踪资格，具体位置由随后揭示或移动入口写入。 */
  resume(): boolean {
    if (!this.suspended) return false

    this.assignLocationState({ location: this.location })
    this.room.notifyCardChanged(this, { type: 'card-resumed' })
    return true
  }

  /**
   * 清洗或重置状态
   */
  reset(): void {
    const previous = this.capturePublicMigrationSnapshot()

    const seatsChanged = this.clearSeats('reset')
    this.assignLocationState({ location: 'pile', timestamp: 'reset' })
    this.isKnown = false
    this.storeLocationCandidates([])

    this.notifyLeftPlayerZoneIfSilent(!seatsChanged, previous, { type: 'card-reset' })
  }

  /**
   * 捕获离开玩家区前的状态快照，供 moveToPublicZone / reset 结束时判断是否补发 player 快照脏牌。
   */
  private capturePublicMigrationSnapshot(): PublicMigrationSnapshot {
    return {
      location: this.location,
      subZone: this.subZone,
      spellID: this.spellID,
      candidateCount: this.locationCandidates.length,
      suspended: this.suspended
    }
  }

  /**
   * 牌离开玩家区后，clearSeats 已发事件时无需重复补；仅无席位 player 牌
   * （如弹窗 mark）这类静默离场才在此补发 player 快照脏牌，纯公共区移动无 player 状态走 Zone dirty。
   * silent 分支意味着该牌本就无席位，owner/座位类字段恒为空，故不入事件。
   */
  private notifyLeftPlayerZoneIfSilent(
    silent: boolean,
    previous: PublicMigrationSnapshot,
    detail: Record<string, unknown>
  ): void {
    if (!silent) return

    const needsCardDirty =
      previous.location === 'player' ||
      previous.location === 'popup' ||
      previous.subZone !== null ||
      previous.spellID !== null ||
      previous.candidateCount > 0 ||
      previous.suspended !== this.suspended

    if (!needsCardDirty) return

    this.room.notifyCardChanged(this, {
      ...detail,
      previousLocation: previous.location,
      previousSubZone: previous.subZone,
      previousSpellID: previous.spellID
    })
  }
}
