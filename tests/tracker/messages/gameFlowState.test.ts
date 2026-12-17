import { moveContext } from '../helpers/moveContext'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { drawCounter, getTrackedPlayerHandCardIDs, setTrackerMySeatID } = vi.hoisted(() => ({
  drawCounter: vi.fn(),
  getTrackedPlayerHandCardIDs: vi.fn(),
  setTrackerMySeatID: vi.fn()
}))

vi.mock('@/tracker/runtime/browser', () => ({
  tracker: {
    getTrackedPlayerHandCardIDs,
    setTrackerMySeatID
  }
}))

vi.mock('@/runtime/gameAdapter', () => ({
  laya: {
    drawCounter
  }
}))

vi.mock('@/config', () => ({
  CardConfig: {
    GetInstance: () => ({
      getCard: () => undefined
    })
  }
}))

import { handleGameFlowState } from '@/handler/gameFlowState'
import { POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import { applyOpeningMoveFlow } from '@/tracker/protocol/openingFlowRules'

function createRecordGame() {
  const room = {
    mySeatID: undefined as number | undefined
  }

  const game = {
    isRecord: true,
    isGameStart: true,
    isPassed: false,
    get myID() {
      return room.mySeatID
    },
    room,
    record: vi.fn()
  }

  return { game, room }
}

function createDrawContext(game, overrides = {}) {
  return {
    game,
    ...moveContext({
      CardIDs: [101, 102, 103, 104],
      CardCount: 4,
      FromID: 255,
      FromZone: 1,
      FromPosition: 0,
      ToID: 3,
      ToZone: 5,
      MoveType: 1,
      SpellID: 0,
      ...overrides
    })
  }
}

describe('handleGameFlowState 录像主视角', () => {
  beforeEach(() => {
    getTrackedPlayerHandCardIDs.mockReset()
    getTrackedPlayerHandCardIDs.mockReturnValue([])
    setTrackerMySeatID.mockReset()
  })

  it.each([
    {
      name: '将首次从牌堆摸明牌的座位设为主视角',
      run({ game }) {
        handleGameFlowState(createDrawContext(game))
      },
      expectedCalls: 1,
      expectedSeat: 3,
      expectedRoomSeat: undefined as number | undefined
    },
    {
      name: '主视角确定后不再随后续明牌摸牌变化',
      run({ game, room }) {
        handleGameFlowState(createDrawContext(game))
        room.mySeatID = 3
        handleGameFlowState(createDrawContext(game, { ToID: 5, CardIDs: [105, 106, 107, 108] }))
      },
      expectedCalls: 1,
      expectedSeat: 3,
      expectedRoomSeat: 3 as number | undefined
    },
    {
      name: '首次摸到暗牌时不确定主视角',
      run({ game }) {
        handleGameFlowState(createDrawContext(game, { CardIDs: [0, 0, 0, 0] }))
      },
      expectedCalls: 0,
      expectedSeat: undefined as number | undefined,
      expectedRoomSeat: undefined as number | undefined
    }
  ])('$name', ({ run, expectedCalls, expectedSeat, expectedRoomSeat }) => {
    const ctx = createRecordGame()
    run(ctx)

    expect(setTrackerMySeatID).toHaveBeenCalledTimes(expectedCalls)
    if (expectedCalls > 0) {
      expect(setTrackerMySeatID).toHaveBeenCalledWith(expectedSeat)
    }
    expect(ctx.room.mySeatID).toBe(expectedRoomSeat)
  })

  it('协议开局流归一化下沉到 TS：开局明摸修正随机位置并识别录像主视角', () => {
    const game = {
      isRecord: true,
      isGameStart: false as boolean | null,
      isPassed: false as boolean | null,
      myID: undefined as number | undefined
    }
    const initialAdd = moveContext({
      FromZone: 0,
      ToZone: 1,
      ToPosition: POSITION_TOP,
      MoveType: 19,
      CardIDs: [1, 2],
      CardCount: 2
    }).patched
    expect(applyOpeningMoveFlow(initialAdd, game)).toEqual({ isSpecialZone: true })
    expect(game.isGameStart).toBeNull()

    const openingDraw = moveContext({
      FromZone: 1,
      FromPosition: POSITION_TOP,
      ToZone: 5,
      ToID: 3,
      MoveType: 1,
      CardIDs: [101, 102],
      CardCount: 2
    }).patched
    expect(applyOpeningMoveFlow(openingDraw, game)).toEqual({
      isSpecialZone: false,
      inferredRecordSeatID: 3
    })
    expect(game.isGameStart).toBe(false)
    expect(openingDraw.FromPosition).toBe(POSITION_RANDOM)
  })
})
