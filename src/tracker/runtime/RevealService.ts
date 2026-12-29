import { getMovePosition } from '@/tracker/helper/moveEndpoint'
import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import { fromPublicCandidate } from '../candidate/locationCandidate'
import { createPublicCandidate } from '../candidate/publicCandidate'
import { MOVE_TYPE, normalizeMoveEndpoints } from '../protocol/MoveEventNormalizer'
import type { ProtocolZoneInput, RevealTarget } from '../protocol/protocolEvents'
import type { Room } from '../Room'
import type { CardID, PublicPosition, PublicZoneName, SeatID, SpellID } from '../types/primitives'
import type { NormalizedMoveEvent, TrackerLogger } from '../types/contracts'
import type { MoveEndpoint, PlayerMoveEndpoint, PublicMoveEndpoint } from '../types/endpoints'

function normalizeCardIDs(cardIDs: readonly CardID[] | CardID = []): CardID[] {
  return typeof cardIDs === 'number' ? [cardIDs] : [...cardIDs]
}

/**
 * 记牌器统一揭示服务。
 *
 * 收口 showCards、公共区范围揭示、明牌目标揭示与协议区揭示四条路径，
 * 复用 MoveEventNormalizer 端点映射与公共区物化/定位逻辑，保证牌堆顶底口径一致。
 */
export class RevealService {
  constructor(private readonly logger: Required<TrackerLogger>) {}

  /**
   * 记录公共区范围揭示。
   * 与普通 showCards 不同，这里只确认身份属于某个端点范围，不占用或重排具体公共区槽位。
   *
   * 实体与身份处理原则：
   * - 优先复用已物化的实体（`cardIndex`）。
   * - 未定位身份由 Room 创建 detached 载体，不增加物理容量，也不重排匿名槽。
   * - 后续精确揭示或移动由 Room 在真实匿名槽上物化，并回收临时载体。
   */
  revealPublicCandidateCards(room: Room, event: NormalizedMoveEvent): boolean {
    const reveal = event.options.publicCandidateReveal
    if (!reveal || !(Number(reveal.count) > 0)) return false

    const ids = event.cardIDs.filter((id) => id > 0)
    const locationCandidate = fromPublicCandidate(
      createPublicCandidate(reveal.zone, reveal.position, Number(reveal.count))
    )
    if (ids.length === 0 || !locationCandidate) return false

    const cards = room.revealPublicCandidates(ids, locationCandidate)

    if (this.logger.enabled !== false) {
      this.logger.info('公共区范围揭示完成', {
        ids,
        zone: reveal.zone,
        position: locationCandidate.position,
        count: reveal.count,
        resolvedCount: cards.length
      })
    }
    return cards.length > 0
  }

