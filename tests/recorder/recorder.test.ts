import { describe, expect, it } from 'vitest'
import {
  attachProtocolRecorder,
  captureTrackerProtocol,
  createProtocolRecorderStore,
  SessionPseudonymizer
} from '@/recorder'

describe('captureTrackerProtocol', () => {
  it('captures supported protocols and skips unlisted or outbound isSend messages', () => {
    const pseudonymizer = new SessionPseudonymizer()

    expect(
      captureTrackerProtocol({ className: 'MsgHeartAliveRep', timestamp: 123 }, pseudonymizer)
    ).toBeNull()
    expect(
      captureTrackerProtocol(
        { className: 'PubGsCMoveCard', isSend: 1, CardCount: 1, CardIDs: [10] },
        pseudonymizer
      )
    ).toBeNull()
    const message = {
      className: 'PubGsCUseSpell',
      isSend: 0,
      SpellID: 780,
      SeatID: 2,
      CardIDs: [11, 22],
      ByteData: new Uint8Array([1, 2, 3]),
      printIgnorList: ['ByteData']
    }
    const captured = captureTrackerProtocol(message, pseudonymizer)

    expect(captured).toEqual({
      className: 'PubGsCUseSpell',
      payload: {
        SpellID: 780,
        SeatID: 2,
        CardIDs: [11, 22]
      },
      redactedCount: 0
    })

    message.CardIDs.push(33)
    expect(captured?.payload.CardIDs).toEqual([11, 22])
  })

  it('redacts decodeGameRecordInitInfo and decodeGsClientUserSeatFlagNtf including prototype getters', () => {
    const pseudonymizer = new SessionPseudonymizer()

    const initMsg = {
      className: 'decodeGameRecordInitInfo',
      ProtoObj: {
        matchName: '身份演武军争',
        gameId: { low: -1804863040, high: 207369892, unsigned: true }
      }
    }

    const initCaptured = captureTrackerProtocol(initMsg, pseudonymizer)
    expect(initCaptured?.payload).toEqual({
      ProtoObj: {
        matchName: '身份演武军争'
      }
    })
    expect(initCaptured?.redactedCount).toBe(1)

    const seatProto = {}
    Object.defineProperty(seatProto, 'data', {
      get() {
        return {
          protoObj: {
            seatinfo: [
              { seat_id: 7, user_temp_id: 111222333 },
              { seat_id: 0, user_temp_id: 444555666 }
            ]
          }
        }
      }
    })
    const seatMsg = Object.assign(Object.create(seatProto), {
      className: 'decodeGsClientUserSeatFlagNtf'
    })

    const seatCaptured = captureTrackerProtocol(seatMsg, pseudonymizer)
    expect(seatCaptured?.payload).toEqual({
      data: {
        protoObj: {
          seatinfo: [
            { seat_id: 7, user_temp_id: 900_000_001 },
            { seat_id: 0, user_temp_id: 900_000_002 }
          ]
        }
      }
    })
  })

  it('emits empty end-of-game payloads and preserves reconnect card data', () => {
    const pseudonymizer = new SessionPseudonymizer()

    expect(
      captureTrackerProtocol(
        {
          className: 'MsgGameOver',
          game_id: { low: -1804863040, high: 207369892, unsigned: true }
        },
        pseudonymizer
      )?.payload
    ).toEqual({})
    expect(
      captureTrackerProtocol({ className: 'ClientLeavetableRep' }, pseudonymizer)?.payload
    ).toEqual({})

    const reconnectMsg = {
      className: 'MsgReconnectGame',
      CardPileCount: 80,
      SeatInfos: [
        {
          SeatID: 1,
          HandCardCount: 4,
          EquipCardCount: 1,
          EquipCards: [{ CardId: 101 }],
          JudgeCardCount: 0,
          JudgeCards: []
        }
      ]
    }

    const captured = captureTrackerProtocol(reconnectMsg, pseudonymizer)
    expect(captured?.payload).toEqual({
      CardPileCount: 80,
      SeatInfos: [
        {
          SeatID: 1,
          HandCardCount: 4,
          EquipCardCount: 1,
          EquipCards: [{ CardId: 101 }],
          JudgeCardCount: 0,
          JudgeCards: []
        }
      ]
    })
  })

  it.each([
    ['decodeSyncGameSeat', { infos: [{ seat: 0 }] }],
    ['decodeMsgGameStart', { base_multiplier: 1, base_score: 50 }],
    ['decodeMsgOptionalGeneralsResponse', { general_ids: [8010, 8031, 8008], opt_seat: 1 }],
    ['decodeMsgPreSelectGeneralResponse', {}],
    ['decodeMsgSelectGeneralResponse', { req_msg: { general_ids: [8008] } }],
    ['decodeMsgBroadcastGeneralNotify', {}],
    ['decodeMsgCurGamePhaseNtf', { cur_seat_id: 255, phase: 102 }],
    ['decodeMsgRequestGrabLandlordNotify', {}],
    ['decodeMsgIdentitySyncResponse', { identities: [{ identity_type: 1 }] }],
    ['decodeSyncGameData', { rate: 4 }],
    [
      'decodeMsgBroadcastCardZoneType',
      { card_num: 3, from_zone_info: { seat_id: 255, zone_type: 104 }, is_all: true }
    ],
    [
      'decodeMsgBroadcastMoveCard',
      { card_num: 17, move_type: 2, to_zone_info: { zone_type: 201 } }
    ],
    ['decodeSNoticeOp', { spell_targets: [1], spell_id: 100, options: [2] }],
    [
      'decodeMsgRequestPlayCardNotify',
      { opt_index: { low: 8, high: 0, unsigned: false }, opt_time: 30 }
    ],
    ['decodeMsgBroadcastPlayCardShow', { cards: [{ card_id: 31502 }], card_num: 1, seat_id: 1 }],
    ['decodeSSyncUseSkill', { seat: 1, spell_id: 9, cnt: 2 }],
    ['MsgGameOver', { Count: 3, GameModel: 47, ModeType: 175, Result: 2, RuleType: 47 }],
    ['ClientLeavetableRep', {}]
  ])('可完整录制斗地主协议 %s 的正文', (className, payload) => {
    expect(
      captureTrackerProtocol({ className, ProtoObj: payload }, new SessionPseudonymizer())?.payload
    ).toEqual(payload)
  })

  it.each(['ProtoObj', 'protoObj'])(
    '从 %s 提取斗地主移动正文，保留牌堆后缀、系统操作和牌区',
    (key) => {
      const payload = {
        card_ids: [{ card_id: 31500 }, { card_id: 31503 }],
        card_num: 2,
        move_type: 4,
        from_zone_info: { seat_id: 255, zone_type: 101 },
        to_zone_info: { seat_id: 0, zone_type: 201 },
        opt_seat_id: 255,
        spell_id: 9
      }
      const captured = captureTrackerProtocol(
        {
          ClassName: 'decodeMsgBroadcastMoveCard',
          [key]: payload,
          ByteData: new Uint8Array([1, 2, 3])
        },
        new SessionPseudonymizer()
      )
      expect(captured?.payload).toEqual(payload)
      payload.card_ids[0].card_id = 20900
      expect(captured?.payload.card_ids).toEqual([{ card_id: 31500 }, { card_id: 31503 }])
    }
  )

  it('直接正文和原型 getter 正文均保留斗地主字段，座位 UID 沿用会话匿名映射', () => {
    const pseudonymizer = new SessionPseudonymizer()
    const source = {
      infos: [{ uid: 123456 }, { uid: 234567, seat: 1, show_seat: 1 }]
    }
    const wrapped = Object.create({
      get ProtoObj() {
        return source
      }
    })
    wrapped.className = 'decodeSyncGameSeat'
    const captured = captureTrackerProtocol(wrapped, pseudonymizer)
    const direct = captureTrackerProtocol(
      { className: 'decodeSyncGameSeat', ...source },
      pseudonymizer
    )
    expect(captured?.payload).toEqual({
      infos: [{ uid: 900_000_001 }, { uid: 900_000_002, seat: 1, show_seat: 1 }]
    })
    expect(direct?.payload).toEqual(captured?.payload)
    expect(captured?.redactedCount).toBe(2)
  })

  it('斗地主结束保存模式与结果摘要，排除游戏标识及额外元数据', () => {
    expect(
      captureTrackerProtocol(
        {
          className: 'MsgGameOver',
          ProtoObj: {
            Count: 3,
            GameModel: 47,
            ModeType: 175,
            Result: 2,
            RuleType: 47,
            game_id: { low: 123, high: 456 },
            user_name: '玩家昵称'
          }
        },
        new SessionPseudonymizer()
      )?.payload
    ).toEqual({
      Count: 3,
      GameModel: 47,
      ModeType: 175,
      Result: 2,
      RuleType: 47
    })
  })

  it('不录制斗地主主动发送消息', () => {
    expect(
      captureTrackerProtocol(
        {
          className: 'decodeSNoticeOp',
          isSend: 1,
          ProtoObj: { spell_targets: [1], data_cards: [{ card_id: 31502 }] }
        },
        new SessionPseudonymizer()
      )
    ).toBeNull()
  })
})

