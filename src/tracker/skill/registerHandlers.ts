import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import { GUI_FU_ROLE_DATA_ID } from '../protocol/protocolRules'
import { isPileSingleCardShow } from '../protocol/MoveEventNormalizer'
import {
  protocolSubscriptionPlugins,
  roleOptSubscription,
  hasTarget,
  USE_SPELL_FIELDS,
  ROLE_SPELL_FIELDS,
  ROLE_DATA_FIELDS
} from './protocolSubscriptions'
import { decorateChengLieMove } from './ChengLie'
import decorateFenChao from './FenChao'
import decorateGuanXu from './GuanXu'
import decorateHandExchange from './HandExchange'
import { jieLiPlugin } from './JieLi'
import decorateXingZuo from './XingZuo'
import decorateSiQi from './SiQi'
import decorateTianHou from './TianHou'
import decorateZuoLian, { prepareZuoLianMove } from './ZuoLian'
import { yanXiPlugin } from './YanXi'
import { decorateWenGuaCandidateSource } from './WenGua'
import type { MoveEventDraft } from './moveEventUtils'
import {
  commitDuoQiMove,
  decorateDuoQiEntitySafety,
  decorateDuoQiKnownMove,
  decorateDuoQiMove,
  initializeDuoQiState,
  observeDuoQiKnownCardIDs,
  recordDuoQiActivation,
  recordDuoQiRoleDataTarget
} from './DuoQi'
import { guiFuPlugin } from './GuiFu'
import { xiaShuPlugin } from './XiaShu'
import { qingYiLianJuPlugin } from './QingYiLianJu'
import { qianFuPlugin } from './QianFu'
import { quanBianPlugin } from './QuanBian'
import { shengMoPlugin } from './ShengMo'
import { zeXingPlugin } from './ZeXing'
import { zhenHuanPlugin } from './ZhenHuan'

export type { MoveEventHandler } from '../room/index'

export function decorateGenericMove(event: MoveEventDraft, room: SkillRoomContext): MoveEventDraft {
  const move = event.protocol
  const spellID = move.SpellID

  // observePendingChengLieFinalDiscard(event, room)

  // 牌堆与手牌交换有技能专属批次，不能落入双方整手交换账本。
  if (HAND_EXCHANGE_EXCLUDED_SPELL_IDS.has(spellID)) return event

  // 整手牌经交换区互易：按协议模式处理，不绑定单一 SpellID。
  return decorateHandExchange(event, room)
}

