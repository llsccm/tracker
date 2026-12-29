import type { GameLifecycleEvent, GameState } from '@/tracker/Game'

/** 外围战法/技能的生命周期规则，不进入记牌领域状态机。 */
export function applyGameStateEffects(game: GameState, event: GameLifecycleEvent): void {
  if (event.type === 'turn') {
    game.deleteSpellState(3090)
    return
  }
  if (event.type !== 'enter' || event.round !== 0) return

  if (event.previousSeatID === game.myID) {
    game.setSpellState('手到擒来', 0)
    game.setSpellState('多多益善', 0)
  }
  game.deleteSpellState(2143)
}

export function shaCounter(game: GameState): void {
  game.setSpellState('三板斧', (game.getSpellState<number>('三板斧') || 0) + 1)
}

export function useCounter(game: GameState): void {
  game.setSpellState('手到擒来', (game.getSpellState<number>('手到擒来') || 0) + 1)
}

export function drawCounter(game: GameState, count: number): void {
  game.setSpellState('神龙摆尾', (game.getSpellState<number>('神龙摆尾') || 0) + count)
  game.setSpellState('多多益善', (game.getSpellState<number>('多多益善') || 0) + 1)
}
