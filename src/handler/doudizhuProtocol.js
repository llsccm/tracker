export const POKER_ZONE_TYPES = {
  INVALID: 0,
  RECYCLE: 7,
  CARD_PILE_START: 100,
  CARD_PILE: 101,
  DISCARD_PILE: 103,
  BOTTOM_CARDS: 104,
  HAND: 201,
  EQUIP: 202,
  SPELL: 203,
  STACK: 204
}

export const POKER_SYSTEM_SEAT = 255

export const POKER_MOVE_TYPES = {
  INVALID: 0,
  SYSTEM: 1,
  DEAL: 2,
  DISCARD: 3,
  TAKE: 4,
  MOVE_TO: 5,
  EXCHANGE: 6,
  GIVE: 7,
  EQUIP_REPLACE: 8,
  EQUIP: 9,
  GET: 10,
  DESTROY: 11,
  CREATE: 12,
  BACK: 13,
  PLAY: 14,
  ONLY_SHOW: 15,
  SHOW: 16,
  RECAST: 17,
  GAMEOVER_NOTIFY: 18
}

const DOUDIZHU_MESSAGES = new Set([
  'decodeSyncGameSeat',
  'decodeMsgGameStart',
  'decodeMsgIdentitySyncResponse',
  'decodeMsgBroadcastMoveCard',
  'decodeMsgBroadcastCardZoneType',
  'decodeMsgBroadcastPlayCardShow',
  'decodeSNoticeOp',
  'MsgGameOver',
  'ClientLeavetableRep'
])
const SHARED_MESSAGES = new Set(['MsgGameOver', 'ClientLeavetableRep'])
const REVEAL_MOVE_TYPES = new Set([
  POKER_MOVE_TYPES.ONLY_SHOW,
  POKER_MOVE_TYPES.SHOW,
  POKER_MOVE_TYPES.GAMEOVER_NOTIFY
])

export function shouldHandleDoudizhuMessage(className, active) {
  return DOUDIZHU_MESSAGES.has(className) && (!SHARED_MESSAGES.has(className) || active)
}

export function normalizeDoudizhuMessage(arg) {
  const className = arg.ClassName ?? arg.className
  const message = arg.ProtoObj ?? arg.protoObj ?? arg

  switch (className) {
    case 'decodeMsgGameStart':
      return { type: 'start' }
    case 'MsgGameOver':
    case 'ClientLeavetableRep':
      return { type: 'end' }
    case 'decodeSyncGameSeat': {
      const hasShowSeats = message.infos.some((info) => info.show_seat != null)
      return {
        type: 'seats',
        seats: message.infos.map((info) => ({
          seat: info.seat ?? 0,
          uid: info.uid,
          // 缔盟同步省略展示座位 0，普通座位同步可以没有展示映射。
          showSeat: hasShowSeats ? (info.show_seat ?? 0) : null
        }))
      }
    }
    case 'decodeMsgIdentitySyncResponse':
      return {
        type: 'identities',
        identities: message.identities.map((identity) => ({
          seat: identity.seat_id ?? 0,
          identity: identity.identity_type ?? 0
        }))
      }
    case 'decodeMsgBroadcastMoveCard':
      return normalizeDoudizhuMove(message)
    case 'decodeMsgBroadcastCardZoneType':
      return {
        type: 'reveal',
        ...normalizeCards(message.card_ids, message.card_num),
        zone: normalizeZone(message.from_zone_info),
        operator: normalizeActor(message.opt_seat_id),
        spellId: message.spell_id ?? 0,
        isAll: message.is_all ?? false
      }
    case 'decodeMsgBroadcastPlayCardShow':
      return {
        type: 'reveal',
        ...normalizeCards(message.cards, message.card_num),
        zone: normalizeZone({ seat_id: message.seat_id ?? 0, zone_type: POKER_ZONE_TYPES.STACK }),
        operator: normalizeActor(message.seat_id),
        spellId: 0,
        isAll: false,
        predecessorIds: (message.predecessor_cards ?? [])
          .map((card) => card.card_id)
          .filter((id) => id > 0)
      }
    case 'decodeSNoticeOp': {
      const targetSeat = message.spell_targets?.[0]
      if (targetSeat == null || !message.data_cards?.length) return null
      return {
        type: 'reveal',
        ...normalizeCards(message.data_cards),
        zone: normalizeZone({ seat_id: targetSeat, zone_type: POKER_ZONE_TYPES.HAND }),
        operator: normalizeActor(message.opt_seat_id),
        spellId: message.spell_id ?? 0,
        isAll: false,
        isContinuous: message.spell_id === 3 && message.opt_type === 2
      }
    }
    default:
      return null
  }
}

export function normalizeDoudizhuMove(message) {
  const moveType = message.move_type ?? POKER_MOVE_TYPES.INVALID
  if (moveType === POKER_MOVE_TYPES.INVALID) return null

  const from = normalizeZone(message.from_zone_info)
  const to = normalizeZone(message.to_zone_info)
  const cards = normalizeCards(message.card_ids, message.card_num)
  const operator = normalizeActor(message.opt_seat_id)
  const spellId = message.spell_id ?? 0

  if (REVEAL_MOVE_TYPES.has(moveType)) {
    return {
      type: 'reveal',
      ...cards,
      zone: from ?? to,
      operator,
      spellId,
      isAll: false
    }
  }

  return {
    type: 'move',
    ...cards,
    from,
    to,
    operator,
    moveType,
    spellId,
    putType: message.put_typ ?? 0,
    putScore: message.put_score ?? 0
  }
}

function normalizeCards(cards = [], count = cards.length) {
  const cardIds = []
  const dynamicCards = []
  for (const { card_id, dynamic_spell_id, num } of cards) {
    if (!(card_id > 0)) continue
    cardIds.push(card_id)
    if (dynamic_spell_id > 0) {
      dynamicCards.push({ cardId: card_id, spellId: dynamic_spell_id, point: num })
    }
  }
  if (cardIds.length > count) throw new Error('斗地主公开身份数超过消息声明的牌数')
  return { cardIds, cardCount: count, unknownCount: count - cardIds.length, dynamicCards }
}

function normalizeZone(zone) {
  if (!zone) return null
  return { ...normalizeActor(zone.seat_id), zoneType: zone.zone_type ?? POKER_ZONE_TYPES.INVALID }
}

function normalizeActor(seat = 0) {
  return { kind: seat === POKER_SYSTEM_SEAT ? 'system' : 'player', seat }
}
