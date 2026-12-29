import type { Room } from '@/tracker/Room'
import type { NormalizedMoveEvent } from '@/tracker/types'
import { protocolMove } from '../helpers/trackerController'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { normalizeMoveEvent } from '@/tracker/protocol/MoveEventNormalizer'
import { createTestRoom } from '../helpers/room'

function createRoom() {
  return createTestRoom({ cardIDs: [1, 2, 3], materializeDeckIdentities: false }).room
}

function createEvent() {
  return normalizeMoveEvent(
    protocolMove({
      FromZone: 1,
      ToZone: 5,
      ToID: 1,
      CardIDs: [1],
      CardCount: 1,
      SpellID: 42
    })
  )
}

describe('Room 移动事件装饰', () => {
  it('装饰入口只接收完整归一化事件', () => {
    expectTypeOf<Parameters<Room['decorateMoveEvent']>[0]>().toEqualTypeOf<NormalizedMoveEvent>()
  })

  it('插件按注册顺序执行并去重重复技能', () => {
    const room = createRoom()
    const calls: string[] = []
    room.registerSkillPlugin({ id: 'wildcard', decorateMove: () => void calls.push('wildcard') })
    room.registerSkillPlugin({
      id: 'shared',
      spellIDs: [42, 99, 42],
      decorateMove: () => void calls.push('shared')
    })
    room.registerSkillPlugin({ id: 'lifecycle', spellIDs: [42], onCardsRevealed: vi.fn() })
    room.registerSkillPlugin({
      id: 'later',
      spellIDs: [42],
      decorateMove: () => void calls.push('later')
    })

    room.decorateMoveEvent(createEvent())
    expect(calls).toEqual(['wildcard', 'shared', 'later'])
  })

  it('先执行通配插件，再按技能顺序执行，同技能入口去重', () => {
    const room = createRoom()
    const calls: string[] = []
    room.registerSkillPlugin({
      id: 'wildcard',
      decorateMove: (event, currentRoom) => {
        expect(currentRoom).toBe(room)
        calls.push('*')
        return { ...event, options: { ...event.options, combinationID: 'wildcard' } }
      }
    })
    room.registerSkillPlugin({
      id: '42-first',
      spellIDs: [42],
      decorateMove: (event) => {
        expect(event.options.combinationID).toBe('wildcard')
        calls.push('42:first')
      }
    })
    room.registerSkillPlugin({
      id: '42-second',
      spellIDs: [42],
      decorateMove: () => {
        calls.push('42:second')
      }
    })
    room.registerSkillPlugin({
      id: '99',
      spellIDs: [99],
      decorateMove: (event) => {
        calls.push('99')
        return event
      }
    })

    let event = createEvent()
    event = { ...event, to: { type: 'player', seatID: 1, subZone: 'mark', markSpellID: 42 } }
    const decorated = room.decorateMoveEvent(event)
    expect(calls).toEqual(['*', '42:first', '42:second'])
    expect(decorated.options.combinationID).toBe('wildcard')

    calls.length = 0
    event = { ...event, to: { type: 'player', seatID: 1, subZone: 'mark', markSpellID: 99 } }
    room.decorateMoveEvent(event)
    expect(calls).toEqual(['*', '42:first', '42:second', '99'])
  })

  it('完整协议与领域修正分离，装饰时不重写原始协议字段', () => {
    const room = createRoom()
    let event = normalizeMoveEvent(
      protocolMove({
        CardIDs: [1],
        CardCount: 1,
        SpellID: 42,
        MoveType: 7
      })
    )
    event.cardIDs = [2]
    event.cardCount = 3
    event = { ...event, to: { type: 'player', seatID: 1, subZone: 'mark', markSpellID: 99 } }
    const calls: number[] = []
    room.registerSkillPlugin({
      id: 'spell-42',
      spellIDs: [42],
      decorateMove: () => {
        calls.push(42)
      }
    })
    room.registerSkillPlugin({
      id: 'spell-99',
      spellIDs: [99],
      decorateMove: () => {
        calls.push(99)
      }
    })

    const decorated = room.decorateMoveEvent(event)
    expect(decorated.protocol).toBe(event.protocol)
    expect(decorated.protocol).toMatchObject({
      CardIDs: [1],
      CardCount: 1,
      SpellID: 42,
      MoveType: 7
    })
    expect(decorated.cardIDs).toEqual([2])
    expect(decorated.cardCount).toBe(3)
    expect(decorated.options).toBe(event.options)
    expect(decorated.raw).toBe(event.raw)
    expect(calls).toEqual([42, 99])
  })

  it('空返回保留上一事件，后续插件继续执行', () => {
    const room = createRoom()
    const event = createEvent()
    room.registerSkillPlugin({ id: 'undef', decorateMove: () => undefined })
    room.registerSkillPlugin({ id: 'null', decorateMove: () => null })
    room.registerSkillPlugin({
      id: 'mutate',
      spellIDs: [42],
      decorateMove: (nextEvent) => {
        expect(nextEvent).toBe(event)
        return { ...nextEvent, cardCount: 2 }
      }
    })

    expect(room.decorateMoveEvent(event).cardCount).toBe(2)
    expect(event.cardCount).toBe(1)
  })

  it('支持显式 priority 控制执行顺序，同优先级维持通配优先与注册顺序', () => {
    const room = createRoom()
    const calls: string[] = []
    room.registerSkillPlugin({
      id: 'late-specific',
      spellIDs: [42],
      priority: 10,
      decorateMove() {
        calls.push('late-specific')
      }
    })
    room.registerSkillPlugin({
      id: 'default-wildcard',
      decorateMove() {
        calls.push('default-wildcard')
      }
    })
    room.registerSkillPlugin({
      id: 'default-specific',
      spellIDs: [42],
      decorateMove() {
        calls.push('default-specific')
      }
    })
    room.registerSkillPlugin({
      id: 'early-specific',
      spellIDs: [42],
      priority: -5,
      decorateMove() {
        calls.push('early-specific')
      }
    })

    room.decorateMoveEvent(createEvent())
    expect(calls).toEqual([
      'early-specific',
      'default-wildcard',
      'default-specific',
      'late-specific'
    ])
  })

  it('销毁后不再触发已注册插件，不影响其他 Room', () => {
    const room = createRoom()
    const otherRoom = createRoom()
    const destroyedPlugin = vi.fn()
    const activePlugin = vi.fn()
    room.registerSkillPlugin({ id: 'p1', spellIDs: [42], decorateMove: destroyedPlugin })
    otherRoom.registerSkillPlugin({ id: 'p2', spellIDs: [42], decorateMove: activePlugin })

    room.destroy()
    room.decorateMoveEvent(createEvent())
    otherRoom.decorateMoveEvent(createEvent())
    expect(destroyedPlugin).not.toHaveBeenCalled()
    expect(activePlugin).toHaveBeenCalledOnce()
  })
})
