import { vi } from 'vitest'
import { POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import { isProtocolPlayerZone } from '@/tracker/protocol/protocolZones'
import { TrackerController } from '@/tracker/runtime/trackerController'
import type { RawMoveCardEvent, TrackerControllerOptions, TrackerView } from '@/tracker/types'
import { trackerLogger } from '@/utils/logger'
import { createNoopGameState } from './noopRuntime'

/** 未注入 error 时控制器回退到模块 logger，测试用 spy 断言并静默输出。 */
export function createErrorSpy() {
  const spy = vi.spyOn(trackerLogger, 'error')
  spy.mockClear()
  spy.mockImplementation(() => {})
  return spy
}

interface ViewSpy extends TrackerView {
  calls: {
    mount: number
    unmount: number
    scheduleRender: number
  }
}

export function createViewSpy(): ViewSpy {
  const calls = {
    mount: 0,
    unmount: 0,
    scheduleRender: 0
  }

  return {
    calls,
    mount() {
      calls.mount++
    },
    unmount() {
      calls.unmount++
    },
    scheduleRender() {
      calls.scheduleRender++
    }
  }
}

export function createTrackerControllerHarness(options: TrackerControllerOptions = {}) {
  const gameState = options.gameState ?? createNoopGameState()
  const view = (options.view ?? createViewSpy()) as ViewSpy
  const controller = new TrackerController({
    ...options,
    gameState,
    view
  })

  return {
    controller,
    gameState,
    view
  }
}

interface ReadyControllerOptions extends TrackerControllerOptions {
  cardIDs: number[]
  players?: unknown[]
  seatIDs?: number[]
  currentUserID?: number
  discardIDs?: number[]
}

/** 普通协议测试直接从已注册玩家、已初始化牌堆的 Room 开始。 */
export function createReadyControllerHarness({
  cardIDs,
  seatIDs = [1, 2],
  players = seatIDs.map((SeatID) => ({ SeatID, ClientID: SeatID * 100 })),
  currentUserID = 100,
  discardIDs = [],
  ...options
}: ReadyControllerOptions) {
  const harness = createTrackerControllerHarness(options)
  const { controller } = harness
  controller.initTrackerRoom()
  controller.registerTrackerPlayers(players, currentUserID)
  controller.initTrackerDeck(cardIDs)
  if (discardIDs.length > 0) {
    controller.syncTrackerMove(
      protocolMove({ CardIDs: discardIDs, ToZone: 2, ToID: 255, MoveType: 16 })
    )
  }
  return { ...harness, room: controller.getTrackerRoom()! }
}

export function protocolMove(overrides: Partial<RawMoveCardEvent> = {}): RawMoveCardEvent {
  const cardIDs = overrides.CardIDs ?? [1]
  const fromZone = overrides.FromZone ?? 1
  const toZone = overrides.ToZone ?? 5

  return {
    CardIDs: cardIDs,
    CardCount: cardIDs.length,
    FromZone: fromZone,
    FromID: isProtocolPlayerZone(fromZone) ? 1 : 255,
    FromZoneParam: 0,
    FromPosition: POSITION_TOP,
    ToZone: toZone,
    ToID: isProtocolPlayerZone(toZone) ? 1 : 255,
    ToZoneParam: 0,
    ToPosition: POSITION_TOP,
    MoveType: 1,
    SpellID: 0,
    ...overrides
  }
}

export function quanBianViewMove(cardCount: number, cardIDs: number[] = []): RawMoveCardEvent {
  return protocolMove({
    SpellID: 7011,
    MoveType: 21,
    FromZone: 1,
    ToZone: 1,
    FromID: 255,
    ToID: 255,
    CardCount: cardCount,
    CardIDs: cardIDs
  })
}

export function returnToPileMove(overrides: Partial<RawMoveCardEvent> = {}): RawMoveCardEvent {
  return protocolMove({
    FromZone: 5,
    ToZone: 1,
    ToID: 255,
    ToPosition: POSITION_RANDOM,
    MoveType: 19,
    ...overrides
  })
}
