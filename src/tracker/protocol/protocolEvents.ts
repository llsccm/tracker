import type { CardID, PublicPosition, PublicZoneName, SeatID, SpellID } from '../types/primitives'
import type { MoveSourceEvent, RawMoveCardEvent } from '../types/protocol'

export interface SkillUseSpellMessage {
  SpellID: SpellID
  SeatID?: SeatID
  SrcSeatID?: SeatID
  SkillOwerSeatID?: SeatID
  EffectIndex?: number
  Params?: number[]
  isSend?: number
  CardIDs?: CardID[]
  card_count?: number
  DestSeatIDs?: SeatID[]
  dest_Count?: number
}

export interface SkillTargetNotice {
  SpellID: SpellID
  SeatID?: SeatID
  SrcSeatID?: SeatID
  Type?: number
  Param?: number
  Params: CardID[]
  targetSeatID?: SeatID
}

export interface SkillChoiceMessage {
  SpellID?: SpellID
  Type?: number
  SeatID?: SeatID
  Datas: number[]
  data_count?: number
}

export interface SkillRoleDataMessage {
  DataID: number
  SeatID: SeatID
  Datas: number[]
}

/** 只表达技能推断需要的协议事实；不承载 UI、宿主对象或回调。 */
export type SkillProtocolEvent =
  | { type: 'useSpell'; message: SkillUseSpellMessage }
  | { type: 'targetNotice'; message: SkillTargetNotice }
  | { type: 'choice'; message: SkillChoiceMessage }
  | { type: 'roleData'; message: SkillRoleDataMessage }

export interface PendingSkillMove {
  readonly raw: Readonly<RawMoveCardEvent>
  readonly patched: Readonly<RawMoveCardEvent>
}

export interface RevealTarget {
  popupSpaceID?: number
  type?: 'player' | 'public' | 'popup' | string
  seatID?: SeatID
  fromSeatID?: SeatID
  fromZone?: PublicZoneName | null
  fromSubZone?: string
  subZone?: string
  spellID?: SpellID | null
  fullHand?: boolean
  /** 当部分手牌揭示张数等于当前观测/本地手牌总数时，是否自动按整手揭示同步。 */
  inferFullHand?: boolean
  handCount?: number
  /** 协议已经通过其它消息同步过手牌数量时，只补充已知身份，不重复增加手牌总数。 */
  handMoveCount?: number
  zoneName?: PublicZoneName
  position?: PublicPosition
  /** 已在公共区中的牌是否也需要重新定位到指定端点。 */
  reposition?: boolean
  /** CardIDs 是否按牌堆顶向内排列；Zone 写入前需要转换为内部的底到顶顺序。 */
  cardIDsTopFirst?: boolean
  sourceEvent?: MoveSourceEvent
}

export interface ProtocolZoneInput {
  zone: number
  id: number
  spellID?: SpellID | null
  pos?: PublicPosition
}

/** 技能插件声明的后续执行意图，由 Controller 沿标准管线统一执行。 */
export type SkillProtocolIntent =
  | { readonly type: 'move'; readonly move: PendingSkillMove }
  | {
      readonly type: 'reveal'
      readonly target: RevealTarget
      readonly cardIDs: readonly CardID[]
    }
  | {
      readonly type: 'revealInZone'
      readonly protocolZone: ProtocolZoneInput
      readonly cardIDs: readonly CardID[]
    }
  | { readonly type: 'resolveConstraints' }

export type SkillIntentResult = SkillProtocolIntent | readonly SkillProtocolIntent[] | void
