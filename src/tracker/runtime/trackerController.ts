import { getMoveSubZone, getMoveSeat, getMovePosition } from '@/tracker/helper/moveEndpoint'
import { POSITION_BOTTOM, POSITION_TOP } from '../candidate/cardPositions'
import { fromPublicCandidate } from '../candidate/locationCandidate'
import { createPublicCandidate } from '../candidate/publicCandidate'
import { Game, type GameState } from '../Game'
import { summarizeMoveEvent } from '../helper/moveSummary'
import { getProtocolMoveSpecialLabel, normalizeMoveEvent } from '../protocol/MoveEventNormalizer'
import {
  getProtocolPlayerSubZone,
  getProtocolPublicZone,
  isProtocolPlayerZone
} from '../protocol/protocolZones'
import { Room } from '../Room'
import type {
  CardID,
  PublicPosition,
  PublicZoneName,
  SeatID,
  SeatInfo,
  SpellID
} from '../types/primitives'
import type { MoveOptions, NormalizedMoveEvent, TrackerLogger } from '../types/contracts'
import type { TrackerControllerOptions, TrackerView } from '../types/controller'
import type { MoveEndpoint, PublicMoveEndpoint, PlayerMoveEndpoint } from '../types/endpoints'
import type {
  PatchedMoveCardFields,
  RawMoveCardEvent,
  ReconnectGameHandSnapshot,
  ReconnectGameSnapshot
} from '../types/protocol'
import { registerDefaultMoveEventHandlers } from '../skill/registerHandlers'
import type { SkillProtocolEvent } from '../protocol/protocolEvents'
import {
  hasMixedTrackerMoveVisibility,
  normalizeTrackerMovePosition
} from '../protocol/protocolRules'
import { trackerLogger } from '@/utils/logger'

interface RevealTarget {
  popupSpaceID?: number
  type?: 'player' | 'public' | string
  seatID?: SeatID
  fromSeatID?: SeatID
  fromZone?: PublicZoneName | null
  fromSubZone?: string
  subZone?: string
  spellID?: SpellID | null
  fullHand?: boolean
  /** 当部分手牌揭示张数等于当前观测/本地手牌总数时，是否自动按整手揭示同步。 */
  inferFullHand?: boolean
  handCount?: number
  // 协议已经通过其它消息同步过手牌数量时，只补充已知身份，不重复增加手牌总数。
  handMoveCount?: number
  zoneName?: PublicZoneName
  position?: PublicPosition
  // 已在公共区中的牌是否也需要重新定位到指定端点。
  reposition?: boolean
  // CardIDs 是否按牌堆顶向内排列；Zone 写入前需要转换为内部的底到顶顺序。
  cardIDsTopFirst?: boolean
  sourceEvent?: MoveOptions['sourceEvent']
}

interface ProtocolZoneInput {
  zone: number
  id: number
  spellID?: SpellID | null
  pos?: PublicPosition
}

const MOVE_EVENT_SUMMARY_OPTIONS = {
  normalizeCardIDs: true,
  includeEventCardCount: true,
  includeSourceCards: true
}

// Controller 在测试中会注入空视图/日志；默认对象保证浏览器依赖缺席时仍能实例化。
const noopView: TrackerView = {
  mount(_room: Room) {},
  unmount() {},
  scheduleRender() {}
}

const noopLogger: TrackerLogger = {
  enabled: false,
  debug() {},
  info() {},
  warn() {}
}

/**
 * 记牌器控制器默认实现。
 *
 * 这里是浏览器桥接层和 Node/Vitest 回归之间的边界：外部依赖都通过参数注入，
 * 内部只维护当前 trackerRoom 生命周期和协议同步流程，避免测试时触碰真实 DOM/Laya。
 */
export class TrackerController {
  private readonly controllerView: TrackerView
  private readonly controllerLogger: Required<TrackerLogger>
  private readonly gameState: GameState
  private readonly getSeatUIs: NonNullable<TrackerControllerOptions['getSeatUIs']>
  private readonly registerMoveEventHandlers: NonNullable<
    TrackerControllerOptions['registerMoveEventHandlers']
  >
  private trackerRoom: Room | null = null
  private awaitingReconnectSeats = false
  private readonly mainHandListeners = new Set<() => void>()
  private unsubscribeMainHand: (() => void) | null = null

