import { describe, expect, it } from 'vitest'
import {
  attachProtocolRecorder,
  captureTrackerProtocol,
  createProtocolRecorderStore,
  SessionPseudonymizer
} from '@/recorder'

describe('captureTrackerProtocol', () => {
  it('captures only the 22 tracker protocols and skips non-tracker or outbound isSend messages', () => {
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
})

describe('createProtocolRecorderStore', () => {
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