  /**
   * 处理“展示/看牌”类移动事件：只说明卡牌变为可见，不一定发生普通移动。
   */
  showTrackerCards(room: Room, event: NormalizedMoveEvent): boolean {
    const ids = event.cardIDs.filter((id) => id > 0)
    if (ids.length === 0) return false

    const raw = event.raw ?? event.options.sourceEvent?.raw ?? {}
    const to = event.to
    if (to.type === 'popup') {
      return room.moveCards(ids, {
        from: to,
        to,
        handMoveCount: 0,
        triggerSpellID: event.protocol.SpellID,
        sourceEvent: event.options.sourceEvent
      })
    }
    if (to.type === 'player' && to.seatID !== 255) {
      return room.moveCards(ids, {
        from: to,
        to,
        triggerSpellID: event.protocol.SpellID,
        cardCount: ids.length,
        sourceEvent: event.options.sourceEvent ?? { type: 'showCards', raw }
      })
    }

    const zoneName = to.type === 'public' ? to.zone : 'outside'
    const position = getMovePosition(to)
    const sourceZoneName =
      event.from.type === 'public'
        ? event.from.zone
        : event.from.type === 'outside'
          ? 'outside'
          : null
    const materializationZone =
      sourceZoneName && sourceZoneName !== zoneName ? sourceZoneName : zoneName
    const materializationPosition =
      event.from.type === 'public' || event.from.type === 'unresolved'
        ? event.from.position
        : (event.protocol.FromPosition ?? position)
    const knownCards = room.identity.resolvePublicKnownCards(
      ids,
      { zoneName: materializationZone, position: materializationPosition },
      this.logger
    )

    if (this.logger.enabled !== false) {
      this.logger.info('展示明牌进入公共区', {
        ids,
        zoneName,
        position,
        resolvedCount: knownCards.length
      })
    }

    if (sourceZoneName && sourceZoneName !== zoneName) {
      // 判定获得既会展示牌面，也会把实体移出来源公共区；复用标准移动链路完成来源置换。
      knownCards.forEach((card) => card.confirmKnown())
      return room.moveCards(ids, {
        ...event.options,
        from: event.from,
        to: event.to,
        triggerSpellID: event.protocol.SpellID,
        cardCount: ids.length
      })
    }

    // 玩家端点的 255 表示没有具体玩家；只确认身份，不登记公共区物理关系。
    if (to.type === 'player') {
      knownCards.forEach((card) => card.confirmKnown())
      room.resolveConstraints()
      room.applyPileIdentityReveal(ids)
      return true
    }

    // 牌堆同区展示描述的是端点明牌事实，CardIDs 按牌顶向内排列。
    const shouldRepositionPile =
      zoneName === 'pile' && (position === POSITION_TOP || position === POSITION_BOTTOM)

    room.publicZones.placePublicRevealCards(
      knownCards,
      zoneName,
      {
        position,
        reposition: shouldRepositionPile,
        cardIDsTopFirst: shouldRepositionPile && position === POSITION_TOP
      },
      this.logger
    )
    room.applyPileIdentityReveal(ids)
    return true
  }

  /**
   * 将外部技能/协议确认的明牌写入指定目标，并统一完成身份账本揭示与牌面通知。
   */
  revealTrackerCards(
    room: Room,
    target: RevealTarget = {},
    cardIDs: readonly CardID[] | CardID = []
  ): boolean {
    const ids = normalizeCardIDs(cardIDs).filter((id) => id > 0)
    if (ids.length === 0) return false

    try {
      if (this.logger.enabled !== false) {
        this.logger.info('明牌同步输入', { target, cardIDs: ids })
      }

      if (target.type === 'player') {
        const seatID = Number(target.seatID)
        if (Number.isNaN(seatID) || seatID === 255) return false

        const subZone = target.subZone ?? 'hand'
        const isFullHand =
          target.fullHand === true ||
          (target.inferFullHand === true &&
            subZone === 'hand' &&
            room.shouldRevealPlayerHandAsFullHand(seatID, ids.length))
        if (isFullHand && subZone === 'hand') {
          const handCount = Number(target.handCount ?? ids.length)
          room.syncObservedPlayerHandCount(seatID, handCount, { resolve: false })
        }

        const to = this.playerRevealEndpoint(seatID, subZone, target.spellID ?? null)
        const sourceSeat = target.fromSeatID ?? (target.fromZone == null ? seatID : undefined)
        const from =
          sourceSeat !== undefined
            ? this.playerRevealEndpoint(
                sourceSeat,
                target.fromSubZone ?? subZone,
                target.spellID ?? null
              )
            : this.publicRevealEndpoint(target.fromZone!, POSITION_TOP)
        const completed = room.moveCards(ids, {
          from,
          to,
          triggerSpellID: target.spellID,
          cardCount: ids.length,
          handMoveCount: target.handMoveCount,
          sourceEvent: target.sourceEvent ?? {
            type: 'revealCards',
            raw: { target, cardIDs: ids }
          }
        })
        if (!completed) return false
      } else if (target.type === 'popup') {
        const completed = room.moveCards(ids, {
          from: { type: 'popup', spaceID: target.popupSpaceID! },
          to: { type: 'popup', spaceID: target.popupSpaceID! },
          handMoveCount: 0,
          sourceEvent: target.sourceEvent
        })
        if (!completed) return false
      } else if (target.type === 'public') {
        const zoneName = target.zoneName ?? 'pile'
        const position = target.position ?? POSITION_TOP
        const knownCards = room.identity.resolvePublicKnownCards(
          ids,
          { zoneName, position },
          this.logger
        )
        room.publicZones.placePublicRevealCards(
          knownCards,
          zoneName,
          {
            position,
            reposition: target.reposition === true,
            cardIDsTopFirst: target.cardIDsTopFirst === true
          },
          this.logger
        )
      } else {
        return false
      }

      // target 只描述展示目标，不能证明已有实体真的离开原公共区；由 Room 按同步后位置入账。
      room.applyPileIdentityReveal(ids)
      room.notifyCardsRevealed(ids)
      return true
    } catch (error) {
      if (this.logger.enabled !== false) {
        this.logger.error('明牌同步失败', error, { target, cardIDs: ids })
      }
      return false
    }
  }

