import { describe, expect, it } from 'vitest'
import { DirtyCardLog } from '@/tracker/projection/DirtyCardLog'
import { createTestRoom } from '../helpers/room'

describe('DirtyCardLog 增量游标', () => {
  it('消费者独立消费尾部后缀，相同实体去重且不清除其他消费者的输入', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2] })
    const log = new DirtyCardLog()
    const start = log.cursor
    for (let index = 0; index < 499; index++) log.append(room.cards[0], { type: 'old' })
    const recent = log.cursor
    log.append(room.cards[1], { type: 'new' })
    expect(log.consume(recent).events.map((event) => event.detail.type)).toEqual(['new'])
    expect(log.consume(start).events).toHaveLength(500)
    expect(log.consume(start).cards).toEqual(new Set(room.cards))
    expect(log.consume(log.cursor).events).toEqual([])
  })

  it('缓冲溢出和同序号重置均要求消费者重建', () => {
    const { room } = createTestRoom({ cardIDs: [1] })
    const log = new DirtyCardLog(2)
    const start = log.cursor
    for (let index = 0; index < 3; index++) log.append(room.cards[0], {})
    expect(log.consume(start).overflowed).toBe(true)
    const cursor = log.cursor
    log.reset()
    for (let index = 0; index < 3; index++) log.append(room.cards[0], {})
    expect(log.consume(cursor).overflowed).toBe(true)
  })

  it('单条尾部变化不会访问日志中部的已消费事件', () => {
    const { room } = createTestRoom({ cardIDs: [1] })
    const log = new DirtyCardLog()
    for (let index = 0; index < 499; index++) log.append(room.cards[0], {})
    const cursor = log.cursor
    log.append(room.cards[0], { type: 'tail' })
    Object.defineProperty(log.events, 250, {
      get() {
        throw new Error('不应访问已消费事件')
      }
    })
    expect(log.consume(cursor).events[0].detail.type).toBe('tail')
  })

  it('嵌套写入合并事件并保留全部旧座位，异常后仍发布已发生的变化', () => {
    const { room } = createTestRoom({ cardIDs: [1] })
    const log = new DirtyCardLog()
    const start = log.cursor
    expect(() =>
      log.batch(() => {
        log.append(room.cards[0], {
          type: 'owner',
          previousSeats: [0, 1],
          previousOwner: 0,
          nextOwner: 2
        })
        log.batch(() => log.append(room.cards[0], { type: 'candidates', previousSeats: [2, 3] }))
        log.append(room.cards[0], { type: 'status' }, true)
        throw new Error('failed')
      })
    ).toThrow('failed')
    const changes = log.consume(start)
    expect(changes.events).toHaveLength(1)
    expect(changes.events[0].detail.previousSeats).toEqual([0, 1, 2, 3])
    expect(changes.cards.has(room.cards[0])).toBe(true)
  })

  it('纯公共状态变化进入计数器消费集，跳过玩家与候选投影', () => {
    const { room } = createTestRoom({ cardIDs: [1] })
    const log = new DirtyCardLog()
    const cursor = log.cursor
    log.append(room.cards[0], {}, true)
    expect(log.consume(cursor).cards.size).toBe(0)
    expect(log.consume(cursor).statusCards).toEqual(new Set(room.cards))
  })
})
