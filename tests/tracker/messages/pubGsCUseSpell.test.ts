import { beforeEach, describe, expect, it, vi } from 'vitest'

const { dispatchSkillProtocolEvent, spellState, game } = vi.hoisted(() => {
  const spellState = new Map<number, number>()
  return {
    dispatchSkillProtocolEvent: vi.fn(),
    spellState,
    game: {
      myID: 3,
      currentID: 3,
      phase: 4,
      getSpellState: (spellID: number) => spellState.get(spellID),
      setSpellState: (spellID: number, value: number) => spellState.set(spellID, value)
    }
  }
})

vi.mock('@/tracker', () => ({ Game: game }))
vi.mock('@/tracker/runtime/browser', () => ({ tracker: { dispatchSkillProtocolEvent } }))
vi.mock('@/config', () => ({ CardConfig: {} }))
vi.mock('@/runtime/gameAdapter', () => ({ laya: {} }))
vi.mock('@/utils', () => ({ setSuitRecord: vi.fn() }))

import { handleUseSpell } from '@/handler/PubGsCUseSpell'

describe('PubGsCUseSpell 接收入口', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    spellState.clear()
    game.phase = 4
  })

  it('震寰发送消息不进入技能协议分发', () => {
    handleUseSpell({ SpellID: 7180, SeatID: 3, Params: [30, 0], isSend: 1 })

    expect(dispatchSkillProtocolEvent).not.toHaveBeenCalled()
  })
})
