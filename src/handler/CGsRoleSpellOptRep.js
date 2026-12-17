import { Game } from '@/tracker'
import { tracker } from '@/tracker/runtime/browser'
import { destroyPingJianWindow } from '@/ui/PingJianWindow'

// Type 级结果不一定绑定单一技能，例如叫分和开局初始牌通知：
// - Type 44: 斗地主玩家叫分结果 Datas: [300] data_count: 1 只是当前操作的返回 并非最终结果
// - Type 45: 斗地主地主结果 Datas: [betBaseCoin,betCoinMulti] [300, 1]（系统播报，没办法判断谁是地主）

// 同一回复会同时携带通用 Type 结果和技能结果；纯记牌器揭示已收口至 TS 技能插件。
// CGsRoleSpellOptRep
export function handleRoleSpellOptRep(msg = {}) {
  const { Datas, SeatID, SpellID, Type } = msg
  tracker.dispatchSkillProtocolEvent({ type: 'choice', message: msg })

  switch (SpellID) {
    // 知己知彼
    case 2022:
      Game.setGeneral(SeatID, Datas[0], Datas[1], true)
      break

    // 郭照 椒遇
    case 3571:
      // 这里只有一张牌的消息 有一点点意义
      // if (Type === 10) Game.getSpellState(SpellID)?.add?.(Datas[0])
      break

    // 评鉴
    case 3911:
      // Datas: [1, 13, 31, 1225, 3539, 0, 1, 1]
      // [2, 0, 24, 90, 52, 32, 35, 497, 236, 2, 32, 35, 497, 236, 0, 24, 90, 52, 5, 10, 12, 15, 24, 20]
      if (Type !== 82 || SeatID !== Game.myID) break
      // Datas 为空时销毁
      if (Array.isArray(Datas) && Datas.length === 0) {
        destroyPingJianWindow()
        Game.deleteSpellState(3911)
      }

      if (Array.isArray(Datas) && Datas.length > 0) {
        const storedParams = Game.getSpellState(3911)
        if (Array.isArray(storedParams) && storedParams.length > 0) {
          const successCount = Number(Datas[0]) || 0
          const successData = Datas.slice(1, 1 + successCount * 4)
          const helpCount = Number(storedParams[0]) || 0
          const helpData = storedParams.slice(1, 1 + helpCount * 4)
          const nextDatas = [successCount, ...successData, helpCount, ...helpData, 0]
          Datas.splice(0, Datas.length, ...nextDatas)
          msg.Datas = Datas
        }
      }

      break

    // 裴秀地图结果暂由地图消息链消费。4021 4022
    default:
      break
  }
}
