import { decodePokerCardId } from '../utils/pokerCard'
import { getPokerHintSkills } from './hintSkills'

const FIXED_TYPES = { 1: 1, 2: 2, 30: 3, 31: 4, 32: 5, 4100: 11, 4200: 12, 9000: 13, 9999: 14 }
const CHAIN_TYPES = { 1000: 6, 2000: 7, 3000: 8, 3100: 9, 3200: 10 }

function toHintRank(point) {
  return (point === 1 ? 14 : point === 2 ? 15 : point) - 3
}

export function toHintCard(card) {
  const physical = decodePokerCardId(card.card_id)
  if (!physical) throw new Error('当前出牌包含未公开的牌，无法生成提示快照')
  // 癞子的替代点数只属于本次出牌，牌实体仍按原点数或持久变点记录。
  const point = card.dynamic_spell_id ? card.num : physical.point
  return {
    id: card.card_id,
    rank: toHintRank(point),
    suit: physical.suit === 5 ? -1 : physical.suit - 1,
    ...(card.dynamic_spell_id ? { dynamicSpellId: card.dynamic_spell_id } : {}),
    ...(card.wild_spell_id || card.wild_num != null ? { wild: true } : {})
  }
}

export function toHintAction(cards = [], putType = 0, putScore = 0, count = cards.length) {
  if (count === 0) return { kind: 'pass' }
  if (cards.length !== count) throw new Error('当前出牌身份不完整，无法生成提示快照')
  const family = putType - (putType % 100)
  const type = FIXED_TYPES[putType] ?? CHAIN_TYPES[family]
  if (type == null) throw new Error('当前协议牌型尚无法转换，请提交完整技能快照')
  const values = cards.map(toHintCard)
  const length = CHAIN_TYPES[family] == null ? 1 : putType % 100
  return {
    kind: 'play',
    move: {
      type,
      // 协议分数取主体最高点；服务端连续牌型的 mainRank 取主体最低点。
      mainRank: type === 14 ? 13 : (putScore % 10000) - 3 - (length - 1),
      length,
      cards: values.map((card, index) =>
        cards[index].wild_num != null ? toHintRank(cards[index].wild_num) : card.rank
      )
    },
    cardIds: values.map((card) => card.id)
  }
}

export class PokerHintSnapshot {
  constructor() {
    this.reset()
  }

  reset() {
    this.history = []
    this.bottom = []
    this.currentSeat = null
    this.request = null
    this.qiangyiReturn = null
    this.reason = null
    this.started = false
    this.skillCounts = [{}, {}, {}]
    this.generals = [null, null, null]
    this.hasGeneralSync = false
    this.requiresSkills = false
    this.cardDetails = new Map()
    this.out = new Map()
    this.leftHandIds = new Set()
    this.pileCounts = [0, 0, 0]
    this.skillCounters = [{}, {}, {}]
  }

