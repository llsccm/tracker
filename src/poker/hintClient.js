import { decodePokerCardId, getPokerCardFace } from '../utils/pokerCard'

export function getHintUrl(baseUrl) {
  const url = new URL(baseUrl)
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password) {
    throw new Error('服务地址须为 http://127.0.0.1:端口')
  }
  return `${url.origin}/api/hint`
}

export async function requestPokerHint(baseUrl, snapshot) {
  const url = getHintUrl(baseUrl)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
      credentials: 'omit',
      signal: controller.signal
    }).catch((cause) => {
      throw new Error('无法连接本地提示服务，请检查服务与跨域配置', { cause })
    })
    const result = await response.json()
    if (response.status !== 200 && response.status !== 503) {
      throw new Error(result.error ?? `HTTP ${response.status}`)
    }
    if (result.requestId !== snapshot.requestId)
      throw new Error('服务返回的 requestId 与本次请求不符')
    if (!result.v5 || !result.douzero) throw new Error(result.error ?? '服务返回的模型结果不完整')
    return resolveQiangyiChoices(result, snapshot)
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error('本地提示服务请求超时（30 秒）', { cause: error })
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

function resolveQiangyiChoices(result, snapshot) {
  const prompt = snapshot.skills?.prompt
  if (prompt?.skillId !== 100 || prompt.target == null || result.v5.status !== 'ok') return result
  const resolve = (candidate) => {
    const action = candidate.action
    if (
      action?.kind !== 'choose' ||
      !Number.isInteger(action.option) ||
      !prompt.choices[action.option]
    )
      throw new Error('服务返回的强易选项与本次还牌候选不符')
    const card = prompt.choices[action.option].cards[0]
    const id = typeof card === 'number' ? card : card.id
    const physical = decodePokerCardId(id)
    const face =
      typeof card === 'number' || card.rank == null
        ? physical
        : getPokerCardFace(physical.suit, card.rank + 3)
    return {
      ...candidate,
      text: `强易还牌：${face.text}（ID ${id}）→ 座位 ${prompt.target}`
    }
  }
  return {
    ...result,
    v5: {
      ...result.v5,
      best: resolve(result.v5.best),
      candidates: result.v5.candidates.map(resolve)
    }
  }
}

// 单个在途请求；新回合只保留最新待发快照，旧结果不再展示。
export class PokerHintClient {
  constructor(send, onChange) {
    this.send = send
    this.onChange = onChange
    this.revision = 0
    this.pending = null
    this.running = false
    this.session = Date.now().toString(36)
  }

  invalidate(text = '等待出牌回合') {
    this.revision += 1
    this.pending?.resolve(null)
    this.pending = null
    this.onChange({ text })
  }

  submit(snapshot, baseUrl) {
    const revision = ++this.revision
    // 请求只包含 JSON 数据，按线上的序列化语义复制，兼容旧版宿主内核。
    const payload = JSON.parse(JSON.stringify(snapshot))
    payload.requestId ??= `poker-${this.session}-${revision}`
    this.pending?.resolve(null)
    this.onChange({ text: '正在请求本地模型…' })
    const promise = new Promise((resolve, reject) => {
      this.pending = { payload, baseUrl, revision, resolve, reject }
    })
    void this.flush()
    return promise
  }

  async flush() {
    if (this.running) return
    this.running = true
    try {
      while (this.pending) {
        const item = this.pending
        this.pending = null
        try {
          const result = await this.send(item.baseUrl, item.payload)
          if (item.revision !== this.revision) {
            item.resolve(null)
            continue
          }
          this.onChange({ result })
          item.resolve(result)
        } catch (error) {
          if (item.revision !== this.revision) {
            item.resolve(null)
            continue
          }
          this.onChange({ text: error.message })
          item.reject(error)
        }
      }
    } finally {
      this.running = false
    }
  }
}
