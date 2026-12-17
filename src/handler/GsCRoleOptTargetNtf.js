import { destroyPeiXiuMapWindow } from '@/ui/PeiXiuMapWindow'
import { renderPingJianWindow } from '@/ui/PingJianWindow'
import { CardConfig, SpellExtendConfig } from '../config'
import { drawChengXiang, drawYanJiao, drawYiCheng } from '../draw'
import { Game } from '../tracker'
import { tracker } from '../tracker/runtime/browser'
import { laya } from '@/runtime/gameAdapter'
import { wait } from '@/utils'

function getCardNumbers(ids) {
  const config = CardConfig.GetInstance()
  return ids.map((id) => config.getCardNumber(id))
}

// GsCRoleOptTargetNtf：纯记牌器揭示已收口至 TS 技能插件，此处仅保留派发与外围 UI / 武将信息处理。
export function handleRoleOptTargetNtf(msg) {
  const { SpellID, Param, Params, SeatID, SrcSeatID, targetSeatID, Type } = msg
  tracker.dispatchSkillProtocolEvent({ type: 'targetNotice', message: msg })

  switch (SpellID) {
    // 张菖蒲 严教
    case 945:
      if (Param == 0 && Params?.length > 0) {
        drawYanJiao(getCardNumbers(Params))
      }
      break

    // 刘辟 易城
    case 3440:
      // 更改为 不再计算队友刘辟的易城 Game.mySeats.includes(SeatID)
      if (Param == 0 && Params?.length > 0 && Game.myID !== undefined && Game.myID === SeatID) {
        // Params: (5) [96, 123, 128, 64, 129]
        if (Type == 28) {
          const paiduiNumbers = getCardNumbers(Params)
          const shoupaiNumbers = getCardNumbers(tracker.getTrackedPlayerHandCardIDs(SeatID))
          drawYiCheng(paiduiNumbers, shoupaiNumbers)
        }

        // 易城结束
        // if (Type == 29) {
        // }
      }
      break

    // 蒲元 锻造
    case 11003:
      // 此消息包含锻造可选结果 作用不大
      // if (Param == 0 && Params?.length > 0 && SrcSeatID != Game.myID) {
      //   document.getElementById('result').innerHTML =
      //     '<span class="textRes"> 【锻造】<br>' +
      //     Params.map((id) => CardConfig.GetInstance().getCard(id).ncn).join('<br>') +
      //     '</span>'
      // }
      break

    // 观骨
    case 3266:
      // 观骨全局可知游卡已修复
      // if (Param == 0 && Params?.length > 0 && targetSeatID !== undefined) {
      //   // 这里需补充数据格式
      //   const cardIDs = Params.filter((_, index) => index % 3 == 0)
      // }
      break

    // 郭照 椒遇
    case 3571:
      // 这里数据不全 得四处拼接
      // Params: [牌数, ...CardIDs]
      // console.info(msg)
      // if (Param == 0) {
      //   Params.slice(1).forEach((id) => Game.getSpellState(SpellID)?.add?.(id))
      // }
      break

    // 晋司马懿 雄志 权变
    case 7010:
    case 7011:
      // 全局可知已被修复
      // 权变能看到牌堆顶 同时有卡牌消息 此处不需要同步
      break

    // 国战先驱
    case 2900:
      if (Type == 28) {
        Game.setGeneral(targetSeatID, Params[2], Params[1], true)
      }
      break

    case 4021:
      // 此时裴秀开始选技能 应该销毁地图
      if (Type == 78) {
        destroyPeiXiuMapWindow()
        Game.deleteSpellState(4022)
      }
      break

    case 3641:
      // 关闭其他视角的天书窗口
      if (Type == 67 && SeatID !== Game.myID) {
        wait(() => laya.GetWindow('TianShuWindow'))
          .then((win) => win.Close?.())
          .catch((err) => {
            console.error(err)
          })
      }
      break

    // 佐练
    // case 3488:
    //   // Param: 0
    //   // Params: [3, 20, 2, 90, 1, 22, 0, 39, 6, 110]
    //   if (Type == 28) {
    //     //
    //   }
    //   break

    // 称象
    case 441:
    case 3492: {
      if (SrcSeatID === undefined || targetSeatID !== 255) break

      const cardIDs = Game.getSpellState(SpellID)
      Game.deleteSpellState(SpellID)
      if (SrcSeatID !== Game.myID) break
      if (!Array.isArray(cardIDs) || !cardIDs.length) break

      drawChengXiang(getCardNumbers(cardIDs), SpellID == 3492)
      break
    }

    // 评鉴
    case 3911: {
      // 每个人都会收到评鉴消息 应该使用技能发动者作为判定条件
      if (Type !== 28 || SrcSeatID === undefined || SrcSeatID !== Game.myID) break
      // Params: [技能数量, 起始位置, 结束位置, 战功ID, 技能ID, ...]
      if (!Array.isArray(Params) || Params.length < 5) break

      const count = Number(Params[0]) || 0
      if (count <= 0) break

      // 根据可获得的技能数量切割有效数据，过滤末尾可能存在的干扰数据
      const validParams = Params.slice(1, 1 + count * 4)
      const pingJianDic = SpellExtendConfig.GetInstance().PingJianDic
      const entries = []

      for (let i = 0; i < validParams.length; i += 4) {
        const group = validParams.slice(i, i + 4)
        if (group.length < 4) break
        const zhangongId = group[2]
        if (!zhangongId) continue
        const pj = pingJianDic.get(Number(zhangongId))
        if (pj?.name) {
          const startPos = Number(group[0])
          if (Number.isInteger(startPos) && startPos >= 0 && startPos < 36) {
            const row = Math.floor(startPos / 6) + 1
            const col = (startPos % 6) + 1
            entries.push({
              startPos,
              text: `${pj.name} (${row}行${col}列)`
            })
          } else {
            entries.push({
              startPos: Infinity,
              text: pj.name
            })
          }
        }
      }

      if (entries.length > 0) {
        entries.sort((a, b) => a.startPos - b.startPos)
        renderPingJianWindow(entries.map((entry) => entry.text))
      }

      Game.setSpellState(3911, [count, ...validParams])
      break
    }

    default:
      break
  }
}
