import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearProtocolRecording,
  getProtocolRecordingSnapshot,
  MAX_PROTOCOL_RECORDS,
  recordTrackerProtocol,
  serializeProtocolRecording,
  startProtocolRecording,
  stopProtocolRecording,
  subscribeProtocolRecordingStatus,
  type ProtocolRecordingStatus
} from '@/tracker/runtime/protocolRecorder'
import {
  projectTrackerProtocol,
  shouldRecordTrackerProtocol,
  SKILL_PROTOCOL_RECORDING_RULES
} from '@/tracker/runtime/protocolRecordingRules'

import { DEFAULT_SKILL_PLUGINS } from '@/tracker/skill/registerHandlers'

describe('tracker protocol recording rules', () => {
  it('只接受会改变记牌器状态或回放上下文的协议', () => {
    expect(shouldRecordTrackerProtocol({ className: 'PubGsCMoveCard' })).toBe(true)
    expect(shouldRecordTrackerProtocol({ className: 'MsgGamePlayCardNtf' })).toBe(true)
    expect(shouldRecordTrackerProtocol({ className: 'decodeSSCChatmsgNtf' })).toBe(false)
    expect(shouldRecordTrackerProtocol({ className: 'MsgHeartAliveRep' })).toBe(false)
    expect(shouldRecordTrackerProtocol({ className: 'GsCTriggerSpellNew' })).toBe(false)
    expect(shouldRecordTrackerProtocol({ className: 'decodeGameDealPileTopCardList' })).toBe(false)
  })

  it('按协议字段进一步过滤混合用途消息', () => {
    const mainSeatContext = { mySeatID: 6 }

    expect(
      shouldRecordTrackerProtocol(
        {
          className: 'PubGsCUseCard',
          SeatID: 6,
          useType: 1,
          isSend: 0,
          spellID: 1
        },
        mainSeatContext
      )
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol(
        {
          className: 'PubGsCUseCard',
          SeatID: 4,
          useType: 1,
          isSend: 0,
          spellID: 1
        },
        mainSeatContext
      )
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCUseCard',
        SeatID: 6,
        useType: 0,
        isSend: 1,
        spellID: 0
      })
    ).toBe(false)

    expect(
      shouldRecordTrackerProtocol(
        { className: 'PubGsCUseSpell', SpellID: 3090, SeatID: 4, EffectIndex: 1, isSend: 0 },
        { currentSeatID: 4 }
      )
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol(
        { className: 'PubGsCUseSpell', SpellID: 3090, SeatID: 6, EffectIndex: 1, isSend: 0 },
        { currentSeatID: 4 }
      )
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCUseSpell',
        SpellID: 3750,
        EffectIndex: 2,
        DestSeatIDs: [],
        isSend: 0
      })
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCUseSpell',
        SpellID: 3730,
        EffectIndex: 1,
        DestSeatIDs: [3],
        isSend: 0
      })
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCUseSpell',
        SpellID: 3750,
        EffectIndex: 2,
        DestSeatIDs: [6],
        isSend: 0
      })
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({ className: 'PubGsCUseSpell', SpellID: 4022, isSend: 0 })
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCUseSpell',
        SpellID: 3731,
        EffectIndex: 2,
        DestSeatIDs: [3],
        isSend: 0
      })
    ).toBe(true)

    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCMoveCard',
        CardCount: 1,
        MoveType: 1,
        ToZone: 5,
        isSend: 0
      })
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCMoveCard',
        CardCount: 0,
        MoveType: 1,
        ToZone: 5,
        isSend: 0
      })
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({
        className: 'PubGsCMoveCard',
        CardCount: 1,
        MoveType: 1,
        ToZone: 5,
        isSend: 1
      })
    ).toBe(false)

    expect(
      shouldRecordTrackerProtocol({
        className: 'CGsRoleSpellOptRep',
        SpellID: 7009,
        Type: 30,
        Datas: [1, 2]
      })
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol({
        className: 'CGsRoleSpellOptRep',
        SpellID: 7009,
        Type: 30,
        Datas: []
      })
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol(
        {
          className: 'CGsRoleSpellOptRep',
          SpellID: 3483,
          Type: 53,
          Datas: [7, 6, 1, 48, 1, 110]
        },
        { mySeatID: 6 }
      )
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol(
        {
          className: 'CGsRoleSpellOptRep',
          SpellID: 3483,
          Type: 53,
          Datas: [7, 6, 1, 48, 1, 110]
        },
        { mySeatID: 7 }
      )
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({
        className: 'GsCRoleOptTargetNtf',
        SpellID: 4,
        targetSeatID: 6,
        Params: [1]
      })
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol({
        className: 'GsCRoleOptTargetNtf',
        SpellID: 4,
        targetSeatID: 6,
        Params: []
      })
    ).toBe(false)

    expect(shouldRecordTrackerProtocol({ className: 'GsCUpdateRoleDataNtf', StateID: 58 })).toBe(
      true
    )
    expect(shouldRecordTrackerProtocol({ className: 'GsCUpdateRoleDataNtf', StateID: 47 })).toBe(
      false
    )

    expect(shouldRecordTrackerProtocol({ className: 'GsCUpdateRoleDataExNtf', DataID: 3544 })).toBe(
      true
    )
    expect(shouldRecordTrackerProtocol({ className: 'GsCUpdateRoleDataExNtf', DataID: 8 })).toBe(
      true
    )
    expect(shouldRecordTrackerProtocol({ className: 'GsCUpdateRoleDataExNtf', DataID: 3709 })).toBe(
      true
    )
    expect(shouldRecordTrackerProtocol({ className: 'GsCUpdateRoleDataExNtf', DataID: 4022 })).toBe(
      false
    )

    expect(
      shouldRecordTrackerProtocol({
        className: 'GsCRoleOptTargetNtf',
        SpellID: 987,
        targetSeatID: 6,
        Param: 1,
        Params: [1, 0, 2]
      })
    ).toBe(true)
    expect(shouldRecordTrackerProtocol({ className: 'GsCRoleOptTargetNtf', SpellID: 4021 })).toBe(
      false
    )

    expect(
      shouldRecordTrackerProtocol({
        className: 'CGsRoleSpellOptRep',
        SpellID: 7009,
        Type: 30,
        Datas: [1]
      })
    ).toBe(true)
    expect(shouldRecordTrackerProtocol({ className: 'CGsRoleSpellOptRep', SpellID: 4022 })).toBe(
      false
    )
    expect(
      shouldRecordTrackerProtocol({ className: 'CGsRoleSpellOptRep', Type: 72, Datas: [1] })
    ).toBe(true)
  })
  it('全部默认插件声明与录制器技能允许集合、字段并集一致', () => {
    for (const kind of ['useSpell', 'roleOptTarget', 'roleSpellOpt', 'roleDataEx'] as const) {
      const declared = DEFAULT_SKILL_PLUGINS.flatMap((plugin) =>
        (plugin.protocolSubscription?.[kind] ?? []).map(({ ids, fields }) => ({ ids, fields }))
      )
      expect(SKILL_PROTOCOL_RECORDING_RULES[kind].ids).toEqual(
        new Set(declared.flatMap((item) => item.ids))
      )
      expect(SKILL_PROTOCOL_RECORDING_RULES[kind].fields).toEqual(
        new Set(declared.flatMap((item) => item.fields))
      )
    }
  })
  it.each([3434, 3854, 7180])('技能 %s 保留实体补全与排序所需字段', (SpellID) => {
    const message = {
      className: 'PubGsCUseSpell',
      SpellID,
      isSend: 0,
      CardIDs: [11],
      Params: [0],
      card_count: 1,
      dest_Count: 1
    }
    expect(shouldRecordTrackerProtocol(message)).toBe(true)
    expect(projectTrackerProtocol(message)?.payload).toMatchObject({
      Params: [0],
      card_count: 1,
      dest_Count: 1
    })
  })
  it('下书选择保留 data_count，择行目标通知进入录制且玩家显隐不录制', () => {
    const choice = {
      className: 'CGsRoleSpellOptRep',
      SpellID: 361,
      Type: 22,
      Datas: [2, 1],
      data_count: 2
    }
    expect(shouldRecordTrackerProtocol(choice)).toBe(true)
    expect(projectTrackerProtocol(choice)?.payload.data_count).toBe(2)
    expect(
      shouldRecordTrackerProtocol({
        ...choice,
        Type: 7
      })
    ).toBe(false)
    expect(
      shouldRecordTrackerProtocol({ className: 'GsCRoleOptTargetNtf', SpellID: 3854, Params: [1] })
    ).toBe(true)
    expect(
      shouldRecordTrackerProtocol({
        className: 'MsgGamePlayerShowStatusNtf',
        Count: 1,
        SeatData: [[0, 1]]
      })
    ).toBe(false)
  })
})

