import { DEFAULT_SKILL_PLUGINS } from '../skill/registerHandlers'
import type {
  ProtocolRecordingContext,
  ProtocolRecordingMessageMap,
  ProtocolSubscription,
  SkillProtocolSubscription
} from '../protocol/skillRules'

const SUBSCRIPTION_CLASSES = {
  useSpell: 'PubGsCUseSpell',
  roleOptTarget: 'GsCRoleOptTargetNtf',
  roleSpellOpt: 'CGsRoleSpellOptRep',
  roleDataEx: 'GsCUpdateRoleDataExNtf'
} as const

type SubscriptionKind = keyof SkillProtocolSubscription

interface DerivedProtocolSubscriptions<Kind extends SubscriptionKind> {
  readonly subscriptions: readonly ProtocolSubscription<ProtocolRecordingMessageMap[Kind]>[]
  readonly ids: ReadonlySet<number>
  readonly fields: ReadonlySet<string>
}

function collectSubscriptions<Kind extends SubscriptionKind>(
  kind: Kind
): DerivedProtocolSubscriptions<Kind> {
  const subscriptions: ProtocolSubscription<ProtocolRecordingMessageMap[Kind]>[] = []
  for (const plugin of DEFAULT_SKILL_PLUGINS) {
    const declared = plugin.protocolSubscription?.[kind]
    if (declared) subscriptions.push(...declared)
  }
  return {
    subscriptions,
    ids: new Set(subscriptions.flatMap((item) => item.ids)),
    fields: new Set(subscriptions.flatMap((item) => item.fields))
  }
}

export const SKILL_PROTOCOL_RECORDING_RULES:
  | {
      readonly [Kind in SubscriptionKind]: DerivedProtocolSubscriptions<Kind>
    }
  | undefined = import.meta.env.DEV
  ? {
      useSpell: collectSubscriptions('useSpell'),
      roleOptTarget: collectSubscriptions('roleOptTarget'),
      roleSpellOpt: collectSubscriptions('roleSpellOpt'),
      roleDataEx: collectSubscriptions('roleDataEx')
    }
  : undefined

export interface ProjectedTrackerProtocol {
  className: string
  payload: Record<string, unknown>
}

export type TrackerProtocolRecordingContext = ProtocolRecordingContext

type ProtocolObject = Record<string, unknown>
type ProtocolPredicate = (
  message: ProtocolObject,
  context: TrackerProtocolRecordingContext
) => boolean

const ALWAYS_RECORDED_CLASSES = new Set([
  'SsClientVersionNtf',
  'MsgReconnectGame',
  'MsgReconnectGameHand',
  'decodeGameRecordInitInfo',
  'decodeGsClientUserSeatFlagNtf',
  'GsCFirstPhaseRole',
  'MsgGamePlayCardNtf',
  'SmsgGameSetCharacter',
  'GsCGuoZhanSetCharacter',
  'MsgGameTurnNtf',
  'GsCGamephaseNtf',
  'MsgGameRoundNtf',
  'MsgGameOver',
  'ClientLeavetableRep'
])

// 对局结束只作为生命周期事件回放；结算明细既不参与记牌，也不参与推断。
const EMPTY_PAYLOAD_CLASSES = new Set(['ClientLeavetableRep', 'MsgGameOver'])

const CONDITIONAL_RECORDING_RULES: Record<string, ProtocolPredicate> = {
  MsgNtfUseCardType: shouldRecordCounterUseCard,
  PubGsCUseCard: shouldRecordCounterUseCard,
  PubGsCUseSpell: shouldRecordUseSpell,
  PubGsCMoveCard: shouldRecordMoveCard,
  GsCUpdateRoleDataNtf: (message) => readNumberField(message, 'StateID') === 58,
  MsgGameShowFigure: (message) => readNumberField(message, 'Figure') === 1,
  GsCUpdateRoleDataExNtf: (message) =>
    matchesSubscription('roleDataEx', readNumberField(message, 'DataID') ?? -1, message),
  GsCRoleOptTargetNtf: shouldRecordRoleOptTarget,
  CGsRoleSpellOptRep: shouldRecordRoleSpellOpt
}

const ROOT_IGNORED_FIELDS = new Set([
  'ByteData',
  'CardSpell',
  'ClassName',
  'Data',
  'DataCount',
  'FItem',
  'ProtoObj',
  'Spell',
  '_className_',
  'className',
  'data',
  'data_count',
  'errCode',
  'errMsg',
  'fromSocket2',
  'id',
  'isResume',
  'isSend',
  'msgQueuePriority',
  'pbMsgType',
  'printIgnorList',
  'printJsonIgnorList',
  'protoName',
  'receviedStatus',
  'sendStatus',
  'timestamp',
  'userID'
])

