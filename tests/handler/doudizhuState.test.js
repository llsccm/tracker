import { describe, expect, it } from 'vitest'
import { DoudizhuState } from '@/handler/doudizhuState'

function send(state, className, payload = {}) {
  return state.handleMessage({ className, ProtoObj: payload })
}

function move(state, { ids = [], count = ids.length, from, to, moveType = 4, spellId = 0 }) {
  return send(state, 'decodeMsgBroadcastMoveCard', {
    card_ids: ids.map((card_id) => ({ card_id })),
    card_num: count,
    from_zone_info: from,
    to_zone_info: to,
    move_type: moveType,
    spell_id: spellId
  })
}

function hand(seat) {
  return { seat_id: seat, zone_type: 201 }
}
function stack(seat) {
  return { seat_id: seat, zone_type: 204 }
}
function snapshot(state, seat) {
  return state.getSnapshot().seats[seat]
}

const MY_CARDS = [
  10800, 40800, 30800, 31200, 21200, 30900, 20900, 20600, 11400, 21000, 11500, 30400, 40400, 31500,
  41000, 51700, 41200
]

describe('斗地主缔盟座位同步', () => {
  it('同步展示顺位后仍以原座位记牌，普通座位同步保留位置，新局归位', () => {
    const state = new DoudizhuState()
    const infos = [{ uid: 10 }, { seat: 1, uid: 11 }, { seat: 2, uid: 12 }]
    const identities = [{ seat_id: 2, identity_type: 1 }]
    send(state, 'decodeSyncGameSeat', { infos })
    send(state, 'decodeMsgGameStart')
    move(state, { ids: MY_CARDS, to: hand(2), moveType: 2 })
    move(state, { ids: [31300, 41300], to: hand(0) })
    move(state, { ids: [40900], to: hand(1) })
    move(state, { count: 1, from: hand(0), to: hand(1) })
    send(state, 'decodeMsgIdentitySyncResponse', { identities })
    expect([snapshot(state, 0).order, snapshot(state, 1).order]).toEqual([2, 3])

    send(state, 'decodeMsgBroadcastMoveCard', {
      move_type: 4,
      to_zone_info: { zone_type: 201 },
      spell_id: 38,
      card_num: 2
    })
    const seatsBeforeSwap = state.getSnapshot().seats
    const remaining = state.getRemainingRankCounts()
    send(state, 'decodeSyncGameSeat', {
      infos: [
        { uid: 10, show_seat: 1 },
        { seat: 1, uid: 11 },
        { seat: 2, uid: 12, show_seat: 2 }
      ],
      spell_id: 38,
      spell_targets: [0, 1]
    })
    send(state, 'decodeSyncGameSeat', { infos })
    send(state, 'decodeMsgIdentitySyncResponse', { identities })

    expect(state.getSnapshot()).toMatchObject({ myid: 2, landlordSeat: 2 })
    expect(state.getSnapshot().seats).toEqual({
      0: { ...seatsBeforeSwap[0], showSeat: 1, order: 3, handCount: 3 },
      1: { ...seatsBeforeSwap[1], showSeat: 0, order: 2, handCount: 2 },
      2: seatsBeforeSwap[2]
    })
    expect(state.getRemainingRankCounts()).toEqual(remaining)

    move(state, { ids: [40900], from: hand(1), to: stack(1), moveType: 14 })
    expect(snapshot(state, 1)).toMatchObject({ order: 2, handCount: 1, knownIds: [] })
    expect(snapshot(state, 0).handCount).toBe(3)

    send(state, 'decodeMsgGameStart')
    send(state, 'decodeMsgIdentitySyncResponse', { identities })
    expect(snapshot(state, 0)).toMatchObject({ uid: 10, showSeat: 0, order: 2, handCount: 0 })
    expect(snapshot(state, 1)).toMatchObject({ uid: 11, showSeat: 1, order: 3, handCount: 0 })
  })

  it('地主参与缔盟时以地主的新展示座位为顺位起点', () => {
    const state = new DoudizhuState()
    move(state, { ids: MY_CARDS, to: hand(0), moveType: 2 })
    send(state, 'decodeMsgIdentitySyncResponse', { identities: [{ identity_type: 1 }] })
    send(state, 'decodeSyncGameSeat', {
      infos: [
        { uid: 10, show_seat: 1 },
        { seat: 1, uid: 11 },
        { seat: 2, uid: 12, show_seat: 2 }
      ],
      spell_id: 38,
      spell_targets: [0, 1]
    })

    expect(state.getSnapshot()).toMatchObject({
      myid: 0,
      landlordSeat: 0,
      seats: {
        0: { showSeat: 1, order: 1, role: 'landlord', knownIds: MY_CARDS },
        1: { showSeat: 0, order: 3, role: 'farmer' },
        2: { showSeat: 2, order: 2, role: 'farmer' }
      }
    })
  })
})

