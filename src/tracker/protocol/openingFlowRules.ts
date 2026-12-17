import { POSITION_RANDOM, POSITION_TOP } from '../candidate/cardPositions'
import type { SeatID } from '../types/primitives'
import type { PatchedMoveCardFields, RawMoveCardEvent } from '../types/protocol'

export interface OpeningFlowGameState {
  isGameStart: boolean | null
  isPassed: boolean | null
  readonly isRecord: boolean
  readonly myID: SeatID | undefined
}

export interface OpeningFlowResult {
  readonly isSpecialZone: boolean
  readonly inferredRecordSeatID?: SeatID
}

/** 判断协议移动是否属于跳过普通局流副作用的特殊区域。 */
export function isSpecialZoneMove(
  move: Pick<RawMoveCardEvent, 'FromZone' | 'ToZone' | 'ToPosition' | 'MoveType'>
): boolean {
  if (move.ToZone === 12 || move.FromZone === 12) return true
  if (
    move.FromZone === 0 &&
    move.ToZone === 1 &&
    move.ToPosition === POSITION_TOP &&
    move.MoveType === 19
  ) {
    return true
  }
  return move.FromZone === 2 && move.ToZone === 9 && move.MoveType === 255
}

/**
 * 统一处理开局发牌与特殊区域的纯协议归一化及游戏阶段标记，
 * 避免浏览器 Handler、Controller 单测与回放路径口径漂移。
 */
export function applyOpeningMoveFlow(
  patched: PatchedMoveCardFields,
  game: OpeningFlowGameState
): OpeningFlowResult {
  if (patched.ToZone === 12 || patched.FromZone === 12) {
    return { isSpecialZone: true }
  }

  // 牌堆添加初始牌
  if (
    patched.FromZone === 0 &&
    patched.ToZone === 1 &&
    patched.ToPosition === POSITION_TOP &&
    patched.MoveType === 19
  ) {
    if (!game.isGameStart) game.isGameStart = null
    return { isSpecialZone: true }
  }

  // 弃牌堆 2 丢到洗牌堆 9
  if (patched.FromZone === 2 && patched.ToZone === 9 && patched.MoveType === 255) {
    game.isPassed = false
    return { isSpecialZone: true }
  }

  // 初始发牌阶段：明牌发牌不应按牌堆固定位置处理。
  if (
    patched.FromZone === 1 &&
    patched.MoveType === 19 &&
    patched.SpellID === 0 &&
    !game.isGameStart &&
    !game.isPassed
  ) {
    if (game.isPassed === false) game.isPassed = null
    if (game.isGameStart !== null) patched.FromPosition = POSITION_RANDOM
  }

  // 牌堆摸牌阶段：处理录像主视角识别与开局未稳定时的随机位置归一。
  if (patched.FromZone === 1 && patched.ToZone === 5 && patched.MoveType === 1) {
    const isFaceUpDraw =
      patched.CardCount > 0 && patched.CardIDs.filter((id) => id > 0).length === patched.CardCount

    let inferredRecordSeatID: SeatID | undefined
    if (game.isRecord && game.myID === undefined && isFaceUpDraw) {
      inferredRecordSeatID = patched.ToID
    }

    if (!game.isGameStart && !game.isPassed) {
      if (game.isGameStart === null) game.isGameStart = false
      if (isFaceUpDraw) patched.FromPosition = POSITION_RANDOM
    }

    return { isSpecialZone: false, inferredRecordSeatID }
  }

  return { isSpecialZone: false }
}
