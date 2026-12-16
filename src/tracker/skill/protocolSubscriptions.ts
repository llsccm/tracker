import {
  FULL_HAND_ROLE_OPT_SPELL_IDS,
  PARTIAL_HAND_ROLE_OPT_SPELL_IDS
} from '../protocol/protocolRules'
import type { ProtocolRecordingInput, ProtocolSubscription } from '../protocol/skillRules'
import type { RoomSkillPlugin } from '../room/moveEvents'

export const USE_SPELL_FIELDS = [
  'SpellID',
  'SeatID',
  'SrcSeatID',
  'SkillOwerSeatID',
  'EffectIndex',
  'CardIDs',
  'DestSeatIDs',
  'Params',
  'card_count',
  'dest_Count',
  'isSend'
] as const
export const ROLE_OPT_FIELDS = [
  'SpellID',
  'SeatID',
  'SrcSeatID',
  'targetSeatID',
  'Param',
  'Params',
  'Type'
] as const
export const ROLE_SPELL_FIELDS = ['SpellID', 'SeatID', 'Datas', 'Type', 'data_count'] as const
export const ROLE_DATA_FIELDS = ['DataID', 'Datas', 'SeatID'] as const

export function roleOptSubscription(
  ids: readonly number[],
  shouldRecord?: ProtocolSubscription['shouldRecord']
): ProtocolSubscription {
  return { ids, fields: ROLE_OPT_FIELDS, shouldRecord }
}

export function hasTarget(input: ProtocolRecordingInput): boolean {
  const seatID = input.number('targetSeatID')
  return seatID !== undefined && seatID !== 255
}

/** 外围 handler 仍在消费的协议声明；本阶段只收口录制元数据，不迁移处理行为。 */
export const protocolSubscriptionPlugins: readonly RoomSkillPlugin[] = [
  {
    id: 'counterSpellProtocols',
    spellIDs: [],
    protocolSubscription: {
      useSpell: [
        {
          ids: [3090],
          fields: USE_SPELL_FIELDS,
          shouldRecord: (input) =>
            input.number('EffectIndex') === 1 &&
            (input.currentSeatID === undefined || input.number('SeatID') === input.currentSeatID)
        },
        { ids: [3138, 3161, 3185, 3193], fields: USE_SPELL_FIELDS },
        {
          ids: [3750],
          fields: USE_SPELL_FIELDS,
          shouldRecord: (input) =>
            input.number('EffectIndex') === 2 && input.array('DestSeatIDs').length === 0
        }
      ]
    }
  },
  {
    id: 'handRevealProtocols',
    spellIDs: [],
    protocolSubscription: {
      roleOptTarget: [
        roleOptSubscription(
          [...FULL_HAND_ROLE_OPT_SPELL_IDS],
          (input) => hasTarget(input) && input.array('Params').length > 0
        ),
        roleOptSubscription(
          [...PARTIAL_HAND_ROLE_OPT_SPELL_IDS],
          (input) =>
            hasTarget(input) && input.number('Param') === 0 && input.array('Params').length > 0
        ),
        roleOptSubscription(
          [943],
          (input) => input.number('Param') === 0 && input.array('Params').length === 1
        ),
        roleOptSubscription(
          [898],
          (input) =>
            input.number('SrcSeatID') !== undefined &&
            input.number('SrcSeatID') !== 255 &&
            input.number('Param') === 0 &&
            input.array('Params').length > 2
        ),
        roleOptSubscription(
          [2900],
          (input) =>
            input.number('targetSeatID') !== undefined &&
            input.number('Type') === 28 &&
            input.array('Params').length >= 3
        )
      ]
    }
  },
  {
    id: 'roleSpellProtocols',
    spellIDs: [],
    protocolSubscription: {
      roleSpellOpt: [
        { ids: [2022, 3659], fields: ROLE_SPELL_FIELDS },
        {
          ids: [3336, 3868],
          fields: ROLE_SPELL_FIELDS,
          shouldRecord: (input) => input.number('Type') === 50
        },
        {
          ids: [7009],
          fields: ROLE_SPELL_FIELDS,
          shouldRecord: (input) => input.number('Type') === 30
        }
      ],
      roleDataEx: [{ ids: [3544, 3571], fields: ROLE_DATA_FIELDS }]
    }
  }
]