describe('tracker protocol projection', () => {
  it('只保留移动协议业务字段', () => {
    const message = {
      ByteData: [1, 2, 3],
      CardCount: 4,
      CardIDs: [0, 0, 0, 0],
      DataCount: 0,
      FromID: 255,
      FromPosition: 65280,
      FromZone: 1,
      FromZoneParam: 0,
      MoveType: 1,
      SpellID: 0,
      SrcSeatID: 7,
      ToID: 7,
      ToPosition: 65280,
      ToZone: 5,
      ToZoneParam: 0,
      className: 'PubGsCMoveCard',
      data: { version: 4080, protoObj: { ignored: true } },
      errCode: 0,
      errMsg: '',
      fromSocket2: false,
      id: 21209,
      isResume: true,
      isSend: 0,
      msgQueuePriority: 0,
      pbMsgType: 0,
      printIgnorList: ['data'],
      printJsonIgnorList: ['data'],
      protoName: 'Protocol',
      receviedStatus: 3,
      sendStatus: 3,
      timestamp: 7000,
      userID: 0,
      _className_: 'PubGsCMoveCard'
    }

    expect(projectTrackerProtocol(message)).toEqual({
      className: 'PubGsCMoveCard',
      payload: {
        CardCount: 4,
        CardIDs: [0, 0, 0, 0],
        FromID: 255,
        FromPosition: 65280,
        FromZone: 1,
        FromZoneParam: 0,
        MoveType: 1,
        SpellID: 0,
        SrcSeatID: 7,
        isSend: 0,
        ToID: 7,
        ToPosition: 65280,
        ToZone: 5,
        ToZoneParam: 0
      }
    })
  })

  it('对局结束只保留生命周期事件，不保存结算明细或时间', () => {
    expect(
      projectTrackerProtocol({
        className: 'MsgGameOver',
        time: 104,
        round: 4,
        Result: 2,
        Players: [{ SeatID: 4, SelfResult: { Result: 1 } }],
        SelfResult: { SeatID: 6, Result: 0 }
      })
    ).toEqual({
      className: 'MsgGameOver',
      payload: {}
    })
  })

  it('已支持回放协议只保留处理器读取的业务字段', () => {
    expect(
      projectTrackerProtocol({
        className: 'MsgGamePlayCardNtf',
        Param: 0,
        cardCount: 2,
        CardList: [1, 2]
      })
    ).toEqual({
      className: 'MsgGamePlayCardNtf',
      payload: { CardList: [1, 2] }
    })

    expect(
      projectTrackerProtocol({
        className: 'PubGsCUseSpell',
        SpellID: 3157,
        SeatID: 6,
        SrcSeatID: 6,
        CardIDs: [1],
        EffectIndex: 1,
        DestSeatIDs: [],
        Params: [99],
        GeneralID: 123
      })
    ).toEqual({
      className: 'PubGsCUseSpell',
      payload: {
        SpellID: 3157,
        SeatID: 6,
        SrcSeatID: 6,
        CardIDs: [1],
        EffectIndex: 1,
        DestSeatIDs: [],
        Params: [99]
      }
    })

    expect(
      projectTrackerProtocol({
        className: 'PubGsCUseSpell',
        SpellID: 3731,
        SeatID: 4,
        SkillOwerSeatID: 4,
        EffectIndex: 2,
        DestSeatIDs: [3]
      })
    ).toEqual({
      className: 'PubGsCUseSpell',
      payload: {
        SpellID: 3731,
        SeatID: 4,
        SkillOwerSeatID: 4,
        EffectIndex: 2,
        DestSeatIDs: [3]
      }
    })

    expect(
      projectTrackerProtocol({
        className: 'SmsgGameSetCharacter',
        Count: 1,
        SetCharacterParam: 0,
        Infos: [{ SeatID: 6, CharacterID: 606, Country: 1 }]
      })
    ).toEqual({
      className: 'SmsgGameSetCharacter',
      payload: { Infos: [{ SeatID: 6, CharacterID: 606 }] }
    })
  })

  it('保留最早的重连版本通知，不记录无关版本字段', () => {
    expect(projectTrackerProtocol({ className: 'SsClientVersionNtf', Version: 4080 })).toEqual({
      className: 'SsClientVersionNtf',
      payload: {}
    })
  })

  it('为录像开局保留处理器实际读取的 seatinfo', () => {
    const message = {
      className: 'decodeGsClientUserSeatFlagNtf',
      accountName: '不需要保存',
      data: {
        version: 4080,
        timestamp: 7000,
        protoObj: {
          seatinfo: [{ seat_id: 1, user_temp_id: 100, nickname: '不需要保存', timestamp: 8000 }]
        }
      },
      nickname: '不需要保存'
    }

    expect(projectTrackerProtocol(message)).toEqual({
      className: 'decodeGsClientUserSeatFlagNtf',
      payload: {
        data: {
          protoObj: {
            seatinfo: [{ seat_id: 1, user_temp_id: 100 }]
          }
        }
      }
    })
  })

  it('为录像初始化协议保留完整 gameId 与 matchName，不保存其它元信息', () => {
    const gameId = { low: -1804863040, high: 207369892, unsigned: true }
    const message = {
      accountName: '不需要保存',
      className: 'decodeGameRecordInitInfo',
      nickname: '不需要保存'
    }
    Object.defineProperty(message, 'ProtoObj', {
      get() {
        return {
          gameId,
          matchName: '斗地主',
          ex_type: { low: 1930291071, high: 4074631, unsigned: true },
          timestamp: 9000,
          ignored: true
        }
      }
    })

    expect(projectTrackerProtocol(message)).toEqual({
      className: 'decodeGameRecordInitInfo',
      payload: { ProtoObj: { gameId, matchName: '斗地主' } }
    })
  })

  it('初始化信息缺少模式名时仍保留 gameId，旧数据缺少 gameId 时保留模式名', () => {
    const gameId = { low: -1804863040, high: 207369892, unsigned: true }
    for (const ProtoObj of [{ gameId }, { matchName: '新欢乐排位' }]) {
      const projected = projectTrackerProtocol({ className: 'decodeGameRecordInitInfo', ProtoObj })
      expect(projected?.payload).toEqual({ ProtoObj })
    }
  })

  it('重连消息保存牌堆数量、手牌基线和装备判定身份，忽略未参与追踪的状态字段', () => {
    const message = {
      className: 'MsgReconnectGame',
      CardPileCount: 71,
      SeatInfos: [
        {
          SeatID: 7,
          HandCardCount: 0,
          EquipCardCount: 2,
          EquipCards: [
            { CardId: 122, SubType: 1 },
            { CardId: 136, SubType: 2 }
          ],
          JudgeCardCount: 1,
          JudgeCards: [{ CardId: 32, SpellId: 15 }],
          CharacterID: 638,
          Figure: 2,
          HP: 1,
          States: [{ SpellId: 9000 }]
        }
      ]
    }

    expect(projectTrackerProtocol(message)).toEqual({
      className: 'MsgReconnectGame',
      payload: {
        CardPileCount: 71,
        SeatInfos: [
          {
            SeatID: 7,
            HandCardCount: 0,
            EquipCardCount: 2,
            EquipCards: [{ CardId: 122 }, { CardId: 136 }],
            JudgeCardCount: 1,
            JudgeCards: [{ CardId: 32, SpellId: 15 }],
            CharacterID: 638,
            Figure: 2
          }
        ]
      }
    })
    expect(projectTrackerProtocol({ className: 'MsgReconnectGame' })).toEqual({
      className: 'MsgReconnectGame',
      payload: {}
    })
  })

  it.each([0, 7])('重连手牌通知即使只有零 ID 也保存主视角座位 %s', (SeatIndex) => {
    expect(
      projectTrackerProtocol({
        className: 'MsgReconnectGameHand',
        CardIDs: [0],
        Count: 1,
        SeatIndex
      })
    ).toEqual({
      className: 'MsgReconnectGameHand',
      payload: { CardIDs: [0], Count: 1, SeatIndex }
    })
  })

  it('重连手牌录制保留完整正零 ID 组和手牌总数', () => {
    expect(
      projectTrackerProtocol({
        className: 'MsgReconnectGameHand',
        CardIDs: [11, 0, 12],
        Count: 3,
        SeatIndex: 7
      })
    ).toEqual({
      className: 'MsgReconnectGameHand',
      payload: { CardIDs: [11, 0, 12], Count: 3, SeatIndex: 7 }
    })
  })

  it('只在处理或回放实际使用 isSend 的协议中保留该字段', () => {
    expect(
      projectTrackerProtocol({
        className: 'MsgNtfUseCardType',
        isSend: 1,
        castSeatId: 3,
        spellID: 1
      })
    ).toEqual({
      className: 'MsgNtfUseCardType',
      payload: { isSend: 1, castSeatId: 3, spellID: 1 }
    })

    expect(
      projectTrackerProtocol({ className: 'PubGsCMoveCard', isSend: 0, CardIDs: [1] })
    ).toEqual({
      className: 'PubGsCMoveCard',
      payload: { isSend: 0, CardIDs: [1] }
    })

    expect(
      projectTrackerProtocol({ className: 'PubGsCUseSpell', isSend: 0, SpellID: 3138, SeatID: 3 })
    ).toEqual({
      className: 'PubGsCUseSpell',
      payload: { isSend: 0, SpellID: 3138, SeatID: 3 }
    })
  })
})

