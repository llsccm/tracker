import { openPool, sealPool } from './cloudCodec'

const origin = 'https://textdb.hunluan.space/'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function storeRequest(key, body) {
  const url = origin + (body ? 'update/' : key + '?t=' + Date.now())
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  let response, text
  try {
    response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    })
    if (response.status === 200) text = await response.text()
  } catch {
    throw Error(controller.signal.aborted ? '云端请求超时' : '无法连接云端，请检查网络和跨域设置')
  } finally {
    clearTimeout(timer)
  }
  if (response.status !== 200) throw Error('云端请求失败，HTTP ' + response.status)
  if (!body) return text.trim()
  let result
  try {
    result = JSON.parse(text)
  } catch {
    throw Error('云端写入响应格式异常')
  }
  if (result?.status !== 1 || result.data?.key !== key) throw Error('云端未确认写入')
}

export function createPoolCloud(
  config = {
    storeKey: import.meta.env.VITE_POOL_STORE_KEY,
    publicKey: import.meta.env.VITE_POOL_PUBLIC_KEY,
    groupCode: import.meta.env.VITE_POOL_GROUP_CODE
  }
) {
  const { storeKey, publicKey, groupCode } = config
  const configured = Boolean(
    storeKey &&
    /^[\w-]+$/.test(storeKey) &&
    publicKey &&
    /^[\w-]{43}$/.test(publicKey) &&
    groupCode &&
    /^[a-f0-9]{64}$/.test(groupCode)
  )
  const versionKey = 'dxc.pool.lastPublished.' + storeKey
  let pendingValue

  function lastPublished() {
    try {
      const time = Number(localStorage.getItem(versionKey))
      if (Number.isSafeInteger(time) && time >= 0) return time
    } catch {}
    throw Error('无法读取群名单版本记录，请检查站点存储')
  }

  async function accept(value) {
    const data = await openPool(value, config)
    const last = lastPublished()
    if ((data?.updatedAt ?? 0) < last) throw Error('读取到旧版群名单，请稍后再试')
    if (data && data.updatedAt > last) {
      try {
        localStorage.setItem(versionKey, String(data.updatedAt))
      } catch {
        throw Error('无法保存群名单版本，请检查站点存储')
      }
    }
    return data
  }

  async function read(isCurrent = () => true) {
    if (!configured) throw Error('此版本未配置群名单，可使用本地文件')
    if (!globalThis.crypto?.subtle) throw Error('浏览器不支持安全加密，请使用 HTTPS 和新版浏览器')
    const value = await storeRequest(storeKey)
    const data = await accept(value)
    const matched = pendingValue === value
    if (isCurrent()) pendingValue = undefined
    return { data, value, matched }
  }

  // 只接受确认页核对过的版本。TextDB 无条件写入，提交前尽量缩短并发覆盖窗口。
  async function publish(input, file, previous, checkSource) {
    if (!configured || pendingValue) throw Error('请先回读群名单')
    const { value, password, updatedAt } = await sealPool(input, file, config)
    if ((await storeRequest(storeKey)) !== previous.value)
      throw Error('群名单已变化，请重新核对后发布')
    if (updatedAt <= lastPublished()) throw Error('发布时间未晚于已读版本，请检查系统时间')
    checkSource()
    pendingValue = value
    await storeRequest(storeKey, { key: storeKey, value, password })
    for (const ms of [300, 1100, 2500]) {
      await wait(ms)
      const saved = await storeRequest(storeKey)
      if (saved !== value) continue
      const data = await accept(saved)
      pendingValue = undefined
      return data
    }
    throw Error('回读内容与本次发布不一致')
  }

  return {
    configured,
    read,
    publish,
    get unconfirmed() {
      return Boolean(pendingValue)
    }
  }
}
