import { describe, expect, it } from 'vitest'
import { GameState } from '@/tracker/Game'
import {
  applyGameStateEffects,
  shaCounter,
  useCounter,
  drawCounter
} from '@/runtime/gameStateEffects'

describe('外围局流计数与生命周期', () => {
  it('注入规则按前一行动座位清理回合计数，轮次清理博图', () => {
    const game = new GameState()
    game.setLifecycleListener((event) => applyGameStateEffects(game, event))
    game.currentID = 3
    Object.defineProperty(game, 'myID', { value: 3 })
    shaCounter(game)
    useCounter(game)
    drawCounter(game, 2)
    drawCounter(game, 3)
    game.setSpellState(2143, new Set([1]))
    game.setSpellState(3090, 2)

    expect(game.getSpellState('三板斧')).toBe(1)
    expect(game.getSpellState('手到擒来')).toBe(1)
    expect(game.getSpellState('神龙摆尾')).toBe(5)
    expect(game.getSpellState('多多益善')).toBe(2)
    game.enter(0, 4)
    expect(game.getSpellState('手到擒来')).toBe(0)
    expect(game.getSpellState('多多益善')).toBe(0)
    expect(game.getSpellState(2143)).toBeUndefined()
    expect(game.getSpellState(3090)).toBe(2)
    game.setTurn(2)
    expect(game.getSpellState(3090)).toBeUndefined()
    expect(game.getSpellState('三板斧')).toBe(1)
    expect(game.getSpellState('神龙摆尾')).toBe(5)
    game.beginPlayback()
    expect(game.stateStoreView.size).toBe(0)
  })

  it('未注入外围规则的纯 GameState 仅维护时间与状态仓库', () => {
    const game = new GameState()
    game.setSpellState(2143, 1)
    game.setSpellState(3090, 2)
    game.enter(0, 1)
    game.setTurn(2)
    expect(game.getSpellState(2143)).toBe(1)
    expect(game.getSpellState(3090)).toBe(2)
    expect(game.currentID).toBe(1)
    expect(game.turn).toBe(2)
    expect(game.round).toBe(0)
  })
})