  constructor({
    view = noopView,
    gameState = Game,
    getSeatUIs = () => {},
    logger = {},
    registerMoveEventHandlers = registerDefaultMoveEventHandlers
  }: TrackerControllerOptions = {}) {
    this.controllerView = {
      ...noopView,
      ...view
    }
    this.controllerLogger = {
      ...noopLogger,
      ...logger,
      error: logger.error?.bind(logger) ?? ((...args) => trackerLogger.error(...args)),
      // 对象展开会求值并固化 getter；保留原日志对象的实时开关。
      get enabled() {
        return logger.enabled ?? true
      }
    }
    this.gameState = gameState
    this.getSeatUIs = getSeatUIs
    this.registerMoveEventHandlers = registerMoveEventHandlers
  }

  getTrackerRoom(): Room | null {
    return this.trackerRoom
  }

  isTrackerReady(): boolean {
    return Boolean(this.trackerRoom?.isDeckReady)
  }

  getReadyTrackerRoom(): Room | null {
    return this.isTrackerReady() ? this.trackerRoom : null
  }

  /** 版本通知先于重连牌局数据；首次登录没有 Room，不启动重连。 */
  beginTrackerReconnect(): void {
    if (!this.trackerRoom) return
    // 连续断线要重新开始恢复，不能消费上一次尚未到达的座位通知。
    this.awaitingReconnectSeats = false
    this.initTrackerRoom()
    if (!this.trackerRoom) return
    this.degradeTrackerRoom()
    this.awaitingReconnectSeats = true
    this.controllerView.mount(this.trackerRoom)
  }

  /** 重连只降低本局推断能力，继续保留视图和后续协议同步。 */
  degradeTrackerRoom(snapshot?: ReconnectGameSnapshot): void {
    if (!this.trackerRoom) return
    this.trackerRoom.degradeTracking(snapshot)
    this.controllerView.scheduleRender()
  }

  /** 重连手牌通知同时确认主视角和当前手牌快照。 */
  restoreTrackerReconnectHand(snapshot: ReconnectGameHandSnapshot): void {
    if (!this.trackerRoom) return
    this.setTrackerMySeatID(snapshot.SeatIndex, { overwrite: true })
    this.trackerRoom.degradeTracking()
    this.trackerRoom.restoreReconnectHand(snapshot)
    this.controllerView.scheduleRender()
  }

  /** 读取当前已跟踪且已知的指定玩家手牌 ID。 */
  getTrackedPlayerHandCardIDs(seatID: SeatID): CardID[] {
    return this.getReadyTrackerRoom()?.getPlayerHandCardIDs(seatID) ?? []
  }

  updateTrackerSeatLabel(seatID: SeatID): void {
    if (this.trackerRoom) this.controllerView.updateSeatLabel?.(this.trackerRoom, seatID)
  }

  getMainHandCardIDs(): readonly CardID[] | null {
    return this.trackerRoom?.mainHand.snapshot ?? null
  }

  subscribeMainHandCardIDs(listener: () => void): () => void {
    this.mainHandListeners.add(listener)
    return () => this.mainHandListeners.delete(listener)
  }

  private bindMainHandProjection(room: Room): void {
    this.unsubscribeMainHand?.()
    this.unsubscribeMainHand = room.mainHand.subscribe(() => {
      this.mainHandListeners.forEach((listener) => listener())
    })
  }