const ROOT_FIELD_EXCEPTIONS = new Map([
  ['MsgNtfUseCardType', new Set(['isSend'])],
  ['PubGsCUseCard', new Set(['isSend'])],
  ['PubGsCUseSpell', new Set(['isSend'])],
  ['PubGsCMoveCard', new Set(['isSend'])]
])

const ROOT_FIELD_ALLOWLISTS: Record<string, ReadonlySet<string>> = {
  SsClientVersionNtf: new Set(),
  MsgReconnectGame: new Set(['CardPileCount', 'SeatInfos']),
  MsgReconnectGameHand: new Set(['CardIDs', 'Count', 'SeatIndex']),
  decodeGameRecordInitInfo: new Set(),
  decodeGsClientUserSeatFlagNtf: new Set(),
  GsCFirstPhaseRole: new Set(['SeatID']),
  GsCGamephaseNtf: new Set(['Round', 'SeatID']),
  GsCGuoZhanSetCharacter: new Set(['GeneralData', 'SeatID']),
  GsCUpdateRoleDataExNtf: new Set(['DataID', 'Datas', 'SeatID']),
  GsCUpdateRoleDataNtf: new Set(['SeatID', 'StateID']),
  MsgGamePlayCardNtf: new Set(['CardList']),
  MsgGameRoundNtf: new Set(['isPassed']),
  MsgGameShowFigure: new Set(['Figure', 'SeatID']),
  MsgGameTurnNtf: new Set(['TurnCnt']),
  MsgNtfUseCardType: new Set(['castSeatId', 'isSend', 'spellID', 'spellId', 'useType']),
  PubGsCMoveCard: new Set([
    'CardCount',
    'CardIDs',
    'FromID',
    'FromPosition',
    'FromZone',
    'FromZoneParam',
    'MoveType',
    'SpellID',
    'SrcSeatID',
    'ToID',
    'ToPosition',
    'ToZone',
    'ToZoneParam',
    'isSend'
  ]),
  PubGsCUseCard: new Set(['SeatID', 'isSend', 'spellID', 'useType']),
  PubGsCUseSpell: new Set([
    'CardIDs',
    'DestSeatIDs',
    'EffectIndex',
    'SeatID',
    'SkillOwerSeatID',
    'SpellID',
    'SrcSeatID',
    'isSend'
  ]),
  SmsgGameSetCharacter: new Set(['Infos']),
  CGsRoleSpellOptRep: new Set(['Datas', 'SeatID', 'SpellID', 'Type']),
  GsCRoleOptTargetNtf: new Set([
    'Param',
    'Params',
    'SeatID',
    'SpellID',
    'SrcSeatID',
    'Type',
    'targetSeatID'
  ])
}

if (SKILL_PROTOCOL_RECORDING_RULES) {
  for (const [kind, className] of Object.entries(SUBSCRIPTION_CLASSES)) {
    const rules = SKILL_PROTOCOL_RECORDING_RULES[kind as SubscriptionKind]
    ROOT_FIELD_ALLOWLISTS[className] = new Set([
      ...ROOT_FIELD_ALLOWLISTS[className],
      ...rules.fields
    ])
    const exceptions = ROOT_FIELD_EXCEPTIONS.get(className) ?? new Set<string>()
    rules.fields.forEach((field) => exceptions.add(field))
    ROOT_FIELD_EXCEPTIONS.set(className, exceptions)
  }
}

const NESTED_FIELD_ALLOWLISTS: Record<string, ReadonlySet<string>> = {
  'MsgReconnectGame.SeatInfos': new Set([
    'SeatID',
    'HandCardCount',
    'EquipCardCount',
    'EquipCards',
    'JudgeCardCount',
    'JudgeCards',
    'CharacterID',
    'Figure'
  ]),
  'MsgReconnectGame.SeatInfos.EquipCards': new Set(['CardId']),
  'MsgReconnectGame.SeatInfos.JudgeCards': new Set(['CardId', 'SpellId']),
  'GsCGuoZhanSetCharacter.GeneralData': new Set(['cardID', 'index']),
  'SmsgGameSetCharacter.Infos': new Set(['CharacterID', 'SeatID'])
}

const NESTED_IGNORED_FIELDS = new Set(['timestamp'])
const TRACKER_SEAT_INFO_FIELDS = ['SeatID', 'seat_id', 'user_temp_id', 'ClientID']
const OMITTED = Symbol('omitted')
const MAX_PROTOCOL_DEPTH = 20

