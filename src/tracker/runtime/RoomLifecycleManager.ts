import type { GameState } from '../Game'
import { Room } from '../Room'
import type { CardID, SeatID, SeatInfo } from '../types/primitives'
import type { TrackerLogger } from '../types/contracts'
import type { TrackerControllerOptions, TrackerView } from '../types/controller'
import type { ReconnectGameHandSnapshot, ReconnectGameSnapshot } from '../types/protocol'

interface RoomLifecycleManagerOptions {
  view: TrackerView
  logger: Required<TrackerLogger>
  gameState: GameState
  getSeatUIs: NonNullable<TrackerControllerOptions['getSeatUIs']>
  registerMoveEventHandlers: NonNullable<TrackerControllerOptions['registerMoveEventHandlers']>
}

/**
 * 单局 Room 与断线重连生命周期状态机。
 *
 * 维护当前 Room 实例、重连座位等待标记与主视角手牌跨局订阅，
 * 保证旧局在切换、重连或异常时完整销毁，不泄漏状态到新对局。
 */
export class RoomLifecycleManager {
  private readonly view: TrackerView
  private readonly logger: Required<TrackerLogger>
  private readonly gameState: GameState
  private readonly getSeatUIs: NonNullable<TrackerControllerOptions['getSeatUIs']>
  private readonly registerMoveEventHandlers: NonNullable<
    TrackerControllerOptions['registerMoveEventHandlers']
  >
  private trackerRoom: Room | null = null
  private awaitingReconnectSeats = false
  private readonly mainHandListeners = new Set<() => void>()
  private unsubscribeMainHand: (() => void) | null = null

  constructor(options: RoomLifecycleManagerOptions) {
    this.view = options.view
    this.logger = options.logger
    this.gameState = options.gameState
    this.getSeatUIs = options.getSeatUIs
    this.registerMoveEventHandlers = options.registerMoveEventHandlers
  }

  getRoom(): Room | null {
    return this.trackerRoom
  }

  isReady(): boolean {
    return Boolean(this.trackerRoom?.isDeckReady)
  }

  getReadyRoom(): Room | null {
    return this.isReady() ? this.trackerRoom : null
  }

  /** 版本通知先于重连牌局数据；首次登录没有 Room，不启动重连。 */
  beginReconnect(): void {
    if (!this.trackerRoom) return
    // 连续断线要重新开始恢复，不能消费上一次尚未到达的座位通知。
    this.awaitingReconnectSeats = false
    this.initRoom()
    if (!this.trackerRoom) return
    this.degradeRoom()
    this.awaitingReconnectSeats = true
    this.view.mount(this.trackerRoom)
  }

  /** 重连只降低本局推断能力，继续保留视图和后续协议同步。 */
  degradeRoom(snapshot?: ReconnectGameSnapshot): void {
    if (!this.trackerRoom) return
    this.trackerRoom.degradeTracking(snapshot)
    this.view.scheduleRender()
  }

  /** 重连手牌通知同时确认主视角和当前手牌快照。 */
  restoreReconnectHand(snapshot: ReconnectGameHandSnapshot): void {
    if (!this.trackerRoom) return
    this.setMySeatID(snapshot.SeatIndex, { overwrite: true })
    this.trackerRoom.degradeTracking()
    this.trackerRoom.restoreReconnectHand(snapshot)
    this.view.scheduleRender()
  }

  updateSeatLabel(seatID: SeatID): void {
    if (this.trackerRoom) this.view.updateSeatLabel?.(this.trackerRoom, seatID)
  }

  getMainHandCardIDs(): readonly CardID[] | null {
    return this.trackerRoom?.mainHand.snapshot ?? null
  }

  subscribeMainHandCardIDs(listener: () => void): () => void {
    this.mainHandListeners.add(listener)
    return () => this.mainHandListeners.delete(listener)
  }

