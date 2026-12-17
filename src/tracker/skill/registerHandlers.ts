import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import { decorateChengLieMove } from './ChengLie'
import decorateFenChao from './FenChao'
import { guanXuPlugin } from './GuanXu'
import decorateHandExchange from './HandExchange'
import { jieLiPlugin } from './JieLi'
import decorateXingZuo from './XingZuo'
import decorateSiQi from './SiQi'
import { tianHouPlugin } from './TianHou'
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
import { protocolRevealsPlugin } from './protocolReveals'

export type { MoveEventHandler } from '../room/index'

const GLOBAL_PLUGIN_PRIORITY = -10

export function decorateGenericMove(event: MoveEventDraft, room: SkillRoomContext): MoveEventDraft {
  const move = event.protocol
  const spellID = move.SpellID

  // 牌堆与手牌交换有技能专属批次，不能落入双方整手交换账本。
  if (HAND_EXCHANGE_EXCLUDED_SPELL_IDS.has(spellID)) return event

  // 整手牌经交换区互易：按协议模式处理，不绑定单一 SpellID。
  return decorateHandExchange(event, room)
}

export const DEFAULT_SKILL_PLUGINS: readonly RoomSkillPlugin[] = Object.freeze<RoomSkillPlugin[]>([
  { ...guiFuPlugin, priority: GLOBAL_PLUGIN_PRIORITY },
  { ...quanBianPlugin, priority: GLOBAL_PLUGIN_PRIORITY },
  { id: 'genericMove', priority: GLOBAL_PLUGIN_PRIORITY, decorateMove: decorateGenericMove },
  {
    id: 'duoQiEntitySafety',
    priority: GLOBAL_PLUGIN_PRIORITY,
    decorateMove: decorateDuoQiEntitySafety
  },
  {
    id: 'duoQi',
    priority: GLOBAL_PLUGIN_PRIORITY,
    decorateMove: decorateDuoQiKnownMove,
    afterMoveCommitted(event, currentRoom) {
      if (
        ![
          'showCards',
          'revealPublicCandidate',
          'shuffleDiscardIntoPile',
          'noop',
          'resolveConstraints'
        ].includes(event.type)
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
  protocolRevealsPlugin,
  guanXuPlugin,
  tianHouPlugin,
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
    excludesGenericHandExchange: true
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
  yanXiPlugin,
  qingYiLianJuPlugin,
  qianFuPlugin,
  zhenHuanPlugin,
  shengMoPlugin,
  zeXingPlugin,
  xiaShuPlugin,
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
    onProtocolEvent(event) {
      if (event.type !== 'choice' || event.message.SpellID !== 3744) return
      if (event.message.Type !== 73 && Array.isArray(event.message.Datas)) {
        return {
          type: 'revealInZone',
          protocolZone: { id: 255, zone: 1 },
          cardIDs: event.message.Datas
        }
      }
    }
  }
])

const HAND_EXCHANGE_EXCLUDED_SPELL_IDS: ReadonlySet<number> = new Set(
  DEFAULT_SKILL_PLUGINS.filter((plugin) => plugin.excludesGenericHandExchange).flatMap((plugin) =>
    (plugin.spellIDs ?? []).filter((id): id is number => typeof id === 'number')
  )
)

export function registerDefaultMoveEventHandlers(room: SkillRoomContext): void {
  DEFAULT_SKILL_PLUGINS.forEach((plugin) => room.registerSkillPlugin(plugin))
}
