import { describe, expect, it, vi } from 'vitest'
import { createTestRoom, getCard } from '../helpers/room'

describe('公共区模糊明牌领域投影', () => {
  it('增量同步合并所有手牌候选，后续读取复用完整索引', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2], seatIDs: [1, 2] })
    getCard(room, 1)!.bindTo([1, 2], 'hand')
    room.resolveConstraints()
    getCard(room, 2)!.bindTo([1, 2], 'hand')
    room.resolveConstraints()
    const filter = vi.spyOn(room.cards, 'filter')
    expect(room.ambiguousKnownIndex.getPublicFieldCandidateCards().map((card) => card.id)).toEqual([
      1, 2
    ])
    expect(filter).not.toHaveBeenCalled()
  })

  it('候选进入弃牌堆后退出公共候选投影', () => {
    const { room } = createTestRoom({ cardIDs: [1], seatIDs: [1, 2] })
    const card = getCard(room, 1)!
    card.bindTo([1, 2], 'hand')
    room.resolveConstraints()
    room.getZone('discard').add(card)
    room.resolveConstraints()
    expect(room.ambiguousKnownIndex.getPublicFieldCandidateCards()).toEqual([])
  })

  it('事件溢出后由索引重建保留全部候选，无需整局脏集合', () => {
    const { room } = createTestRoom({ cardIDs: [1, 2], seatIDs: [1, 2] })
    const first = getCard(room, 1)!
    first.bindTo([1, 2], 'hand')
    room.resolveConstraints()
    getCard(room, 2)!.bindTo([1, 2], 'hand')
    for (let index = 0; index < 501; index++)
      room.notifyCardChanged(first, { type: 'test-overflow' })
    room.resolveConstraints()
    expect(room.ambiguousKnownIndex.getPublicFieldCandidateCards().map((card) => card.id)).toEqual([
      1, 2
    ])
    room.destroy()
    expect(room.dirtyCardEvents).toEqual([])
  })
})