  /**
   * 座位开局协议到达后创建单局 Room；重连时复用版本通知已提前创建的 Room。
   * 旧 Room 必须先销毁，避免断线/重进导致上一局约束组继续影响新牌局。
   */
  initRoom(): void {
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
      if (import.meta.env.DEV && this.logger.enabled !== false) {
        this.logger.info('Room 初始化')
      }
      this.registerMoveEventHandlers(room)
    } catch (error) {
      if (this.logger.enabled !== false) {
        this.logger.error('Room 初始化失败', error)
      }
      this.view.unmount()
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
  initDeck(cardIDs: CardID[]): void {
    if (!this.trackerRoom) return

    this.trackerRoom.initDeck(cardIDs)
    this.view.mount(this.trackerRoom)
    if (import.meta.env.DEV && this.logger.enabled !== false) {
      this.logger.info('Room 牌堆初始化完成', { cardIDs })
    }
  }

  /** 注册座位数据并同步 Game 兼容层；重连时先手可能早于座位通知，注册后补齐顺位。 */
  registerPlayers(infos: unknown[], currentUserID?: number): void {
    if (!this.trackerRoom) return
    this.trackerRoom.registerPlayers(infos as SeatInfo[], currentUserID)
    if (this.trackerRoom.firstID !== undefined) {
      this.trackerRoom.updateFixedViewIds()
      this.getSeatUIs()
    }
    this.view.mount(this.trackerRoom)
    this.view.scheduleRender()
  }

  /**
   * 主视角和先手协议到达后补齐固定视角座位顺序。
   * Seat UI 依赖固定视角；getSeatUIs() 回调由浏览器装配层接入
   * updateSeatOverlay()，统一提交布局并按当前轮次控制显隐。
   * 重连手牌协议明确给出视角时，可覆盖此前的兜底推断。
   */
  setMySeatID(seatID: SeatID, options: { overwrite?: boolean } = {}): void {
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
    this.view.scheduleRender()
  }

  setPlayerShowStatuses(statuses: readonly [SeatID, number][]): void {
    if (!this.trackerRoom?.setPlayerShowStatuses(statuses)) return
    this.getSeatUIs()
    this.view.scheduleRender()
  }

  setFirstHand(seatID: SeatID): void {
    if (!this.trackerRoom) return

    try {
      const firstID = this.trackerRoom.firstID
      if (firstID !== undefined) {
        if (firstID !== seatID && this.logger.enabled !== false) {
          this.logger.warn('先手座位重复设置且不一致，已忽略', {
            currentSeatID: firstID,
            receivedSeatID: seatID
          })
        }
        return
      }

      this.trackerRoom.setFirstHand(seatID)
      this.getSeatUIs()
      this.view.scheduleRender()
    } catch (error) {
      if (this.logger.enabled !== false) {
        this.logger.error('先手同步失败', error)
      }
    }
  }

  scheduleRender(): void {
    const readyRoom = this.getReadyRoom()
    if (!readyRoom) return

    readyRoom.markViewDirty('tracker-controller-render')
    this.view.scheduleRender()
  }

  destroyRoom(): void {
    this.awaitingReconnectSeats = false
    try {
      this.view.unmount()
      if (this.trackerRoom) {
        this.trackerRoom.destroy()
        this.trackerRoom = null
      } else {
        this.gameState.bindRoom(null)
      }
      this.unsubscribeMainHand?.()
      this.unsubscribeMainHand = null
      if (import.meta.env.DEV && this.logger.enabled !== false) {
        this.logger.info('Room 销毁')
      }
    } catch (error) {
      if (this.logger.enabled !== false) {
        this.logger.error('Room 销毁失败', error)
      }
    }
  }

  private bindMainHandProjection(room: Room): void {
    this.unsubscribeMainHand?.()
    this.unsubscribeMainHand = room.mainHand.subscribe(() => {
      this.mainHandListeners.forEach((listener) => listener())
    })
  }
}
