import { getSubZoneName } from '../candidate/subZoneCandidate'
import { getPlayerLocationCandidates } from '../candidate/locationCandidate'
import type { Card } from '../model/Card'
import type { AmbiguousKnownIndex } from '../projection/AmbiguousKnownIndex'
import type { SeatID } from '../types/primitives'

interface CardDescriptionContext {
  ambiguousKnownIndex: Pick<AmbiguousKnownIndex, 'describe'>
  formatSeatPrefix(seatID: SeatID): string
}

const publicLabels: Record<string, string> = {
  outside: '游戏外',
  pile: '牌堆',
  discard: '弃牌堆',
  exile: '销毁',
  exchange: '交换临时区',
  process: '处理区'
}

export function getCardLocationDescription(card: Card, context: CardDescriptionContext): string {
  if (card.suspended) return '位置发散，暂停追踪'
  const ambiguousDescription = context.ambiguousKnownIndex.describe(card.id)
  if (ambiguousDescription) return ambiguousDescription
  if (card.location === 'popup') return `弹窗区 ${card.popupSpaceID}`
  if (card.location !== 'player') return publicLabels[card.location] ?? '未知'
  const playerCandidates = getPlayerLocationCandidates(card.locationCandidates)
  if (playerCandidates.length > 0) {
    return playerCandidates
      .map(
        (candidate) =>
          `${context.formatSeatPrefix(candidate.seatID)}${getSubZoneName(candidate.subZone)}`
      )
      .join('/')
  }
  if (card.subZone === null) return '未知'
  const zoneName = getSubZoneName(card.subZone)
  return Array.from(card.seats, (seatID) => `${context.formatSeatPrefix(seatID)}${zoneName}`).join(
    '/'
  )
}
