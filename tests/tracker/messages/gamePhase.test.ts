import { beforeEach, describe, expect, it, vi } from 'vitest'

const { Game, resetRoundZhanFa, scheduleTrackerRender } = vi.hoisted(() => ({
  Game: {
    currentID: 1 as number | undefined,
    myID: 1 as number | undefined,
    phase: 0,
    enter: vi.fn<(round: number, seatID: number) => void>()
  },
  resetRoundZhanFa: vi.fn(),
  scheduleTrackerRender: vi.fn()
}))

vi.mock('@/tracker', () => ({ Game }))
vi.mock('@/tracker/runtime/browser', () => ({
  tracker: { scheduleTrackerRender }
}))
vi.mock('@/runtime/gameAdapter', () => ({
  laya: { resetRoundZhanFa }
}))

import { handleGamePhase, SeatRoundState } from '@/handler/GsCGamephaseNtf'

describe('GsCGamephaseNtf', () => {
  beforeEach(() => {
    Game.currentID = 1
    Game.myID = 1
    Game.phase = 0
    Game.enter.mockReset()
    resetRoundZhanFa.mockReset()
    scheduleTrackerRender.mockReset()
  })

  it.each([
    [SeatRoundState.START, '开始阶段'],
    [SeatRoundState.JUDGE, '判定阶段'],
    [SeatRoundState.DESKTOP_DEAL, '摸牌阶段'],
    [SeatRoundState.DEAL, '出牌阶段'],
    [SeatRoundState.DISCARD, '弃牌阶段'],
    [SeatRoundState.INIT, ''],
    [SeatRoundState.OVER, '']
  ])('返回回合状态 %i 的名称', (round, expectedName) => {
    expect(SeatRoundState.GetRoundStateName(round)).toBe(expectedName)
  })

  it('回合初始化推进 Game.enter、重置上家战法并触发渲染', () => {
    handleGamePhase({ Round: SeatRoundState.INIT, SeatID: 2 })

    expect(Game.enter).toHaveBeenCalledWith(SeatRoundState.INIT, 2)
    expect(resetRoundZhanFa).toHaveBeenCalledWith(1)
    expect(scheduleTrackerRender).toHaveBeenCalledOnce()
  })

  it('非初始化阶段推进时不重置战法', () => {
    handleGamePhase({ Round: SeatRoundState.START, SeatID: 2 })

    expect(Game.enter).toHaveBeenCalledWith(SeatRoundState.START, 2)
    expect(resetRoundZhanFa).not.toHaveBeenCalled()
    expect(scheduleTrackerRender).toHaveBeenCalledOnce()
  })
})
