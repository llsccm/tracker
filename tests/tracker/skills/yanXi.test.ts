import { getPileIdentitySnapshot } from '@/tracker/PileIdentityLedger'
import { describe, expect, it } from 'vitest'
import { normalizeMoveEvent } from '@/tracker/protocol/MoveEventNormalizer'
import { POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import type { RawMoveCardEvent } from '@/tracker/types'
import {
  createErrorSpy,
  protocolMove,
  createReadyControllerHarness
} from '../helpers/trackerController'
import { assertPileIdentityLedgerConsistency } from '@/tracker/room/diagnostics'
import { hasSkillState } from '@/tracker/room/RoomBase'
import { hasGameState } from '@/tracker/Game'

function setupYanXi(topIDs: number[] = [1, 2, 3], isGuoZhan = false) {
  const errorSpy = createErrorSpy()
  const { controller, gameState, room } = createReadyControllerHarness({
    players: [1, 4, 7].map((seat) => ({ SeatID: seat, ClientID: seat })),
    currentUserID: 1,
    cardIDs: Array.from({ length: 20 }, (_, index) => index + 1)
  })
  controller.syncTrackerMove(protocolMove({ ToID: 4, CardIDs: [19] }))
  if (topIDs.length > 0) {
    controller.revealTrackerCardsInZone({ id: 255, zone: 1 }, topIDs)
  }
  gameState.isGuoZhan = isGuoZhan
  return { controller, room, gameState, errorSpy }
}

function yanXiMove(fields: Partial<RawMoveCardEvent> = {}) {
  return protocolMove({
    CardIDs: [],
    CardCount: 1,
    FromID: 255,
    FromZone: 1,
    FromPosition: POSITION_RANDOM,
    ToID: 7,
    ToZone: 5,
    ToPosition: POSITION_TOP,
    MoveType: 8,
    SpellID: 7017,
    ...fields
  })
}

function successMarker(toID = 7) {
  return yanXiMove({ FromID: 4, FromZone: 5, ToID: toID, CardIDs: [19] })
}

describe('宴戏成功批次与暗牌失败降级', () => {
  it('只知道两张牌都在堆顶范围时，成功批次取尽该范围仍可确认归属', () => {
    const { room, controller } = setupYanXi([])
    room.revealPublicCandidates([1, 2], {
      type: 'public',
      zone: 'pile',
      position: 'top',
      count: 2,
      label: null
    })
    controller.syncTrackerMove(successMarker())
    controller.syncTrackerMove(yanXiMove())
    expect(room.getPlayerHandCardIDs(7)).toEqual([19])
    controller.syncTrackerMove(yanXiMove())
    expect(room.getPlayerHandCardIDs(7).sort((a, b) => a - b)).toEqual([1, 2, 19])
    expect(assertPileIdentityLedgerConsistency(room)).toEqual([])
  })

  it.each([{ topIDs: [] }, { topIDs: [1] }, { topIDs: [1, 2] }, { topIDs: [1, 2, 3] }])(
    '成功时收齐原牌顶两张，只获得第一张时保留两个去向，原端点为 $topIDs',
    ({ topIDs }) => {
      const { controller, room, errorSpy } = setupYanXi(topIDs)
      const pile = room.zones.get('pile')!
      const originalTop = pile.cards.slice(-2).reverse()
      const remainingPile = pile.cards.slice(0, -2)
      const entityCount = room.cards.length
      controller.syncTrackerMove(successMarker())
      const moves = [yanXiMove(), yanXiMove()]

      moves.forEach((move, index) => {
        controller.syncTrackerMove(move)
        if (index === 0 && topIDs.length >= 2) {
          expect(room.getPlayerHandCardIDs(7)).toEqual([19])
          expect(
            room
              .getPlayer(7)!
              .candidateHandCards.map((card) => card.id)
              .sort()
          ).toEqual([1, 2])
        }
        expect(assertPileIdentityLedgerConsistency(room, 'yanxi:success')).toEqual([])
        expect(move.FromPosition).toBe(POSITION_RANDOM)
        expect(move.CardIDs).toEqual([])
      })

      expect(pile.cards).toEqual(remainingPile)
      expect(originalTop.every((card) => card.owner === 7)).toBe(true)
      expect(room.getPlayer(7)!.observedHandCount).toBe(3)
      expect(room.cards).toHaveLength(entityCount)
      expect(hasSkillState(room, 7017)).toBe(false)
      topIDs.slice(0, 2).forEach((id) => {
        expect(room.getPlayerHandCardIDs(7)).toContain(id)
        expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).not.toContain(
          id
        )
      })
      expect(errorSpy).not.toHaveBeenCalled()
    }
  )

  it('成功分支优先使用协议公开的 ID，不改写原消息', () => {
    const { controller, room, errorSpy } = setupYanXi([])
    const pileCount = room.zones.get('pile')!.cards.length
    controller.syncTrackerMove(successMarker())
    const first = yanXiMove({ CardIDs: [1] })
    const second = yanXiMove({ CardIDs: [2] })
    controller.syncTrackerMove(first)
    controller.syncTrackerMove(second)

    expect(room.getPlayerHandCardIDs(7)).toEqual(expect.arrayContaining([19, 1, 2]))
    expect(room.zones.get('pile')!.cards).toHaveLength(pileCount - 2)
    expect(first.CardIDs).toEqual([1])
    expect(first.FromPosition).toBe(POSITION_RANDOM)
    expect(hasSkillState(room, 7017)).toBe(false)
    expect(assertPileIdentityLedgerConsistency(room, 'yanxi:known-success')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([{ cardIDs: [] }, { cardIDs: [0] }])(
    '失败且无真实 ID $cardIDs 时仅匿名化原前两槽，不影响原第三张',
    ({ cardIDs }) => {
      const { controller, room, errorSpy } = setupYanXi()
      const pile = room.zones.get('pile')!
      const top = pile.cards.slice(-2)
      const third = pile.cards.at(-3)!
      const pileCount = pile.cards.length
      const entityCount = room.cards.length

      controller.syncTrackerMove(yanXiMove({ CardIDs: cardIDs }))

      expect(top.every((card) => card.isAnonymous)).toBe(true)
      expect(room.cardIndex.get(1)?.seats.has(7)).toBe(true)
      expect(room.cardIndex.get(2)?.seats.has(7)).toBe(true)
      expect(room.getPlayer(7)!.knownHandCards).toHaveLength(0)
      expect(room.cardIndex.get(3)).toBe(third)
      expect(third.isKnown).toBe(true)
      expect(third.location).toBe('pile')
      expect(pile.cards).toHaveLength(pileCount - 1)
      expect(room.getPlayer(7)!.observedHandCount).toBe(1)
      expect(room.getPlayerHandCardIDs(7)).toEqual([])
      expect(room.cards).toHaveLength(entityCount)
      expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([3])
      expect(assertPileIdentityLedgerConsistency(room, 'yanxi:hidden-failure')).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
    }
  )

  it('前两槽仅一张明牌时不向更深处寻找第二张明牌', () => {
    const { controller, room, errorSpy } = setupYanXi()
    const pile = room.zones.get('pile')!
    const first = pile.cards.at(-1)!
    const third = pile.cards.at(-3)!
    // 先取得原第二张，再随机回堆，构造“暗、明、明”的牌顶。
    controller.syncTrackerMove(protocolMove({ ToID: 1, CardIDs: [2] }))
    controller.syncTrackerMove(
      protocolMove({
        FromID: 1,
        FromZone: 5,
        ToID: 255,
        ToZone: 1,
        CardIDs: [2],
        MoveType: 19,
        ToPosition: POSITION_RANDOM
      })
    )
    // 随机回堆的匿名槽在最顶，原第一张在第二槽，第三张在范围之外。
    expect(pile.cards.at(-2)).toBe(first)
    expect(pile.cards.at(-3)).toBe(third)

    controller.syncTrackerMove(yanXiMove())

    expect(first.isAnonymous).toBe(true)
    expect(third.id).toBe(3)
    expect(third.isKnown).toBe(true)
    expect(assertPileIdentityLedgerConsistency(room, 'yanxi:one-known')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([1, 7])('失败但公开 CardID 时不因观察者座位 %s 清除其他明牌', (mySeat) => {
    const { controller, room, errorSpy } = setupYanXi()
    room.setMySeatID(mySeat)
    const top = room.cardIndex.get(1)!
    const third = room.cardIndex.get(3)!
    controller.syncTrackerMove(yanXiMove({ CardIDs: [2] }))

    expect(room.getPlayerHandCardIDs(7)).toContain(2)
    expect(top.location).toBe('pile')
    expect(top.isKnown).toBe(true)
    expect(third.isKnown).toBe(true)
    expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([1, 3])
    expect(assertPileIdentityLedgerConsistency(room, 'yanxi:known-failure')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it.each([
    { outcome: '成功', success: true, count: 2 },
    { outcome: '失败', success: false, count: 1 }
  ])('国战 $outcome 时，暗牌获得不参与身份或牌序推断', ({ success, count }) => {
    const { controller, room, errorSpy } = setupYanXi([1, 2, 3], true)
    const pile = room.zones.get('pile')!
    const top = pile.cards.slice(-3)
    const pileCount = pile.cards.length
    if (success) controller.syncTrackerMove(successMarker())
    for (let index = 0; index < count; index++) {
      controller.syncTrackerMove(yanXiMove())
      expect(pile.cards.slice(-3)).toEqual(top)
      expect(top.every((card) => card.isKnown)).toBe(true)
      expect(room.getPlayer(7)!.candidateHandCards).toHaveLength(0)
      expect(hasSkillState(room, 7017)).toBe(false)
    }
    expect(room.getPlayerHandCardIDs(7)).toEqual(success ? [19] : [])
    expect(room.getPlayer(7)!.observedHandCount).toBe(count + (success ? 1 : 0))
    expect(pile.cards).toHaveLength(pileCount - count)
    expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([1, 2, 3])
    expect(assertPileIdentityLedgerConsistency(room, 'yanxi:guozhan-untracked')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('国战成功的明牌协议仍精确获得指定 ID，不影响其他牌顶明牌', () => {
    const { controller, room, errorSpy } = setupYanXi([1, 2, 3], true)
    controller.syncTrackerMove(successMarker())
    controller.syncTrackerMove(yanXiMove({ CardIDs: [8] }))
    controller.syncTrackerMove(yanXiMove({ CardIDs: [9] }))

    expect(room.getPlayerHandCardIDs(7)).toEqual(expect.arrayContaining([19, 8, 9]))
    expect(getPileIdentitySnapshot(room.pileIdentityLedger).knownPileIdentityIDs).toEqual([1, 2, 3])
    expect(hasSkillState(room, 7017)).toBe(false)
    expect(assertPileIdentityLedgerConsistency(room, 'yanxi:guozhan-known')).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('成功额度耗尽后下一次暗牌获得按失败处理', () => {
    const { controller, room } = setupYanXi([1, 2, 3, 4, 5])
    controller.syncTrackerMove(successMarker())
    controller.syncTrackerMove(yanXiMove())
    controller.syncTrackerMove(yanXiMove())
    controller.syncTrackerMove(yanXiMove())

    expect(room.getPlayerHandCardIDs(7)).toEqual(expect.arrayContaining([19, 1, 2]))
    expect(room.cardIndex.get(3)?.seats.has(7)).toBe(true)
    expect(room.cardIndex.get(4)?.seats.has(7)).toBe(true)
    expect(room.cardIndex.get(5)!.isKnown).toBe(true)
    expect(assertPileIdentityLedgerConsistency(room, 'yanxi:next-failure')).toEqual([])
  })

  it('新的成功标记替换旧批次，Room 销毁后不保留状态', () => {
    const { room, controller, gameState } = setupYanXi()
    controller.syncTrackerMove(protocolMove({ CardIDs: [18], ToID: 4 }))
    controller.syncTrackerMove(successMarker())
    controller.syncTrackerMove({ ...successMarker(1), CardIDs: [18] })
    const next = room.decorateMoveEvent(normalizeMoveEvent(yanXiMove({ ToID: 1 })))
    expect(next.options.pileSelection).toEqual({ topCount: 2 })
    controller.syncTrackerMove(yanXiMove({ ToID: 1 }))
    expect(room.readSkillState(7017)).toMatchObject({ toSeatID: 1, remainingPileCards: 1 })
    room.destroy()
    expect(hasGameState(gameState, 'tracker', 7017)).toBe(false)
  })

  it('连续获得被其它技能打断后，下次宴戏重新从当前顶二选一', () => {
    const { room, controller } = setupYanXi()
    controller.syncTrackerMove(successMarker())
    controller.syncTrackerMove(yanXiMove())
    expect(room.readSkillState(7017)).toMatchObject({ remainingPileCards: 1 })
    controller.syncTrackerMove(
      protocolMove({ CardIDs: [19], FromZone: 5, FromID: 7, MoveType: 4, ToZone: 2, ToID: 255 })
    )
    expect(hasSkillState(room, 7017)).toBe(false)
    const next = room.decorateMoveEvent(normalizeMoveEvent(yanXiMove()))
    expect(next.options.pileSelection).toEqual({ topCount: 2 })
  })

  it('角色数据通知 DataID=8 且 Datas[0]=7017 时由宴戏插件自行清理状态', () => {
    const { room, controller } = setupYanXi()
    controller.syncTrackerMove(successMarker())
    expect(hasSkillState(room, 7017)).toBe(true)

    controller.dispatchSkillProtocolEvent({
      type: 'roleData',
      message: { DataID: 8, SeatID: 7, Datas: [7017] }
    })

    expect(hasSkillState(room, 7017)).toBe(false)
  })
})