  /**
   * 座位开局协议到达后创建单局 Room；重连时复用版本通知已提前创建的 Room。
   * 旧 Room 必须先销毁，避免断线/重进导致上一局约束组继续影响新牌局。
   */
  initTrackerRoom(): void {
    if (this.awaitingReconnectSeats) {
      this.awaitingReconnectSeats = false
      return
    }
    try {
      this.trackerRoom?.destroy()
      this.gameState.beginPlayback()
      const room = new Room({ gameState: this.gameState })
      this.trackerRoom = room
      this.bindMainHandProjection(room)
      if (import.meta.env.DEV && this.controllerLogger.enabled !== false) {
        this.controllerLogger.info('Room 初始化')
      }
      this.registerMoveEventHandlers(room)
    } catch (e) {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.error('Room 初始化失败', e)
      }
      this.controllerView.unmount()
      if (this.trackerRoom) {
        this.trackerRoom.destroy()
        this.trackerRoom = null
      } else {
        this.gameState.bindRoom(null)
      }
    }
  }

  /**
   * 牌堆协议到达后初始化物理牌池，并在牌池可用后挂载视图。
   * 降级局的初始牌表只提供身份候选，物理数量由后续洗牌协议锚定。
   */
  initTrackerDeck(cardIDs: CardID[]): void {
    if (!this.trackerRoom) return

    this.trackerRoom.initDeck(cardIDs)
    this.controllerView.mount(this.trackerRoom)
    if (import.meta.env.DEV && this.controllerLogger.enabled !== false) {
      this.controllerLogger.info('Room 牌堆初始化完成', { cardIDs })
    }
  }

  /**
   * 注册座位数据并同步 Game 兼容层。
   * 重连时先手可能早于座位通知，注册后补齐固定视角顺序。
   *
   */
  registerTrackerPlayers(infos: unknown[], currentUserID?: number): void {
    if (!this.trackerRoom) return
    // 玩家数据注册（内部已同步 gameState 座位列表与人数）
    this.trackerRoom.registerPlayers(infos as SeatInfo[], currentUserID)
    if (this.trackerRoom.firstID !== undefined) {
      this.trackerRoom.updateFixedViewIds()
      this.getSeatUIs()
    }
    this.controllerView.mount(this.trackerRoom)
    this.controllerView.scheduleRender()
  }

  /**
   * 主视角和先手协议到达后补齐固定视角座位顺序。
   * Seat UI 依赖固定视角；getSeatUIs() 回调由浏览器装配层接入
   * updateSeatOverlay()，统一提交布局并按当前轮次控制显隐。
   * 重连手牌协议明确给出视角时，可覆盖此前的兜底推断。
   */
  setTrackerMySeatID(seatID: SeatID, options: { overwrite?: boolean } = {}): void {
    if (!this.trackerRoom) return
    const mySeatID = this.trackerRoom.mySeatID
    if (mySeatID !== undefined && !options.overwrite) return

    const normalizedSeatID = Number(seatID)
    if (!this.trackerRoom.players.has(normalizedSeatID)) return
    if (mySeatID === normalizedSeatID) return

    this.trackerRoom.setMySeatID(normalizedSeatID)
    this.trackerRoom.updateFixedViewIds()
    this.trackerRoom.mainHand.refresh()
    this.getSeatUIs()
    this.controllerView.scheduleRender()
  }

  setTrackerPlayerShowStatuses(statuses: readonly [SeatID, number][]): void {
    if (!this.trackerRoom?.setPlayerShowStatuses(statuses)) return
    this.getSeatUIs()
    this.controllerView.scheduleRender()
  }

  setTrackerFirstHand(seatID: SeatID): void {
    if (!this.trackerRoom) return

    try {
      const firstID = this.trackerRoom.firstID
      if (firstID !== undefined) {
        if (firstID !== seatID) {
          if (this.controllerLogger.enabled !== false) {
            this.controllerLogger.warn('先手座位重复设置且不一致，已忽略', {
              currentSeatID: firstID,
              receivedSeatID: seatID
            })
          }
        }

        return
      }

      this.trackerRoom.setFirstHand(seatID)
      this.getSeatUIs()
      this.controllerView.scheduleRender()
    } catch (e) {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.error('先手同步失败', e)
      }
    }
  }

  scheduleTrackerRender(): void {
    const readyRoom = this.getReadyTrackerRoom()
    if (!readyRoom) return

    readyRoom.markViewDirty('tracker-controller-render')
    this.controllerView.scheduleRender()
  }

  /**
   * 同步底层 PubGsCMoveCard 协议到 Room。
   *
   * 直接接收完整 patched：标准化、结合当前 Room 状态修正、交给 Room 执行；不再拼接协议。
   * 这层不直接改卡牌状态，状态变更统一收口在 Room.moveCards()/shufflePile()/showCards。
   */
  syncTrackerMove(
    input: Readonly<RawMoveCardEvent>,
    source: Readonly<RawMoveCardEvent> = input
  ): void {
    const readyRoom = this.getReadyTrackerRoom()
    if (!readyRoom) return

    const raw = Object.freeze({ ...source, CardIDs: Object.freeze([...source.CardIDs]) })
    const patched: PatchedMoveCardFields = { ...input, CardIDs: [...input.CardIDs] }

    try {
      const skillRules = readyRoom.getSkillMoveRules(patched.SpellID)
      Object.assign(patched, normalizeTrackerMovePosition(patched, skillRules.positionRule))
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.info(getProtocolMoveSpecialLabel(patched) ?? '移动协议输入', {
          raw: this.summarizeProtocolMove(raw),
          patched: this.summarizeProtocolMove(patched)
        })
      }

      if (readyRoom.beforeNormalizeMove(patched, raw) === 'defer') return
      if (hasMixedTrackerMoveVisibility(patched)) {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.warn('移动协议明暗牌混合，按暗牌处理', { raw, patched })
        }
        patched.CardIDs = []
      }
      const normalizedEvent = normalizeMoveEvent(patched, raw, skillRules.sameZoneShowMode)

      // 来源区域由协议给出；本地代表子区可能仍为 mark，不能覆盖 hand/mark 完整位置候选。
      if (this.controllerLogger.enabled && getMoveSubZone(normalizedEvent.from) === 'hand') {
        normalizedEvent.cardIDs.forEach((cardID) => {
          const card = readyRoom.cardIndex.get(cardID)
          if (
            !card ||
            card.suspended ||
            card.hasLocationCandidates() ||
            card.resolvedSeat !== getMoveSeat(normalizedEvent.from) ||
            (card.subZone !== 'equip' && card.subZone !== 'judge' && card.subZone !== 'mark')
          ) {
            return
          }

          if (this.controllerLogger.enabled !== false) {
            this.controllerLogger.warn('协议手牌来源与本地确定子区冲突，仍按协议处理', {
              cardID,
              fromSeatID: getMoveSeat(normalizedEvent.from),
              fromSubZone: getMoveSubZone(normalizedEvent.from),
              localSubZone: card.subZone,
              localSpellID: card.spellID,
              raw: this.summarizeProtocolMove(raw),
              patched: this.summarizeProtocolMove(patched)
            })
          }
        })
      }
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.debug(
          '移动事件归一化',
          summarizeMoveEvent(normalizedEvent, MOVE_EVENT_SUMMARY_OPTIONS)
        )
      }

      // 技能处理器
      const event = readyRoom.decorateMoveEvent(normalizedEvent)

      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.debug('移动事件装饰完成', {
          before: summarizeMoveEvent(normalizedEvent, MOVE_EVENT_SUMMARY_OPTIONS),
          after: summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
        })
      }

      if (normalizedEvent.from !== event.from) {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info('移动事件来源修正', {
            cardIDs: event.cardIDs,
            from: normalizedEvent.from,
            correctedFrom: event.from
          })
        }
      }

      if (event.type === 'revealPublicCandidate') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: revealPublicCandidate',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        if (!this.revealPublicCandidateCards(readyRoom, event)) return
      } else if (event.type === 'noop') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件跳过',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        return
      } else if (event.type === 'showCards') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: showCards',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        if (!this.showTrackerCards(readyRoom, event)) return
      } else if (event.type === 'shuffleDiscardIntoPile') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: shuffleDiscardIntoPile',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }

        readyRoom.shufflePile({
          cardCount: event.cardCount
        })
      } else {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: moveCards',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        const moveCompleted = readyRoom.moveCards(event.cardIDs, {
          from: event.from,
          to: event.to,
          triggerSpellID: event.protocol.SpellID,
          ...event.options,
          pileIdentityEvent: event
        })
        if (!moveCompleted) {
          if (this.controllerLogger.enabled !== false) {
            this.controllerLogger.warn('移动来源解析失败，已取消本次 tracker 移动', {
              cardIDs: event.cardIDs
            })
          }
          return
        }
      }

      readyRoom.afterMoveCommitted(event)
      readyRoom.notifyCardsRevealed(event.cardIDs)
      this.controllerView.scheduleRender()
    } catch (e) {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.error(
          '移动同步异常，已跳过本次 tracker 更新',
          e,
          this.summarizeProtocolMove(raw)
        )
      }
    }
  }

  /**
   * 记录公共区范围揭示。
   * 与普通 showCards 不同，这里只确认身份属于某个端点范围，不占用或重排具体公共区槽位。
   *
   * 实体与身份处理原则：
   * - 优先复用已物化的实体（`cardIndex`）。
   * - 未定位身份由 Room 创建 detached 载体，不增加物理容量，也不重排匿名槽。
   * - 后续精确揭示或移动由 Room 在真实匿名槽上物化，并回收临时载体。
   */
  private revealPublicCandidateCards(room: Room, event: NormalizedMoveEvent): boolean {
    const reveal = event.options.publicCandidateReveal
    if (!reveal || !(Number(reveal.count) > 0)) return false

    const ids = event.cardIDs.filter((id) => id > 0)
    const locationCandidate = fromPublicCandidate(
      createPublicCandidate(reveal.zone, reveal.position, Number(reveal.count))
    )
    if (ids.length === 0 || !locationCandidate) return false

    const cards = room.revealPublicCandidates(ids, locationCandidate)

    if (this.controllerLogger.enabled !== false) {
      this.controllerLogger.info('公共区范围揭示完成', {
        ids,
        zone: reveal.zone,
        position: locationCandidate.position,
        count: reveal.count,
        resolvedCount: cards.length
      })
    }
    return cards.length > 0
  }

  /**
   * 处理“展示/看牌”类移动事件。
   * 这类协议只说明卡牌变为可见，不一定意味着发生了普通移动，因此单独走明牌同步路径。
   */
  private showTrackerCards(room: Room, event: NormalizedMoveEvent): boolean {
    const ids = event.cardIDs.filter((id) => id > 0)
    if (ids.length === 0) return false

    const raw = event.raw ?? event.options.sourceEvent?.raw ?? {}
    const to = event.to
    if (to.type === 'popup') {
      return room.moveCards(ids, {
        from: to,
        to,
        handMoveCount: 0,
        triggerSpellID: event.protocol.SpellID,
        sourceEvent: event.options.sourceEvent
      })
    }
    if (to.type === 'player' && to.seatID !== 255) {
      return room.moveCards(ids, {
        from: to,
        to,
        triggerSpellID: event.protocol.SpellID,
        cardCount: ids.length,
        sourceEvent: event.options.sourceEvent ?? { type: 'showCards', raw }
      })
    }
    const zoneName = to.type === 'public' ? to.zone : 'outside'
    const position = getMovePosition(to)
    const sourceZoneName =
      event.from.type === 'public'
        ? event.from.zone
        : event.from.type === 'outside'
          ? 'outside'
          : null
    const materializationZone =
      sourceZoneName && sourceZoneName !== zoneName ? sourceZoneName : zoneName
    const knownCards = room.resolvePublicKnownCards(
      ids,
      {
        zoneName: materializationZone,
        position:
          event.from.type === 'public' || event.from.type === 'unresolved'
            ? event.from.position
            : (event.protocol.FromPosition ?? position)
      },
      this.controllerLogger
    )

    if (this.controllerLogger.enabled !== false) {
      this.controllerLogger.info('展示明牌进入公共区', {
        ids,
        zoneName,
        position,
        resolvedCount: knownCards.length
      })
    }

    if (sourceZoneName && sourceZoneName !== zoneName) {
      // 判定获得既会展示牌面，也会把实体移出来源公共区；复用标准移动链路完成来源置换，
      // 并清空协议残留的玩家槽位，避免公共区来源被误判为手牌。
      knownCards.forEach((card) => card.confirmKnown())
      return room.moveCards(ids, {
        ...event.options,
        from: event.from,
        to: event.to,
        triggerSpellID: event.protocol.SpellID,
        cardCount: ids.length
      })
    }

    // 玩家端点的 255 表示没有具体玩家；只确认身份，不登记公共区物理关系。
    if (to.type === 'player') {
      knownCards.forEach((card) => card.confirmKnown())
      room.resolveConstraints()
      room.applyPileIdentityReveal(ids)
      return true
    }

    // 牌堆同区展示描述的是端点明牌事实，不能只确认牌面而保留原随机位置。
    // CardIDs 按牌顶向内排列，与 revealPileCards / 权变看牌保持一致。
    const shouldRepositionPile =
      zoneName === 'pile' && (position === POSITION_TOP || position === POSITION_BOTTOM)

    room.placePublicRevealCards(
      knownCards,
      zoneName,
      {
        position,
        reposition: shouldRepositionPile,
        cardIDsTopFirst: shouldRepositionPile && position === POSITION_TOP
      },
      this.controllerLogger
    )
    room.applyPileIdentityReveal(ids)
    return true
  }

  /**
   * 将外部技能/协议确认的明牌写入指定目标。
   * target.type 决定进入玩家区候选还是公共区；已有物理牌会复用，缺失物理牌才补建。
   */

  /** 非移动揭示 API 保留原签名，端点转换仅在 Controller 边界执行。 */
  private playerRevealEndpoint(
    seatID: SeatID,
    subZone: string,
    markSpellID: SpellID | null
  ): PlayerMoveEndpoint {
    return subZone === 'mark'
      ? { type: 'player', seatID, subZone, markSpellID }
      : { type: 'player', seatID, subZone: subZone as 'hand' | 'equip' | 'judge' }
  }

  private publicRevealEndpoint(zone: PublicZoneName, position: PublicPosition): MoveEndpoint {
    if (zone === 'outside') return { type: 'outside' }
    return { type: 'public', zone: zone as PublicMoveEndpoint['zone'], position }
  }

  revealTrackerCards(target: RevealTarget = {}, cardIDs: CardID[] | CardID = []): void {
    const readyRoom = this.getReadyTrackerRoom()
    if (!readyRoom) return

    const ids = this.normalizeIDs(cardIDs).filter((id) => id > 0)
    if (ids.length === 0) return

    try {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.info('明牌同步输入', { target, cardIDs: ids })
      }

      if (target.type === 'player') {
        const seatID = Number(target.seatID)
        if (Number.isNaN(seatID) || seatID === 255) return

        const subZone = target.subZone ?? 'hand'
        const isFullHand =
          target.fullHand === true ||
          (target.inferFullHand === true &&
            subZone === 'hand' &&
            readyRoom.shouldRevealPlayerHandAsFullHand(seatID, ids.length))
        if (isFullHand && subZone === 'hand') {
          const handCount = Number(target.handCount ?? ids.length)
          readyRoom.syncObservedPlayerHandCount(seatID, handCount, { resolve: false })
        }

        const to = this.playerRevealEndpoint(seatID, subZone, target.spellID ?? null)
        const sourceSeat = target.fromSeatID ?? (target.fromZone == null ? seatID : undefined)
        const from =
          sourceSeat !== undefined
            ? this.playerRevealEndpoint(
                sourceSeat,
                target.fromSubZone ?? subZone,
                target.spellID ?? null
              )
            : this.publicRevealEndpoint(target.fromZone!, POSITION_TOP)
        const completed = readyRoom.moveCards(ids, {
          from,
          to,
          triggerSpellID: target.spellID,
          cardCount: ids.length,
          handMoveCount: target.handMoveCount,
          sourceEvent: target.sourceEvent ?? {
            type: 'revealCards',
            raw: { target, cardIDs: ids }
          }
        })
        if (!completed) return
      } else if (target.type === 'popup') {
        const completed = readyRoom.moveCards(ids, {
          from: { type: 'popup', spaceID: target.popupSpaceID! },
          to: { type: 'popup', spaceID: target.popupSpaceID! },
          handMoveCount: 0,
          sourceEvent: target.sourceEvent
        })
        if (!completed) return
      } else if (target.type === 'public') {
        const zoneName = target.zoneName ?? 'pile'
        const position = target.position ?? POSITION_TOP
        const knownCards = readyRoom.resolvePublicKnownCards(
          ids,
          { zoneName, position },
          this.controllerLogger
        )
        readyRoom.placePublicRevealCards(
          knownCards,
          zoneName,
          {
            position,
            reposition: target.reposition === true,
            cardIDsTopFirst: target.cardIDsTopFirst === true
          },
          this.controllerLogger
        )
      } else {
        return
      }

      // target 只描述展示目标，不能证明已有实体真的离开原公共区；例如弃牌区重复明示
      // 仍会保持在 discard。让 Room 根据同步完成后的 Card.location 写入账本分区。
      readyRoom.applyPileIdentityReveal(ids)
      readyRoom.notifyCardsRevealed(ids)
      this.controllerView.scheduleRender()
    } catch (e) {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.error('明牌同步失败', e, { target, cardIDs: ids })
      }
    }
  }

  /** 分发非移动技能事实；插件补齐的待提交移动仍走同一条移动管线。 */
  dispatchSkillProtocolEvent(event: SkillProtocolEvent): void {
    const readyRoom = this.getReadyTrackerRoom()
    if (!readyRoom) return
    try {
      const previousCardSeq = readyRoom.dirtyCardSeq
      const moves = readyRoom.dispatchSkillProtocolEvent(event)
      for (const move of moves) this.syncTrackerMove(move.patched, move.raw)
      if (moves.length === 0 && readyRoom.dirtyCardSeq !== previousCardSeq) {
        this.controllerView.scheduleRender()
      }
    } catch (error) {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.error('技能协议处理失败', error, event)
      }
    }
  }

  /**
   * 把旧协议 Zone 标识转换为 revealTrackerCards 可理解的目标。
   * 该入口用于知己知彼、观星类“按协议区明示卡牌”的技能。
   */
  revealTrackerCardsInZone(protocolZone: ProtocolZoneInput, cardIDs: CardID[] | CardID = []): void {
    const ids = this.normalizeIDs(cardIDs).filter((id) => id > 0)
    const { zone, id, spellID = null, pos } = protocolZone

    if (zone === 8) {
      this.revealTrackerCards(
        {
          type: 'popup',
          popupSpaceID: spellID ?? id,
          sourceEvent: {
            type: 'revealCards',
            label: 'protocolZone.reveal',
            raw: { protocolZone, cardIDs: ids }
          }
        },
        ids
      )
      return
    }

    if (isProtocolPlayerZone(zone) && id !== 255) {
      const subZone = getProtocolPlayerSubZone(zone)
      this.revealTrackerCards(
        {
          type: 'player',
          seatID: id,
          fromSeatID: id,
          fromZone: null,
          fromSubZone: subZone,
          subZone,
          spellID,
          sourceEvent: {
            type: 'revealCards',
            label: 'protocolZone.reveal',
            raw: { protocolZone, cardIDs: ids }
          }
        },
        ids
      )
      return
    }

    this.revealTrackerCards(
      {
        type: 'public',
        zoneName: getProtocolPublicZone(zone, 'process'),
        // 协议端点直接透传；未指定时默认牌顶，不做顶底互换。
        position: pos ?? POSITION_TOP,
        // 牌堆观看协议描述的是端点事实，不能只确认牌面而保留原随机位置。
        reposition: zone === 1,
        // 默认与显式牌顶的观看结果都按“第一张是牌顶”解释。
        cardIDsTopFirst: zone === 1 && (pos ?? POSITION_TOP) === POSITION_TOP,
        sourceEvent: {
          type: 'revealCards',
          label: 'protocolZone.reveal',
          raw: { protocolZone, cardIDs: ids }
        }
      },
      ids
    )
  }

  private normalizeIDs(cardIDs: readonly CardID[] | CardID = []): CardID[] {
    return typeof cardIDs === 'number' ? [cardIDs] : [...cardIDs]
  }

  /**
   * 移动日志摘要只保留协议定位字段，避免日志里展开完整原始对象。
   */
  private summarizeProtocolMove(msg: RawMoveCardEvent) {
    return {
      CardIDs: this.normalizeIDs(msg.CardIDs),
      CardCount: msg.CardCount,
      FromZone: msg.FromZone,
      FromID: msg.FromID,
      FromZoneParam: msg.FromZoneParam,
      FromPosition: msg.FromPosition,
      ToZone: msg.ToZone,
      ToID: msg.ToID,
      ToZoneParam: msg.ToZoneParam,
      ToPosition: msg.ToPosition,
      MoveType: msg.MoveType,
      SpellID: msg.SpellID
    }
  }

  destroyTrackerRoom(): void {
    this.awaitingReconnectSeats = false
    try {
      this.controllerView.unmount()
      if (this.trackerRoom) {
        this.trackerRoom.destroy()
        this.trackerRoom = null
      } else {
        this.gameState.bindRoom(null)
      }
      this.unsubscribeMainHand?.()
      this.unsubscribeMainHand = null
      if (import.meta.env.DEV && this.controllerLogger.enabled !== false) {
        this.controllerLogger.info('Room 销毁')
      }
    } catch (e) {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.error('Room 销毁失败', e)
      }
    }
  }
}
