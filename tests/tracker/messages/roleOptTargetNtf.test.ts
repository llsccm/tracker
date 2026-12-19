import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { destroyPeiXiuMapWindow, drawChengXiang, revealTrackerCards, renderPingJianWindow } =
  vi.hoisted(() => ({
    destroyPeiXiuMapWindow: vi.fn(),
    drawChengXiang: vi.fn(),
    revealTrackerCards: vi.fn(),
    renderPingJianWindow: vi.fn()
  }))

vi.mock('@/tracker/runtime/browser', () => ({
  tracker: {
    dispatchSkillProtocolEvent(event) {
      const intents = Game.room?.dispatchSkillProtocolEvent?.(event) ?? []
      for (const intent of intents) {
        if (intent.type === 'reveal') revealTrackerCards(intent.target, intent.cardIDs)
      }
      return intents
    },
    revealTrackerCards
  }
}))

vi.mock('@/ui/PeiXiuMapWindow', () => ({
  destroyPeiXiuMapWindow
}))

vi.mock('@/ui/PingJianWindow', () => ({
  renderPingJianWindow
}))

vi.mock('@/draw', () => ({
  drawChengXiang,
  drawYanJiao: vi.fn(),
  drawYiCheng: vi.fn()
}))

import { CardConfig, SpellExtendConfig } from '@/config'
import { handleRoleOptTargetNtf } from '@/handler/GsCRoleOptTargetNtf'
import { Game } from '@/tracker'
import { Room } from '@/tracker/Room'
import { registerDefaultMoveEventHandlers } from '@/tracker/skill/registerHandlers'
import { hasSkillState } from '@/tracker/room/RoomBase'