describe('斗地主炸弹可能性', () => {
  it('强易交出的 3 与三张未见 3 仍可组成炸弹，出掉后取消提示', () => {
    const state = new DoudizhuState()
    move(state, { ids: [10300, ...MY_CARDS.slice(1)], to: hand(0), moveType: 2 })
    move(state, { count: 17, to: hand(1), moveType: 2 })
    move(state, { count: 17, to: hand(2), moveType: 2 })
    expect(state.getRemainingRankCounts()['3']).toBe(3)
    expect(state.getSnapshot().possibleBombRanks).not.toContain('3')
    expect(state.getSnapshot().possibleBombRanks).toContain('5')

    move(state, { count: 1, from: hand(1), to: hand(0), spellId: 100 })
    move(state, { ids: [10300], from: hand(0), to: hand(1), moveType: 7, spellId: 100 })
    expect(snapshot(state, 0).knownIds).not.toContain(10300)
    expect(snapshot(state, 0).candidateIds).not.toContain(10300)
    expect(state.getRemainingRankCounts()['3']).toBe(3)
    expect(state.getSnapshot().possibleBombRanks).toContain('3')

    move(state, { ids: [10300], from: hand(1), to: stack(1), moveType: 14 })
    expect(state.getRemainingRankCounts()['3']).toBe(3)
    expect(state.getSnapshot().possibleBombRanks).not.toContain('3')
  })

  it('暗交后的候选可组成炸弹，手牌不足四张时取消提示', () => {
    const state = new DoudizhuState()
    move(state, { ids: [10300, ...MY_CARDS.slice(1)], to: hand(0), moveType: 2 })
    move(state, { count: 3, to: hand(1) })
    move(state, { count: 1, from: hand(0), to: hand(1), moveType: 7, spellId: 100 })
    expect(snapshot(state, 1).candidateIds).toContain(10300)
    expect(state.getSnapshot().possibleBombRanks).toContain('3')

    move(state, { count: 1, from: hand(1), to: stack(1), moveType: 14 })
    expect(state.getSnapshot().possibleBombRanks).not.toContain('3')
  })

  it('不同对手的确定牌分别计算，确定手牌占满时不能再加入未见牌', () => {
    const state = new DoudizhuState()
    move(state, { ids: MY_CARDS, to: hand(0), moveType: 2 })
    move(state, { ids: [10300, 20300, 10500, 20500], to: hand(1) })
    move(state, { ids: [30300, 40300, 30500, 40500], to: hand(2) })
    expect(state.getSnapshot().possibleBombRanks).not.toContain('3')
    expect(state.getSnapshot().possibleBombRanks).not.toContain('6')

    move(state, { ids: [30300, 40300], from: hand(2), to: hand(1) })
    expect(state.getRemainingRankCounts()['3']).toBe(0)
    expect(state.getSnapshot().possibleBombRanks).toContain('3')
  })

  it('第二牌堆和变点手牌按有效点数与未见牌组合', () => {
    const state = new DoudizhuState()
    move(state, { ids: MY_CARDS, to: hand(0), moveType: 2 })
    move(state, { count: 3, to: hand(1) })
    move(state, { ids: [10601], to: hand(1), spellId: 9 })
    expect(state.getRemainingRankCounts()['6']).toBe(3)
    expect(state.getSnapshot().possibleBombRanks).toContain('6')

    send(state, 'decodeMsgBroadcastMoveCard', {
      card_ids: [{ card_id: 10601, num: 3, dynamic_spell_id: 21 }],
      card_num: 1,
      from_zone_info: hand(1),
      to_zone_info: hand(1),
      move_type: 4
    })
    expect(state.getSnapshot().possibleBombRanks).not.toContain('6')
    expect(state.getSnapshot().possibleBombRanks).toContain('3')
  })
})

