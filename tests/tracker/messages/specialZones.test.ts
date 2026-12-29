import { moveContext } from '../helpers/moveContext'
import { describe, expect, it } from 'vitest'
import { POSITION_RANDOM, POSITION_TOP } from '@/tracker/candidate/cardPositions'
import { handleSpecialZones } from '../../../src/handler/specialZones'

describe('handleSpecialZones', () => {
  it.each([
    ['移入 12 区', { ToZone: 12, ToID: 255 }],
    ['移出 12 区', { FromZone: 12, FromID: 255 }],
    ['初始牌顶入堆', { FromZone: 0, ToZone: 1, ToID: 255, ToPosition: POSITION_TOP, MoveType: 19 }],
    [
      '弃牌洗回牌堆',
      { CardIDs: [], CardCount: 4, FromZone: 2, ToZone: 9, ToID: 255, MoveType: 255 }
    ]
  ])('%s标记为特殊区域移动', (_label, fields) => {
    expect(handleSpecialZones(moveContext(fields))).toEqual({ handled: true })
  })

  it.each([POSITION_TOP + 1, POSITION_RANDOM])(
    '浑天仪入堆位置为 %s 时不按特殊区域跳过通用局流',
    (toPosition) => {
      const context = moveContext({
        CardIDs: [51],
        FromZone: 0,
        ToID: 255,
        ToZone: 1,
        ToPosition: toPosition,
        MoveType: 19,
        SpellID: 3694
      })

      expect(handleSpecialZones(context)).toEqual({ handled: false })
    }
  )

  it('手气卡回堆不按特殊区域跳过通用局流', () => {
    const context = moveContext({
      CardIDs: [],
      CardCount: 4,
      FromID: 6,
      FromZone: 5,
      FromPosition: POSITION_TOP,
      ToID: 0,
      ToZone: 1,
      ToPosition: POSITION_RANDOM,
      MoveType: 19,
      SpellID: 0
    })

    expect(handleSpecialZones(context)).toEqual({ handled: false })
  })
})
