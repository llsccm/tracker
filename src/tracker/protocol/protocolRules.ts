import { CardConfig } from '@/config'
import { POSITION_BOTTOM, POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import type { Room } from '../Room'
import { getQuanBianSelection, QUAN_BIAN_SPELL_ID } from '../skill/QuanBian'
import type { PileSelection, RawMoveCardEvent, SeatID, SpellID } from '../types'

export const GUI_FU_ROLE_DATA_ID = 3709
export const YANXI_DRAW_SPELL_IDS: ReadonlySet<number> = new Set([7016, 7017])
type PileGainRule = (room: Room, seatID: SeatID) => PileSelection
/** 牌堆到手牌的「获得」特例；其余技能沿用牌底检索。宴戏的两张批次由技能自己限定。 */
export const PILE_GAIN_SELECTIONS: ReadonlyMap<SpellID, PileGainRule> = new Map<
  SpellID,
  PileGainRule
>([
  [7178, () => 'random'], // 济宇
  [QUAN_BIAN_SPELL_ID, getQuanBianSelection]
])
/** 展示全部手牌 */
export const FULL_HAND_ROLE_OPT_SPELL_IDS: ReadonlySet<number> = new Set([
  4, 5, 357, 372, 501, 811, 921, 3119, 3437, 3876, 4025
])
/** 展示部分手牌 */
export const PARTIAL_HAND_ROLE_OPT_SPELL_IDS: ReadonlySet<number> = new Set([774, 851, 3310])

export function shouldIgnoreTrackerMove({
  CardCount,
  MoveType,
  ToZone,
  isSend
}: Pick<RawMoveCardEvent, 'CardCount' | 'MoveType' | 'ToZone' | 'isSend'>): boolean {
  return CardCount === 0 || MoveType === 0 || ToZone === 11 || !!isSend
}

/** 技能补丁完成后才能检查：原始 CardIDs 可能还包含下标等非牌数据。 */
export function hasMixedTrackerMoveVisibility({
  CardIDs,
  CardCount
}: Pick<RawMoveCardEvent, 'CardIDs' | 'CardCount'>): boolean {
  const knownCount = CardIDs.filter((cardID) => cardID > 0).length
  return knownCount !== CardCount && knownCount !== 0
}

interface NormalizeTrackerMovePositionInput {
  CardIDs: readonly number[]
  CardCount: number
  FromID: number
  FromZone: number
  FromPosition: number
  ToID: number
  ToZone: number
  ToPosition: number
  MoveType: number
  SpellID: number
}

export function normalizeTrackerMovePosition({
  CardIDs,
  CardCount,
  FromZone,
  FromPosition,
  ToID,
  ToZone,
  ToPosition,
  MoveType,
  SpellID
}: NormalizeTrackerMovePositionInput) {
  let fromPosition = FromPosition
  let toPosition = ToPosition

  // 权变查看牌堆顶不会移动卡牌；统一端点后由同区展示分支纠正牌顶序列。
  // if (
  //   FromID === 255 &&
  //   FromZone === 1 &&
  //   ToID === 255 &&
  //   ToZone === 1 &&
  //   MoveType === 21 &&
  //   SpellID === 7011
  // ) {
  //   fromPosition = POSITION_TOP
  //   toPosition = POSITION_TOP
  // }

  // 骋烈：协议标 RANDOM，实际从牌顶取
  if (FromZone === 1 && FromPosition === POSITION_RANDOM && SpellID === 3208) {
    fromPosition = POSITION_TOP
  }

  // 秦宓 天辩 13 拼点
  if (FromZone === 1 && FromPosition === POSITION_RANDOM && MoveType === 13 && CardCount === 1) {
    fromPosition = POSITION_TOP
  }

  // 蔡邕 辟撰
  if (
    FromZone === 1 &&
    FromPosition === POSITION_RANDOM &&
    ToZone === 4 &&
    MoveType === 8 &&
    SpellID === 795 &&
    CardCount === 1
  ) {
    fromPosition = POSITION_TOP
  }

  // 伊籍 机捷
  if (
    FromZone === 1 &&
    FromPosition === POSITION_RANDOM &&
    ToZone === 5 &&
    SpellID === 3101 &&
    CardCount === 1
  ) {
    fromPosition = POSITION_BOTTOM
  }

  // 游戏开始后特殊装备牌
  if (
    FromZone === 1 &&
    FromPosition === POSITION_TOP + 1 &&
    ToZone === 5 &&
    SpellID === 0 &&
    MoveType === 1 &&
    CardCount === 4 &&
    CardIDs.length === CardCount &&
    CardIDs.every((id) => CardConfig.GetInstance().getCard(id)?.type == 8)
  ) {
    fromPosition = POSITION_RANDOM
  }

  // 浑天仪：协议的特殊位置实际表示随机入堆。
  if (
    SpellID === 3694 &&
    FromZone === 0 &&
    ToZone === 1 &&
    ToPosition === POSITION_TOP + 1 &&
    MoveType === 19
  ) {
    toPosition = POSITION_RANDOM
  }

  // 回魂牌随机加入牌堆
  if (
    ToZone === 1 &&
    ToID === 255 &&
    ToPosition === POSITION_TOP &&
    CardIDs.some((cardID) => cardID === 4400 || cardID === 4401)
  ) {
    toPosition = POSITION_RANDOM
  }

  // todo 回魂通过其他技能返回牌堆呢?

  // 手气卡返还的牌会重新混入牌堆，不能把协议/客户端代表位置当成牌顶事实。
  if (FromZone === 5 && ToZone === 1 && SpellID === 0 && MoveType === 19) {
    toPosition = POSITION_RANDOM
  }

  return { FromPosition: fromPosition, ToPosition: toPosition }
}

interface FullHandRevealInput {
  handCount: number
  observedHandCount?: number | null
  localHandCount?: number | null
}

export function shouldRevealAsFullHand({
  handCount,
  observedHandCount,
  localHandCount
}: FullHandRevealInput): boolean {
  const count = Number(handCount) || 0
  if (count <= 0) return false

  if (observedHandCount !== undefined && observedHandCount !== null) {
    return count === Number(observedHandCount)
  }

  const fallbackCount = Number(localHandCount) || 0
  return fallbackCount > 0 && count === fallbackCount
}