  observe(arg) {
    const name = arg.ClassName ?? arg.className
    const message = arg.ProtoObj ?? arg.protoObj ?? arg
    if (name === 'decodeMsgGameStart' || name === 'MsgGameOver' || name === 'ClientLeavetableRep') {
      this.reset()
      this.started = name === 'decodeMsgGameStart'
      return
    }
    if (name === 'decodeMsgCurGamePhaseNtf') {
      const seat = message.cur_seat_id ?? 0
      if (this.currentSeat !== seat || [3, 260, 280].includes(message.phase)) this.request = null
      this.currentSeat = seat
    }
    if (name === 'decodeMsgRequestPlayCardNotify') {
      this.request = message
      this.qiangyiReturn = null
    }
    if (name === 'decodeMsgBroadcastGeneralNotify') {
      this.hasGeneralSync = true
      for (const info of message.notify_generals) {
        const general = info.generals[0]
        this.generals[info.seat_id ?? 0] = { id: general.id, skills: [...general.skills] }
      }
    }
    if (name === 'decodeSSyncUseSkill') {
      const seat = message.seat ?? 0
      this.skillCounts[seat][message.spell_id] = message.cnt ?? 0
    }
    if (name === 'decodeMsgBroadcastPlayCardShow') {
      this.request = null
      this.qiangyiReturn = null
      this.rememberCards(message.cards ?? [])
      for (const card of message.cards ?? []) {
        if (!(card.card_id > 0)) continue
        this.out.set(card.card_id, { seat_id: message.seat_id ?? 0, zone_type: 204 })
        this.leftHandIds.add(card.card_id)
      }
      this.recordPlay(message)
    }
    if (name === 'decodeMsgBroadcastMoveCard' || name === 'decodeMsgBroadcastCardZoneType') {
      this.request = null
      const cards = message.card_ids ?? []
      this.rememberCards(cards)
      if (name === 'decodeMsgBroadcastMoveCard') {
        const from = message.from_zone_info
        const to = message.to_zone_info
        // 强易取牌已落入记牌状态，接下来由地主从当前完整手牌选择一张还给来源农民。
        this.qiangyiReturn =
          message.spell_id === 100 &&
          message.move_type === 4 &&
          from?.zone_type === 201 &&
          to?.zone_type === 201
            ? { actor: to.seat_id ?? 0, target: from.seat_id ?? 0 }
            : null
      }
      if (message.from_zone_info?.zone_type === 104 && cards.length === 3) {
        this.bottom = cards.map((card) => card.card_id)
      }
      if (message.spell_id > 0) this.requiresSkills = true
      if (
        name === 'decodeMsgBroadcastMoveCard' &&
        [message.from_zone_info, message.to_zone_info].some((zone) => zone?.zone_type === 201) &&
        ![2, 14, 15, 16, 18].includes(message.move_type)
      )
        this.requiresSkills = true
      if (name === 'decodeMsgBroadcastMoveCard' && ![0, 15, 16, 18].includes(message.move_type)) {
        this.recordMove(message, cards)
      }
      if (name === 'decodeMsgBroadcastCardZoneType' && message.from_zone_info?.zone_type === 201) {
        cards.forEach((card) => this.out.delete(card.card_id))
      }
    }
    if ((name === 'decodeSNoticeOp' || name === 'decodeSSyncUseSkill') && message.spell_id > 0) {
      this.request = null
      this.requiresSkills = true
      if (name === 'decodeSNoticeOp' && message.spell_id === 3 && message.opt_type === 2) {
        const target = message.spell_targets?.[0]
        if (target != null && message.data_cards?.length) {
          this.skillCounters[message.opt_seat_id ?? 0][`target${target}`] = 1
        }
      }
    }
  }

  recordPlay(message) {
    try {
      const action = toHintAction(
        message.cards,
        message.put_typ,
        message.put_score,
        message.card_num
      )
      this.history.push({ seat: message.seat_id ?? 0, action })
    } catch (error) {
      this.reason = error.message
    }
  }