describe('斗地主观星连续手牌', () => {
  const cards = [41400, 21100, 41101, 10400, 40400, 30300]
  const myCards = [5, 6, 7, 8]
    .flatMap((point) => [1, 2, 3, 4].map((suit) => suit * 10000 + point * 100))
    .concat(20400)
  const thirdCards = [
    30400,
    11100,
    31100,
    41100,
    ...[9, 10, 12, 13].flatMap((point) => [1, 2, 3, 4].map((suit) => suit * 10000 + point * 100))
  ]
  function guanxing(state, ids = cards) {
    send(state, 'decodeSNoticeOp', {
      spell_id: 3,
      opt_type: 2,
      spell_targets: [2],
      data_cards: ids.map((card_id) => ({ card_id }))
    })
  }

  function deal(state, withBottom = true) {
    move(state, { ids: myCards, to: hand(0), moveType: 2 })
    move(state, { count: 17, to: hand(1), moveType: 2 })
    move(state, { count: 17, to: hand(2), moveType: 2 })
    if (withBottom) {
      move(state, { count: 3, from: { seat_id: 255, zone_type: 104 }, to: hand(1), moveType: 2 })
    }
    move(state, { ids: [41101], to: hand(2), spellId: 9 })
  }

  it('结合己方整手与观星推断第三人的原始牌，复制 J 不挤占原始方块 J', () => {
    const state = new DoudizhuState()
    deal(state)
    guanxing(state)
    const third = snapshot(state, 1)
    expect(third.inferredIds.toSorted()).toEqual(thirdCards.toSorted())
    expect(third).toMatchObject({ handCount: 20, knownIds: [], unknownCount: 0 })
    expect(third.inferredIds.filter((id) => Math.floor(id / 100) % 100 === 11).toSorted()).toEqual([
      11100, 31100, 41100
    ])
    expect(snapshot(state, 2).knownIds).toContain(41101)
    expect(snapshot(state, 2).inferredIds).not.toContain(41100)
    expect(state.getRemainingRankCounts().J).toBe(3)
    const before = state.getSnapshot()
    guanxing(state)
    expect(state.getSnapshot()).toEqual(before)

    move(state, { ids: [41100], from: hand(1), to: stack(1), moveType: 14 })
    expect(snapshot(state, 1).inferredIds.toSorted()).toEqual(
      thirdCards.filter((id) => id !== 41100).toSorted()
    )
    expect(state.getRemainingRankCounts().J).toBe(2)
    expect(snapshot(state, 2).knownIds).toContain(41101)
  })

  it('底牌尚未发完时不把未见原始牌强行归入第三人的手牌', () => {
    const state = new DoudizhuState()
    deal(state, false)
    guanxing(state)
    expect(snapshot(state, 1).inferredIds).toEqual([])
  })

  it('暗交后重新计算推测，暗置技能区时保留原始牌在手牌外的可能', () => {
    const state = new DoudizhuState()
    deal(state)
    guanxing(state)
    expect(snapshot(state, 1).inferredIds).toContain(41100)
    move(state, { count: 1, from: hand(1), to: hand(2) })
    expect(snapshot(state, 1).inferredIds).not.toContain(41100)
    expect(snapshot(state, 2).inferredIds).not.toContain(41100)
    move(state, { count: 1, from: hand(1), to: { seat_id: 1, zone_type: 203 }, spellId: 46 })
    expect(snapshot(state, 1).inferredIds).toEqual([])
    expect(snapshot(state, 2).inferredIds).toEqual([])
    send(state, 'decodeMsgGameStart')
    expect(snapshot(state, 1).inferredIds).toEqual([])
  })

  it('A、JJ、44、3 确定中间点数只有 44JJ，首尾与区间外仍可能有炸弹', () => {
    const state = new DoudizhuState()
    move(state, { count: 17, to: hand(2), moveType: 2 })
    expect(state.getSnapshot().possibleBombRanks).toContain('5')
    guanxing(state)
    expect(snapshot(state, 2)).toMatchObject({
      handCount: 17,
      unknownCount: 11,
      knownIds: cards,
      rankUpperBounds: { K: 0, Q: 0, J: 2, 10: 0, 9: 0, 8: 0, 7: 0, 6: 0, 5: 0, 4: 2 }
    })
    expect(state.getSnapshot().possibleBombRanks).toEqual(['2', 'A', '3'])
    expect(state.getRemainingRankCounts()).toMatchObject({ A: 3, J: 3, 4: 2, 3: 3, 5: 4 })
    const before = state.getSnapshot()
    guanxing(state)
    expect(state.getSnapshot()).toEqual(before)
    move(state, { count: 4, to: hand(1) })
    expect(state.getSnapshot().possibleBombRanks).toContain('5')
  })

  it('按连续区间排除目标候选，并将唯一剩余位置恢复为确定手牌', () => {
    const state = new DoudizhuState()
    move(state, { count: 10, to: hand(2) })
    move(state, { ids: [10500, 11100, 21400, 10300], count: 5, to: hand(1) })
    move(state, { count: 1, from: hand(1), to: hand(2) })
    expect(snapshot(state, 2).candidateIds).toEqual([10500, 11100, 21400, 10300])
    guanxing(state)
    expect(snapshot(state, 2).candidateIds).toEqual([21400, 10300])
    expect(snapshot(state, 1)).toMatchObject({ knownIds: [10500, 11100], unknownCount: 2 })
  })

  it('明牌移出扣减点数上限，暗移出保留上限，明暗获得分别放宽限制', () => {
    const state = new DoudizhuState()
    move(state, { count: 17, to: hand(2), moveType: 2 })
    guanxing(state)
    move(state, { ids: [10400], from: hand(2), to: stack(2), moveType: 14 })
    expect(snapshot(state, 2).rankUpperBounds['4']).toBe(1)
    move(state, { count: 1, from: hand(2), to: hand(1) })
    expect(snapshot(state, 2).rankUpperBounds).toMatchObject({ 4: 1, 5: 0 })
    move(state, { ids: [10401], to: hand(2) })
    expect(snapshot(state, 2).rankUpperBounds).toMatchObject({ 4: 2, 5: 0 })
    expect(state.getSnapshot().possibleBombRanks).not.toContain('4')
    move(state, { count: 2, to: hand(2) })
    expect(snapshot(state, 2).rankUpperBounds).toMatchObject({ 4: 4, 5: 2 })
    expect(state.getSnapshot().possibleBombRanks).toContain('4')
  })

  it('六张同点数时不限制两端，普通查看通知也不推导连续区间', () => {
    const state = new DoudizhuState()
    move(state, { count: 17, to: hand(2), moveType: 2 })
    guanxing(state, [10300, 20300, 30300, 40300, 10301, 20301])
    expect(snapshot(state, 2).rankUpperBounds).toEqual({})
    expect(state.getSnapshot().possibleBombRanks).toContain('3')
    send(state, 'decodeSNoticeOp', {
      spell_targets: [2],
      data_cards: cards.map((card_id) => ({ card_id }))
    })
    expect(snapshot(state, 2).rankUpperBounds).toEqual({})
    expect(state.getSnapshot().possibleBombRanks).toContain('5')
  })

  it('变点撤销旧点数限制，整手快照与新局不沿用旧观星范围', () => {
    const state = new DoudizhuState()
    move(state, { count: 17, to: hand(2), moveType: 2 })
    guanxing(state)
    send(state, 'decodeMsgBroadcastMoveCard', {
      card_ids: [{ card_id: 30300, num: 5, dynamic_spell_id: 21 }],
      card_num: 1,
      from_zone_info: hand(2),
      to_zone_info: hand(2),
      move_type: 4
    })
    expect(snapshot(state, 2).rankUpperBounds).toEqual({})
    expect(state.getSnapshot().possibleBombRanks).toContain('5')
    guanxing(state)
    send(state, 'decodeMsgBroadcastCardZoneType', {
      from_zone_info: hand(2),
      card_ids: cards.map((card_id) => ({ card_id })),
      card_num: 6,
      is_all: true
    })
    expect(snapshot(state, 2)).toMatchObject({ handCount: 6, rankUpperBounds: {} })
    guanxing(state)
    send(state, 'decodeMsgGameStart')
    expect(snapshot(state, 2)).toMatchObject({ handCount: 0, rankUpperBounds: {} })
  })
})

