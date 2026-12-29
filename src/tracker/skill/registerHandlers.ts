import type { SkillRoomContext } from '../room/contracts'
import type { RoomSkillPlugin } from '../room/moveEvents'
import { chengLiePlugin } from './ChengLie'
import { duoQiEntitySafetyPlugin, duoQiMovePlugin, duoQiPlugin } from './DuoQi'
import { fenChaoPlugin } from './FenChao'
import { guanXuPlugin } from './GuanXu'
import { guiFuPlugin } from './GuiFu'
import { createHandExchangePlugin } from './HandExchange'
import { jieLiPlugin } from './JieLi'
import { protocolRevealsPlugin } from './protocolReveals'
import { qianFuPlugin } from './QianFu'
import { qingYiLianJuPlugin } from './QingYiLianJu'
import { quanBianPlugin } from './QuanBian'
import { shengMoPlugin } from './ShengMo'
import { simpleSkillPlugins } from './simpleSkillPlugins'
import { siQiPlugin } from './SiQi'
import { tianHouPlugin } from './TianHou'
import { wenGuaPlugin } from './WenGua'
import { xiaShuPlugin } from './XiaShu'
import { xingZuoPlugin } from './XingZuo'
import { yanXiPlugin } from './YanXi'
import { zeXingPlugin } from './ZeXing'
import { zhenHuanPlugin } from './ZhenHuan'
import { zuoLianPlugin } from './ZuoLian'

export type { MoveEventHandler } from '../room/index'

const SKILL_PLUGINS: readonly RoomSkillPlugin[] = [
  protocolRevealsPlugin,
  guanXuPlugin,
  tianHouPlugin,
  xingZuoPlugin,
  siQiPlugin,
  fenChaoPlugin,
  duoQiMovePlugin,
  chengLiePlugin,
  jieLiPlugin,
  wenGuaPlugin,
  zuoLianPlugin,
  yanXiPlugin,
  qingYiLianJuPlugin,
  qianFuPlugin,
  zhenHuanPlugin,
  shengMoPlugin,
  zeXingPlugin,
  xiaShuPlugin,
  ...simpleSkillPlugins
]

export const DEFAULT_SKILL_PLUGINS: readonly RoomSkillPlugin[] = Object.freeze<RoomSkillPlugin[]>([
  // 全局跨技能拦截插件（priority < 0）
  guiFuPlugin,
  quanBianPlugin,
  createHandExchangePlugin(SKILL_PLUGINS),
  duoQiEntitySafetyPlugin,
  duoQiPlugin,
  // 常规技能与声明式规则插件
  ...SKILL_PLUGINS
])

export function registerDefaultMoveEventHandlers(room: SkillRoomContext): void {
  DEFAULT_SKILL_PLUGINS.forEach((plugin) => room.registerSkillPlugin(plugin))
}