describe('GsCRoleOptTargetNtf', () => {
  let defaultRoom: Room | null = null

  beforeEach(() => {
    vi.stubEnv('DEV', false)
    destroyPeiXiuMapWindow.mockClear()
    drawChengXiang.mockClear()
    revealTrackerCards.mockClear()
    renderPingJianWindow.mockClear()
    Game.bindRoom(null)
    Game.deleteSpellState(361)
    Game.deleteSpellState(441)
    Game.deleteSpellState(3492)
    Game.deleteSpellState(7009)
    Game.deleteSpellState(4022)
    defaultRoom = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(defaultRoom)
  })

  afterEach(() => {
    vi.stubEnv('DEV', false)
    defaultRoom?.destroy()
    defaultRoom = null
    Game.bindRoom(null)
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('界强识将 Params 作为目标座位的全部手牌明牌', () => {
    handleRoleOptTargetNtf({
      Param: 0,
      Params: [137, 42, 46, 94, 118, 47, 96, 59],
      SeatID: 0,
      SpellID: 3876,
      SrcSeatID: 0,
      targetSeatID: 2,
      Timeout: 15,
      Type: 3,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(revealTrackerCards).toHaveBeenCalledOnce()
    expect(revealTrackerCards).toHaveBeenCalledWith(
      { type: 'player', seatID: 2, fullHand: true },
      [137, 42, 46, 94, 118, 47, 96, 59]
    )
  })

  it('下书目标通知直接记录目标座位和展示牌', () => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    handleRoleOptTargetNtf({
      Param: 0,
      Params: [108, 131, 49, 54, 78],
      SeatID: 1,
      SpellID: 361,
      SrcSeatID: 1,
      targetSeatID: 4,
      Timeout: 30,
      Type: 29,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(revealTrackerCards).not.toHaveBeenCalled()
    expect(room.readSkillState(361)).toEqual({
      shownCardIDs: [108, 131, 49, 54, 78],
      targetSeatID: 4
    })
  })

  it('裴秀开始选择技能时销毁地图并清除地图状态', () => {
    Game.setSpellState(4022, { mapId: 12 })

    handleRoleOptTargetNtf({
      SpellID: 4021,
      SrcSeatID: 2,
      Type: 78
    })

    expect(destroyPeiXiuMapWindow).toHaveBeenCalledOnce()
    expect(Game.getSpellState(4022)).toBeUndefined()
  })

  it.each([
    { SpellID: 441, isNewChengXiang: false },
    { SpellID: 3492, isNewChengXiang: true }
  ])('称象 $SpellID 在目标通知中计算并展示结果', ({ SpellID, isNewChengXiang }) => {
    defaultRoom!.registerPlayers([{ SeatID: 2, ClientID: 100 }], 100)
    Game.setSpellState(SpellID, [11, 12, 13, 14])
    vi.spyOn(CardConfig.GetInstance(), 'getCardNumber').mockImplementation((id) => id - 10)

    handleRoleOptTargetNtf({
      SpellID,
      SrcSeatID: 2,
      targetSeatID: 255
    })

    expect(drawChengXiang).toHaveBeenCalledOnce()
    expect(drawChengXiang).toHaveBeenCalledWith([1, 2, 3, 4], isNewChengXiang)
    expect(Game.getSpellState(SpellID)).toBeUndefined()
  })

  it.each([441, 3492])('其他玩家的称象 %s 目标通知清除暂存牌但不展示', (SpellID) => {
    defaultRoom!.registerPlayers([{ SeatID: 2, ClientID: 100 }], 100)
    Game.setSpellState(SpellID, [11, 12, 13, 14])

    handleRoleOptTargetNtf({
      SpellID,
      SrcSeatID: 3,
      targetSeatID: 255
    })

    expect(drawChengXiang).not.toHaveBeenCalled()
    expect(Game.getSpellState(SpellID)).toBeUndefined()
  })

  it('称象目标通知缺少暂存牌时不展示', () => {
    defaultRoom!.registerPlayers([{ SeatID: 2, ClientID: 100 }], 100)

    handleRoleOptTargetNtf({
      SpellID: 441,
      SrcSeatID: 2,
      targetSeatID: 255
    })

    expect(drawChengXiang).not.toHaveBeenCalled()
  })

  it('观虚同时公开牌堆顶与目标手牌', () => {
    handleRoleOptTargetNtf({
      Param: 1,
      Params: [5, 4, 62, 67, 37, 53, 142, 16, 160, 79, 106],
      SeatID: 6,
      SpellID: 987,
      SrcSeatID: 6,
      Timeout: 30,
      Type: 29,
      targetSeatID: 1,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(revealTrackerCards).toHaveBeenCalledTimes(2)
    expect(revealTrackerCards).toHaveBeenNthCalledWith(
      1,
      {
        type: 'public',
        zoneName: 'pile',
        reposition: true,
        cardIDsTopFirst: true
      },
      [62, 67, 37, 53, 142]
    )
    expect(revealTrackerCards).toHaveBeenNthCalledWith(
      2,
      { type: 'player', seatID: 1 },
      [16, 160, 79, 106]
    )
  })

  it('天候 Type 28 仅同步计数声明的牌堆顶', () => {
    handleRoleOptTargetNtf({
      Param: 0,
      Params: [3, 5, 88, 146, 106, 38, 8, 54, 99, 51],
      SeatID: 5,
      SpellID: 3903,
      SrcSeatID: 5,
      targetSeatID: 255,
      Timeout: 30,
      Type: 28,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(revealTrackerCards).toHaveBeenCalledOnce()
    expect(revealTrackerCards).toHaveBeenCalledWith(
      {
        type: 'public',
        zoneName: 'pile',
        reposition: true,
        cardIDsTopFirst: true
      },
      [88, 146, 106]
    )
  })

  it('天候 Type 29 跳过首位座位号并同步发动者私有牌堆顶', () => {
    handleRoleOptTargetNtf({
      Param: 0,
      Params: [5, 8, 99, 146],
      SeatID: 5,
      SpellID: 3903,
      SrcSeatID: 5,
      targetSeatID: 255,
      Timeout: 30,
      Type: 29,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(revealTrackerCards).toHaveBeenCalledOnce()
    expect(revealTrackerCards).toHaveBeenCalledWith(
      {
        type: 'public',
        zoneName: 'pile',
        reposition: true,
        cardIDsTopFirst: true
      },
      [8, 99, 146]
    )
  })

  it.each([
    { label: '发动者', mySeatID: 3 },
    { label: '队友', mySeatID: 2 }
  ])('诫厉$label视角可同步完整牌堆顶与目标部分手牌', ({ mySeatID }) => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setMySeatID(mySeatID)

    handleRoleOptTargetNtf({
      Param: 1,
      Params: [4, 2, 81, 99, 124, 4, 91, 158],
      SeatID: 3,
      SpellID: 3483,
      SrcSeatID: 3,
      Timeout: 30,
      Type: 28,
      targetSeatID: 4,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(room.readSkillState(3483)).toEqual({
      context: { actorSeat: 3, targetSeat: 4, pileCount: 4, hasFullInformation: true }
    })
    expect(revealTrackerCards).toHaveBeenCalledTimes(2)
    expect(revealTrackerCards).toHaveBeenNthCalledWith(
      1,
      {
        type: 'public',
        zoneName: 'pile',
        reposition: true,
        cardIDsTopFirst: true
      },
      [81, 99, 124, 4]
    )
    expect(revealTrackerCards).toHaveBeenNthCalledWith(
      2,
      { type: 'player', seatID: 4, inferFullHand: true },
      [91, 158]
    )
    room.destroy()
  })

  it.each([
    { label: '目标视角', mySeatID: 6, actorSeat: 7, targetSeat: 6 },
    { label: '其它视角', mySeatID: 2, actorSeat: 3, targetSeat: 4 }
  ])('诫厉 $label 只收到牌堆张数并记录上下文', ({ mySeatID, actorSeat, targetSeat }) => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setMySeatID(mySeatID)

    handleRoleOptTargetNtf({
      Param: 1,
      Params: [4],
      SeatID: actorSeat,
      SpellID: 3483,
      SrcSeatID: actorSeat,
      Timeout: 30,
      Type: 28,
      targetSeatID: targetSeat,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(revealTrackerCards).not.toHaveBeenCalled()
    expect(room.readSkillState(3483)).toEqual({
      context: { actorSeat, targetSeat, pileCount: 4, hasFullInformation: false }
    })
    room.destroy()
  })

  it('诫厉开发模式也不从纯计数通知伪造牌面', () => {
    vi.stubEnv('DEV', true)
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setMySeatID(2)

    handleRoleOptTargetNtf({
      Param: 1,
      Params: [4],
      SeatID: 3,
      SpellID: 3483,
      SrcSeatID: 3,
      Timeout: 30,
      Type: 28,
      targetSeatID: 4,
      className: 'GsCRoleOptTargetNtf'
    })

    expect(revealTrackerCards).not.toHaveBeenCalled()
    expect(room.readSkillState(3483)).toEqual({
      context: { actorSeat: 3, targetSeat: 4, pileCount: 4, hasFullInformation: false }
    })
    room.destroy()
  })

  it.each([
    { Params: [4, 2, 81, 99, 124, 4, 91] },
    { Params: [4, 2, 81, 99, 124, 4, 91, 158, 200] }
  ])('诫厉拒绝与声明张数不匹配的完整 Params: %j', ({ Params }) => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setSkillState(3483, {
      context: { actorSeat: 3, targetSeat: 4, pileCount: 4, hasFullInformation: false }
    })

    handleRoleOptTargetNtf({
      Param: 1,
      Params,
      SeatID: 3,
      SpellID: 3483,
      SrcSeatID: 3,
      Type: 28,
      targetSeatID: 4
    })

    expect(hasSkillState(room, 3483)).toBe(false)
    expect(revealTrackerCards).not.toHaveBeenCalled()
    room.destroy()
  })

  it('评鉴技能3911按技能数量切割Params并过滤末尾干扰数据', () => {
    defaultRoom!.registerPlayers(
      [
        { SeatID: 1, ClientID: 100 },
        { SeatID: 2, ClientID: 200 }
      ],
      100
    )
    const config = SpellExtendConfig.GetInstance()
    config.PingJianDic.set(101, { id: 101, name: '战功百胜' })
    config.PingJianDic.set(102, { id: 102, name: '一骑当千' })
    config.PingJianDic.set(999, { id: 999, name: '干扰战功' })

    // Params: [count, start, end, zhangongId, spellId, ...] 后面带有干扰数据
    // 传入顺序：startPos 13 先于 startPos 0，期望最终按 startPos 升序排序展示
    handleRoleOptTargetNtf({
      SpellID: 3911,
      Type: 28,
      SeatID: 1,
      SrcSeatID: 1,
      Params: [2, 13, 14, 102, 302, 0, 1, 101, 301, 999, 999, 999, 999, 888]
    })

    expect(renderPingJianWindow).toHaveBeenCalledOnce()
    expect(renderPingJianWindow).toHaveBeenCalledWith(['战功百胜 (1行1列)', '一骑当千 (3行2列)'])
    expect(Game.getSpellState(3911)).toEqual([2, 13, 14, 102, 302, 0, 1, 101, 301])
  })

  it('评鉴技能3911非主视角或非Type 28不展示浮窗', () => {
    defaultRoom!.registerPlayers(
      [
        { SeatID: 1, ClientID: 100 },
        { SeatID: 2, ClientID: 200 }
      ],
      100
    )
    const config = SpellExtendConfig.GetInstance()
    config.PingJianDic.set(101, { id: 101, name: '战功百胜' })

    handleRoleOptTargetNtf({
      SpellID: 3911,
      Type: 28,
      SeatID: 1,
      SrcSeatID: 2,
      Params: [1, 0, 1, 101, 301]
    })

    handleRoleOptTargetNtf({
      SpellID: 3911,
      Type: 29,
      SeatID: 1,
      SrcSeatID: 1,
      Params: [1, 0, 1, 101, 301]
    })

    expect(renderPingJianWindow).not.toHaveBeenCalled()
  })

  it('择行 3854 在主视角收到 Type 29 通知时经 TS 插件揭示目标手牌', () => {
    defaultRoom!.setMySeatID(1)
    handleRoleOptTargetNtf({
      SpellID: 3854,
      Type: 29,
      SeatID: 1,
      targetSeatID: 3,
      Param: 3,
      Params: [41, 10, 109]
    })

    expect(revealTrackerCards).toHaveBeenCalledOnce()
    expect(revealTrackerCards).toHaveBeenCalledWith({ type: 'player', seatID: 3 }, [41, 10, 109])
  })
})
