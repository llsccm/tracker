import {
  FULL_HAND_ROLE_OPT_SPELL_IDS,
  PARTIAL_HAND_ROLE_OPT_SPELL_IDS
} from '../protocol/protocolRules'
import type { ProtocolSubscription } from '../protocol/skillRules'
import type { SkillTargetNotice } from '../protocol/protocolEvents'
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
  shouldRecord?: ProtocolSubscription<SkillTargetNotice>['shouldRecord']
): ProtocolSubscription<SkillTargetNotice> {
  return { ids, fields: ROLE_OPT_FIELDS, shouldRecord }
}

export function hasTarget(input: Readonly<SkillTargetNotice>): boolean {
  const seatID = input.targetSeatID
  return seatID !== undefined && seatID !== 255
}

/** 外围 handler 仍在消费的协议声明；本阶段只收口录制元数据，不迁移处理行为。 */
export const protocolSubscriptionPlugins: readonly RoomSkillPlugin[] = import.meta.env.DEV
  ? [
      {
        id: 'counterSpellProtocols',
        spellIDs: [],
        protocolSubscription: {
          useSpell: [
            {
              ids: [3090],
              fields: USE_SPELL_FIELDS,
              shouldRecord: (input, context) =>
                input.EffectIndex === 1 &&
                (context.currentSeatID === undefined || input.SeatID === context.currentSeatID)
            },
            { ids: [3138, 3161, 3185, 3193], fields: USE_SPELL_FIELDS },
            {
              ids: [3750],
              fields: USE_SPELL_FIELDS,
              shouldRecord: (input) => input.EffectIndex === 2 && !input.DestSeatIDs?.length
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
              (input) => hasTarget(input) && input.Params.length > 0
            ),
            roleOptSubscription(
              [...PARTIAL_HAND_ROLE_OPT_SPELL_IDS],
              (input) => hasTarget(input) && input.Param === 0 && input.Params.length > 0
            ),
            roleOptSubscription([943], (input) => input.Param === 0 && input.Params.length === 1),
            roleOptSubscription(
              [898],
              (input) =>
                input.SrcSeatID !== undefined &&
                input.SrcSeatID !== 255 &&
                input.Param === 0 &&
                input.Params.length > 2
            ),
            roleOptSubscription(
              [2900],
              (input) =>
                input.targetSeatID !== undefined && input.Type === 28 && input.Params.length >= 3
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
              shouldRecord: (input) => input.Type === 50
            },
            {
              ids: [7009],
              fields: ROLE_SPELL_FIELDS,
              shouldRecord: (input) => input.Type === 30
            }
          ],
          roleDataEx: [{ ids: [3544, 3571], fields: ROLE_DATA_FIELDS }]
        }
      }
    ]
  : []
