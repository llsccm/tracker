const PLAYER_ID_START = 900_000_001
const SEAT_INFO_ALLOWED_KEYS = ['SeatID', 'seat_id', 'user_temp_id', 'ClientID'] as const

export class SessionPseudonymizer {
  private readonly playerMap = new Map<string, number>()

  reset(): void {
    this.playerMap.clear()
  }

  pseudonymizePlayerId(raw: unknown): number | undefined {
    if (typeof raw !== 'number' && typeof raw !== 'string' && typeof raw !== 'bigint') {
      return undefined
    }
    if (typeof raw === 'number' && !Number.isFinite(raw)) return undefined

    // 同一个协议 ID 的数字与字符串表示共用映射。
    const key = String(raw).trim()
    if (!key) return undefined
    if (key === '0') return 0

    const mapped = this.playerMap.get(key) ?? PLAYER_ID_START + this.playerMap.size
    this.playerMap.set(key, mapped)
    return mapped
  }
}

export function isPlayerIdField(key: string): boolean {
  return key === 'user_temp_id' || key === 'ClientID' || key === 'uid'
}

export function redactSeatInfoEntry(
  entry: unknown,
  pseudonymizer: SessionPseudonymizer,
  readField: (obj: Record<string, unknown>, key: string) => unknown
): { entry: Record<string, unknown>; redactedCount: number } {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return { entry: {}, redactedCount: 0 }
  }

  const record = entry as Record<string, unknown>
  const result: Record<string, unknown> = {}
  let redactedCount = 0

  for (const key of SEAT_INFO_ALLOWED_KEYS) {
    const raw = readField(record, key)
    if (raw === undefined || raw === null) continue

    if (isPlayerIdField(key)) {
      const mapped = pseudonymizer.pseudonymizePlayerId(raw)
      if (mapped !== undefined) {
        result[key] = mapped
        if (mapped !== 0) redactedCount++
      }
      continue
    }

    if (typeof raw === 'number' && Number.isFinite(raw)) {
      result[key] = raw
    }
  }

  const droppedOwnKeys = Object.keys(record).filter(
    (key) => !(SEAT_INFO_ALLOWED_KEYS as readonly string[]).includes(key)
  )
  redactedCount += droppedOwnKeys.length

  return { entry: result, redactedCount }
}
