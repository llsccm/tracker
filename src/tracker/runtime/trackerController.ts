import { getMoveSeat, getMoveSubZone } from '@/tracker/helper/moveEndpoint'
import { Game, type GameState } from '../Game'
import { summarizeMoveEvent } from '../helper/moveSummary'
import { getProtocolMoveSpecialLabel, normalizeMoveEvent } from '../protocol/MoveEventNormalizer'
import { applyOpeningMoveFlow } from '../protocol/openingFlowRules'
import type {
  ProtocolZoneInput,
  RevealTarget,
  SkillProtocolEvent,
  SkillProtocolIntent
} from '../protocol/protocolEvents'
import {
  hasMixedTrackerMoveVisibility,
  normalizeTrackerMovePosition
} from '../protocol/protocolRules'
import type { Room } from '../Room'
import { registerDefaultMoveEventHandlers } from '../skill/registerHandlers'
import type { CardID, SeatID } from '../types/primitives'
import type { NormalizedMoveEvent, TrackerLogger } from '../types/contracts'
import type { TrackerControllerOptions, TrackerView } from '../types/controller'
import type {
  PatchedMoveCardFields,
  RawMoveCardEvent,
  ReconnectGameHandSnapshot,
  ReconnectGameSnapshot
} from '../types/protocol'
import { trackerLogger } from '@/utils/logger'
import { RevealService } from './RevealService'
import { RoomLifecycleManager } from './RoomLifecycleManager'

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
 * 组合单局生命周期管理（RoomLifecycleManager）与统一揭示服务（RevealService），
 * 自身专注协议移动同步管线与技能结构化意图执行。
 */
