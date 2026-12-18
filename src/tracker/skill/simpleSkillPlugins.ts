import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import type { RoomSkillPlugin } from '../room/moveEvents'

/** 济宇（7178）：从牌堆获得时按全堆随机候选处理。 */
export const jiYuPlugin: RoomSkillPlugin = {
  id: 'jiYuSelection',
  spellIDs: [7178],
  pileSelectionRule: () => 'random'
}

/** 蔡邕·辟撰（795）：牌堆置入标记的协议位置标 RANDOM，实际从牌堆顶取牌。 */
export const biZhuanPlugin: RoomSkillPlugin = {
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
}

/** 伊籍·机捷（3101）：协议位置标 RANDOM，实际从牌堆底取牌。 */
export const jiJiePlugin: RoomSkillPlugin = {
  id: 'jiJiePosition',
  spellIDs: [3101],
  positionRule: (event) =>
    event.FromZone === 1 &&
    event.FromPosition === POSITION_RANDOM &&
    event.ToZone === 5 &&
    event.CardCount === 1
      ? { FromPosition: POSITION_BOTTOM }
      : undefined
}

/** 浑天仪（3694）：外部牌加入牌堆时，协议的特殊位置实际表示随机入堆。 */
export const hunTianYiPlugin: RoomSkillPlugin = {
  id: 'hunTianYiPosition',
  spellIDs: [3694],
  positionRule: (event) =>
    event.FromZone === 0 &&
    event.ToZone === 1 &&
    event.ToPosition === POSITION_TOP + 1 &&
    event.MoveType === 19
      ? { ToPosition: POSITION_RANDOM }
      : undefined
}

/** 谋诸葛·知天（3744）：忽略同区展示移动，由 choice 协议揭示牌堆中的牌。 */
export const zhiTianPlugin: RoomSkillPlugin = {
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

/** 不值得单开文件的轻量声明式技能规则插件。 */
export const simpleSkillPlugins: readonly RoomSkillPlugin[] = Object.freeze<RoomSkillPlugin[]>([
  jiYuPlugin,
  biZhuanPlugin,
  jiJiePlugin,
  hunTianYiPlugin,
  zhiTianPlugin
])
