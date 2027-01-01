import {
  createProtocolRecorderStore,
  downloadProtocolJsonl,
  type ProtocolRecorderListener,
  type ProtocolRecorderStatus,
  type ProtocolRecorderStore,
  type RecordedProtocol
} from './store'

export {
  captureTrackerProtocol,
  DOUDIZHU_PROTOCOL_CLASSES,
  TRACKER_PROTOCOL_CLASSES
} from './capture'
export { SessionPseudonymizer } from './redact'
export {
  createProtocolRecorderStore,
  downloadProtocolJsonl,
  formatDownloadFileName,
  MAX_PROTOCOL_RECORDS,
  type ProtocolRecorderListener,
  type ProtocolRecorderStatus,
  type ProtocolRecorderStore,
  type RecordedProtocol
} from './store'

export interface ProtocolRecorderApi {
  start(): ProtocolRecorderStatus
  stop(): ProtocolRecorderStatus
  clear(): ProtocolRecorderStatus
  export(filename?: string): boolean
  toJsonl(): string
  status(): ProtocolRecorderStatus
  getRecords(): RecordedProtocol[]
  subscribe(listener: ProtocolRecorderListener): () => void
}

let defaultStore: ProtocolRecorderStore | null = null
let attachedQueue: unknown[] | null = null

export function getProtocolRecorderStore(): ProtocolRecorderStore {
  if (!defaultStore) defaultStore = createProtocolRecorderStore()
  return defaultStore
}

export function getProtocolRecorderApi(): ProtocolRecorderApi {
  const store = getProtocolRecorderStore()
  return {
    start: () => store.start(),
    stop: () => store.stop(),
    clear: () => store.clear(),
    export: (filename?: string) => downloadProtocolJsonl(store.toJsonl(), filename),
    toJsonl: () => store.toJsonl(),
    status: () => store.getStatus(),
    getRecords: () => store.getRecords(),
    subscribe: (listener) => store.subscribe(listener)
  }
}

export function attachProtocolRecorder(moduleQueue: unknown[]): boolean {
  if (!Array.isArray(moduleQueue)) return false
  if (attachedQueue === moduleQueue) return false

  const store = getProtocolRecorderStore()
  moduleQueue.push((...args: unknown[]) => {
    if (args.length === 0) return
    store.ingest(args[args.length - 1])
  })
  attachedQueue = moduleQueue

  if (typeof window !== 'undefined') {
    ;(window as unknown as Record<string, unknown>).__dxcRecorder = getProtocolRecorderApi()
  }

  return true
}
