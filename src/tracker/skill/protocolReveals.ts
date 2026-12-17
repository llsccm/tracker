import { POSITION_BOTTOM } from '../candidate/cardPositions'
import {
  FULL_HAND_ROLE_OPT_SPELL_IDS,
  PARTIAL_HAND_ROLE_OPT_SPELL_IDS
} from '../protocol/protocolRules'
import type { RevealTarget, SkillProtocolIntent } from '../protocol/protocolEvents'
import type { RoomSkillPlugin } from '../room/moveEvents'

const PROTOCOL_PILE_ZONE = 1
const PROTOCOL_HAND_ZONE = 5

/** 牌堆顶观看协议的统一揭示目标：确认牌面并按牌顶向内定位。 */
export const PILE_TOP_REVEAL_TARGET: Readonly<RevealTarget> = Object.freeze({
  type: 'public',
  zoneName: 'pile',
  reposition: true,
  cardIDsTopFirst: true
})

/** 收口 GsCRoleOptTargetNtf 与 CGsRoleSpellOptRep 中的通用纯记牌器揭示协议。 */
export const protocolRevealsPlugin: RoomSkillPlugin = {
  id: 'protocolReveals',
  onProtocolEvent(event): SkillProtocolIntent | void {
    if (event.type === 'targetNotice') {
      const { SpellID, Param, Params, SrcSeatID, targetSeatID } = event.message

      if (FULL_HAND_ROLE_OPT_SPELL_IDS.has(SpellID)) {
        if (targetSeatID === undefined || targetSeatID === 255 || !Params?.length) return
        return {
          type: 'reveal',
          target: { type: 'player', seatID: targetSeatID, fullHand: true },
          cardIDs: Params
        }
      }

      if (PARTIAL_HAND_ROLE_OPT_SPELL_IDS.has(SpellID)) {
        if (targetSeatID === undefined || targetSeatID === 255) return
        if (Param !== 0 || !Params?.length) return
        return {
          type: 'reveal',
          target: { type: 'player', seatID: targetSeatID },
          cardIDs: Params
        }
      }

      // 吕凯 图南 观看牌堆顶一张牌
      if (SpellID === 943 && Param === 0 && Params?.length === 1) {
        return { type: 'reveal', target: PILE_TOP_REVEAL_TARGET, cardIDs: Params }
      }

      // 王粲 散文
      if (
        SpellID === 898 &&
        SrcSeatID !== undefined &&
        SrcSeatID !== 255 &&
        Param === 0 &&
        Params?.length > 2
      ) {
        return {
          type: 'reveal',
          target: { type: 'player', seatID: SrcSeatID },
          cardIDs: Params.slice(1, Params[0] + 1)
        }
      }
      return
    }

    if (event.type === 'choice') {
      const { Datas, SeatID, SpellID, Type } = event.message
      if (!Array.isArray(Datas)) return

      // 族杨修 捷悟
      if (SpellID === 3659 && SeatID !== undefined) {
        return {
          type: 'revealInZone',
          protocolZone: { id: SeatID, zone: PROTOCOL_HAND_ZONE },
          cardIDs: Datas
        }
      }

      // 诸葛恪 傲才
      if (SpellID === 3868 && Type === 50) {
        return {
          type: 'revealInZone',
          protocolZone: { id: 255, zone: PROTOCOL_PILE_ZONE },
          cardIDs: Datas
        }
      }

      // 鹰视
      if (SpellID === 7009 && Type === 30 && Datas.length > 0) {
        return {
          type: 'revealInZone',
          protocolZone: { id: 255, zone: PROTOCOL_PILE_ZONE },
          cardIDs: Datas
        }
      }

      // 嚣翻
      if (SpellID === 3336 && Type === 50) {
        return {
          type: 'revealInZone',
          protocolZone: { id: 255, zone: PROTOCOL_PILE_ZONE, pos: POSITION_BOTTOM },
          cardIDs: [...Datas].reverse()
        }
      }
    }
  }
}
