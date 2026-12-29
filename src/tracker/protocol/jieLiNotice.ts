/** 诫厉观看通知的纯协议解析，供外围展示与技能推断共用。 */
export type JieLiContextData = {
  actorSeat: number
  targetSeat: number
  pileCount: number
  hasFullInformation: boolean
}

export interface JieLiParsedNotice extends JieLiContextData {
  pileCardIDs: number[] | null
  handCardIDs: number[] | null
}

export function parseJieLiNotice(msg: {
  Params?: readonly number[]
  SeatID?: number
  SrcSeatID?: number
  targetSeatID?: number
}): JieLiParsedNotice | null {
  const { Params, SeatID, SrcSeatID, targetSeatID } = msg
  if (targetSeatID === undefined || !Array.isArray(Params) || Params.length === 0) {
    return null
  }

  const actorSeat = (SrcSeatID ?? SeatID) as number
  const targetSeat = targetSeatID
  const [pileCount, handCount] = Params
  if (!Number.isInteger(pileCount) || pileCount <= 0) return null

  if (Params.length === 1) {
    return {
      actorSeat,
      targetSeat,
      pileCount,
      hasFullInformation: false,
      pileCardIDs: null,
      handCardIDs: null
    }
  }

  if (
    !Number.isInteger(handCount) ||
    handCount < 0 ||
    Params.length !== 2 + pileCount + handCount
  ) {
    return null
  }

  return {
    actorSeat,
    targetSeat,
    pileCount,
    hasFullInformation: true,
    pileCardIDs: Params.slice(2, 2 + pileCount),
    handCardIDs: Params.slice(2 + pileCount)
  }
}