export function shouldRecordTrackerProtocol(
  message: unknown,
  context: TrackerProtocolRecordingContext = {}
): boolean {
  if (!isProtocolObject(message)) return false

  const className = getProtocolClassName(message)
  if (!className) return false

  const conditionalRule = CONDITIONAL_RECORDING_RULES[className]
  if (conditionalRule) return conditionalRule(message, context)

  return ALWAYS_RECORDED_CLASSES.has(className)
}

function shouldRecordCounterUseCard(
  message: ProtocolObject,
  context: TrackerProtocolRecordingContext
): boolean {
  const useType = readNumberField(message, 'useType')
  const spellID = readNumberField(message, 'spellID') ?? readNumberField(message, 'spellId') ?? 0
  if (useType !== 1 || Boolean(readProtocolField(message, 'isSend')) || spellID <= 0) return false

  if (context.mySeatID === undefined) return true
  const seatID =
    readNumberField(message, 'SeatID') ?? readNumberField(message, 'castSeatId') ?? undefined
  return seatID === context.mySeatID
}

function shouldRecordUseSpell(
  message: ProtocolObject,
  context: TrackerProtocolRecordingContext
): boolean {
  if (readProtocolField(message, 'isSend') !== 0) return false
  return matchesSubscription(
    'useSpell',
    readNumberField(message, 'SpellID') ?? -1,
    message,
    context
  )
}

function shouldRecordMoveCard(message: ProtocolObject): boolean {
  return !(
    readNumberField(message, 'CardCount') === 0 ||
    readNumberField(message, 'MoveType') === 0 ||
    readNumberField(message, 'ToZone') === 11 ||
    Boolean(readProtocolField(message, 'isSend'))
  )
}

function shouldRecordRoleSpellOpt(
  message: ProtocolObject,
  context: TrackerProtocolRecordingContext = {}
): boolean {
  if (readArrayField(message, 'Datas').length === 0) return false
  if (readNumberField(message, 'Type') === 72) return true
  return matchesSubscription(
    'roleSpellOpt',
    readNumberField(message, 'SpellID') ?? -1,
    message,
    context
  )
}

function shouldRecordRoleOptTarget(message: ProtocolObject): boolean {
  return matchesSubscription('roleOptTarget', readNumberField(message, 'SpellID') ?? -1, message)
}

function matchesSubscription<Kind extends SubscriptionKind>(
  kind: Kind,
  id: number,
  message: ProtocolObject,
  context: TrackerProtocolRecordingContext = {}
): boolean {
  const rules = SKILL_PROTOCOL_RECORDING_RULES?.[kind]
  if (!rules?.ids.has(id)) return false
  const input = message as unknown as Readonly<ProtocolRecordingMessageMap[Kind]>
  return rules.subscriptions.some(
    (subscription) =>
      subscription.ids.includes(id) && (subscription.shouldRecord?.(input, context) ?? true)
  )
}

function readArrayField(message: ProtocolObject, key: string): unknown[] {
  const value = readProtocolField(message, key)
  return Array.isArray(value) ? value : []
}

export function projectTrackerProtocol(message: unknown): ProjectedTrackerProtocol | null {
  if (!isProtocolObject(message)) return null

  const className = getProtocolClassName(message)
  if (!className) return null

  if (EMPTY_PAYLOAD_CLASSES.has(className)) {
    return { className, payload: {} }
  }

  const payload = collectRootPayload(message, className)
  appendRequiredNestedPayload(message, className, payload)

  return { className, payload }
}

export function getProtocolClassName(message: ProtocolObject): string | null {
  const className = readProtocolField(message, 'className')
  if (typeof className === 'string' && className) return className

  const fallbackClassName = readProtocolField(message, 'ClassName')
  return typeof fallbackClassName === 'string' && fallbackClassName ? fallbackClassName : null
}

function collectRootPayload(message: ProtocolObject, className: string): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  const exceptions = ROOT_FIELD_EXCEPTIONS.get(className)
  const allowedFields = ROOT_FIELD_ALLOWLISTS[className]

  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(message))) {
    if (!descriptor.enumerable || !('value' in descriptor)) continue
    if (allowedFields && !allowedFields.has(key)) continue
    if (ROOT_IGNORED_FIELDS.has(key) && !exceptions?.has(key)) continue

    const value = cloneProtocolValue(descriptor.value)
    if (value !== OMITTED) payload[key] = value
  }

  applyNestedFieldProjections(className, payload)
  return payload
}