export const DEFAULT_SKILL_PLUGINS: readonly RoomSkillPlugin[] = Object.freeze<RoomSkillPlugin[]>([
  {
    ...guiFuPlugin,
    protocolSubscription: { roleDataEx: [{ ids: [GUI_FU_ROLE_DATA_ID], fields: ROLE_DATA_FIELDS }] }
  },
  quanBianPlugin,
  { id: 'genericMove', decorateMove: decorateGenericMove },
  { id: 'duoQiEntitySafety', decorateMove: decorateDuoQiEntitySafety },
  {
    protocolSubscription: {
      useSpell: [
        {
          ids: [3731],
          fields: USE_SPELL_FIELDS,
          shouldRecord: (input) =>
            input.number('EffectIndex') === 2 && input.array('DestSeatIDs').length > 0
        }
      ],
      roleDataEx: [{ ids: [8], fields: ROLE_DATA_FIELDS }]
    },
    id: 'duoQi',
    decorateMove: decorateDuoQiKnownMove,
    afterMoveCommitted(event, currentRoom) {
      if (
        !['showCards', 'revealPublicCandidate', 'shuffleDiscardIntoPile', 'noop'].includes(
          event.type
        )
      ) {
        commitDuoQiMove(currentRoom, event)
      }
    },
    onCardsRevealed: (ids, currentRoom) => observeDuoQiKnownCardIDs(currentRoom, ids),
    onProtocolEvent(event, currentRoom) {
      if (event.type === 'useSpell') recordDuoQiActivation(currentRoom.game, event.message)

      // 狂魔状态
      if (
        event.type === 'roleData' &&
        event.message.DataID === 8 &&
        event.message.Datas?.[0] === 3730
      ) {
        recordDuoQiRoleDataTarget(currentRoom.game, event.message)
      }

      if (event.type === 'choice' && event.message.Type === 72 && event.message.Datas?.length) {
        const game = currentRoom.game
        if (game.isGameStart && !game.round && !game.phase) {
          initializeDuoQiState(game, event.message.Datas)
        }
      }
    },
    onDeckInitialized: (currentRoom) => currentRoom.deleteSkillState('duoQi')
  },
  {
    excludesGenericHandExchange: true,
    protocolSubscription: {
      roleOptTarget: [
        roleOptSubscription(
          [987, 988],
          (input) =>
            input.number('targetSeatID') !== undefined &&
            input.number('Param') === 1 &&
            input.array('Params').length > 2
        )
      ]
    },
    id: 'guanXu',
    spellIDs: [987, 988],
    decorateMove: decorateGuanXu
  },
  {
    excludesGenericHandExchange: true,
    sameZoneShowMode: (event) => (isPileSingleCardShow(event) ? 'plugin' : undefined),
    protocolSubscription: {
      roleOptTarget: [
        roleOptSubscription(
          [3903],
          (input) =>
            input.number('targetSeatID') === 255 &&
            input.number('Param') === 0 &&
            ((input.number('Type') === 28 && input.array('Params').length > 2) ||
              (input.number('Type') === 29 && input.array('Params').length === 4))
        )
      ]
    },
    id: 'tianHou',
    spellIDs: [3903],
    decorateMove: decorateTianHou
  },
  {
    excludesGenericHandExchange: true,
    id: 'xingZuo',
    spellIDs: [3776],
    decorateMove: decorateXingZuo
  },
  { id: 'siQi', spellIDs: [3543], decorateMove: decorateSiQi },
  { id: 'fenChao', spellIDs: [3752], decorateMove: decorateFenChao },
  {
    id: 'duoQiMove',
    spellIDs: [3730, 3731],
    decorateMove: decorateDuoQiMove
  },
  {
    excludesGenericHandExchange: true,
    positionRule: (event) =>
      event.FromZone === 1 && event.FromPosition === POSITION_RANDOM
        ? { FromPosition: POSITION_TOP }
        : undefined,
    id: 'chengLie',
    spellIDs: [3208],
    decorateMove: decorateChengLieMove
  },
  {
    ...jieLiPlugin,
    excludesGenericHandExchange: true,
    protocolSubscription: {
      roleOptTarget: [
        roleOptSubscription(
          [3483],
          (input) =>
            input.number('targetSeatID') !== undefined &&
            input.number('Param') === 1 &&
            input.array('Params').length > 0
        )
      ],
      roleSpellOpt: [
        {
          ids: [3483],
          fields: ROLE_SPELL_FIELDS,
          shouldRecord: (input) =>
            input.number('Type') === 53 &&
            (input.mySeatID === undefined || Number(input.array('Datas')[1]) === input.mySeatID)
        }
      ]
    }
  },
  {
    id: 'wenGua',
    spellIDs: [780],
    decorateMove: decorateWenGuaCandidateSource
  },
  {
    id: 'zuoLian',
    spellIDs: [3488],
    beforeNormalizeMove: (patched, raw, currentRoom) => prepareZuoLianMove(patched, currentRoom),
    decorateMove: decorateZuoLian,
    onDeckInitialized: (currentRoom) => currentRoom.deleteSkillState(3488)
  },
  {
    ...yanXiPlugin,
    protocolSubscription: { roleDataEx: [{ ids: [7017], fields: ROLE_DATA_FIELDS }] }
  },
  qingYiLianJuPlugin,
  qianFuPlugin,
  zhenHuanPlugin,
  shengMoPlugin,
  {
    ...zeXingPlugin,
    protocolSubscription: {
      ...zeXingPlugin.protocolSubscription,
      roleOptTarget: [roleOptSubscription([3854])]
    }
  },
  {
    ...xiaShuPlugin,
    protocolSubscription: {
      roleOptTarget: [
        roleOptSubscription(
          [361],
          (input) =>
            hasTarget(input) && input.number('Param') === 0 && input.array('Params').length > 0
        )
      ],
      roleSpellOpt: [
        {
          ids: [361],
          fields: ROLE_SPELL_FIELDS,
          shouldRecord: (input) => input.number('Type') === 22 && input.number('data_count') === 2
        }
      ]
    }
  },
  { id: 'jiYuSelection', spellIDs: [7178], pileSelectionRule: () => 'random' },
  {
    id: 'biZhuanPosition',
    spellIDs: [795],
    positionRule: (event) =>
      event.FromZone === 1 &&
      event.FromPosition === POSITION_RANDOM &&
      event.ToZone === 4 &&
      event.MoveType === 8 &&
      event.CardCount === 1
        ? { FromPosition: POSITION_TOP }
        : undefined
  },
  {
    id: 'jiJiePosition',
    spellIDs: [3101],
    positionRule: (event) =>
      event.FromZone === 1 &&
      event.FromPosition === POSITION_RANDOM &&
      event.ToZone === 5 &&
      event.CardCount === 1
        ? { FromPosition: POSITION_BOTTOM }
        : undefined
  },
  {
    id: 'hunTianYiPosition',
    spellIDs: [3694],
    positionRule: (event) =>
      event.FromZone === 0 &&
      event.ToZone === 1 &&
      event.ToPosition === POSITION_TOP + 1 &&
      event.MoveType === 19
        ? { ToPosition: POSITION_RANDOM }
        : undefined
  },
  {
    id: 'zhiTianProtocols',
    spellIDs: [3744],
    sameZoneShowMode: (event) => (event.MoveType === 21 ? 'ignore' : undefined),
    protocolSubscription: {
      roleSpellOpt: [
        {
          ids: [3744],
          fields: ROLE_SPELL_FIELDS,
          shouldRecord: (input) => input.number('Type') !== 73
        }
      ]
    }
  },
  ...protocolSubscriptionPlugins
])

const HAND_EXCHANGE_EXCLUDED_SPELL_IDS: ReadonlySet<number> = new Set(
  DEFAULT_SKILL_PLUGINS.filter((plugin) => plugin.excludesGenericHandExchange).flatMap((plugin) =>
    (plugin.spellIDs ?? []).filter((id): id is number => typeof id === 'number')
  )
)

export function registerDefaultMoveEventHandlers(room: SkillRoomContext): void {
  DEFAULT_SKILL_PLUGINS.forEach((plugin) => room.registerSkillPlugin(plugin))
}
