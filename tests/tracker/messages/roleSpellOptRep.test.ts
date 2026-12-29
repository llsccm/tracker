import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POSITION_BOTTOM } from '@/tracker/candidate/cardPositions'

const { revealTrackerCards, revealTrackerCardsInZone, setTrackerFirstHand, destroyPingJianWindow } =
  vi.hoisted(() => ({
    revealTrackerCards: vi.fn(),
    revealTrackerCardsInZone: vi.fn(),
    setTrackerFirstHand: vi.fn(),
    destroyPingJianWindow: vi.fn()
  }))

vi.mock('../../../src/tracker/runtime/browser', () => ({
  tracker: {
    dispatchSkillProtocolEvent(event) {
      const intents = Game.room?.dispatchSkillProtocolEvent?.(event) ?? []
      for (const intent of intents) {
        if (intent.type === 'reveal') revealTrackerCards(intent.target, intent.cardIDs)
        if (intent.type === 'revealInZone') {
          revealTrackerCardsInZone(intent.protocolZone, intent.cardIDs)
        }
      }
      return intents
    },
    revealTrackerCards,
    revealTrackerCardsInZone,
    setTrackerFirstHand
  }
}))

vi.mock('@/ui/PingJianWindow', () => ({
  destroyPingJianWindow
}))

import { handleRoleSpellOptRep } from '@/handler/CGsRoleSpellOptRep'
import { Game } from '@/tracker'
import { Room } from '@/tracker/Room'
import { getDuoQiState } from '@/tracker/skill/DuoQi'
import { registerDefaultMoveEventHandlers } from '@/tracker/skill/registerHandlers'

function seedJieLiBatch(
  room: Room,
  selection: { actorSeat: number; targetSeat: number; handCardIDs: number[]; pileCardIDs: number[] }
) {
  const handCards = selection.handCardIDs.map((id) => ({ id }))
  const pileSlots = selection.pileCardIDs.map((_, index) => ({ id: -(index + 1) }))
  const batch = {
    actorSeat: selection.actorSeat,
    targetSeat: selection.targetSeat,
    informationMode: 'production-limited',
    pileProtocolCardIDs: selection.pileCardIDs.slice(),
    pileSlots,
    handCards,
    selection: null as unknown,
    returnedToPile: false
  }
  room.setSkillState(3483, { batch })
  return { batch, handCards, pileSlots }
}