describe('tracker protocol recorder', () => {
  beforeEach(async () => {
    await clearProtocolRecording()
  })

  afterEach(async () => {
    await clearProtocolRecording()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('默认关闭，手动开启后才按序号记录', async () => {
    recordTrackerProtocol({ className: 'PubGsCMoveCard', CardIDs: [1], timestamp: 1 })
    expect(getProtocolRecordingSnapshot()).toEqual([])

    startProtocolRecording()
    recordTrackerProtocol({ className: 'decodeSSCChatmsgNtf', Content: 'ignored' })
    recordTrackerProtocol({ className: 'PubGsCMoveCard', CardIDs: [1], timestamp: 2 })
    recordTrackerProtocol({ className: 'MsgGameTurnNtf', TurnCnt: 1, timestamp: 3 })
    await stopProtocolRecording()
    recordTrackerProtocol({ className: 'PubGsCMoveCard', CardIDs: [2] })

    const recording = getProtocolRecordingSnapshot()
    expect(recording).toEqual([
      {
        seq: 1,
        className: 'PubGsCMoveCard',
        payload: { CardIDs: [1] }
      },
      {
        seq: 2,
        className: 'MsgGameTurnNtf',
        payload: { TurnCnt: 1 }
      }
    ])

    const serialized = serializeProtocolRecording(recording)
    expect(serialized).toBe(
      '{"seq":1,"className":"PubGsCMoveCard","payload":{"CardIDs":[1]}}\n' +
        '{"seq":2,"className":"MsgGameTurnNtf","payload":{"TurnCnt":1}}\n'
    )
    expect(serialized).not.toContain('timestamp')
  })

  it('录制时按主视角过滤不会改变记牌状态的出牌消息', async () => {
    startProtocolRecording()
    recordTrackerProtocol(
      {
        className: 'PubGsCUseCard',
        SeatID: 4,
        useType: 1,
        isSend: 0,
        spellID: 1
      },
      { mySeatID: 6 }
    )
    recordTrackerProtocol(
      {
        className: 'PubGsCUseCard',
        SeatID: 6,
        useType: 1,
        isSend: 0,
        spellID: 1
      },
      { mySeatID: 6 }
    )
    await stopProtocolRecording()

    expect(getProtocolRecordingSnapshot()).toEqual([
      {
        seq: 1,
        className: 'PubGsCUseCard',
        payload: { SeatID: 6, useType: 1, isSend: 0, spellID: 1 }
      }
    ])
  })

  it('只录制接收侧技能通知并在 JSONL 中保留消息方向', async () => {
    const message = { className: 'PubGsCUseSpell', SpellID: 3138, SeatID: 3 }

    startProtocolRecording()
    recordTrackerProtocol({ ...message, isSend: 1 })
    recordTrackerProtocol(message)
    recordTrackerProtocol({ ...message, isSend: 0 })
    recordTrackerProtocol({ className: 'MsgGameTurnNtf', TurnCnt: 1 })
    await stopProtocolRecording()

    const recording = getProtocolRecordingSnapshot()
    expect(recording).toEqual([
      {
        seq: 1,
        className: 'PubGsCUseSpell',
        payload: { SpellID: 3138, SeatID: 3, isSend: 0 }
      },
      {
        seq: 2,
        className: 'MsgGameTurnNtf',
        payload: { TurnCnt: 1 }
      }
    ])
    const serialized = serializeProtocolRecording(recording)
    expect(
      serialized
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    ).toEqual(recording)
  })

  it('达到最大条数后自动停止并通过状态监听器提示', async () => {
    const statuses: ProtocolRecordingStatus[] = []
    const unsubscribe = subscribeProtocolRecordingStatus((status) => statuses.push(status))

    startProtocolRecording()
    for (let index = 0; index <= MAX_PROTOCOL_RECORDS; index += 1) {
      recordTrackerProtocol({ className: 'MsgGameTurnNtf', TurnCnt: index })
    }
    await stopProtocolRecording()
    await Promise.resolve()
    unsubscribe()

    expect(getProtocolRecordingSnapshot()).toHaveLength(MAX_PROTOCOL_RECORDS)
    expect(statuses.at(-1)).toEqual({
      active: false,
      count: MAX_PROTOCOL_RECORDS,
      limitReached: true
    })
  })
})