  /**
   * 复用 MoveEventNormalizer.normalizeMoveEndpoints 把旧协议 Zone 标识转换为标准揭示目标。
   */
  revealTrackerCardsInZone(
    room: Room,
    protocolZone: ProtocolZoneInput,
    cardIDs: readonly CardID[] | CardID = []
  ): boolean {
    const ids = normalizeCardIDs(cardIDs).filter((id) => id > 0)
    const { zone, id, spellID = null, pos } = protocolZone
    const position = pos ?? POSITION_TOP
    const sourceEvent = {
      type: 'revealCards',
      label: 'protocolZone.reveal',
      raw: { protocolZone, cardIDs: ids }
    }

    const protocolPosition =
      typeof position === 'number'
        ? position
        : position === 'bottom'
          ? POSITION_BOTTOM
          : position === 'random'
            ? POSITION_RANDOM
            : POSITION_TOP

    const { to } = normalizeMoveEndpoints({
      CardIDs: ids,
      CardCount: ids.length,
      FromID: id,
      FromPosition: protocolPosition,
      FromZone: zone,
      FromZoneParam: spellID ?? 0,
      ToID: id,
      ToPosition: protocolPosition,
      ToZone: zone,
      ToZoneParam: spellID ?? 0,
      MoveType: MOVE_TYPE.SHOW,
      SpellID: spellID ?? id
    })

    if (to.type === 'popup') {
      return this.revealTrackerCards(
        room,
        { type: 'popup', popupSpaceID: to.spaceID, sourceEvent },
        ids
      )
    }

    if (to.type === 'player' && to.seatID !== 255) {
      return this.revealTrackerCards(
        room,
        {
          type: 'player',
          seatID: to.seatID,
          fromSeatID: to.seatID,
          fromZone: null,
          fromSubZone: to.subZone,
          subZone: to.subZone,
          spellID,
          sourceEvent
        },
        ids
      )
    }

    const zoneName: PublicZoneName =
      to.type === 'outside' ? 'outside' : to.type === 'public' ? to.zone : 'process'
    const isPile = zoneName === 'pile'
    return this.revealTrackerCards(
      room,
      {
        type: 'public',
        zoneName,
        position,
        // 牌堆观看协议描述的是端点事实，不能只确认牌面而保留原随机位置。
        reposition: isPile,
        // 默认与显式牌顶的观看结果都按“第一张是牌顶”解释。
        cardIDsTopFirst: isPile && position === POSITION_TOP,
        sourceEvent
      },
      ids
    )
  }

  private playerRevealEndpoint(
    seatID: SeatID,
    subZone: string,
    markSpellID: SpellID | null
  ): PlayerMoveEndpoint {
    return subZone === 'mark'
      ? { type: 'player', seatID, subZone, markSpellID }
      : { type: 'player', seatID, subZone: subZone as 'hand' | 'equip' | 'judge' }
  }

  private publicRevealEndpoint(zone: PublicZoneName, position: PublicPosition): MoveEndpoint {
    if (zone === 'outside') return { type: 'outside' }
    return { type: 'public', zone: zone as PublicMoveEndpoint['zone'], position }
  }
}
