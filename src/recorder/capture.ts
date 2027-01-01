import { isPlayerIdField, redactSeatInfoEntry, type SessionPseudonymizer } from './redact'

/**
 * 与离线回放器 `tests/replay/tracker/helpers/protocolReplay/handlers.ts` 对齐的
 * 记牌器核心协议。只做协议名级放行，不按技能 ID 或运行期状态过滤。
 */
export const TRACKER_PROTOCOL_CLASSES: ReadonlySet<string> = new Set([
  'decodeGameRecordInitInfo',
  'decodeGsClientUserSeatFlagNtf',
  'MsgGamePlayCardNtf',
  'MsgGameShowFigure',
  'GsCFirstPhaseRole',
  'GsCUpdateRoleDataNtf',
  'SmsgGameSetCharacter',
  'GsCGuoZhanSetCharacter',
  'MsgGameTurnNtf',
  'GsCGamephaseNtf',
  'MsgGameRoundNtf',
  'MsgNtfUseCardType',
  'PubGsCUseCard',
  'PubGsCUseSpell',
  'CGsRoleSpellOptRep',
  'GsCRoleOptTargetNtf',
  'GsCUpdateRoleDataExNtf',
  'PubGsCMoveCard',
  'MsgReconnectGame',
  'MsgReconnectGameHand',
  'MsgGameOver',
  'ClientLeavetableRep'
])

// 斗地主还需采集选将、阶段与技能通知，独立于手牌处理器消费的消息子集。
export const DOUDIZHU_PROTOCOL_CLASSES: ReadonlySet<string> = new Set([
  'decodeSyncGameSeat',
  'decodeMsgGameStart',
  'decodeMsgOptionalGeneralsResponse',
  'decodeMsgPreSelectGeneralResponse',
  'decodeMsgSelectGeneralResponse',
  'decodeMsgBroadcastGeneralNotify',
  'decodeMsgCurGamePhaseNtf',
  'decodeMsgRequestGrabLandlordNotify',
  'decodeMsgIdentitySyncResponse',
  'decodeSyncGameData',
  'decodeMsgBroadcastCardZoneType',
  'decodeMsgBroadcastMoveCard',
  'decodeSNoticeOp',
  'decodeMsgRequestPlayCardNotify',
  'decodeAIClientHelpPlayCardResp',
  'decodeMsgBroadcastPlayCardShow',
  'decodeSSyncUseSkill',
  'MsgGameOver',
  'ClientLeavetableRep'
])

const EMPTY_PAYLOAD_CLASSES = new Set(['ClientLeavetableRep'])
const GAMEOVER_SUMMARY_FIELDS = ['Count', 'GameModel', 'ModeType', 'Result', 'RuleType'] as const

const ROOT_IGNORED_FIELDS = new Set([
  'ByteData',
  'CardSpell',
  'ClassName',
  'Data',
  'DataCount',
  'FItem',
  'ProtoObj',
  'protoObj',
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
  'timestamp'
])

const NESTED_IGNORED_FIELDS = new Set(['timestamp'])
const MAX_CLONE_DEPTH = 12
const OMITTED = Symbol('omitted')

export interface CapturedTrackerProtocol {
  className: string
  payload: Record<string, unknown>
  redactedCount: number
}

interface SanitizeState {
  pseudonymizer: SessionPseudonymizer
  seen: WeakSet<object>
  redactedCount: number
}

export function getProtocolClassName(message: Record<string, unknown>): string | null {
  const className = readFieldSafely(message, 'className')
  if (typeof className === 'string' && className.trim()) return className

  const fallback = readFieldSafely(message, 'ClassName')
  return typeof fallback === 'string' && fallback.trim() ? fallback : null
}

export function captureTrackerProtocol(
  message: unknown,
  pseudonymizer: SessionPseudonymizer
): CapturedTrackerProtocol | null {
  if (!isPlainProtocolObject(message)) return null

  const className = getProtocolClassName(message)
  if (
    !className ||
    (!TRACKER_PROTOCOL_CLASSES.has(className) && !DOUDIZHU_PROTOCOL_CLASSES.has(className))
  )
    return null

  if (readFieldSafely(message, 'isSend')) return null

  if (EMPTY_PAYLOAD_CLASSES.has(className)) {
    return { className, payload: {}, redactedCount: 0 }
  }

  const state: SanitizeState = {
    pseudonymizer,
    seen: new WeakSet<object>(),
    redactedCount: 0
  }

  const payload = sanitizeRootPayload(message, className, state)
  return {
    className,
    payload,
    redactedCount: state.redactedCount
  }
}

