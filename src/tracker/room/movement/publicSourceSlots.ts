import type { Card } from '@/tracker/model/Card'
import type { Zone } from '@/tracker/model/Zone'
import type { RoomContext } from '../contracts'
import type { PublicZoneName } from '@/tracker/types/primitives'
import { POSITION_TOP } from '@/tracker/candidate/cardPositions'
import { trackerLogger } from '@/utils/logger'

/** 置换与残留修复共用旧公共槽回补规则，连续牌顶明牌保持原顺序。 */
export function restorePublicSourceSlot(
  room: RoomContext,
  card: Card,
  placeholder: Card,
  oldLocation: PublicZoneName | 'suspended',
  keepPreviousPosition = false
): void {
  const zone = room.zones.get(oldLocation as PublicZoneName)
  const oldZoneCardCount = zone?.cards.length ?? null
  const oldZoneHasKnownCard = zone?.cards.includes(card) ?? false

  if (oldLocation === 'suspended') {
    // suspended 身份没有可回填的物理区域，因此来源占位必须退出玩家区。
    // 但正 ID 暗占位的身份仍可能对应牌堆/其它暗手牌，需先退回未定位身份池。
    const placeholderCardID = placeholder.id
    const releasedIdentityID = room.identity.releaseUnknownPlaceholderToOutside(
      placeholder,
      'restoreUnknownPlaceholderToPreviousPublicLocation:suspended'
    )
    if (import.meta.env.DEV && trackerLogger.enabled !== false) {
      trackerLogger.debug('暂停追踪来源占位置换后移出占位', {
        knownCardID: card.id,
        placeholderCardID,
        releasedIdentityID,
        oldLocation,
        keepPreviousPosition
      })
    }
    return
  }

  if (zone) {
    // 公共候选槽本来就是不确定位置，可以由占位继续承载；确定明牌槽则不能被占位污染。
    if (keepPreviousPosition) {
      placeholder.moveToPublicZone(oldLocation as PublicZoneName)
      zone.replaceCard(card, placeholder)
      return
    }

    zone.removeCard(card)
    // 确定明牌槽不能被占位污染；若牌堆顶已是连续明牌（如观虚刚展示的牌顶），
    // 占位必须插到该明牌段下方，否则会盖住端点明牌并制造“N 暗 + 牌顶明牌”的假象。
    if (oldLocation === 'pile') {
      insertUnknownPlaceholderIntoPile(zone, placeholder)
    } else {
      zone.add(placeholder, POSITION_TOP)
    }
    return
  }

  // 找不到旧公共区同样意味着占位失去位置职责；统一走身份释放入口，
  // 避免正 ID 暗占位变成 cardIndex 中永久不可见的 outside 身份。
  const placeholderCardID = placeholder.id
  const releasedIdentityID = room.identity.releaseUnknownPlaceholderToOutside(
    placeholder,
    'restoreUnknownPlaceholderToPreviousPublicLocation:missingZone'
  )
  if (trackerLogger.enabled !== false) {
    trackerLogger.warn('占位置换未回补公共区，已将占位移出追踪区', {
      knownCardID: card.id,
      placeholderCardID,
      releasedIdentityID,
      oldLocation,
      keepPreviousPosition,
      oldZoneCardCount,
      oldZoneCardCountAfter: null,
      oldZoneHasKnownCard
    })
  }
}

export function insertUnknownPlaceholderIntoPile(zone: Zone, placeholder: Card): void {
  const pileCards = zone.cards
  let knownTopCount = 0
  for (let i = pileCards.length - 1; i >= 0; i -= 1) {
    if (pileCards[i]?.isKnown === true) knownTopCount += 1
    else break
  }

  // 没有牌顶明牌段，或整堆都是明牌时，沿用牌顶回补，兼容既有单牌置换回归。
  if (knownTopCount === 0 || knownTopCount === pileCards.length) {
    zone.add(placeholder, POSITION_TOP)
    return
  }

  // remove(TOP) 返回顶 -> 内；add(TOP) 按数组顺序 push，末张成为新牌顶。
  const knownTopCards = zone.remove(knownTopCount, POSITION_TOP)
  zone.add(placeholder, POSITION_TOP)
  zone.add([...knownTopCards].reverse(), POSITION_TOP)
}