describe('createProtocolRecorderStore', () => {
  it('斗地主发牌、出牌和结束按原始顺序导出 JSONL', () => {
    const store = createProtocolRecorderStore()
    store.start()
    const messages = [
      { className: 'decodeMsgGameStart', ProtoObj: { base_score: 50 } },
      {
        className: 'decodeMsgBroadcastMoveCard',
        ProtoObj: {
          card_num: 17,
          move_type: 2,
          to_zone_info: { seat_id: 1, zone_type: 201 }
        }
      },
      {
        className: 'decodeMsgBroadcastPlayCardShow',
        protoObj: {
          card_num: 1,
          cards: [{ card_id: 31502 }],
          seat_id: 1,
          put_typ: 1
        }
      },
      { className: 'MsgGameOver', Count: 3, GameModel: 47, ModeType: 175, Result: 2, RuleType: 47 }
    ]
    messages.forEach((message) => expect(store.ingest(message)).toBe(true))
    const records = store
      .toJsonl()
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    expect(records.map((record) => record.seq)).toEqual([1, 2, 3, 4])
    expect(records.map((record) => record.className)).toEqual(
      messages.map((message) => message.className)
    )
    expect(records[1].payload).toEqual({
      card_num: 17,
      move_type: 2,
      to_zone_info: { seat_id: 1, zone_type: 201 }
    })
    expect(records[2].payload.cards).toEqual([{ card_id: 31502 }])
    expect(records[3].payload).toMatchObject({ ModeType: 175, Result: 2 })
  })

  it('stores desensitized records in memory with strict sequential seq and valid JSONL output', () => {
    const store = createProtocolRecorderStore({ maxRecords: 2 })

    // Inactive store ignores messages
    expect(store.ingest({ className: 'GsCFirstPhaseRole', SeatID: 1 })).toBe(false)
    expect(store.toJsonl()).toBe('')

    store.start()
    expect(store.ingest({ className: 'GsCFirstPhaseRole', SeatID: 1 })).toBe(true)
    expect(
      store.ingest({
        className: 'decodeGsClientUserSeatFlagNtf',
        data: { protoObj: { seatinfo: [{ seat_id: 0, user_temp_id: 999888777 }] } }
      })
    ).toBe(true)
    // Limit reached
    expect(store.ingest({ className: 'GsCFirstPhaseRole', SeatID: 1 })).toBe(false)

    expect(store.getStatus()).toEqual({
      active: true,
      count: 2,
      limitReached: true,
      redactedFieldsCount: 1
    })

    const lines = store.toJsonl().trim().split('\n')
    expect(lines).toHaveLength(2)

    const parsed = lines.map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(parsed.map((item) => Object.keys(item).sort())).toEqual([
      ['className', 'payload', 'seq'],
      ['className', 'payload', 'seq']
    ])
    expect(parsed[0]).toEqual({
      seq: 1,
      className: 'GsCFirstPhaseRole',
      payload: { SeatID: 1 }
    })
    expect(parsed[1]).toEqual({
      seq: 2,
      className: 'decodeGsClientUserSeatFlagNtf',
      payload: { data: { protoObj: { seatinfo: [{ seat_id: 0, user_temp_id: 900_000_001 }] } } }
    })

    store.stop()
    expect(store.getStatus().active).toBe(false)
    expect(store.getRecords()).toHaveLength(2)

    store.clear()
    expect(store.getStatus()).toEqual({
      active: false,
      count: 0,
      limitReached: false,
      redactedFieldsCount: 0
    })
  })

  it('attaches idempotently to module queue', () => {
    const queue: ((...args: unknown[]) => void)[] = []
    expect(attachProtocolRecorder(queue)).toBe(true)
    expect(attachProtocolRecorder(queue)).toBe(false)
    expect(queue).toHaveLength(1)
  })
})