describe('CGsRoleSpellOptRep', () => {
  let defaultRoom: Room | null = null

  beforeEach(() => {
    revealTrackerCards.mockClear()
    revealTrackerCardsInZone.mockClear()
    setTrackerFirstHand.mockClear()
    destroyPingJianWindow.mockClear()
    Game.bindRoom(null)
    Game.deleteSpellState(361)
    Game.deleteSpellState(3731)
    Game.deleteSpellState(3911)
    Game.isGameStart = false
    Game.round = 0
    Game.phase = 0
    defaultRoom = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(defaultRoom)
  })

  afterEach(() => {
    defaultRoom?.destroy()
    defaultRoom = null
    Game.bindRoom(null)
  })

  it.each([
    {
      datas: [7, 6, 1, 48, 1, 110],
      selection: { actorSeat: 7, targetSeat: 6, handCardIDs: [48], pileCardIDs: [110] }
    },
    {
      datas: [0, 6, 1, 48, 1, 110],
      selection: { actorSeat: 0, targetSeat: 6, handCardIDs: [48], pileCardIDs: [110] }
    },
    {
      datas: [7, 0, 1, 48, 1, 110],
      selection: { actorSeat: 7, targetSeat: 0, handCardIDs: [48], pileCardIDs: [110] }
    },
    {
      datas: [3, 4, 2, 91, 158, 2, 124, 4],
      selection: { actorSeat: 3, targetSeat: 4, handCardIDs: [91, 158], pileCardIDs: [124, 4] }
    }
  ])('诫厉 Type 53 在目标视角解析两组牌 ID，支持 0 号座位：$datas', ({ datas, selection }) => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setMySeatID(selection.targetSeat)
    const { batch, handCards, pileSlots } = seedJieLiBatch(room, selection)
    Object.freeze(datas)

    handleRoleSpellOptRep({
      Datas: datas,
      SeatID: selection.actorSeat,
      SpellID: 3483,
      Type: 53
    })

    expect(batch.selection).toEqual({
      handToPileCards: handCards,
      pileToHandCardIDs: selection.pileCardIDs,
      pileToHandSlots: pileSlots
    })
    room.destroy()
  })

  it.each([7, 5])('诫厉 Type 53 在座位 %s 视角不处理目标座位 6 的选择', (mySeatID) => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setMySeatID(mySeatID)
    const { batch } = seedJieLiBatch(room, {
      actorSeat: 7,
      targetSeat: 6,
      handCardIDs: [48],
      pileCardIDs: [110]
    })

    handleRoleSpellOptRep({
      Datas: [7, 6, 1, 48, 1, 110],
      SeatID: 7,
      SpellID: 3483,
      Type: 53
    })

    expect(batch.selection).toBeNull()
    room.destroy()
  })

  it('诫厉其它回复类型不按 Type 53 解析', () => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setMySeatID(6)
    const { batch } = seedJieLiBatch(room, {
      actorSeat: 7,
      targetSeat: 6,
      handCardIDs: [48],
      pileCardIDs: [110]
    })

    handleRoleSpellOptRep({ Datas: [], SeatID: 7, SpellID: 3483, Type: 50 })

    expect(batch.selection).toBeNull()
    room.destroy()
  })

  it('Type 44 叫分回包不设置先手', () => {
    handleRoleSpellOptRep({
      Datas: [300],
      SeatID: 2,
      SpellID: 0,
      Type: 44
    })

    expect(setTrackerFirstHand).not.toHaveBeenCalled()
  })

  it('Type 45 地主结果播报当前不设置先手', () => {
    handleRoleSpellOptRep({
      Datas: [300, 1],
      SeatID: 2,
      SpellID: 0,
      Type: 45
    })

    expect(setTrackerFirstHand).not.toHaveBeenCalled()
  })

  it('Type 72 在开局时机创建结构化夺炁状态', () => {
    Game.isGameStart = true
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.registerPlayers([{ SeatID: 2, ClientID: 200 }], 200)
    room.initDeck([63, 125])

    handleRoleSpellOptRep({
      Datas: [63, 125, 0],
      SeatID: 2,
      SpellID: 0,
      Type: 72
    })

    const state = getDuoQiState(room)
    expect(state?.active).toBe(true)
    expect(Array.from(state?.allCardIDs ?? [])).toEqual([63, 125])
    room.destroy()
  })

  it('捷悟将 Datas 同步为对应座位的手牌明牌', () => {
    handleRoleSpellOptRep({
      Datas: [158, 2],
      SeatID: 2,
      SpellID: 3659,
      Type: 30
    })

    expect(revealTrackerCardsInZone).toHaveBeenCalledWith(
      { id: 2, zone: 5, pos: undefined },
      [158, 2]
    )
  })

  it('鹰视将 Type 30 的 Datas 作为牌堆顶可见牌同步', () => {
    handleRoleSpellOptRep({
      Datas: [158, 2, 63, 125],
      SeatID: 2,
      SpellID: 7009,
      Type: 30,
      className: 'CGsRoleSpellOptRep',
      data_count: 4
    })

    expect(revealTrackerCardsInZone).toHaveBeenCalledOnce()
    expect(revealTrackerCardsInZone).toHaveBeenCalledWith(
      { id: 255, zone: 1, pos: undefined },
      [158, 2, 63, 125]
    )
  })

  it('鹰视的其它回复类型不公开牌堆牌', () => {
    handleRoleSpellOptRep({
      Datas: [158, 2, 63, 125],
      SpellID: 7009,
      Type: 50
    })

    expect(revealTrackerCardsInZone).not.toHaveBeenCalled()
  })

  it('下书选择回复先于移动，只记录选项等待实际转移', () => {
    const room = new Room({ gameState: Game })
    registerDefaultMoveEventHandlers(room)
    room.setSkillState(361, {
      shownCardIDs: [108, 131, 49, 54, 78],
      targetSeatID: 4
    })

    handleRoleSpellOptRep({
      Datas: [2, 1],
      SeatID: 1,
      SpellID: 361,
      Type: 22,
      data_count: 2
    })

    expect(room.readSkillState(361)).toMatchObject({
      actorSeatID: 1,
      choice: 2,
      targetSeatID: 4
    })
    expect(revealTrackerCards).not.toHaveBeenCalled()
  })

  it('嚣翻按协议底部方向同步逆序后的 Datas', () => {
    handleRoleSpellOptRep({
      Datas: [158, 2, 63, 125],
      SeatID: 2,
      SpellID: 3336,
      Type: 50
    })

    expect(revealTrackerCardsInZone).toHaveBeenCalledWith(
      { id: 255, zone: 1, pos: POSITION_BOTTOM },
      [125, 63, 2, 158]
    )
  })

  it('评鉴 3911 Datas 为空时销毁窗口并清理存储数据', () => {
    defaultRoom!.registerPlayers([{ SeatID: 0, ClientID: 100 }], 100)
    Game.setSpellState(3911, [1, 0, 1, 101, 301])

    handleRoleSpellOptRep({
      Datas: [],
      SeatID: 0,
      SpellID: 3911,
      Type: 82
    })

    expect(destroyPingJianWindow).toHaveBeenCalledOnce()
    expect(Game.getSpellState(3911)).toBeUndefined()
  })

  it('评鉴 3911 保留成功数据、替换帮助数据为完整存储数据并移除干扰数据（样例 1）', () => {
    defaultRoom!.registerPlayers([{ SeatID: 0, ClientID: 100 }], 100)
    const storedParams = [
      5, 1, 4, 1192, 3503, 7, 10, 181, 93, 25, 29, 412, 717, 32, 35, 497, 236, 0, 24, 90, 52
    ]
    Game.setSpellState(3911, storedParams)

    const msg = {
      Datas: [1, 13, 31, 1225, 3539, 0, 1, 1],
      SeatID: 0,
      SpellID: 3911,
      Type: 82
    }

    handleRoleSpellOptRep(msg)

    expect(msg.Datas).toEqual([1, 13, 31, 1225, 3539, ...storedParams, 0])
  })

  it('评鉴 3911 保留成功数据、替换帮助数据为完整存储数据并移除干扰数据（样例 2）', () => {
    defaultRoom!.registerPlayers([{ SeatID: 0, ClientID: 100 }], 100)
    const storedParams = [
      5, 1, 4, 1192, 3503, 7, 10, 181, 93, 25, 29, 412, 717, 32, 35, 497, 236, 0, 24, 90, 52
    ]
    Game.setSpellState(3911, storedParams)

    const successPart = [2, 0, 24, 90, 52, 32, 35, 497, 236]
    const helpPart = [2, 32, 35, 497, 236, 0, 24, 90, 52]
    const disturbPart = [5, 10, 12, 15, 24, 20]
    const msg = {
      Datas: [...successPart, ...helpPart, ...disturbPart],
      SeatID: 0,
      SpellID: 3911,
      Type: 82
    }

    handleRoleSpellOptRep(msg)

    expect(msg.Datas).toEqual([...successPart, ...storedParams, 0])
  })

  it('评鉴 3911 若无存储数据则不修改原 Datas', () => {
    defaultRoom!.registerPlayers([{ SeatID: 0, ClientID: 100 }], 100)
    const originalDatas = [1, 13, 31, 1225, 3539, 0, 1, 1]
    const msg = {
      Datas: [...originalDatas],
      SeatID: 0,
      SpellID: 3911,
      Type: 82
    }

    handleRoleSpellOptRep(msg)

    expect(msg.Datas).toEqual(originalDatas)
  })
})