describe('斗地主角色手牌', () => {
  it.each([
    ['奸雄', 14],
    ['双雄', 34],
    ['化身', 41]
  ])('%s 变点由牌对象识别，回手与再出牌都保留原身份', (_name, spellId) => {
    const state = new DoudizhuState()
    const cardId = 20700
    move(state, { ids: [cardId], to: hand(2) })
    const remaining = state.getRemainingRankCounts()
    send(state, 'decodeMsgBroadcastMoveCard', {
      card_ids: [{ card_id: cardId, suit: 2, num: 8, dynamic_spell_id: spellId }],
      card_num: 1,
      from_zone_info: hand(2),
      to_zone_info: stack(2),
      opt_seat_id: 2,
      move_type: 14,
      put_typ: 1,
      put_score: 8
    })
    move(state, { ids: [cardId], from: stack(2), to: hand(1), spellId: 15 })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 1, knownIds: [cardId] })
    expect(state.getHandCard(cardId)).toMatchObject({
      cardId,
      text: '♥7',
      displayText: '♥8',
      isExtra: true
    })
    expect(state.getRemainingRankCounts()).toEqual(remaining)
    expect(remaining).toMatchObject({ 7: 3, 8: 4 })

    move(state, { ids: [cardId], from: hand(1), to: stack(1), moveType: 14 })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 0, knownIds: [] })
    expect(state.getRemainingRankCounts()).toEqual(remaining)
  })

  it('无双牌经反馈回手后归入额外牌，原牌只扣一次黑桃 10', () => {
    const state = new DoudizhuState()
    const card = { card_id: 11000, suit: 1, num: 14, dynamic_spell_id: 21 }
    move(state, { count: 17, to: hand(2), moveType: 2 })
    move(state, { count: 17, to: hand(1), moveType: 2 })
    move(state, { ids: [11400], to: hand(1) })
    send(state, 'decodeMsgBroadcastMoveCard', {
      card_ids: [card],
      card_num: 1,
      move_type: 14,
      from_zone_info: hand(2),
      to_zone_info: stack(2),
      opt_seat_id: 2,
      put_typ: 1,
      put_score: 14,
      spell_id: 21
    })
    const remaining = state.getRemainingRankCounts()
    expect(remaining).toMatchObject({ 10: 3, A: 3 })
    expect(snapshot(state, 2)).toMatchObject({ handCount: 16, knownIds: [] })

    send(state, 'decodeMsgBroadcastMoveCard', {
      card_ids: [card],
      card_num: 1,
      move_type: 4,
      from_zone_info: stack(2),
      to_zone_info: hand(1),
      opt_seat_id: 1,
      spell_id: 15
    })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 19, knownIds: [11400, 11000] })
    expect(state.getHandCard(11400)).toMatchObject({ displayText: '♠A', isExtra: false })
    expect(state.getHandCard(11000)).toMatchObject({
      cardId: 11000,
      text: '♠10',
      displayText: '♠A',
      isExtra: true
    })
    expect(state.getRemainingRankCounts()).toEqual(remaining)

    move(state, { ids: [11000], from: hand(1), to: stack(1), moveType: 14 })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 18, knownIds: [11400] })
    expect(state.getRemainingRankCounts()).toEqual(remaining)

    send(state, 'decodeMsgGameStart')
    expect(state.getHandCard(11000)).toMatchObject({ displayText: '♠10', isExtra: false })
  })

  it('仅在取牌时收到无双标记也能识别，后续缺少变点字段时沿用已知牌面', () => {
    const state = new DoudizhuState()
    const card = { card_id: 11000, num: 14, dynamic_spell_id: 21 }
    move(state, { count: 17, to: hand(1), moveType: 2 })
    send(state, 'decodeMsgBroadcastMoveCard', {
      card_ids: [card],
      card_num: 1,
      move_type: 4,
      from_zone_info: stack(2),
      to_zone_info: hand(1),
      spell_id: 15
    })
    move(state, { count: 1, from: hand(1), to: hand(0) })
    expect(snapshot(state, 1).candidateIds).toEqual([11000])
    expect(snapshot(state, 0).candidateIds).toEqual([11000])
    expect(state.getHandCard(11000)).toMatchObject({ displayText: '♠A', isExtra: true })

    send(state, 'decodeSNoticeOp', { spell_targets: [0], data_cards: [{ card_id: 11000 }] })
    expect(snapshot(state, 0)).toMatchObject({ knownIds: [11000], candidateIds: [] })
    expect(snapshot(state, 1).candidateIds).toEqual([])
    expect(state.getHandCard(11000)).toMatchObject({ displayText: '♠A', isExtra: true })
  })

  it('三家发牌维护明暗手牌数量，仅从明牌初始发牌认定主视角', () => {
    const state = new DoudizhuState()
    send(state, 'decodeSyncGameSeat', {
      infos: [{ uid: 10 }, { seat: 1, uid: 11 }, { seat: 2, uid: 12 }]
    })
    send(state, 'decodeMsgGameStart')
    move(state, { count: 17, to: { zone_type: 201 }, moveType: 2 })
    move(state, { ids: MY_CARDS, to: hand(1), moveType: 2 })
    move(state, { count: 17, to: hand(2), moveType: 2 })

    expect(snapshot(state, 0)).toMatchObject({
      uid: 10,
      handCount: 17,
      unknownCount: 17,
      knownIds: []
    })
    expect(snapshot(state, 1)).toMatchObject({
      uid: 11,
      handCount: 17,
      unknownCount: 0,
      knownIds: MY_CARDS
    })
    expect(snapshot(state, 2)).toMatchObject({ handCount: 17, unknownCount: 17 })
    expect(state.getSnapshot().myid).toBe(1)
    expect(
      Object.values(state.getRemainingRankCounts()).reduce((total, count) => total + count, 0)
    ).toBe(37)
  })

  it('系统公开底牌只扣一次未见统计，发放后地主手牌增至 20 张', () => {
    const state = new DoudizhuState()
    move(state, { count: 17, to: hand(0), moveType: 2 })
    const ids = [31300, 41300, 40900]
    send(state, 'decodeMsgBroadcastCardZoneType', {
      card_ids: ids.map((card_id) => ({ card_id })),
      card_num: 3,
      from_zone_info: { seat_id: 255, zone_type: 104 },
      is_all: true,
      opt_seat_id: 255
    })
    const remaining = state.getRemainingRankCounts()
    move(state, { ids, from: { seat_id: 255, zone_type: 104 }, to: hand(0), moveType: 2 })

    expect(snapshot(state, 0)).toMatchObject({
      handCount: 20,
      unknownCount: 17,
      knownIds: ids,
      role: 'landlord',
      order: 1
    })
    expect(snapshot(state, 1)).toMatchObject({ role: 'farmer', order: 2 })
    expect(state.getRemainingRankCounts()).toEqual(remaining)
    expect(Object.keys(state.getSnapshot().seats)).toEqual(['0', '1', '2'])
  })

  it('强易两个方向的已知移动同步来源、目标和总数', () => {
    const state = new DoudizhuState()
    move(state, { ids: [30600], to: hand(0) })
    move(state, { ids: [20900, 31500], to: hand(1) })
    move(state, { ids: [20900], from: hand(1), to: hand(0), spellId: 100 })
    expect(snapshot(state, 0)).toMatchObject({ handCount: 2, knownIds: [30600, 20900] })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 1, knownIds: [31500] })
    move(state, { ids: [30600], from: hand(0), to: hand(1), moveType: 7, spellId: 100 })
    expect(snapshot(state, 0)).toMatchObject({ handCount: 1, knownIds: [20900] })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 2, knownIds: [31500, 30600] })
  })

  it('第二牌堆与复制牌堆均进入手牌，不扣减第一牌堆统计', () => {
    const state = new DoudizhuState()
    const before = state.getRemainingRankCounts()
    move(state, { ids: [31501, 31502], to: hand(1) })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 2,
      unknownCount: 0,
      knownIds: [31501, 31502]
    })
    expect(state.getHandCard(31501)).toMatchObject({ pileId: 2, isExtra: true })
    expect(state.getHandCard(31502)).toMatchObject({ pileId: 3, isExtra: true })
    expect(state.getRemainingRankCounts()).toEqual(before)
  })

  it('出牌、重复展示、弃牌清理仅从手牌扣一次，遗计回手可恢复持有', () => {
    const state = new DoudizhuState()
    const ids = [11100, 21100, 31100, 41100]
    move(state, { ids, to: hand(2) })
    const remaining = state.getRemainingRankCounts()
    move(state, { ids, from: hand(2), to: stack(2), moveType: 14, spellId: 18 })
    send(state, 'decodeMsgBroadcastPlayCardShow', {
      cards: ids.map((card_id) => ({ card_id })),
      card_num: 4,
      seat_id: 2,
      put_typ: 9000
    })
    expect(snapshot(state, 2)).toMatchObject({ handCount: 0, knownIds: [] })
    move(state, { ids, from: stack(2), to: hand(2), spellId: 18 })
    expect(snapshot(state, 2)).toMatchObject({ handCount: 4, knownIds: ids })
    move(state, { ids: [11100], from: hand(2), to: stack(2), moveType: 14 })
    move(state, {
      ids: [11100],
      from: stack(2),
      to: { seat_id: 255, zone_type: 103 },
      moveType: 11
    })
    expect(snapshot(state, 2)).toMatchObject({ handCount: 3, knownIds: [21100, 31100, 41100] })
    expect(state.getRemainingRankCounts()).toEqual(remaining)
  })

  it('暗牌转移保留双方候选，目标公开后按手牌容量恢复确定身份', () => {
    const state = new DoudizhuState()
    move(state, { ids: [20900, 31500], to: hand(0) })
    const remaining = state.getRemainingRankCounts()
    move(state, { ids: [0], count: 1, from: hand(0), to: hand(1) })
    expect(snapshot(state, 0)).toMatchObject({
      handCount: 1,
      unknownCount: 1,
      knownIds: [],
      candidateIds: [20900, 31500]
    })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 1,
      unknownCount: 1,
      knownIds: [],
      candidateIds: [20900, 31500]
    })
    send(state, 'decodeSNoticeOp', { spell_targets: [1], data_cards: [{ card_id: 20900 }] })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 1,
      unknownCount: 0,
      knownIds: [20900],
      candidateIds: []
    })
    expect(snapshot(state, 0)).toMatchObject({
      handCount: 1,
      unknownCount: 0,
      knownIds: [31500],
      candidateIds: []
    })
    expect(state.getRemainingRankCounts()).toEqual(remaining)
  })

  it('地主先获得三张底牌，再强易暗取暗交时保留底牌候选，整手公开可排除接收方', () => {
    const state = new DoudizhuState()
    for (const seat of [0, 1, 2]) move(state, { count: 17, to: hand(seat), moveType: 2 })
    const bottomIds = [31300, 41300, 40900]
    move(state, {
      ids: bottomIds,
      from: { seat_id: 255, zone_type: 104 },
      to: hand(0),
      moveType: 2
    })
    const remaining = state.getRemainingRankCounts()
    move(state, { count: 1, from: hand(1), to: hand(0), spellId: 100 })
    expect(snapshot(state, 0)).toMatchObject({ handCount: 21, knownIds: bottomIds })
    move(state, { count: 1, from: hand(0), to: hand(1), moveType: 7, spellId: 100 })
    expect(snapshot(state, 0)).toMatchObject({
      handCount: 20,
      unknownCount: 20,
      knownIds: [],
      candidateIds: bottomIds
    })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 17, candidateIds: bottomIds })
    expect(snapshot(state, 2).candidateIds).toEqual([])
    expect(state.getRemainingRankCounts()).toEqual(remaining)

    send(state, 'decodeMsgBroadcastCardZoneType', {
      from_zone_info: hand(1),
      card_ids: MY_CARDS.map((card_id) => ({ card_id })),
      card_num: 17,
      is_all: true
    })
    expect(snapshot(state, 0)).toMatchObject({
      handCount: 20,
      unknownCount: 17,
      knownIds: bottomIds,
      candidateIds: []
    })
    expect(snapshot(state, 1).candidateIds).toEqual([])
  })

  it('部分明牌加暗牌的混合移动只将未确定身份降为候选，第二牌堆身份独立保留', () => {
    const state = new DoudizhuState()
    move(state, { ids: [20900, 31500, 30901], count: 4, to: hand(0) })
    const remaining = state.getRemainingRankCounts()
    move(state, { ids: [20900, 0], count: 2, from: hand(0), to: hand(1) })
    expect(snapshot(state, 0)).toMatchObject({
      handCount: 2,
      knownIds: [],
      candidateIds: [31500, 30901]
    })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 2,
      knownIds: [20900],
      candidateIds: [31500, 30901]
    })
    send(state, 'decodeMsgBroadcastCardZoneType', {
      from_zone_info: hand(1),
      card_ids: [{ card_id: 20900 }, { card_id: 31500 }],
      card_num: 2,
      is_all: true
    })
    expect(snapshot(state, 0)).toMatchObject({
      handCount: 2,
      unknownCount: 1,
      knownIds: [30901],
      candidateIds: []
    })
    expect(snapshot(state, 1)).toMatchObject({ knownIds: [20900, 31500], candidateIds: [] })
    expect(state.getRemainingRankCounts()).toEqual(remaining)
  })

  it('候选牌明确出牌后从所有候选中移除，重复展示不影响其他候选和未见统计', () => {
    const state = new DoudizhuState()
    move(state, { ids: [20900, 31500], count: 3, to: hand(0) })
    move(state, { count: 1, from: hand(0), to: hand(1) })
    const remaining = state.getRemainingRankCounts()
    move(state, { ids: [20900], from: hand(0), to: stack(0), moveType: 14 })
    send(state, 'decodeMsgBroadcastPlayCardShow', { cards: [{ card_id: 20900 }], card_num: 1 })
    expect(snapshot(state, 0)).toMatchObject({
      handCount: 1,
      knownIds: [],
      candidateIds: [31500]
    })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 1,
      knownIds: [],
      candidateIds: [31500]
    })
    expect(state.getRemainingRankCounts()).toEqual(remaining)
  })

  it('候选来源整手暗交给第三家时迁移可能座位，后续公开可连续收敛', () => {
    const state = new DoudizhuState()
    move(state, { ids: [20900, 31500], count: 3, to: hand(0) })
    move(state, { count: 1, from: hand(0), to: hand(1) })
    move(state, { count: 1, from: hand(1), to: hand(2) })
    expect(snapshot(state, 0).candidateIds).toEqual([20900, 31500])
    expect(snapshot(state, 1)).toMatchObject({ handCount: 0, candidateIds: [] })
    expect(snapshot(state, 2).candidateIds).toEqual([20900, 31500])
    send(state, 'decodeSNoticeOp', { spell_targets: [2], data_cards: [{ card_id: 20900 }] })
    expect(snapshot(state, 0)).toMatchObject({ knownIds: [31500], candidateIds: [] })
    expect(snapshot(state, 2)).toMatchObject({ knownIds: [20900], candidateIds: [] })
  })

  it('候选可能暗中离开手牌区时不把另一座位误判为确定持有', () => {
    const state = new DoudizhuState()
    move(state, { ids: [20900, 31500], to: hand(0) })
    move(state, { count: 1, from: hand(0), to: hand(1) })
    move(state, { count: 1, from: hand(0), to: { seat_id: 255, zone_type: 103 } })
    expect(snapshot(state, 0)).toMatchObject({ handCount: 0, candidateIds: [] })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 1,
      knownIds: [],
      candidateIds: [20900, 31500]
    })
    move(state, { ids: [20900], from: hand(1), to: stack(1), moveType: 14 })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 0, knownIds: [], candidateIds: [] })
  })

  it.each(['decodeMsgGameStart', 'MsgGameOver'])('%s 清空跨座位候选', (className) => {
    const state = new DoudizhuState()
    move(state, { ids: [20900, 31500], to: hand(0) })
    move(state, { count: 1, from: hand(0), to: hand(1) })
    send(state, className)
    for (const seat of [0, 1, 2]) {
      expect(snapshot(state, seat)).toMatchObject({ handCount: 0, knownIds: [], candidateIds: [] })
    }
  })

  it('整手暗移时已确定的身份随整手转移，来源清空', () => {
    const state = new DoudizhuState()
    move(state, { ids: [20900, 31500], count: 3, to: hand(0) })
    move(state, { count: 3, from: hand(0), to: hand(1) })
    expect(snapshot(state, 0)).toMatchObject({ handCount: 0, knownIds: [] })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 3,
      unknownCount: 1,
      knownIds: [20900, 31500]
    })
  })

  it('区域全部公开可恢复手牌快照，出牌区公开不回填手牌', () => {
    const state = new DoudizhuState()
    move(state, { count: 3, to: hand(1) })
    send(state, 'decodeMsgBroadcastCardZoneType', {
      card_ids: [{ card_id: 31500 }, { card_id: 31502 }],
      card_num: 2,
      from_zone_info: hand(1),
      is_all: true
    })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 2,
      unknownCount: 0,
      knownIds: [31500, 31502]
    })
    move(state, { ids: [31502], from: hand(1), to: stack(1), moveType: 14 })
    send(state, 'decodeMsgBroadcastCardZoneType', {
      card_ids: [{ card_id: 31502 }],
      card_num: 1,
      from_zone_info: stack(1),
      is_all: true
    })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 1, knownIds: [31500] })
  })

  it.each([15, 16, 18])('移动消息中的显示类型 %i 不增加或扣减手牌数', (moveType) => {
    const state = new DoudizhuState()
    move(state, { count: 3, to: hand(1) })
    move(state, { ids: [20900], from: hand(1), moveType })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 3, unknownCount: 2, knownIds: [20900] })
  })

  it('手牌移入技能区后不再算手牌，返回时恢复数量和身份', () => {
    const state = new DoudizhuState()
    move(state, { ids: [31500], to: hand(1) })
    const spellZone = { seat_id: 1, zone_type: 203 }
    move(state, { ids: [31500], from: hand(1), to: spellZone, spellId: 47 })
    expect(snapshot(state, 1)).toMatchObject({
      handCount: 0,
      knownIds: [],
      spellAreas: { 47: [31500] }
    })
    move(state, { ids: [31500], from: spellZone, to: hand(1), spellId: 47 })
    expect(snapshot(state, 1)).toMatchObject({ handCount: 1, knownIds: [31500], spellAreas: {} })
  })

  it('同一手牌区内的移动只确认身份，不改变总数', () => {
    const state = new DoudizhuState()
    move(state, { count: 3, to: hand(0) })
    move(state, { ids: [31500], from: hand(0), to: hand(0) })
    expect(snapshot(state, 0)).toMatchObject({ handCount: 3, unknownCount: 2, knownIds: [31500] })
  })

  it('身份同步支持地主座位 0，新局与结束清空各座位的手牌状态', () => {
    const state = new DoudizhuState()
    send(state, 'decodeMsgIdentitySyncResponse', {
      identities: [{ identity_type: 1 }, { seat_id: 1, identity_type: 3 }]
    })
    expect(state.getSnapshot().landlordSeat).toBe(0)
    move(state, { ids: [31500], to: hand(0) })
    send(state, 'decodeMsgGameStart')
    expect(snapshot(state, 0)).toMatchObject({ handCount: 0, knownIds: [] })
    expect(state.active).toBe(true)
    move(state, { ids: [31502], to: hand(1) })
    send(state, 'MsgGameOver')
    expect(state.active).toBe(false)
    expect(snapshot(state, 1)).toMatchObject({ handCount: 0, knownIds: [] })
  })

  it('拒绝移出数量超过手牌总数的消息，保留修改前状态', () => {
    const state = new DoudizhuState()
    move(state, { ids: [20900], to: hand(0) })
    const before = state.getSnapshot()
    expect(() => move(state, { count: 2, from: hand(0), to: hand(1) })).toThrow(
      '移出张数超过手牌总数'
    )
    expect(state.getSnapshot()).toEqual(before)
  })
})