export class TrackerController {
  private readonly controllerView: TrackerView
  private readonly controllerLogger: Required<TrackerLogger>
  private readonly gameState: GameState
  private readonly lifecycle: RoomLifecycleManager
  private readonly revealService: RevealService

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
    this.lifecycle = new RoomLifecycleManager({
      view: this.controllerView,
      logger: this.controllerLogger,
      gameState: this.gameState,
      getSeatUIs,
      registerMoveEventHandlers
    })
    this.revealService = new RevealService(this.controllerLogger)
  }

  getTrackerRoom(): Room | null {
    return this.lifecycle.getRoom()
  }

  isTrackerReady(): boolean {
    return this.lifecycle.isReady()
  }

  getReadyTrackerRoom(): Room | null {
    return this.lifecycle.getReadyRoom()
  }

  beginTrackerReconnect(): void {
    this.lifecycle.beginReconnect()
  }

  degradeTrackerRoom(snapshot?: ReconnectGameSnapshot): void {
    this.lifecycle.degradeRoom(snapshot)
  }

  restoreTrackerReconnectHand(snapshot: ReconnectGameHandSnapshot): void {
    this.lifecycle.restoreReconnectHand(snapshot)
  }

  /** 读取当前已跟踪且已知的指定玩家手牌 ID。 */
  getTrackedPlayerHandCardIDs(seatID: SeatID): CardID[] {
    return this.getReadyTrackerRoom()?.getPlayerHandCardIDs(seatID) ?? []
  }

  updateTrackerSeatLabel(seatID: SeatID): void {
    this.lifecycle.updateSeatLabel(seatID)
  }

  getMainHandCardIDs(): readonly CardID[] | null {
    return this.lifecycle.getMainHandCardIDs()
  }

  subscribeMainHandCardIDs(listener: () => void): () => void {
    return this.lifecycle.subscribeMainHandCardIDs(listener)
  }

  initTrackerRoom(): void {
    this.lifecycle.initRoom()
  }

  initTrackerDeck(cardIDs: CardID[]): void {
    this.lifecycle.initDeck(cardIDs)
  }

  registerTrackerPlayers(infos: unknown[], currentUserID?: number): void {
    this.lifecycle.registerPlayers(infos, currentUserID)
  }

  setTrackerMySeatID(seatID: SeatID, options: { overwrite?: boolean } = {}): void {
    this.lifecycle.setMySeatID(seatID, options)
  }

  setTrackerPlayerShowStatuses(statuses: readonly [SeatID, number][]): void {
    this.lifecycle.setPlayerShowStatuses(statuses)
  }

  setTrackerFirstHand(seatID: SeatID): void {
    this.lifecycle.setFirstHand(seatID)
  }

  scheduleTrackerRender(): void {
    this.lifecycle.scheduleRender()
  }

  /**
   * 同步底层 PubGsCMoveCard 协议到 Room。
   *
   * 统一执行开局局流归一化、位置修正、技能装饰与 Room 提交；
   * 技能在 afterMoveCommitted 返回的结构化意图由本层顺序沿标准管线执行，不重入 Room。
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
      const openingFlow = applyOpeningMoveFlow(patched, this.gameState)
      if (openingFlow.inferredRecordSeatID !== undefined) {
        this.setTrackerMySeatID(openingFlow.inferredRecordSeatID)
      }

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

      if (import.meta.env.DEV && this.controllerLogger.enabled !== false) {
        this.warnHandSubZoneConflict(readyRoom, normalizedEvent, raw, patched)
      }
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.debug(
          '移动事件归一化',
          summarizeMoveEvent(normalizedEvent, MOVE_EVENT_SUMMARY_OPTIONS)
        )
      }

      const event = readyRoom.decorateMoveEvent(normalizedEvent)

      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.debug('移动事件装饰完成', {
          before: summarizeMoveEvent(normalizedEvent, MOVE_EVENT_SUMMARY_OPTIONS),
          after: summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
        })
      }

      if (normalizedEvent.from !== event.from && this.controllerLogger.enabled !== false) {
        this.controllerLogger.info('移动事件来源修正', {
          cardIDs: event.cardIDs,
          from: normalizedEvent.from,
          correctedFrom: event.from
        })
      }

      if (event.type === 'noop') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件跳过',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        return
      }

      if (event.type === 'resolveConstraints') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: resolveConstraints',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        readyRoom.resolveConstraints()
        this.controllerView.scheduleRender()
        return
      }

      if (event.type === 'revealPublicCandidate') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: revealPublicCandidate',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        if (!this.revealService.revealPublicCandidateCards(readyRoom, event)) return
      } else if (event.type === 'showCards') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: showCards',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        if (!this.revealService.showTrackerCards(readyRoom, event)) return
      } else if (event.type === 'shuffleDiscardIntoPile') {
        if (this.controllerLogger.enabled !== false) {
          this.controllerLogger.info(
            '移动事件分支: shuffleDiscardIntoPile',
            summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS)
          )
        }
        readyRoom.shufflePile({ cardCount: event.cardCount })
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

      const postIntents = readyRoom.afterMoveCommitted(event)
      readyRoom.notifyCardsRevealed(event.cardIDs)
      if (postIntents.length > 0) this.executeSkillIntents(readyRoom, postIntents)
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

  revealTrackerCards(target: RevealTarget = {}, cardIDs: readonly CardID[] | CardID = []): void {
    const readyRoom = this.getReadyTrackerRoom()
    if (!readyRoom) return
    if (this.revealService.revealTrackerCards(readyRoom, target, cardIDs)) {
      this.controllerView.scheduleRender()
    }
  }

  revealTrackerCardsInZone(
    protocolZone: ProtocolZoneInput,
    cardIDs: readonly CardID[] | CardID = []
  ): void {
    const readyRoom = this.getReadyTrackerRoom()
    if (!readyRoom) return
    if (this.revealService.revealTrackerCardsInZone(readyRoom, protocolZone, cardIDs)) {
      this.controllerView.scheduleRender()
    }
  }

  /** 分发非移动技能事实；插件返回的结构化意图统一沿标准管线执行。 */
  dispatchSkillProtocolEvent(event: SkillProtocolEvent): void {
    const readyRoom = this.getReadyTrackerRoom()
    if (!readyRoom) return
    try {
      const previousCardSeq = readyRoom.dirtyCardSeq
      const intents = readyRoom.dispatchSkillProtocolEvent(event)
      if (intents.length > 0) {
        this.executeSkillIntents(readyRoom, intents)
      } else if (readyRoom.dirtyCardSeq !== previousCardSeq) {
        this.controllerView.scheduleRender()
      }
    } catch (error) {
      if (this.controllerLogger.enabled !== false) {
        this.controllerLogger.error('技能协议处理失败', error, event)
      }
    }
  }

  destroyTrackerRoom(): void {
    this.lifecycle.destroyRoom()
  }

  private executeSkillIntents(room: Room, intents: readonly SkillProtocolIntent[]): void {
    for (const intent of intents) {
      if (intent.type === 'move') {
        this.syncTrackerMove(intent.move.patched, intent.move.raw)
      } else if (intent.type === 'reveal') {
        this.revealTrackerCards(intent.target, intent.cardIDs)
      } else if (intent.type === 'revealInZone') {
        this.revealTrackerCardsInZone(intent.protocolZone, intent.cardIDs)
      } else if (intent.type === 'resolveConstraints') {
        room.resolveConstraints()
        this.controllerView.scheduleRender()
      }
    }
  }

  private warnHandSubZoneConflict(
    readyRoom: Room,
    normalizedEvent: NormalizedMoveEvent,
    raw: Readonly<RawMoveCardEvent>,
    patched: PatchedMoveCardFields
  ): void {
    // 来源区域由协议给出；本地代表子区可能仍为 mark，不能覆盖 hand/mark 完整位置候选。
    if (getMoveSubZone(normalizedEvent.from) !== 'hand') return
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

      this.controllerLogger.warn('协议手牌来源与本地确定子区冲突，仍按协议处理', {
        cardID,
        fromSeatID: getMoveSeat(normalizedEvent.from),
        fromSubZone: getMoveSubZone(normalizedEvent.from),
        localSubZone: card.subZone,
        localSpellID: card.spellID,
        raw: this.summarizeProtocolMove(raw),
        patched: this.summarizeProtocolMove(patched)
      })
    })
  }

  /** 移动日志摘要只保留协议定位字段，避免日志里展开完整原始对象。 */
  private summarizeProtocolMove(msg: RawMoveCardEvent) {
    return {
      CardIDs: [...msg.CardIDs],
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
}
