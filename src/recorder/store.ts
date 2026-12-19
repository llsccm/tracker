import { captureTrackerProtocol } from './capture'
import { SessionPseudonymizer } from './redact'

export const MAX_PROTOCOL_RECORDS = 10_000

export interface RecordedProtocol {
  seq: number
  className: string
  payload: Record<string, unknown>
}

export interface ProtocolRecorderStatus {
  active: boolean
  count: number
  limitReached: boolean
  redactedFieldsCount: number
}

export type ProtocolRecorderListener = (status: ProtocolRecorderStatus) => void

export interface ProtocolRecorderStoreOptions {
  maxRecords?: number
}

export interface ProtocolRecorderStore {
  start(): ProtocolRecorderStatus
  stop(): ProtocolRecorderStatus
  clear(): ProtocolRecorderStatus
  ingest(message: unknown): boolean
  getStatus(): ProtocolRecorderStatus
  getRecords(): RecordedProtocol[]
  toJsonl(): string
  subscribe(listener: ProtocolRecorderListener): () => void
}

export function createProtocolRecorderStore(
  options: ProtocolRecorderStoreOptions = {}
): ProtocolRecorderStore {
  const maxRecords = Math.max(1, Math.floor(options.maxRecords ?? MAX_PROTOCOL_RECORDS))
  const pseudonymizer = new SessionPseudonymizer()
  const listeners = new Set<ProtocolRecorderListener>()

  let active = false
  let sequence = 0
  let limitReached = false
  let redactedFieldsCount = 0
  let records: RecordedProtocol[] = []

  const getStatus = (): ProtocolRecorderStatus => ({
    active,
    count: records.length,
    limitReached,
    redactedFieldsCount
  })

  const notify = (): void => {
    const snapshot = getStatus()
    listeners.forEach((listener) => {
      try {
        listener(snapshot)
      } catch (error) {
        console.error('[recorder] listener error:', error)
      }
    })
  }

  const resetSession = (nextActive: boolean): ProtocolRecorderStatus => {
    active = nextActive
    sequence = 0
    limitReached = false
    redactedFieldsCount = 0
    records = []
    pseudonymizer.reset()
    notify()
    return getStatus()
  }

  return {
    start() {
      return resetSession(true)
    },

    stop() {
      if (!active) return getStatus()
      active = false
      notify()
      return getStatus()
    },

    clear() {
      return resetSession(false)
    },

    ingest(message: unknown): boolean {
      if (!active || limitReached) return false

      const captured = captureTrackerProtocol(message, pseudonymizer)
      if (!captured) return false

      sequence++
      records.push({
        seq: sequence,
        className: captured.className,
        payload: captured.payload
      })
      redactedFieldsCount += captured.redactedCount
      if (records.length >= maxRecords) limitReached = true

      notify()
      return true
    },

    getStatus,

    getRecords() {
      return records.slice()
    },

    toJsonl() {
      if (records.length === 0) return ''
      return `${records.map((record) => JSON.stringify(record)).join('\n')}\n`
    },

    subscribe(listener: ProtocolRecorderListener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}

export function formatDownloadFileName(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds())
  ].join('')
  return `tracker-protocols-${stamp}.jsonl`
}

export function downloadProtocolJsonl(jsonl: string, filename = formatDownloadFileName()): boolean {
  if (!jsonl || typeof document === 'undefined' || typeof URL === 'undefined') return false

  const blob = new Blob([jsonl], { type: 'application/x-ndjson;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
    return true
  } finally {
    URL.revokeObjectURL(url)
  }
}