function applyNestedFieldProjections(className: string, payload: Record<string, unknown>): void {
  for (const [fieldPath, allowedFields] of Object.entries(NESTED_FIELD_ALLOWLISTS)) {
    const [targetClassName, ...fieldNames] = fieldPath.split('.')
    if (targetClassName !== className) continue
    projectNestedField(payload, fieldNames, allowedFields)
  }
}

function projectNestedField(
  value: unknown,
  fieldNames: readonly string[],
  allowedFields: ReadonlySet<string>
): void {
  if (Array.isArray(value)) {
    value.forEach((item) => projectNestedField(item, fieldNames, allowedFields))
    return
  }
  if (!isProtocolObject(value)) return

  const [fieldName, ...remainingFields] = fieldNames
  const values = value[fieldName]
  if (remainingFields.length > 0) {
    projectNestedField(values, remainingFields, allowedFields)
    return
  }
  if (Array.isArray(values)) {
    value[fieldName] = values.map((item) => projectNestedRecord(item, allowedFields))
  }
}

function projectNestedRecord(value: unknown, allowedFields: ReadonlySet<string>): unknown {
  if (!isProtocolObject(value)) return value

  const projected: Record<string, unknown> = {}
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(value, field)) projected[field] = value[field]
  }
  return projected
}

function appendRequiredNestedPayload(
  message: ProtocolObject,
  className: string,
  payload: Record<string, unknown>
): void {
  if (className === 'decodeGameRecordInitInfo') appendRecordInitPayload(message, payload)
  if (className === 'decodeGsClientUserSeatFlagNtf') appendSeatInfoPayload(message, payload)
}

function appendRecordInitPayload(message: ProtocolObject, payload: Record<string, unknown>): void {
  const protoObj = readProtocolField(message, 'ProtoObj')
  if (!isProtocolObject(protoObj)) return

  const recordInfo: Record<string, unknown> = {}
  for (const key of ['gameId', 'matchName']) {
    const value = cloneProtocolValue(readProtocolField(protoObj, key))
    if (value !== OMITTED) recordInfo[key] = value
  }
  if (Object.keys(recordInfo).length > 0) payload.ProtoObj = recordInfo
}

function appendSeatInfoPayload(message: ProtocolObject, payload: Record<string, unknown>): void {
  const data = readProtocolField(message, 'data')
  if (!isProtocolObject(data)) return

  const protoObj = readProtocolField(data, 'protoObj')
  if (!isProtocolObject(protoObj)) return

  const seatinfo = readProtocolField(protoObj, 'seatinfo')
  if (!Array.isArray(seatinfo)) return

  payload.data = { protoObj: { seatinfo: seatinfo.map(projectSeatInfo) } }
}

function projectSeatInfo(value: unknown): Record<string, unknown> {
  if (!isProtocolObject(value)) return {}

  const result: Record<string, unknown> = {}
  TRACKER_SEAT_INFO_FIELDS.forEach((key) => {
    const fieldValue = cloneProtocolValue(readProtocolField(value, key))
    if (fieldValue !== OMITTED) result[key] = fieldValue
  })
  return result
}

function readNumberField(message: ProtocolObject, key: string): number | undefined {
  const value = Number(readProtocolField(message, key))
  return Number.isFinite(value) ? value : undefined
}

function readProtocolField(message: ProtocolObject, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(message, key)
  if (descriptor && 'value' in descriptor) return descriptor.value

  try {
    return message[key]
  } catch {
    return undefined
  }
}

function cloneProtocolValue(
  value: unknown,
  seen = new WeakSet<object>(),
  depth = 0
): unknown | typeof OMITTED {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : OMITTED
  if (typeof value === 'bigint') return value.toString()
  if (typeof value !== 'object') return OMITTED
  if (depth >= MAX_PROTOCOL_DEPTH || value instanceof Date) return OMITTED
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return OMITTED
  if (seen.has(value)) return OMITTED

  seen.add(value)

  if (Array.isArray(value)) {
    const result = value.map((item) => {
      const clonedItem = cloneProtocolValue(item, seen, depth + 1)
      return clonedItem === OMITTED ? null : clonedItem
    })
    seen.delete(value)
    return result
  }

  const result: Record<string, unknown> = {}
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    if (!descriptor.enumerable || !('value' in descriptor)) continue
    if (NESTED_IGNORED_FIELDS.has(key)) continue

    const clonedValue = cloneProtocolValue(descriptor.value, seen, depth + 1)
    if (clonedValue !== OMITTED) result[key] = clonedValue
  }

  seen.delete(value)
  return result
}

function isProtocolObject(value: unknown): value is ProtocolObject {
  return value !== null && typeof value === 'object'
}
