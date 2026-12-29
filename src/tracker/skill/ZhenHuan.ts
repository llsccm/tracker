import type { SkillRoomContext } from '../room/contracts'
import type { CardID } from '../types/primitives'
import type { PatchedMoveCardFields } from '../types/protocol'
import { POSITION_TOP } from '../candidate/cardPositions'
import type { SkillUseSpellMessage } from '../protocol/protocolEvents'
import { defineStoredCardsPlugin } from './storedCardsPlugin'

interface ZhenHuanOrder {
  field: 'color' | 'type'
  groups: readonly number[]
}

// 编号沿用宿主的字典序排列：1～24 为 ♥♦♠♣，25～30 为基本、锦囊、装备。
const SUIT_ORDERS: readonly (readonly number[])[] = [
  [1, 2, 3, 4],
  [1, 2, 4, 3],
  [1, 3, 2, 4],
  [1, 3, 4, 2],
  [1, 4, 2, 3],
  [1, 4, 3, 2],
  [2, 1, 3, 4],
  [2, 1, 4, 3],
  [2, 3, 1, 4],
  [2, 3, 4, 1],
  [2, 4, 1, 3],
  [2, 4, 3, 1],
  [3, 1, 2, 4],
  [3, 1, 4, 2],
  [3, 2, 1, 4],
  [3, 2, 4, 1],
  [3, 4, 1, 2],
  [3, 4, 2, 1],
  [4, 1, 2, 3],
  [4, 1, 3, 2],
  [4, 2, 1, 3],
  [4, 2, 3, 1],
  [4, 3, 1, 2],
  [4, 3, 2, 1]
]

const TYPE_ORDERS: readonly (readonly number[])[] = [
  [1, 2, 3],
  [1, 3, 2],
  [2, 1, 3],
  [2, 3, 1],
  [3, 1, 2],
  [3, 2, 1]
]

export const zhenHuanPlugin = defineStoredCardsPlugin({
  id: 'zhenHuan',
  spellIDs: [7180],
  prepare: prepareZhenHuanMove,
  record: recordZhenHuan
})

function recordZhenHuan(room: SkillRoomContext, msg: SkillUseSpellMessage): void {
  if (!msg.Params?.length) return

  const rank = msg.Params[0]
  const field = rank <= SUIT_ORDERS.length ? 'color' : 'type'
  const groups =
    field === 'color' ? SUIT_ORDERS[rank - 1] : TYPE_ORDERS[rank - SUIT_ORDERS.length - 1]

  room.setSkillState<ZhenHuanOrder>(msg.SpellID, { field, groups })
}

function prepareZhenHuanMove(patched: PatchedMoveCardFields, room: SkillRoomContext): void {
  if (
    patched.FromZone !== 2 ||
    patched.ToZone !== 1 ||
    patched.MoveType !== 7 ||
    patched.ToPosition !== POSITION_TOP
  ) {
    return
  }

  const order = room.readSkillState<ZhenHuanOrder>(patched.SpellID)
  room.deleteSkillState(patched.SpellID)
  if (!order || patched.CardIDs.some((id) => id > 0)) return

  const discardCards = room.getPublicZone('discard').cards
  if (discardCards.length !== patched.CardCount) return

  // 各组保持入堆先后顺序，每轮按确认的组顺序各取一张，耗尽的组跳过。
  const groupedIDs = order.groups.map((group) =>
    discardCards.filter((card) => card.id > 0 && card[order.field] === group).map((card) => card.id)
  )
  if (groupedIDs.reduce((count, ids) => count + ids.length, 0) !== patched.CardCount) return

  const cardIDs: CardID[] = []
  const rounds = Math.max(...groupedIDs.map((ids) => ids.length))
  for (let round = 0; round < rounds; round++) {
    for (const ids of groupedIDs) {
      if (round < ids.length) cardIDs.push(ids[round])
    }
  }

  // TOP 批量移动按输入顺序追加，需反转为内部底 -> 顶顺序。
  patched.CardIDs = cardIDs.reverse()
}