  build(snapshot) {
    if (!this.started) throw new Error('请从本局开始接收协议，当前历史不完整')
    if (this.reason) throw new Error(this.reason)
    const seat = snapshot.myid
    if (seat == null || snapshot.landlordSeat == null) throw new Error('等待手牌与地主身份')
    const qiangyi =
      this.qiangyiReturn?.actor === seat && seat === snapshot.landlordSeat
        ? this.qiangyiReturn
        : null
    if (!qiangyi && (!this.request || this.currentSeat !== seat))
      throw new Error('等待自己的出牌回合')
    const players = [0, 1, 2].map((id) => snapshot.seats[id])
    const hand = players[seat].knownIds
    if (hand.length !== players[seat].handCount) throw new Error('自己的手牌身份尚未完整公开')
    this.rememberCards(this.request?.predecessor_cards ?? [])
    const skills = this.hasGeneralSync
      ? getPokerHintSkills(this.generals, this.skillCounts, snapshot.landlordSeat, this.pileCounts)
      : null
    if (this.requiresSkills && !skills) throw new Error('等待三家武将技能同步')
    if (players.some((player) => player.handCount === 0))
      throw new Error('当前牌局已结束或手牌尚未就绪')
    const request = this.request ?? {}
    // 有前手牌面时，省略的标量座位表示 0；整组前手信息缺失才表示自由领出。
    const predecessorSeat = request.predecessor_seat_id ?? 0
    const hasTarget =
      predecessorSeat !== 255 &&
      (request.predecessor_seat_id != null ||
        request.predecessor_cards?.length > 0 ||
        request.predecessor_typ > 0)
    const target = hasTarget
      ? toHintAction(request.predecessor_cards, request.predecessor_typ, request.predecessor_score)
      : null
    if (hasTarget && target.kind !== 'play') throw new Error('跟牌目标不完整，等待完整出牌请求')
    const currentHandIds = new Set(
      players.flatMap((player) => [...player.knownIds, ...player.inferredIds])
    )
    return {
      seat,
      turn: seat,
      topK: 5,
      landlord: snapshot.landlordSeat,
      hand: hand.map((id) => this.getCard(id)),
      handCounts: players.map((player) => player.handCount),
      history: JSON.parse(JSON.stringify(this.history)),
      bottom: this.bottom.map((id) => this.getCard(id)),
      shown: players.map((player) =>
        player.seat === seat
          ? []
          : [...player.knownIds, ...player.inferredIds].map((id) => this.getCard(id))
      ),
      out: [...this.out.keys()]
        .filter((id) => !currentHandIds.has(id))
        .map((id) => this.getCard(id)),
      ...(skills
        ? {
            skills: {
              ...skills,
              counters: { ...this.skillCounters[seat] },
              ...(qiangyi
                ? {
                    prompt: {
                      actor: seat,
                      skillId: 100,
                      trigger: 'onGameStart',
                      optional: false,
                      target: qiangyi.target,
                      choices: hand.map((id) => ({ cards: [this.getCard(id)] }))
                    }
                  }
                : {})
            }
          }
        : {}),
      turnOrder: [...players].sort((a, b) => a.showSeat - b.showSeat).map((player) => player.seat),
      lastMove: target?.move ?? null,
      lastMoveBy: hasTarget ? predecessorSeat : null,
      passCount: hasTarget ? this.getPassCount() : 0
    }
  }

  getPassCount() {
    return this.history[this.history.length - 1]?.action.kind === 'pass' ? 1 : 0
  }

  getSkillCounts() {
    // 按技能分别保留协议原值；不把系统技能计数覆盖为武将的生效技能。
    return this.skillCounts.flatMap((counts, seat) =>
      Object.entries(counts).map(([spellId, cnt]) => ({ seat, spell_id: Number(spellId), cnt }))
    )
  }

  rememberCards(cards) {
    for (const card of cards) {
      if (!(card.card_id > 0)) continue
      if (card.card_id % 100 > 0) this.requiresSkills = true
      if (!(card.dynamic_spell_id > 0 || card.wild_spell_id > 0 || card.wild_num != null)) continue
      this.requiresSkills = true
      this.cardDetails.set(card.card_id, {
        ...this.cardDetails.get(card.card_id),
        ...toHintCard(card)
      })
    }
  }

  getCard(id) {
    const details = this.cardDetails.get(id)
    return details ? { ...details } : id
  }

  recordMove(message, cards) {
    const from = message.from_zone_info
    const to = message.to_zone_info
    const count = message.card_num ?? cards.length
    if (from?.zone_type === 203) this.pileCounts[from.seat_id ?? 0] -= count
    if (to?.zone_type === 203) this.pileCounts[to.seat_id ?? 0] += count
    // 暗取使来源区内具体身份不再确定离手，不能继续作为确定 out 发送。
    if (to?.zone_type === 201 && count > cards.filter((card) => card.card_id > 0).length) {
      for (const [id, location] of this.out) {
        if (
          from &&
          location?.zone_type === from.zone_type &&
          (location.seat_id ?? 0) === (from.seat_id ?? 0)
        )
          this.out.delete(id)
      }
    }
    for (const card of cards) {
      const id = card.card_id
      if (!(id > 0)) continue
      if (to?.zone_type === 201) {
        this.out.delete(id)
        if (this.leftHandIds.has(id)) {
          this.cardDetails.set(id, {
            ...toHintCard(card),
            ...this.cardDetails.get(id),
            returned: true
          })
          this.requiresSkills = true
        }
        continue
      }
      if (from?.zone_type === 201 || this.out.has(id)) {
        this.leftHandIds.add(id)
        this.out.set(id, to)
      }
    }
  }
}