function sanitizeRootPayload(
  message: Record<string, unknown>,
  className: string,
  state: SanitizeState
): Record<string, unknown> {
  if (className === 'MsgGameOver') {
    return buildGameOverPayload(message, state)
  }

  if (DOUDIZHU_PROTOCOL_CLASSES.has(className)) {
    return sanitizeValue(
      getDoudizhuPayload(message),
      state,
      0,
      undefined,
      ROOT_IGNORED_FIELDS
    ) as Record<string, unknown>
  }

  if (className === 'decodeGameRecordInitInfo') {
    return buildRecordInitPayload(message, state)
  }

  if (className === 'decodeGsClientUserSeatFlagNtf') {
    return buildSeatFlagPayload(message, state)
  }

  return sanitizeValue(message, state, 0, undefined, ROOT_IGNORED_FIELDS) as Record<string, unknown>
}

function getDoudizhuPayload(message: Record<string, unknown>): Record<string, unknown> {
  const protoObj = readFieldSafely(message, 'ProtoObj')
  if (isPlainProtocolObject(protoObj)) return protoObj
  const fallback = readFieldSafely(message, 'protoObj')
  return isPlainProtocolObject(fallback) ? fallback : message
}

function buildGameOverPayload(
  message: Record<string, unknown>,
  state: SanitizeState
): Record<string, unknown> {
  const source = getDoudizhuPayload(message)
  const payload: Record<string, unknown> = {}
  for (const key of GAMEOVER_SUMMARY_FIELDS) {
    const value = sanitizeValue(readFieldSafely(source, key), state, 0, key)
    if (value !== OMITTED) payload[key] = value
  }
  return payload
}

function buildRecordInitPayload(
  message: Record<string, unknown>,
  state: SanitizeState
): Record<string, unknown> {
  const protoObj = readFieldSafely(message, 'ProtoObj')
  if (!isPlainProtocolObject(protoObj)) return {}

  // 回放只读取模式名称，不采集对局 ID 或其他开局元数据。
  state.redactedCount += Object.keys(protoObj).filter((key) => key !== 'matchName').length
  const matchName = readFieldSafely(protoObj, 'matchName')
  return typeof matchName === 'string' ? { ProtoObj: { matchName } } : {}
}

function buildSeatFlagPayload(
  message: Record<string, unknown>,
  state: SanitizeState
): Record<string, unknown> {
  const data = readFieldSafely(message, 'data')
  if (!isPlainProtocolObject(data)) return {}

  const protoObj = readFieldSafely(data, 'protoObj')
  if (!isPlainProtocolObject(protoObj)) return {}

  const seatinfo = readFieldSafely(protoObj, 'seatinfo')
  if (!Array.isArray(seatinfo)) return {}

  const sanitizedSeats = seatinfo.map((item) => {
    const { entry, redactedCount } = redactSeatInfoEntry(item, state.pseudonymizer, readFieldSafely)
    state.redactedCount += redactedCount
    return entry
  })

  return { data: { protoObj: { seatinfo: sanitizedSeats } } }
}

function sanitizeValue(
  value: unknown,
  state: SanitizeState,
  depth: number,
  key?: string,
  ignoredFields: ReadonlySet<string> = NESTED_IGNORED_FIELDS
): unknown {
  if (key !== undefined && isPlayerIdField(key)) {
    const mapped = state.pseudonymizer.pseudonymizePlayerId(value)
    if (mapped !== undefined && mapped !== 0) state.redactedCount++
    return mapped === undefined ? OMITTED : mapped
  }

  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : OMITTED
  if (typeof value === 'bigint') return value.toString()

  if (typeof value !== 'object') return OMITTED
  if (depth >= MAX_CLONE_DEPTH || value instanceof Date) return OMITTED
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return OMITTED
  if (state.seen.has(value)) return OMITTED

  if (Array.isArray(value)) {
    state.seen.add(value)
    const cloned = value.map((item) => {
      const next = sanitizeValue(item, state, depth + 1)
      return next === OMITTED ? null : next
    })
    state.seen.delete(value)
    return cloned
  }

  state.seen.add(value)

  const result: Record<string, unknown> = {}
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    if (!descriptor.enumerable || !('value' in descriptor)) continue
    if (ignoredFields.has(key)) continue

    const sanitized = sanitizeValue(descriptor.value, state, depth + 1, key)
    if (sanitized !== OMITTED) result[key] = sanitized
  }

  state.seen.delete(value)
  return result
}

function readFieldSafely(obj: Record<string, unknown>, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(obj, key)
  if (descriptor && 'value' in descriptor) return descriptor.value

  try {
    return obj[key]
  } catch {
    return undefined
  }
}

function isPlainProtocolObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
