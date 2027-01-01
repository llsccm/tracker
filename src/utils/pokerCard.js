export const POKER_PILE_IDS = { FIRST: 1, SECOND: 2, COPY: 3 }

export const POKER_RANK_ORDER = [
  'BJ',
  'SJ',
  '2',
  'A',
  'K',
  'Q',
  'J',
  '10',
  '9',
  '8',
  '7',
  '6',
  '5',
  '4',
  '3'
]

export const POKER_RANK_LABELS = Object.fromEntries(
  POKER_RANK_ORDER.map((rank) => [rank, { SJ: '小王', BJ: '大王' }[rank] || rank])
)

const SUIT_SYMBOLS = { 1: '♠', 2: '♥', 3: '♣', 4: '♦' }
const POINT_RANKS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: 'SJ', 17: 'BJ' }

export function getPokerCardFace(suit, point) {
  const rank = POINT_RANKS[point] || String(point)
  if (!POKER_RANK_ORDER.includes(rank)) return null

  const suitSymbol = rank === 'SJ' || rank === 'BJ' ? '' : SUIT_SYMBOLS[suit] || ''
  return { rank, text: `${suitSymbol}${POKER_RANK_LABELS[rank]}` }
}

// 后缀 00 为初始发牌堆，01 为随机额外摸牌堆，02 为复制牌堆；完整 ID 才是牌的身份。
export function decodePokerCardId(cardId) {
  if (!(cardId > 0)) return null

  const suit = Math.floor(cardId / 10000)
  const point = Math.floor(cardId / 100) % 100
  const pileCode = cardId % 100
  const pileId = pileCode + 1
  const face = getPokerCardFace(suit, point)
  if (!face) return null

  return {
    cardId,
    suit,
    point,
    pileCode,
    pileId,
    ...face
  }
}

// 按牌堆统计已公开身份，重复公开同一完整 ID 只计一次。
export function countPokerRanks(cardIds, pileId) {
  const counts = Object.fromEntries(POKER_RANK_ORDER.map((rank) => [rank, 0]))

  for (const cardId of new Set(cardIds)) {
    const card = decodePokerCardId(cardId)
    if (!card || card.pileId !== pileId) continue
    counts[card.rank] += 1
  }

  return counts
}
