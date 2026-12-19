import { isPlayerIdField, redactSeatInfoEntry, type SessionPseudonymizer } from './redact'

/**
 * 与离线回放器 `tests/replay/tracker/helpers/protocolReplay/handlers.ts` 1:1 对齐的
 * 22 类记牌器核心协议。只做协议名级放行，不按技能 ID 或运行期状态过滤。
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

const EMPTY_PAYLOAD_CLASSES = new Set(['MsgGameOver', 'ClientLeavetableRep'])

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
  if (!className || !TRACKER_PROTOCOL_CLASSES.has(className)) return null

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
  if (className === 'decodeGameRecordInitInfo') {
    return buildRecordInitPayload(message, state)
  }

  if (className === 'decodeGsClientUserSeatFlagNtf') {
    return buildSeatFlagPayload(message, state)
  }

  return sanitizeValue(message, state, 0, undefined, ROOT_IGNORED_FIELDS) as Record<string, unknown>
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
