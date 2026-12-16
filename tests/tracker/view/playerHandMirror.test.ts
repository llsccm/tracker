import { describe, expect, it, vi } from 'vitest'
import { createTestRoom, getCard } from '../helpers/room'
import { createReadyControllerHarness } from '../helpers/trackerController'

describe('主视角确定手牌领域投影', () => {
  it('座位 0 的确定手牌无需挂载视图即可发布，候选手牌不进入镜像', () => {
    const { room } = createTestRoom({ cardIDs: [11, 12], seatIDs: [0, 1], currentUserID: 0 })
    const listener = vi.fn()
    room.mainHand.subscribe(listener)
    getCard(room, 11)!.bindTo(0, 'hand')
    getCard(room, 12)!.bindTo([0, 1], 'hand')
    room.resolveConstraints()
    expect(room.mainHand.snapshot).toEqual([11])
    expect(listener).toHaveBeenCalledOnce()
    room.resolveConstraints()
    expect(listener).toHaveBeenCalledOnce()
  })

  it('主手牌转移和多席位候选收敛后按稳定实体顺序同步', () => {
    const { room } = createTestRoom({ cardIDs: [11, 12], seatIDs: [1, 2] })
    const first = getCard(room, 11)!
    const second = getCard(room, 12)!
    first.bindTo([1, 2], 'hand')
    second.bindTo(1, 'hand')
    room.resolveConstraints()
    expect(room.mainHand.snapshot).toEqual([12])
    first.setSeats([1])
    room.resolveConstraints()
    expect(room.mainHand.snapshot).toEqual([11, 12])
    room.getZone('discard').add(second)
    room.resolveConstraints()
    expect(room.mainHand.snapshot).toEqual([11])
  })

  it('取消订阅后不再接收变化，销毁会清除快照', () => {
    const { room } = createTestRoom({ cardIDs: [11], seatIDs: [1] })
    const listener = vi.fn()
    const unsubscribe = room.mainHand.subscribe(listener)
    unsubscribe()
    getCard(room, 11)!.bindTo(1, 'hand')
    room.resolveConstraints()
    expect(listener).not.toHaveBeenCalled()
    room.destroy()
    expect(room.mainHand.snapshot).toBeNull()
  })

  it('控制器切局保留应用订阅，新局再次发布且旧局不再驱动通知', () => {
    const { controller, room } = createReadyControllerHarness({ cardIDs: [11], seatIDs: [1] })
    const listener = vi.fn()
    const unsubscribe = controller.subscribeMainHandCardIDs(listener)
    getCard(room, 11)!.bindTo(1, 'hand')
    room.resolveConstraints()
    expect(controller.getMainHandCardIDs()).toEqual([11])
    controller.initTrackerRoom()
    controller.registerTrackerPlayers([{ SeatID: 1, ClientID: 100 }], 100)
    controller.initTrackerDeck([12])
    const next = controller.getTrackerRoom()!
    listener.mockClear()
    getCard(next, 12)!.bindTo(1, 'hand')
    next.resolveConstraints()
    expect(controller.getMainHandCardIDs()).toEqual([12])
    expect(listener).toHaveBeenCalledOnce()
    room.mainHand.refresh()
    expect(listener).toHaveBeenCalledOnce()
    unsubscribe()
    controller.destroyTrackerRoom()
    expect(controller.getMainHandCardIDs()).toBeNull()
  })
  it('控制器更新主视角后立即读取新座位确定手牌，无需下一次移动', () => {
    const { controller, room } = createReadyControllerHarness({ cardIDs: [11, 12] })
    getCard(room, 11)!.bindTo(1, 'hand')
    getCard(room, 12)!.bindTo(2, 'hand')
    room.resolveConstraints()
    expect(controller.getMainHandCardIDs()).toEqual([11])
    controller.setTrackerMySeatID(2, { overwrite: true })
    expect(controller.getMainHandCardIDs()).toEqual([12])
  })
})
