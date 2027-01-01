import { describe, expect, it } from 'vitest'
import { POKER_PILE_IDS, countPokerRanks, decodePokerCardId } from '@/utils/pokerCard'

describe('poker 牌 ID', () => {
  it.each([
    [10600, 1, 6, 0, 1, '6', '♠6'],
    [21002, 2, 10, 2, 3, '10', '♥10'],
    [30902, 3, 9, 2, 3, '9', '♣9'],
    [41300, 4, 13, 0, 1, 'K', '♦K'],
    [11400, 1, 14, 0, 1, 'A', '♠A'],
    [31500, 3, 15, 0, 1, '2', '♣2'],
    [31501, 3, 15, 1, 2, '2', '♣2'],
    [31502, 3, 15, 2, 3, '2', '♣2'],
    [31503, 3, 15, 3, 4, '2', '♣2'],
    [51600, 5, 16, 0, 1, 'SJ', '小王'],
    [51700, 5, 17, 0, 1, 'BJ', '大王']
  ])('解析 %i 的花色、点数和牌堆', (cardId, suit, point, pileCode, pileId, rank, text) => {
    expect(decodePokerCardId(cardId)).toEqual({ cardId, suit, point, pileCode, pileId, rank, text })
  })

  it('0 表示尚未公开身份，不解析成具体牌', () => {
    expect(decodePokerCardId(0)).toBeNull()
  })
})

describe('poker 分牌堆统计', () => {
  it('尚未公开身份时，三个牌堆的已知牌计数均为零', () => {
    for (const pileId of Object.values(POKER_PILE_IDS)) {
      const counts = countPokerRanks([], pileId)
      expect(Object.values(counts).every((count) => count === 0)).toBe(true)
    }
  })

  it('同花色同点数的 00、02 牌独立计数，重复公开同一 ID 只扣一次', () => {
    const seenIds = [31500, 31502, 31500, 30902, 51700]
    const firstPile = countPokerRanks(seenIds, POKER_PILE_IDS.FIRST)
    const copyPile = countPokerRanks(seenIds, POKER_PILE_IDS.COPY)

    expect(firstPile).toMatchObject({ 2: 1, 9: 0, BJ: 1 })
    expect(copyPile).toMatchObject({ 2: 1, 9: 1, BJ: 0 })
  })

  it('同花色同点数的 00、01、02 分堆计数，重复公开只计一次', () => {
    const seenIds = [31500, 31501, 31502, 30902, 31501, 31502]
    expect(countPokerRanks(seenIds, POKER_PILE_IDS.FIRST)).toMatchObject({ 2: 1, 9: 0 })
    expect(countPokerRanks(seenIds, POKER_PILE_IDS.SECOND)).toMatchObject({ 2: 1, 9: 0 })
    expect(countPokerRanks(seenIds, POKER_PILE_IDS.COPY)).toMatchObject({ 2: 1, 9: 1 })
  })

  it('只公开非 00 后缀的牌时，第一牌堆的已知计数保持为零', () => {
    const counts = countPokerRanks([30901, 21002, 31503], POKER_PILE_IDS.FIRST)
    expect(counts).toEqual(countPokerRanks([], POKER_PILE_IDS.FIRST))
  })
})
