// 私有成员可能在切场时失效。未知值不能当成 false 或空名单。
export function field(object, ...keys) {
  for (const key of keys) {
    try {
      const value = object?.[key]
      if (value != null) return value
    } catch {
      // 尝试下一种客户端拼写。
    }
  }
}

export function positiveId(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return
  if (/^[1-9]\d{0,6}$/.test(String(value))) return Number(value)
}

export function flag(value) {
  if (value === true || value === 1) return true
  if (value === false || value === 0) return false
  return null
}

// 仅供下列已知查询使用。宿主更新后若查询出现直接写入或请求，放弃这一项。
const queries = new Set([
  'GetShieldGeneralGameModelNode',
  'GetShieldGeneralSChemeNode',
  'GetHasGeneralNumByModeIdAndSection',
  'GetNowOpenGeneralCntById',
  'GetShieldGeneralState',
  'getOwnGeneral',
  'HasGeneral',
  'IsForever',
  'CanUse',
  'CheckIsClosed'
])
const checked = new WeakMap()

export function query(owner, key, args) {
  if (!queries.has(key)) return
  const fn = field(owner, key)
  if (typeof fn !== 'function' || fn.length > args.length) return
  try {
    if (!checked.has(fn)) {
      const source = Function.prototype.toString.call(fn)
      checked.set(
        fn,
        !/(?:Send\w*|Req\w*|fetch|dispatch\w*|openWindow|load\w*)\s*\(|\.\w+\s*(?:=(?!=|>)|\+\+|--)/i.test(
          source
        )
      )
    }
    if (!checked.get(fn)) return
    return Reflect.apply(fn, owner, args)
  } catch {
    // 切场或查询签名变化时保留未知状态。
  }
}

export function shadow(owner, key, value) {
  return Object.create(owner, { [key]: { value } })
}
